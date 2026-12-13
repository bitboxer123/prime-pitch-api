# Подключение frontend (Next.js) к API авторизации

## 1. Настройки

**Backend `.env`:**

```env
FRONTEND_URL=http://localhost:3000
CORS_ORIGINS=http://localhost:3000
```

**Frontend `.env.local`:**

```env
NEXT_PUBLIC_USE_MOCK_API=false
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
```

## 2. CORS

- Разрешён только origin из `CORS_ORIGINS` (несколько — через запятую). Остальным браузер не даст прочитать ответ.
- `credentials: true` — браузер отправляет и принимает cookie. Поэтому на frontend каждый запрос
  к API делается с `credentials: 'include'`.
- Разрешённые заголовки: `Content-Type`, `Authorization`, `X-CSRF-Protection`.

## 3. Cookie с refresh-токеном

| Атрибут | Разработка | Production |
| --- | --- | --- |
| `HttpOnly` | да | да — JavaScript не может прочитать токен |
| `Secure` | нет (`http://localhost`) | **да** — только HTTPS (`REFRESH_COOKIE_SECURE=true`, иначе сервер не запустится) |
| `SameSite` | `Lax` | `Lax`, если frontend и API на одном сайте (`app.example.com` и `api.example.com`) |
| `Path` | `/api/v1/auth` | cookie уходит только на маршруты авторизации |
| `Domain` | не задан | не задан (только домен API) |

`localhost:3000` и `localhost:4000` считаются **одним сайтом**, поэтому `SameSite=Lax` работает и при разработке.
Если в production frontend и API окажутся на разных сайтах, понадобится `SameSite=None` + `Secure`
(лучше этого избегать — см. раздел 7).

## 4. Защита от CSRF

Cookie браузер прикладывает сам, поэтому маршруты, которые работают через неё, защищены:

1. **`POST /auth/refresh` и `POST /auth/logout` требуют заголовок `X-CSRF-Protection: 1`.**
   Чужой сайт не может отправить нестандартный заголовок: браузер сначала спросит разрешение (CORS preflight),
   а сервер его не даст.
2. **Проверка `Origin`**: если браузер прислал Origin, он должен быть в `CORS_ORIGINS`.
3. **Только JSON**: сервер не разбирает тела HTML-форм, поэтому форма с чужого сайта не сработает.
4. **`SameSite=Lax`**: cookie не уходит в фоновых запросах с других сайтов.

Остальные закрытые маршруты используют `Authorization: Bearer`, который браузер сам не подставляет —
для них CSRF не страшен.

## 5. Как frontend работает с токенами

```
Вход ──► POST /auth/login ──► { accessToken, expiresIn, user } + cookie pp_refresh
                                  │
              accessToken хранится только в переменной (памяти), НЕ в localStorage
                                  │
Запросы ──► Authorization: Bearer <accessToken>
                                  │
401 или скоро истечёт ──► POST /auth/refresh (cookie + X-CSRF-Protection) ──► новый accessToken
                                  │
Перезагрузка страницы: память пуста ──► сразу POST /auth/refresh ──► если 401 → на /login
                                  │
Выйти ──► POST /auth/logout (cookie + X-CSRF-Protection) ──► забыть accessToken
```

Пример клиента (`src/lib/api/client.ts`):

```ts
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;

/** Для этих маршрутов повторять запрос после refresh бессмысленно */
const NO_RETRY = ['/auth/login', '/auth/refresh', '/auth/logout'];

export function setAccessToken(token: string | null) {
  accessToken = token;
}

/** Один запрос refresh на всех: несколько вкладок/запросов не должны ротировать токен одновременно */
export function refreshAccessToken(): Promise<boolean> {
  refreshing ??= fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-CSRF-Protection': '1' },
  })
    .then(async (response) => {
      if (!response.ok) return false;
      const data = await response.json();
      accessToken = data.accessToken;
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...init.headers,
    },
  });

  if (response.status === 401 && retry && !NO_RETRY.includes(path)) {
    if (await refreshAccessToken()) return api<T>(path, init, false);
  }
  if (!response.ok) throw await response.json(); // { statusCode, code, message, fieldErrors? }
  return (response.status === 204 ? undefined : await response.json()) as T;
}
```

**Важно:** две вкладки, одновременно вызвавшие refresh с одним и тем же токеном, сервер воспримет как
повторное использование и завершит сессию. Внутри вкладки это решает `refreshing` выше; между вкладками —
`BroadcastChannel` или Web Locks API (`navigator.locks.request('refresh', …)`).

## 6. Защита страниц в Next.js

- Скрытая кнопка или страница — **не защита**. Права всегда проверяет API (guards + роли).
- Next.js сам по себе не видит access-токен (он в памяти браузера) и не может прочитать cookie другого
  адреса. Поэтому закрытый раздел при загрузке делает `refresh` → `GET /auth/me` и показывает «Войдите», если 401.
- Если нужно проверять вход в `proxy.ts` до отрисовки страницы — используйте схему из раздела 7.

## 7. Рекомендуемая схема для production

Самая простая и безопасная — **frontend и API на одном адресе** через rewrites Next.js:

```ts
// next.config.ts
async rewrites() {
  return [{ source: '/api/v1/:path*', destination: 'https://api.internal:4000/api/v1/:path*' }];
}
```

Тогда для браузера API — тот же origin: CORS не нужен, cookie первого уровня, `SameSite=Lax`.
Если `proxy.ts` должен видеть, есть ли сессия, задайте `REFRESH_COOKIE_PATH=/`
(cookie только сигнализирует о сессии — проверяет её всё равно API).

## 8. Отличия от тестового API во frontend

| Было в mock | В настоящем API |
| --- | --- |
| `POST /auth/login` → `{ status: "ok", user }` + cookie-сессия | `{ user, accessToken, expiresIn }` + refresh-cookie |
| `GET /auth/me` по cookie | по `Authorization: Bearer` |
| — | `POST /auth/refresh`, `POST /auth/logout-all`, `GET/DELETE /auth/sessions` |
| `POST /auth/2fa/verify`, приглашения | пока нет в backend — следующий этап |
| Роль показывалась из cookie | роль приходит в `user.role`, проверяется на сервере |

Новые коды ошибок для текстов на frontend: `ACCOUNT_BLOCKED`, `CSRF_CHECK_FAILED`, `FORBIDDEN`, `NOT_FOUND`, `INTERNAL_ERROR`.
