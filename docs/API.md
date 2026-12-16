# Prime Pitch API

Базовый адрес: `http://localhost:4000/api/v1`. Все тела запросов и ответов — JSON
(`Content-Type: application/json`, другие форматы сервер не принимает).

## Токены

| Токен    | Формат                         | Где живёт на клиенте                     | Срок                              |
| -------- | ------------------------------ | ---------------------------------------- | --------------------------------- |
| Access   | JWT (HS256), заголовок `Authorization: Bearer <token>` | только в памяти приложения (не `localStorage`) | 15 минут (`JWT_ACCESS_TTL_SECONDS`) |
| Refresh  | случайная строка `rt_…` (256 бит) | cookie `pp_refresh`: `HttpOnly`, `Secure` в production, `SameSite=Lax`, `Path=/api/v1/auth` | 30 дней с «Запомнить меня», иначе до закрытия браузера (на сервере — 12 ч) |

- В базе хранится только SHA-256 от refresh-токена.
- Payload access JWT: `{ sub, role, sid, typ: "access", iat, exp, iss, aud }` — без секретов.
- При каждой проверке access JWT сервер проверяет подпись, срок, `iss`, `aud`, алгоритм, а также
  что сессия `sid` не отозвана и аккаунт активен. Поэтому «Выйти» и блокировка действуют сразу.
- Refresh-токен **ротируется**: при каждом `POST /auth/refresh` старый отзывается, выдаётся новый.
  Если придёт уже использованный токен — это признак кражи: вся цепочка сессии отзывается, нужен новый вход.
- Access- и refresh-токены нельзя перепутать: разный формат (JWT и `rt_…`), разные места передачи.
  Одноразовые токены из писем тоже имеют свои префиксы: `ev_…` (email) и `pr_…` (сброс пароля).

## Формат ошибок

```json
{ "statusCode": 409, "code": "EMAIL_TAKEN", "message": "Email is already registered", "fieldErrors": { "email": "EMAIL_TAKEN" } }
```

| HTTP | `code`                                   | Когда                                                  |
| ---- | ---------------------------------------- | ------------------------------------------------------ |
| 400  | `VALIDATION_ERROR`                       | неверные данные; в `fieldErrors` — ключи ошибок полей |
| 400  | `TOKEN_INVALID`, `TOKEN_EXPIRED`         | ссылка из письма неверна, уже использована или истекла |
| 401  | `INVALID_CREDENTIALS`                    | неверный email **или** пароль (одна ошибка на оба случая) |
| 401  | `UNAUTHORIZED`                           | нет / истёк / отозван access или refresh                |
| 403  | `EMAIL_NOT_VERIFIED`                     | вход до подтверждения email                            |
| 403  | `ACCOUNT_BLOCKED`                        | аккаунт заблокирован администратором                   |
| 403  | `FORBIDDEN`                              | не хватает прав (роль)                                 |
| 403  | `CSRF_CHECK_FAILED`                      | нет заголовка `X-CSRF-Protection: 1` или чужой Origin  |
| 403  | `REGISTRATION_CLOSED`                    | публичная регистрация выключена                        |
| 404  | `NOT_FOUND`                              | запись не найдена                                      |
| 409  | `EMAIL_TAKEN`                            | email уже зарегистрирован                              |
| 409  | `IMPORT_ALREADY_RUNNING`                 | импорт уже выполняется                                 |
| 503  | `DATABASE_UNAVAILABLE`                   | база данных недоступна                                 |
| 429  | `RATE_LIMITED`                           | слишком много запросов                                 |
| 500  | `INTERNAL_ERROR`                         | ошибка сервера; стек и детали не отправляются          |

Ключи в `fieldErrors`: `required`, `emailInvalid`, `nameTooShort`, `passwordTooShort`, `passwordTooLong`,
`passwordWeak`, `termsRequired`, `tokenInvalid`, `roleInvalid`, `statusInvalid` — совпадают с ключами текстов на frontend.

## Пользователь в ответах

