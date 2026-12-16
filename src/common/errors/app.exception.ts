import { HttpException, HttpStatus } from '@nestjs/common';
import type { ApiErrorBody, ErrorCode } from './error-codes';

const defaultMessages: Record<ErrorCode, string> = {
  VALIDATION_ERROR: 'Request data is invalid',
  INVALID_CREDENTIALS: 'Invalid email or password',
  UNAUTHORIZED: 'Authentication required',
  EMAIL_NOT_VERIFIED: 'Email is not verified',
  ACCOUNT_BLOCKED: 'Account is blocked',
  FORBIDDEN: 'Not enough permissions',
  CSRF_CHECK_FAILED: 'CSRF check failed',
  REGISTRATION_CLOSED: 'Public registration is closed',
  EMAIL_TAKEN: 'Email is already registered',
  TOKEN_INVALID: 'Token is invalid',
  TOKEN_EXPIRED: 'Token has expired',
  NOT_FOUND: 'Not found',
  RATE_LIMITED: 'Too many requests',
  IMPORT_ALREADY_RUNNING: 'Another import is already running',
  DATABASE_UNAVAILABLE: 'Database is unavailable',
  INTERNAL_ERROR: 'Internal server error',
};

export class AppException extends HttpException {
  constructor(status: HttpStatus, code: ErrorCode, fieldErrors?: Record<string, string>) {
    const body: ApiErrorBody = { statusCode: status, code, message: defaultMessages[code] };
    if (fieldErrors) body.fieldErrors = fieldErrors;
    super(body, status);
  }

  static defaultMessage(code: ErrorCode) {
    return defaultMessages[code];
  }
}

export const errors = {
  validation: (fieldErrors?: Record<string, string>) =>
    new AppException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', fieldErrors),
  invalidCredentials: () => new AppException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS'),
  unauthorized: () => new AppException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED'),
  emailNotVerified: () => new AppException(HttpStatus.FORBIDDEN, 'EMAIL_NOT_VERIFIED'),
  accountBlocked: () => new AppException(HttpStatus.FORBIDDEN, 'ACCOUNT_BLOCKED'),
  forbidden: () => new AppException(HttpStatus.FORBIDDEN, 'FORBIDDEN'),
  csrf: () => new AppException(HttpStatus.FORBIDDEN, 'CSRF_CHECK_FAILED'),
  registrationClosed: () => new AppException(HttpStatus.FORBIDDEN, 'REGISTRATION_CLOSED'),
  emailTaken: () => new AppException(HttpStatus.CONFLICT, 'EMAIL_TAKEN', { email: 'EMAIL_TAKEN' }),
  tokenInvalid: () => new AppException(HttpStatus.BAD_REQUEST, 'TOKEN_INVALID'),
  tokenExpired: () => new AppException(HttpStatus.BAD_REQUEST, 'TOKEN_EXPIRED'),
  notFound: () => new AppException(HttpStatus.NOT_FOUND, 'NOT_FOUND'),
  importRunning: () => new AppException(HttpStatus.CONFLICT, 'IMPORT_ALREADY_RUNNING'),
  databaseUnavailable: () => new AppException(HttpStatus.SERVICE_UNAVAILABLE, 'DATABASE_UNAVAILABLE'),
};
