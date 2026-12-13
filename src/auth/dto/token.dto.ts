import { IsString, Length } from 'class-validator';

export class TokenDto {
  @IsString({ message: 'required' })
  @Length(10, 200, { message: 'tokenInvalid' })
  token: string;
}
