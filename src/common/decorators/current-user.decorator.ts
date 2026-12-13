import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { UserRole } from '../../users/user.enums';

export type AuthUser = {
  id: string;
  email: string;
  role: UserRole;
  sessionId: string;
};

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthUser => {
  const request = context.switchToHttp().getRequest<Request>();
  return request.user as AuthUser;
});
