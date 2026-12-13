import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository } from 'typeorm';
import type { RequestMeta } from '../common/http/request-meta';
import { appConfig, type AppConfigType } from '../config/app.config';
import { AuditAction, AuditLog } from './audit-log.entity';

export type AuditEntry = {
  action: AuditAction;
  userId?: string | null;
  actorId?: string | null;
  meta?: RequestMeta;
  metadata?: Record<string, unknown>;
};

const FORBIDDEN_METADATA_KEYS = /password|token|secret|link|url|code/i;

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog) private readonly repository: Repository<AuditLog>,
    @Inject(appConfig.KEY) private readonly config: AppConfigType,
  ) {}

  async log(entry: AuditEntry, manager?: EntityManager): Promise<void> {
    const repository = manager ? manager.getRepository(AuditLog) : this.repository;
    try {
      const record = repository.create({
        action: entry.action,
        userId: entry.userId ?? null,
        actorId: entry.actorId ?? null,
        ip: this.config.audit.storeIp ? (entry.meta?.ip ?? null) : null,
        userAgent: entry.meta?.userAgent ?? null,
        metadata: entry.metadata ? this.sanitize(entry.metadata) : null,
      });
      await repository.save(record);
    } catch (error) {
      this.logger.error(`Audit log write failed for ${entry.action}: ${(error as Error).message}`);
    }
  }

  private sanitize(metadata: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(metadata).filter(([key]) => !FORBIDDEN_METADATA_KEYS.test(key)));
  }
}
