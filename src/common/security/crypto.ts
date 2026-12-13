import { createHash, randomBytes } from 'node:crypto';

export function generateToken(prefix = ''): string {
  return `${prefix}${randomBytes(32).toString('base64url')}`;
}

/** Токен длинный и случайный, поэтому достаточно SHA-256 (медленный хеш нужен только паролям) */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function addSeconds(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}
