import { Injectable } from '@nestjs/common';
import { AuditAction } from '../audit/audit-log.entity';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { errors } from '../common/errors/app.exception';
import type { RequestMeta } from '../common/http/request-meta';
import { SessionsService } from '../sessions/sessions.service';
import { UserRole, UserStatus } from './user.enums';
import { toPublicUser, type PublicUser } from './user.mapper';
import { UsersService } from './users.service';

@Injectable()
export class UsersAdminService {
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<PublicUser[]> {
    return (await this.users.list()).map(toPublicUser);
  }

  async changeRole(actor: AuthUser, userId: string, role: UserRole, meta: RequestMeta): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw errors.notFound();
    // Не даём администратору случайно лишить себя прав и остаться без админов
    if (user.id === actor.id && role !== UserRole.Admin) throw errors.forbidden();

    if (user.role !== role) {
      await this.users.setRole(user.id, role);
      await this.audit.log({
        action: AuditAction.RoleChanged,
        userId: user.id,
        actorId: actor.id,
        meta,
        metadata: { from: user.role, to: role },
      });
    }
    return toPublicUser({ ...user, role });
  }

  async changeStatus(
    actor: AuthUser,
    userId: string,
    status: UserStatus.Active | UserStatus.Blocked,
    meta: RequestMeta,
  ): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw errors.notFound();
    if (user.id === actor.id) throw errors.forbidden();
    if (status === UserStatus.Active && !user.emailVerifiedAt) throw errors.validation({ status: 'emailNotVerified' });

    if (user.status !== status) {
      await this.users.setStatus(user.id, status);
      if (status === UserStatus.Blocked) await this.sessions.revokeAllForUser(user.id, 'user_blocked');
      await this.audit.log({
        action: AuditAction.StatusChanged,
        userId: user.id,
        actorId: actor.id,
        meta,
        metadata: { from: user.status, to: status },
      });
    }
    return toPublicUser({ ...user, status });
  }
}
