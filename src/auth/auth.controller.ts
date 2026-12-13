import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CurrentUser, type AuthUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CsrfGuard } from '../common/guards/csrf.guard';
import { Meta, type RequestMeta } from '../common/http/request-meta';
import { EmailVerificationService } from '../email-verification/email-verification.service';
import { PasswordRecoveryService } from '../password-recovery/password-recovery.service';
import { AuthService, type AuthResponse } from './auth.service';
import { EmailOnlyDto } from './dto/email-only.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { TokenDto } from './dto/token.dto';
import { rateLimits } from './rate-limits';
import { RefreshCookieService } from './refresh-cookie.service';

const NEUTRAL_RESPONSE = { ok: true } as const;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly emailVerification: EmailVerificationService,
    private readonly passwordRecovery: PasswordRecoveryService,
    private readonly refreshCookie: RefreshCookieService,
  ) {}

  @Public()
  @Throttle(rateLimits.register)
  @Post('register')
  register(@Body() dto: RegisterDto, @Meta() meta: RequestMeta) {
    return this.auth.register(dto, meta);
  }

  @Public()
  @Throttle(rateLimits.login)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Meta() meta: RequestMeta,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    const result = await this.auth.login(dto, meta);
    this.refreshCookie.set(response, result.refresh.token, result.refresh.expiresAt, result.refresh.persistent);
    return result.body;
  }

  @Public()
  @UseGuards(CsrfGuard)
  @Throttle(rateLimits.refresh)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: Request,
    @Meta() meta: RequestMeta,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    try {
      const result = await this.auth.refresh(this.refreshCookie.read(request), meta);
      this.refreshCookie.set(response, result.refresh.token, result.refresh.expiresAt, result.refresh.persistent);
      return result.body;
    } catch (error) {
      this.refreshCookie.clear(response);
      throw error;
    }
  }

  @Public()
  @UseGuards(CsrfGuard)
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() request: Request, @Meta() meta: RequestMeta, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(this.refreshCookie.read(request), meta);
    this.refreshCookie.clear(response);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logoutAll(
    @CurrentUser() user: AuthUser,
    @Meta() meta: RequestMeta,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logoutAll(user, meta);
    this.refreshCookie.clear(response);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }

  @Public()
  @Throttle(rateLimits.emailVerify)
  @Post('email/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  async verifyEmail(@Body() dto: TokenDto, @Meta() meta: RequestMeta) {
    await this.emailVerification.verify(dto.token, meta);
  }

  @Public()
  @Throttle(rateLimits.emailResend)
  @Post('email/resend')
  @HttpCode(HttpStatus.ACCEPTED)
  async resendVerification(@Body() dto: EmailOnlyDto) {
    await this.emailVerification.resend(dto.email);
    return NEUTRAL_RESPONSE;
  }

  @Public()
  @Throttle(rateLimits.passwordForgot)
  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  async forgotPassword(@Body() dto: EmailOnlyDto, @Meta() meta: RequestMeta) {
    await this.passwordRecovery.requestReset(dto.email, meta);
    return NEUTRAL_RESPONSE;
  }

  @Public()
  @Throttle(rateLimits.passwordReset)
  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resetPassword(@Body() dto: ResetPasswordDto, @Meta() meta: RequestMeta) {
    await this.passwordRecovery.resetPassword(dto.token, dto.password, meta);
  }

  @Get('sessions')
  sessions(@CurrentUser() user: AuthUser) {
    return this.auth.listSessions(user);
  }

  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revokeSession(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Meta() meta: RequestMeta,
  ) {
    await this.auth.revokeSession(user, id, meta);
  }
}
