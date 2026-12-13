const MINUTE = 60_000;

export const rateLimits = {
  login: { default: { limit: 5, ttl: MINUTE } },
  register: { default: { limit: 5, ttl: 15 * MINUTE } },
  refresh: { default: { limit: 30, ttl: MINUTE } },
  emailVerify: { default: { limit: 10, ttl: 15 * MINUTE } },
  emailResend: { default: { limit: 3, ttl: 15 * MINUTE } },
  passwordForgot: { default: { limit: 3, ttl: 15 * MINUTE } },
  passwordReset: { default: { limit: 5, ttl: 15 * MINUTE } },
} as const;
