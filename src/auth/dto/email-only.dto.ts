import { IsEmail } from 'class-validator';
import { NormalizeEmail } from './email.transform';

export class EmailOnlyDto {
  @NormalizeEmail()
  @IsEmail({}, { message: 'emailInvalid' })
  email: string;
}
