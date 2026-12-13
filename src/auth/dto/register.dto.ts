import { Transform } from 'class-transformer';
import { Equals, IsEmail, IsString, Length, MaxLength } from 'class-validator';
import { NormalizeEmail } from './email.transform';
import { IsStrongPassword } from './password.rules';

export class RegisterDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'required' })
  @Length(2, 60, { message: 'nameTooShort' })
  name: string;

  @NormalizeEmail()
  @IsEmail({}, { message: 'emailInvalid' })
  @MaxLength(254, { message: 'emailInvalid' })
  email: string;

  @IsStrongPassword()
  password: string;

  @Equals(true, { message: 'termsRequired' })
  acceptTerms: boolean;
}
