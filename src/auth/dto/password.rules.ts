import { applyDecorators } from '@nestjs/common';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const IsStrongPassword = () =>
  applyDecorators(
    IsString({ message: 'required' }),
    MinLength(PASSWORD_MIN_LENGTH, { message: 'passwordTooShort' }),
    MaxLength(PASSWORD_MAX_LENGTH, { message: 'passwordTooLong' }),
    Matches(/^(?=.*\p{L})(?=.*\d).+$/u, { message: 'passwordWeak' }),
  );
