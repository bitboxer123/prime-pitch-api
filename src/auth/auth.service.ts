import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuditAction } from '../audit/audit-log.entity';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { errors } from '../common/errors/app.exception';
import type { RequestMeta } from '../common/http/request-meta';
import { PasswordService } from '../common/security/password.service';
import { appConfig, type AppConfigType } from '../config/app.config';
import { EmailVerificationService } from '../email-verification/email-verification.service';
import type { RefreshSession } from '../sessions/refresh-session.entity';
import { SessionsService } from '../sessions/sessions.service';
import type { User } from '../users/user.entity';
import { UserRole, UserStatus } from '../users/user.enums';
import { toPublicUser, type PublicUser } from '../users/user.mapper';
import { UsersService } from '../users/users.service';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import type { AccessTokenPayload } from './token-payload';

export type AuthResponse = {
  user: PublicUser;
  accessToken: string;
  expiresIn: number;
};

export type AuthResult = {
  body: AuthResponse;
  refresh: { token: string; expiresAt: Date; persistent: boolean };
};

export type SessionView = {
  id: string;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  current: boolean;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly passwords: PasswordService,
    private readonly emailVerification: EmailVerificationService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
    @Inject(appConfig.KEY) private readonly config: AppConfigType,
  ) {}

  async register(dto: RegisterDto, meta: RequestMeta): Promise<{ email: string }> {
    if (!this.config.publicRegistration) throw errors.registrationClosed();
    if (await this.users.findByEmail(dto.email)) throw errors.emailTaken();

    const passwordHash = await this.passwords.hash(dto.password);
    let user: User;
    try {
      user = await this.users.create({
        email: dto.email,
        passwordHash,
        displayName: dto.name,
        role: UserRole.User,
        status: UserStatus.Pending,
      });
    } catch (error) {
      // Два одновременных запроса с одним email: уникальный индекс в базе не даст создать дубль
      if ((error as { code?: string }).code === '23505') throw errors.emailTaken();
      throw error;
    }

    await this.emailVerification.send(user);
    await this.audit.log({ action: AuditAction.UserRegistered, userId: user.id, meta });
    return { email: user.email };
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<AuthResult> {
    const user = await this.users.findByEmailWithPassword(dto.email);
    const passwordOk = await this.passwords.verify(user?.passwordHash, dto.password);

    if (!user || !passwordOk || user.deletedAt) {
      await this.audit.log({
        action: AuditAction.LoginFailed,
        userId: user?.id ?? null,
        meta,
        metadata: { reason: user ? 'wrong_password' : 'unknown_email' },
      });
      throw errors.invalidCredentials();
    }

    if (user.status === UserStatus.Blocked) {
      await this.audit.log({ action: AuditAction.LoginFailed, userId: user.id, meta, metadata: { reason: 'blocked' } });
      throw errors.accountBlocked();
    }
    if (user.status === UserStatus.Pending || !user.emailVerifiedAt) {
      await this.audit.log({
        action: AuditAction.LoginFailed,
        userId: user.id,
        meta,
        metadata: { reason: 'email_not_verified' },
      });
      throw errors.emailNotVerified();
    }

    if (this.passwords.needsRehash(user.passwordHash)) {
      await this.users.updatePassword(user.id, await this.passwords.hash(dto.password));
    }

    const persistent = dto.remember ?? false;
    const { session, refreshToken } = await this.sessions.create({ userId: user.id, persistent, meta });
    await this.audit.log({ action: AuditAction.LoginSucceeded, userId: user.id, meta });

    return this.buildResult(user, session, refreshToken);
  }

  async refresh(refreshToken: string | null, meta: RequestMeta): Promise<AuthResult> {
    if (!refreshToken) throw errors.unauthorized();

    const rotation = await this.sessions.rotate(refreshToken, meta);
    if (rotation.status === 'reuse_detected') {
      await this.audit.log({
        action: AuditAction.RefreshReuseDetected,
        userId: rotation.session.userId,
        meta,
        metadata: { familyId: rotation.session.familyId },
      });
      throw errors.unauthorized();
    }
    if (rotation.status !== 'ok') throw errors.unauthorized();

    const { issued } = rotation;
    const user = await this.users.findById(issued.session.userId);
    if (!user || user.status !== UserStatus.Active) {
      await this.sessions.revoke(issued.session.id, 'user_blocked');
      throw errors.unauthorized();
    }

    return this.buildResult(user, issued.session, issued.refreshToken);
  }

  async logout(refreshToken: string | null, meta: RequestMeta): Promise<void> {
    if (!refreshToken) return;
    const session = await this.sessions.findByToken(refreshToken);
    if (!session || session.revokedAt) return;

    await this.sessions.revoke(session.id, 'logout');
    await this.audit.log({ action: AuditAction.Logout, userId: session.userId, meta });
  }

  async logoutAll(user: AuthUser, meta: RequestMeta): Promise<void> {
    const count = await this.sessions.revokeAllForUser(user.id, 'logout_all');
    await this.audit.log({
      action: AuditAction.LogoutAll,
      userId: user.id,
      meta,
      metadata: { revokedSessions: count },
    });
  }

  async me(user: AuthUser): Promise<PublicUser> {
    const record = await this.users.findById(user.id);
    if (!record) throw errors.unauthorized();
    return toPublicUser(record);
  }

  async listSessions(user: AuthUser): Promise<SessionView[]> {
    const sessions = await this.sessions.listActive(user.id);
    return sessions.map((session) => ({
      id: session.id,
      userAgent: session.userAgent,
      createdAt: session.createdAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      current: session.id === user.sessionId,
    }));
  }

  async revokeSession(user: AuthUser, sessionId: string, meta: RequestMeta): Promise<void> {
    const sessions = await this.sessions.listActive(user.id);
    const target = sessions.find((session) => session.id === sessionId);
    if (!target) throw errors.notFound();

    await this.sessions.revoke(target.id, 'revoked_by_user');
    await this.audit.log({
      action: AuditAction.SessionRevoked,
      userId: user.id,
      meta,
      metadata: { sessionId: target.id, current: target.id === user.sessionId },
    });
  }

  private async buildResult(user: User, session: RefreshSession, refreshToken: string): Promise<AuthResult> {
    const payload: AccessTokenPayload = { sub: user.id, role: user.role, sid: session.id, typ: 'access' };
    const accessToken = await this.jwt.signAsync(payload);

    return {
      body: { user: toPublicUser(user), accessToken, expiresIn: this.config.jwt.accessTtlSeconds },
      refresh: { token: refreshToken, expiresAt: session.expiresAt, persistent: session.isPersistent },
    };
  }
}
