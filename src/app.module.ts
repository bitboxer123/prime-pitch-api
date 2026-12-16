import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { AuthorizationModule } from './authorization/authorization.module';
import { RolesGuard } from './authorization/roles.guard';
import { SecurityModule } from './common/security/security.module';
import { appConfig } from './config/app.config';
import { DatabaseModule } from './database/database.module';
import { FootballModule } from './football/football.module';
import { HealthController } from './health.controller';
import { ImportsModule } from './imports/imports.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [appConfig], cache: true }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    DatabaseModule,
    SecurityModule,
    AuditModule,
    AuthorizationModule,
    UsersModule,
    AuthModule,
    FootballModule,
    ImportsModule,
  ],
  controllers: [HealthController],
  providers: [
    // Порядок важен: лимит запросов → проверка токена → роль
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
