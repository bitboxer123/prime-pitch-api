export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_CREDENTIALS'
  | 'UNAUTHORIZED'
  | 'EMAIL_NOT_VERIFIED'
  | 'ACCOUNT_BLOCKED'
  | 'FORBIDDEN'
  | 'CSRF_CHECK_FAILED'
  | 'REGISTRATION_CLOSED'
  | 'EMAIL_TAKEN'
  | 'TOKEN_INVALID'
  | 'TOKEN_EXPIRED'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'IMPORT_ALREADY_RUNNING'
  | 'DATABASE_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export type ApiErrorBody = {
  statusCode: number;
  code: ErrorCode;
  message: string;
  fieldErrors?: Record<string, string>;
};