```json
{
  "id": "6f1c…",
  "email": "anna@example.com",
  "name": "Анна",
  "role": "user",
  "status": "active",
  "emailVerified": true,
  "createdAt": "2026-12-13T10:00:00.000Z"
}
```

Хеш пароля, `deleted_at` и другие внутренние поля никогда не возвращаются.

## Endpoints

🔓 — без access-токена, 🔒 — нужен `Authorization: Bearer`, 👑 — только `admin`,
🍪 — работает через refresh-cookie и требует заголовок `X-CSRF-Protection: 1`.

### Регистрация и email

| Метод и путь | Доступ | Тело | Ответ |
| --- | --- | --- | --- |
| `POST /auth/register` | 🔓 | `{ name, email, password, acceptTerms: true }` | `201 { email }` — создан пользователь `role=user`, `status=pending`, отправлено письмо |
| `POST /auth/email/verify` | 🔓 | `{ token }` | `204` — email подтверждён, статус `active` |
| `POST /auth/email/resend` | 🔓 | `{ email }` | `202 { ok: true }` — всегда одинаково, есть такой email или нет |

Пароль: 8–128 символов, хотя бы одна буква и одна цифра. Роль в регистрации передать нельзя:
лишние поля отклоняются с `400`.

### Вход, токены, выход

| Метод и путь | Доступ | Тело | Ответ |
| --- | --- | --- | --- |
| `POST /auth/login` | 🔓 | `{ email, password, remember? }` | `200 { user, accessToken, expiresIn }` + `Set-Cookie: pp_refresh` |
| `POST /auth/refresh` | 🔓 🍪 | — | `200 { user, accessToken, expiresIn }` + новая cookie. Ошибка → `401`, cookie удаляется |
| `POST /auth/logout` | 🔓 🍪 | — | `204`, текущая сессия отозвана, cookie удалена |
| `POST /auth/logout-all` | 🔒 | — | `204`, отозваны все сессии пользователя |
| `GET /auth/me` | 🔒 | — | `200 user` |

### Сброс пароля

| Метод и путь | Доступ | Тело | Ответ |
| --- | --- | --- | --- |
| `POST /auth/password/forgot` | 🔓 | `{ email }` | `202 { ok: true }` — всегда одинаково |
| `POST /auth/password/reset` | 🔓 | `{ token, password }` | `204` — пароль сменён, все сессии отозваны |

Новый пароль по почте никогда не отправляется — только одноразовая ссылка на страницу сброса.

### Сессии (устройства)

| Метод и путь | Доступ | Ответ |
| --- | --- | --- |
| `GET /auth/sessions` | 🔒 | `200 [{ id, userAgent, createdAt, expiresAt, current }]` |
| `DELETE /auth/sessions/:id` | 🔒 | `204` — завершить выбранную свою сессию |

### Администрирование

| Метод и путь | Доступ | Тело | Ответ |
| --- | --- | --- | --- |
| `GET /users` | 👑 | — | `200 [user]` |
| `PATCH /users/:id/role` | 👑 | `{ role: "admin" \| "user" }` | `200 user` |
| `PATCH /users/:id/status` | 👑 | `{ status: "active" \| "blocked" }` | `200 user`; при блокировке все сессии отзываются |

Администратор не может снять роль или заблокировать сам себя.

### Футбольные данные (публичные)

Списки: `?page=1&limit=20` (до 100), `order=asc|desc`. Ответ: `{ items, total, page, limit }`.

