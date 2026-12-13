import { Transform } from 'class-transformer';
import { normalizeEmail } from '../../users/user.mapper';

export const NormalizeEmail = () =>
  Transform(({ value }) => (typeof value === 'string' ? normalizeEmail(value) : value));
