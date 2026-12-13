import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { AuditAction } from '../audit/audit-log.entity';
import { AuditService } from '../audit/audit.service';
import type { RequestMeta } from '../common/http/request-meta';
import { PasswordService } from '../common/security/password.service';
import { appConfig, type AppConfigType } from '../config/app.config';
import { MailService } from '../mail/mail.service';
import { TokenPurpose } from '../one-time-tokens/one-time-token.entity';
import { OneTimeTokensService } from '../one-time-tokens/one-time-tokens.service';
import { SessionsService } from '../sessions/sessions.service';
import { UserStatus } from '../users/user.enums';
import { UsersService } from '../users/users.service';

@Injectable()
export class PasswordRecoveryService {
  constructor(
    private readonly tokens: OneTimeTokensService,
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly passwords: PasswordService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(appConfig.KEY) private readonly config: AppConfigType,
  ) {}

  async requestReset(email: string, meta: RequestMeta): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user || user.status === UserStatus.Blocked) return;

    const last = await this.tokens.lastIssuedAt(user.id, TokenPurpose.PasswordReset);
    const cooldownMs = this.config.tokens.resendCooldownSeconds * 1000;
    if (last && Date.now() - last.getTime() < cooldownMs) return;

    const token = await this.tokens.issue(
      user.id,
      TokenPurpose.PasswordReset,
      this.config.tokens.passwordResetTtlMinutes * 60,
    );
    await this.mail.sendPasswordReset(user.email, user.displayName, token);
    await this.audit.log({ action: AuditAction.PasswordResetRequested, userId: user.id, meta });
  }

  async resetPassword(token: string, password: string, meta: RequestMeta): Promise<void> {
    const passwordHash = await this.passwords.hash(password);

    const { userId, revoked } = await this.dataSource.transaction(async (manager) => {
      const id = await this.tokens.consume(token, TokenPurpose.PasswordReset, manager);
      await this.users.updatePassword(id, passwordHash, manager);
      await this.users.markEmailVerified(id, manager);
      const count = await this.sessions.revokeAllForUser(id, 'password_changed', manager);
      return { userId: id, revoked: count };
    });

    await this.audit.log({
      action: AuditAction.PasswordResetCompleted,
      userId,
      meta,
      metadata: { revokedSessions: revoked },
    });
  }
}
