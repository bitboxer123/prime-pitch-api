import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, type EntityManager, type Repository } from 'typeorm';
import { errors } from '../common/errors/app.exception';
import { addSeconds, generateToken, hashToken } from '../common/security/crypto';
import { OneTimeToken, TokenPurpose } from './one-time-token.entity';

/** Префикс по назначению: токен сброса пароля не примут как подтверждение email */
const PREFIX: Record<TokenPurpose, string> = {
  [TokenPurpose.EmailVerification]: 'ev_',
  [TokenPurpose.PasswordReset]: 'pr_',
};

@Injectable()
export class OneTimeTokensService {
  constructor(@InjectRepository(OneTimeToken) private readonly repository: Repository<OneTimeToken>) {}

  async issue(userId: string, purpose: TokenPurpose, ttlSeconds: number): Promise<string> {
    const token = generateToken(PREFIX[purpose]);
    await this.repository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(OneTimeToken);
      await repository.update({ userId, purpose, usedAt: IsNull() }, { usedAt: new Date() });
      await repository.insert({
        userId,
        purpose,
        tokenHash: hashToken(token),
        expiresAt: addSeconds(new Date(), ttlSeconds),
      });
    });
    return token;
  }

  /** Строка блокируется до конца транзакции: токен нельзя использовать дважды даже параллельными запросами */
  async consume(token: string, purpose: TokenPurpose, manager: EntityManager): Promise<string> {
    if (!token.startsWith(PREFIX[purpose])) throw errors.tokenInvalid();

    const repository = manager.getRepository(OneTimeToken);
    const record = await repository.findOne({
      where: { tokenHash: hashToken(token), purpose },
      lock: { mode: 'pessimistic_write' },
    });

    if (!record || record.usedAt) throw errors.tokenInvalid();
    if (record.expiresAt.getTime() <= Date.now()) throw errors.tokenExpired();

    await repository.update({ id: record.id }, { usedAt: new Date() });
    return record.userId;
  }

  async lastIssuedAt(userId: string, purpose: TokenPurpose): Promise<Date | null> {
    const last = await this.repository.findOne({ where: { userId, purpose }, order: { createdAt: 'DESC' } });
    return last?.createdAt ?? null;
  }
}
