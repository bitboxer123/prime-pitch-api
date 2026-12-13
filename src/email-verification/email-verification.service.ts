import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { AuditAction } from '../audit/audit-log.entity';
import { AuditService } from '../audit/audit.service';
import type { RequestMeta } from '../common/http/request-meta';
import { appConfig, type AppConfigType } from '../config/app.config';
import { MailService } from '../mail/mail.service';
import { TokenPurpose } from '../one-time-tokens/one-time-token.entity';
import { OneTimeTokensService } from '../one-time-tokens/one-time-tokens.service';
import type { User } from '../users/user.entity';
import { UserStatus } from '../users/user.enums';
import { UsersService } from '../users/users.service';

@Injectable()
export class EmailVerificationService {
  constructor(
    private readonly tokens: OneTimeTokensService,
    private readonly users: UsersService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(appConfig.KEY) private readonly config: AppConfigType,
  ) {}

  async send(user: Pick<User, 'id' | 'email' | 'displayName'>): Promise<void> {
    const ttl = this.config.tokens.emailVerificationTtlHours * 3600;
    const token = await this.tokens.issue(user.id, TokenPurpose.EmailVerification, ttl);
    await this.mail.sendEmailVerification(user.email, user.displayName, token);
  }

  async verify(token: string, meta: RequestMeta): Promise<void> {
    const userId = await this.dataSource.transaction(async (manager) => {
      const id = await this.tokens.consume(token, TokenPurpose.EmailVerification, manager);
      await this.users.markEmailVerified(id, manager);
      return id;
    });
    await this.audit.log({ action: AuditAction.EmailVerified, userId, meta });
  }

  async resend(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user || user.status !== UserStatus.Pending) return;

    const last = await this.tokens.lastIssuedAt(user.id, TokenPurpose.EmailVerification);
    const cooldownMs = this.config.tokens.resendCooldownSeconds * 1000;
    if (last && Date.now() - last.getTime() < cooldownMs) return;

    await this.send(user);
  }
}
