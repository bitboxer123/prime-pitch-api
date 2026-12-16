type Env = Record<string, string | undefined>;

export type SameSite = 'lax' | 'strict' | 'none';

export type AppConfig = {
  env: 'development' | 'production' | 'test';
  isProduction: boolean;
  port: number;
  trustProxy: boolean;
  databaseUrl: string;
  frontend: {
    url: string;
    verifyEmailPath: string;
    resetPasswordPath: string;
  };
  corsOrigins: string[];
  jwt: {
    accessSecret: string;
    accessTtlSeconds: number;
    issuer: string;
    audience: string;
  };
  refresh: {
    ttlDays: number;
    shortTtlHours: number;
    cookieName: string;
    cookieSecure: boolean;
    cookieSameSite: SameSite;
    cookiePath: string;
    cookieDomain?: string;
  };
  tokens: {
    emailVerificationTtlHours: number;
    passwordResetTtlMinutes: number;
    resendCooldownSeconds: number;
  };
  publicRegistration: boolean;
  mail: {
    host: string;
    port: number;
    secure: boolean;
    user?: string;
    password?: string;
    from: string;
  };
  audit: {
    storeIp: boolean;
  };
  openfootball: {
    baseUrl: string;
    timeoutMs: number;
  };
  swaggerEnabled: boolean;
};

class EnvError extends Error {}

function required(env: Env, key: string): string {
  const value = env[key]?.trim();
  if (!value) throw new EnvError(`Переменная ${key} не задана`);
  return value;
}

function optional(env: Env, key: string, fallback: string): string {
  const value = env[key]?.trim();
  return value ? value : fallback;
}

function int(env: Env, key: string, fallback: number, min = 1): number {
  const raw = env[key]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min) throw new EnvError(`${key} должно быть целым числом ≥ ${min}`);
  return value;
}

function bool(env: Env, key: string, fallback: boolean): boolean {
  const raw = env[key]?.trim().toLowerCase();
  if (!raw) return fallback;
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  throw new EnvError(`${key} должно быть true или false`);
}

function url(env: Env, key: string): string {
  const value = required(env, key).replace(/\/+$/, '');
  try {
    new URL(value);
  } catch {
    throw new EnvError(`${key} должно быть адресом, например http://localhost:3000`);
  }
  return value;
}

function path(env: Env, key: string, fallback: string): string {
  const value = optional(env, key, fallback);
  if (!value.startsWith('/')) throw new EnvError(`${key} должно начинаться с /`);
  return value;
}

