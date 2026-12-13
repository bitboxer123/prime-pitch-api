import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { appConfig, type AppConfigType } from '../../config/app.config';
import { errors } from '../errors/app.exception';

export const CSRF_HEADER = 'x-csrf-protection';

/** Для маршрутов с refresh-cookie: обязательный заголовок X-CSRF-Protection и проверка Origin */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(@Inject(appConfig.KEY) private readonly config: AppConfigType) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    if (request.headers[CSRF_HEADER] !== '1') throw errors.csrf();

    const origin = request.headers.origin;
    if (origin && !this.config.corsOrigins.includes(origin.replace(/\/+$/, ''))) throw errors.csrf();

    return true;
  }
}
