import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { NormalizeEmail } from './email.transform';
import { PASSWORD_MAX_LENGTH } from './password.rules';

export class LoginDto {
  @NormalizeEmail()
  @IsEmail({}, { message: 'emailInvalid' })
  email: string;

  @IsString({ message: 'required' })
  @IsNotEmpty({ message: 'required' })
  @MaxLength(PASSWORD_MAX_LENGTH, { message: 'passwordTooLong' })
  password: string;

  @IsOptional()
  @IsBoolean({ message: 'booleanRequired' })
  remember?: boolean;
}