export function loadConfig(env: Env): AppConfig {
  const errors: string[] = [];
  const read = <T>(fn: () => T, fallback: T): T => {
    try {
      return fn();
    } catch (error) {
      if (error instanceof EnvError) errors.push(error.message);
      else throw error;
      return fallback;
    }
  };

  const nodeEnv = read(() => {
    const value = optional(env, 'NODE_ENV', 'development');
    if (value !== 'development' && value !== 'production' && value !== 'test') {
      throw new EnvError('NODE_ENV должно быть development, production или test');
    }
    return value;
  }, 'development' as const);
  const isProduction = nodeEnv === 'production';

  const frontendUrl = read(() => url(env, 'FRONTEND_URL'), 'http://localhost:3000');

  const accessSecret = read(() => {
    const value = required(env, 'JWT_ACCESS_SECRET');
    if (value.length < 32) throw new EnvError('JWT_ACCESS_SECRET должен быть не короче 32 символов');
    if (isProduction && value.startsWith('change-me')) {
      throw new EnvError('JWT_ACCESS_SECRET в production нужно заменить на случайную строку');
    }
    return value;
  }, '');

  const sameSite = read(() => {
    const value = optional(env, 'REFRESH_COOKIE_SAMESITE', 'lax').toLowerCase();
    if (value !== 'lax' && value !== 'strict' && value !== 'none') {
      throw new EnvError('REFRESH_COOKIE_SAMESITE должно быть lax, strict или none');
    }
    return value as SameSite;
  }, 'lax' as SameSite);

  const cookieSecure = read(() => bool(env, 'REFRESH_COOKIE_SECURE', isProduction), isProduction);
  if (isProduction && !cookieSecure) errors.push('В production REFRESH_COOKIE_SECURE должно быть true');
  if (sameSite === 'none' && !cookieSecure)
    errors.push('SameSite=none работает только вместе с REFRESH_COOKIE_SECURE=true');

  const corsOrigins = optional(env, 'CORS_ORIGINS', frontendUrl)
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const config: AppConfig = {
    env: nodeEnv,
    isProduction,
    port: read(() => int(env, 'PORT', 4000), 4000),
    trustProxy: read(() => bool(env, 'TRUST_PROXY', false), false),
    databaseUrl: read(() => required(env, 'DATABASE_URL'), ''),
    frontend: {
      url: frontendUrl,
      verifyEmailPath: read(() => path(env, 'FRONTEND_VERIFY_EMAIL_PATH', '/verify-email'), '/verify-email'),
      resetPasswordPath: read(() => path(env, 'FRONTEND_RESET_PASSWORD_PATH', '/reset-password'), '/reset-password'),
    },
    corsOrigins,
    jwt: {
      accessSecret,
      accessTtlSeconds: read(() => int(env, 'JWT_ACCESS_TTL_SECONDS', 900, 60), 900),
      issuer: optional(env, 'JWT_ISSUER', 'prime-pitch-api'),
      audience: optional(env, 'JWT_AUDIENCE', 'prime-pitch-web'),
    },
    refresh: {
      ttlDays: read(() => int(env, 'REFRESH_TOKEN_TTL_DAYS', 30), 30),
      shortTtlHours: read(() => int(env, 'REFRESH_TOKEN_SHORT_TTL_HOURS', 12), 12),
      cookieName: optional(env, 'REFRESH_COOKIE_NAME', 'pp_refresh'),
      cookieSecure,
      cookieSameSite: sameSite,
      cookiePath: read(() => path(env, 'REFRESH_COOKIE_PATH', '/api/v1/auth'), '/api/v1/auth'),
      cookieDomain: env.REFRESH_COOKIE_DOMAIN?.trim() || undefined,
    },
    tokens: {
      emailVerificationTtlHours: read(() => int(env, 'EMAIL_VERIFICATION_TTL_HOURS', 24), 24),
      passwordResetTtlMinutes: read(() => int(env, 'PASSWORD_RESET_TTL_MINUTES', 60, 5), 60),
      resendCooldownSeconds: read(() => int(env, 'EMAIL_RESEND_COOLDOWN_SECONDS', 60, 0), 60),
    },
    publicRegistration: read(() => bool(env, 'AUTH_PUBLIC_REGISTRATION', false), false),
    mail: {
      host: optional(env, 'SMTP_HOST', 'localhost'),
      port: read(() => int(env, 'SMTP_PORT', 1025), 1025),
      secure: read(() => bool(env, 'SMTP_SECURE', false), false),
      user: env.SMTP_USER?.trim() || undefined,
      password: env.SMTP_PASSWORD || undefined,
      from: optional(env, 'MAIL_FROM', 'Prime Pitch <no-reply@primepitch.dev>'),
    },
    audit: {
      storeIp: read(() => bool(env, 'AUDIT_STORE_IP', false), false),
    },
    openfootball: {
      baseUrl: optional(
        env,
        'OPENFOOTBALL_BASE_URL',
        'https://raw.githubusercontent.com/openfootball/europe/master',
      ).replace(/\/+$/, ''),
      timeoutMs: read(() => int(env, 'OPENFOOTBALL_TIMEOUT_MS', 20000, 1000), 20000),
    },
    swaggerEnabled: read(() => bool(env, 'SWAGGER_ENABLED', !isProduction), !isProduction),
  };

  if (errors.length > 0) {
    throw new Error(`Ошибка в настройках (.env):\n- ${errors.join('\n- ')}`);
  }

  return config;
}
