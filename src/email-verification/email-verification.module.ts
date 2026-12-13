import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { OneTimeTokensModule } from '../one-time-tokens/one-time-tokens.module';
import { UsersModule } from '../users/users.module';
import { EmailVerificationService } from './email-verification.service';

@Module({
  imports: [OneTimeTokensModule, UsersModule, MailModule],
  providers: [EmailVerificationService],
  exports: [EmailVerificationService],
})
export class EmailVerificationModule {}
