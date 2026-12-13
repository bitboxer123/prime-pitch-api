import { ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { errors } from '../errors/app.exception';

function toFieldErrors(validationErrors: ValidationError[], parent = ''): Record<string, string> {
  const result: Record<string, string> = {};
  for (const error of validationErrors) {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const messages = error.constraints ? Object.values(error.constraints) : [];
    if (messages.length > 0) result[field] = String(messages[0]);
    if (error.children?.length) Object.assign(result, toFieldErrors(error.children, field));
  }
  return result;
}

export const appValidationPipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  exceptionFactory: (validationErrors) => errors.validation(toFieldErrors(validationErrors)),
});
