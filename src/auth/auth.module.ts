import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { CsrfGuard } from '../common/guards/csrf.guard';
import { appConfig, type AppConfigType } from '../config/app.config';
import { EmailVerificationModule } from '../email-verification/email-verification.module';
import { PasswordRecoveryModule } from '../password-recovery/password-recovery.module';
import { SessionsModule } from '../sessions/sessions.module';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RefreshCookieService } from './refresh-cookie.service';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      inject: [appConfig.KEY],
      useFactory: (config: AppConfigType) => ({
        secret: config.jwt.accessSecret,
        signOptions: {
          algorithm: 'HS256',
          expiresIn: config.jwt.accessTtlSeconds,
          issuer: config.jwt.issuer,
          audience: config.jwt.audience,
        },
        verifyOptions: {
          algorithms: ['HS256'],
          issuer: config.jwt.issuer,
          audience: config.jwt.audience,
        },
      }),
    }),
    UsersModule,
    SessionsModule,
    EmailVerificationModule,
    PasswordRecoveryModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, JwtAuthGuard, RefreshCookieService, CsrfGuard],
  exports: [JwtAuthGuard],
})
export class AuthModule {}
