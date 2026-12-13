import type { UserRole } from '../users/user.enums';

export type AccessTokenPayload = {
  sub: string;
  role: UserRole;
  sid: string;
  typ: 'access';
};
