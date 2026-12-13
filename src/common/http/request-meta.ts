import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export type RequestMeta = {
  ip: string | null;
  userAgent: string | null;
};

export function getRequestMeta(request: Request): RequestMeta {
  const userAgent = request.headers['user-agent'];
  return {
    ip: request.ip ?? null,
    userAgent: typeof userAgent === 'string' ? userAgent.slice(0, 255) : null,
  };
}

export const Meta = createParamDecorator(
  (_data: unknown, context: ExecutionContext): RequestMeta =>
    getRequestMeta(context.switchToHttp().getRequest<Request>()),
);
