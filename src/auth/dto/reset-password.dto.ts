import { IsStrongPassword } from './password.rules';
import { TokenDto } from './token.dto';

export class ResetPasswordDto extends TokenDto {
  @IsStrongPassword()
  password: string;
}