| Метод и путь | Параметры | Ответ |
| --- | --- | --- |
| `GET /competitions` | `sort=name\|country\|createdAt` | соревнования с `matchesCount`, `seasonsCount`, `currentSeason` |
| `GET /competitions/:id` | — | одно соревнование |
| `GET /competitions/:id/seasons` | `order` (по умолчанию `desc`) | сезоны с `isCurrent`, `matchesCount` |
| `GET /seasons/:id` | — | сезон |
| `GET /seasons/:id/standings` | — | таблица, рассчитанная по сыгранным матчам |
| `GET /matches` | `competitionId` (через запятую), `seasonId`, `status` (через запятую: `scheduled,finished,postponed,cancelled`), `dateFrom`, `dateTo` (ISO 8601), `team` (поиск по названию), `teamId` (матчи команды), `opponentId` (вместе с `teamId` — очные встречи), `excludeMatchId`, `sort=kickoffAt` | матчи с командами, соревнованием, сезоном |
| `GET /matches/:id` | — | один матч |
| `GET /teams/:id` | — | команда |
| `GET /teams/:id/stats` | `limit` (1–50, по умолчанию 5), `before` (ISO 8601), `seasonId` | статистика по последним сыгранным матчам: период, победы/ничьи/поражения, голы, «на ноль», голы по таймам, список недоступных показателей `unavailable` |
| `GET /stats/summary` | — | количество соревнований, сезонов, команд, матчей |

### Импорт (только admin)

| Метод и путь | Тело / параметры | Ответ |
| --- | --- | --- |
| `GET /imports/datasets` | — | доступные наборы данных |
| `POST /imports` | `{ datasets?: string[] }` | `202` запуск со статусом `pending`; `409 IMPORT_ALREADY_RUNNING`, если идёт другой |
| `GET /imports` | `page`, `limit`, `order` (по умолчанию новые сверху) | история запусков со счётчиками |
| `GET /imports/:id` | — | один запуск |
| `GET /imports/:id/errors` | `page`, `limit` | ошибки строк: набор, номер строки, строка, причина |

Подробно об источнике и импорте — [FOOTBALL_DATA.md](FOOTBALL_DATA.md). Все схемы запросов и ответов — Swagger: `/api/docs`.

### Служебное

`GET /health` 🔓 → `200 { status: "ok", database: "up" }` или `503 DATABASE_UNAVAILABLE`.

## Ограничение частоты (с одного IP)

| Маршрут | Лимит |
| --- | --- |
| `login` | 5 в минуту |
| `register` | 5 за 15 минут |
| `refresh` | 30 в минуту |
| `email/verify` | 10 за 15 минут |
| `email/resend`, `password/forgot` | 3 за 15 минут + не чаще 1 письма в минуту на аккаунт |
| `password/reset` | 5 за 15 минут |
| все остальные | 120 в минуту |

Превышение — `429 RATE_LIMITED`.

## Одноразовые токены из писем

- 256 бит случайности, в базе только SHA-256, у каждого — назначение (`email_verification` / `password_reset`).
- Срок: подтверждение email — 24 часа, сброс пароля — 60 минут.
- Используются один раз: погашение идёт в транзакции с блокировкой строки, повторный запрос вернёт `TOKEN_INVALID`.
- При выпуске нового токена старые неиспользованные того же назначения гасятся.

## Схема базы данных (PostgreSQL)

```
users                     refresh_sessions                 one_time_tokens            audit_logs
─────                     ────────────────                 ───────────────            ──────────
id (uuid, PK)             id (uuid, PK)                    id (uuid, PK)              id (uuid, PK)
email (unique, lower)     user_id → users                  user_id → users            action
password_hash (argon2id)  family_id (цепочка ротации)      purpose (enum)             user_id
display_name              token_hash (sha256, unique)      token_hash (unique)        actor_id
role (admin|user)         is_persistent                    created_at                 ip (только при AUDIT_STORE_IP)
status (pending|active|   user_agent                       expires_at                 user_agent
        blocked)          created_at / expires_at          used_at                    metadata (jsonb)
email_verified_at         revoked_at / revoke_reason                                  created_at
password_changed_at       replaced_by_session_id → refresh_sessions
created_at / updated_at
deleted_at
```

Таблицы создаёт миграция `src/database/migrations/…-InitAuth.ts` — автоматически при запуске сервера.

## Журнал действий (audit_logs)

Пишутся: регистрация, подтверждение email, создание администратора, успешный вход, ошибки входа
(с причиной, без пароля и без email), выход, выход везде, отзыв сессии, повторное использование refresh-токена,
запрос и успешная смена пароля, смена роли и статуса. Пароли, токены и ссылки из писем не записываются.
