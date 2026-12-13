import { AuditLog } from '../audit/audit-log.entity';
import { OneTimeToken } from '../one-time-tokens/one-time-token.entity';
import { RefreshSession } from '../sessions/refresh-session.entity';
import { User } from '../users/user.entity';

export const entities = [User, RefreshSession, OneTimeToken, AuditLog];
