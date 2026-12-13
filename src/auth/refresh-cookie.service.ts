import { Inject, Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { appConfig, type AppConfigType } from '../config/app.config';

@Injectable()
export class RefreshCookieService {
  constructor(@Inject(appConfig.KEY) private readonly config: AppConfigType) {}

  private baseOptions(): CookieOptions {
    const { cookieSecure, cookieSameSite, cookiePath, cookieDomain } = this.config.refresh;
    return {
      httpOnly: true,
      secure: cookieSecure,
      sameSite: cookieSameSite,
      path: cookiePath,
      domain: cookieDomain,
    };
  }

  read(request: Request): string | null {
    const cookies = request.cookies as Record<string, unknown> | undefined;
    const value = cookies?.[this.config.refresh.cookieName];
    return typeof value === 'string' && value.length > 0 ? value : null;
  }

  set(response: Response, token: string, expiresAt: Date, persistent: boolean): void {
    response.cookie(this.config.refresh.cookieName, token, {
      ...this.baseOptions(),
      ...(persistent ? { expires: expiresAt } : {}),
    });
  }

  /** Удалять с теми же атрибутами, с которыми ставилась, иначе браузер не удалит cookie */
  clear(response: Response): void {
    response.clearCookie(this.config.refresh.cookieName, this.baseOptions());
  }
}
