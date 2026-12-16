const HINTS: Record<string, string> = {
  ECONNREFUSED: 'PostgreSQL не отвечает. Запустите базу: docker compose up -d',
  ENOTFOUND: 'Не найден хост базы данных. Проверьте адрес в DATABASE_URL',
  ETIMEDOUT: 'База данных не ответила вовремя. Проверьте, что PostgreSQL запущен и доступен',
  '28P01': 'Неверный пользователь или пароль. Проверьте DATABASE_URL в .env',
  '3D000': 'Такой базы данных нет. Проверьте имя базы в DATABASE_URL',
};

function safeTarget(databaseUrl: string): string {
  try {
    const url = new URL(databaseUrl);
    return `${url.hostname}:${url.port || '5432'}${url.pathname}`;
  } catch {
    return 'адрес из DATABASE_URL';
  }
}

/** Понятное описание ошибки подключения к PostgreSQL. Пароль из DATABASE_URL в текст не попадает */
export function describeDatabaseError(error: unknown, databaseUrl: string): string | null {
  const code = (error as { code?: string } | null)?.code;
  const hint = code ? HINTS[code] : undefined;
  if (!hint) return null;
  return `Не удалось подключиться к PostgreSQL (${safeTarget(databaseUrl)}). ${hint}.`;
}
