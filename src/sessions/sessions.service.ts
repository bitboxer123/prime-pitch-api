import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, IsNull, MoreThan, type EntityManager, type Repository } from 'typeorm';
import { addSeconds, generateToken, hashToken } from '../common/security/crypto';
import type { RequestMeta } from '../common/http/request-meta';
import { appConfig, type AppConfigType } from '../config/app.config';
import { RefreshSession, type SessionRevokeReason } from './refresh-session.entity';

/** Префикс не даёт перепутать refresh-токен с JWT */
const REFRESH_TOKEN_PREFIX = 'rt_';

export type IssuedSession = {
  session: RefreshSession;
  refreshToken: string;
};

export type RotationResult =
  | { status: 'ok'; issued: IssuedSession; previous: RefreshSession }
  | { status: 'invalid' }
  | { status: 'reuse_detected'; session: RefreshSession };

@Injectable()
export class SessionsService {
  constructor(
    @InjectRepository(RefreshSession) private readonly repository: Repository<RefreshSession>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(appConfig.KEY) private readonly config: AppConfigType,
  ) {}

  private repo(manager?: EntityManager) {
    return manager ? manager.getRepository(RefreshSession) : this.repository;
  }

  private lifetimeSeconds(persistent: boolean): number {
    return persistent ? this.config.refresh.ttlDays * 24 * 3600 : this.config.refresh.shortTtlHours * 3600;
  }

  async create(
    params: { userId: string; persistent: boolean; meta: RequestMeta; familyId?: string },
    manager?: EntityManager,
  ): Promise<IssuedSession> {
    const refreshToken = generateToken(REFRESH_TOKEN_PREFIX);
    const repository = this.repo(manager);
    const session = await repository.save(
      repository.create({
        userId: params.userId,
        familyId: params.familyId ?? randomUUID(),
        tokenHash: hashToken(refreshToken),
        isPersistent: params.persistent,
        userAgent: params.meta.userAgent,
        expiresAt: addSeconds(new Date(), this.lifetimeSeconds(params.persistent)),
      }),
    );
    return { session, refreshToken };
  }

  /** Ротация в одной транзакции. Повторно использованный токен — признак кражи: отзываем всю цепочку */
  async rotate(refreshToken: string, meta: RequestMeta): Promise<RotationResult> {
    if (!refreshToken.startsWith(REFRESH_TOKEN_PREFIX)) return { status: 'invalid' };

    const result = await this.dataSource.transaction(async (manager): Promise<RotationResult> => {
      const repository = manager.getRepository(RefreshSession);
      const current = await repository.findOne({
        where: { tokenHash: hashToken(refreshToken) },
        lock: { mode: 'pessimistic_write' },
      });

      if (!current) return { status: 'invalid' };

      if (current.revokedAt) {
        if (current.revokeReason === 'rotated') {
          await this.revokeFamily(current.familyId, 'reuse_detected', manager);
          return { status: 'reuse_detected', session: current };
        }
        return { status: 'invalid' };
      }

      if (current.expiresAt.getTime() <= Date.now()) return { status: 'invalid' };

      const issued = await this.create(
        { userId: current.userId, persistent: current.isPersistent, meta, familyId: current.familyId },
        manager,
      );
      await repository.update(
        { id: current.id },
        { revokedAt: new Date(), revokeReason: 'rotated', replacedBySessionId: issued.session.id },
      );
      return { status: 'ok', issued, previous: current };
    });

    return result;
  }

  findActiveById(id: string): Promise<RefreshSession | null> {
    return this.repository.findOne({ where: { id, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) } });
  }

  findByToken(refreshToken: string): Promise<RefreshSession | null> {
    if (!refreshToken.startsWith(REFRESH_TOKEN_PREFIX)) return Promise.resolve(null);
    return this.repository.findOne({ where: { tokenHash: hashToken(refreshToken) } });
  }

  listActive(userId: string): Promise<RefreshSession[]> {
    return this.repository.find({
      where: { userId, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) },
      order: { createdAt: 'DESC' },
    });
  }

  async revoke(id: string, reason: SessionRevokeReason, manager?: EntityManager): Promise<void> {
    await this.repo(manager).update({ id, revokedAt: IsNull() }, { revokedAt: new Date(), revokeReason: reason });
  }

  async revokeAllForUser(userId: string, reason: SessionRevokeReason, manager?: EntityManager): Promise<number> {
    const result = await this.repo(manager).update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date(), revokeReason: reason },
    );
    return result.affected ?? 0;
  }

  async revokeFamily(familyId: string, reason: SessionRevokeReason, manager?: EntityManager): Promise<void> {
    await this.repo(manager).update({ familyId, revokedAt: IsNull() }, { revokedAt: new Date(), revokeReason: reason });
  }
}
