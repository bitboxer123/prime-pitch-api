import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { appConfig, type AppConfigType } from '../config/app.config';
import { emailVerificationMail, passwordResetMail, type MailMessage } from './mail.templates';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;

  constructor(@Inject(appConfig.KEY) private readonly config: AppConfigType) {
    const { host, port, secure, user, password } = config.mail;
    this.transporter = createTransport({
      host,
      port,
      secure,
      auth: user ? { user, pass: password } : undefined,
    });
  }

  private frontendLink(path: string, token: string): string {
    const url = new URL(path, `${this.config.frontend.url}/`);
    url.searchParams.set('token', token);
    return url.toString();
  }

  sendEmailVerification(to: string, name: string, token: string): Promise<boolean> {
    const link = this.frontendLink(this.config.frontend.verifyEmailPath, token);
    return this.send(to, emailVerificationMail(name, link, this.config.tokens.emailVerificationTtlHours));
  }

  sendPasswordReset(to: string, name: string, token: string): Promise<boolean> {
    const link = this.frontendLink(this.config.frontend.resetPasswordPath, token);
    return this.send(to, passwordResetMail(name, link, this.config.tokens.passwordResetTtlMinutes));
  }

  private async send(to: string, message: MailMessage): Promise<boolean> {
    try {
      await this.transporter.sendMail({ from: this.config.mail.from, to, ...message });
      return true;
    } catch (error) {
      this.logger.error(`Mail "${message.subject}" was not sent: ${(error as Error).message}`);
      return false;
    }
  }
}
