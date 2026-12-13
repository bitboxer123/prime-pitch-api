import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { OneTimeTokensModule } from '../one-time-tokens/one-time-tokens.module';
import { SessionsModule } from '../sessions/sessions.module';
import { UsersModule } from '../users/users.module';
import { PasswordRecoveryService } from './password-recovery.service';

@Module({
  imports: [OneTimeTokensModule, UsersModule, SessionsModule, MailModule],
  providers: [PasswordRecoveryService],
  exports: [PasswordRecoveryService],
})
export class PasswordRecoveryModule {}
