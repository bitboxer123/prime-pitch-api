# Prime Pitch API

Backend на **NestJS + PostgreSQL** (ORM — **TypeORM**): регистрация с подтверждением email, вход,
access/refresh-токены с ротацией, управление сессиями, сброс пароля, роли `admin` / `user`,
ограничение частоты запросов и журнал действий. Футбольные данные из `openfootball/europe`: таблицы,
импорт и публичное API для главной страницы.

- Контракт API: [docs/API.md](docs/API.md)
- Подключение Next.js (cookie, CORS, CSRF): [docs/FRONTEND.md](docs/FRONTEND.md)
- Футбольные данные и импорт: [docs/FOOTBALL_DATA.md](docs/FOOTBALL_DATA.md)
- Аналитика матча и недостающие данные: [docs/ANALYTICS_DATA.md](docs/ANALYTICS_DATA.md)
- Swagger (при запущенном сервере): http://localhost:4000/api/docs
- Готовые запросы для проверки: [requests.http](requests.http)

## Запуск (Windows, пошагово)

Нужно: **Node.js 20+** и **Docker Desktop** (в нём запустятся база PostgreSQL и Mailpit — «ловушка» писем).

1. Откройте папку проекта в VS Code и терминал (**Ctrl + `**).
2. Запустите базу и почту:
   ```bash
   docker compose up -d
   ```
3. Создайте файл настроек:
   ```bash
   copy .env.example .env
   ```
4. Сгенерируйте секрет и вставьте его в `.env` вместо `JWT_ACCESS_SECRET=change-me…`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```
5. Установите зависимости и запустите сервер:
   ```bash
   npm install
   npm run start:dev
   ```
   Таблицы в базе создадутся сами (миграции запускаются при старте).
   Проверка: http://localhost:4000/api/v1/health → `{"status":"ok"}`.
6. Создайте первого администратора (в новом окне терминала):
   ```bash
   npm run create-admin -- --email admin@primepitch.dev --name "Администратор"
   ```
   Пароль покажется один раз.
7. Письма (подтверждение email, сброс пароля) смотрите на http://localhost:8025.
8. Загрузите футбольные данные (Eredivisie 2025/26 и 2026/27):
   ```bash
   npm run import:openfootball
   ```
   Или через API от имени администратора: `POST /api/v1/imports` (см. `requests.http`).
   Повторный запуск безопасен: дубли не создаются.

Таблицы создаются **миграциями** при старте сервера. Применить их вручную: `npm run migration:run`.
Если база недоступна, сервер остановится с понятным сообщением, что проверить.

**Без Docker:** установите PostgreSQL 15+ (создайте базу и пользователя как в `docker-compose.yml`)
и Mailpit (https://mailpit.axllent.org), остальные шаги те же.

## Структура

```
src/
├── main.ts                  запуск: CORS, cookie, helmet, только JSON, префикс /api/v1
├── app.module.ts            модули и глобальные guards: лимиты → JWT → роли
├── config/                  чтение и проверка .env (ConfigModule)
├── database/                подключение TypeORM, миграции, data-source для CLI
├── football/                таблицы и публичное API: соревнования, сезоны, команды, матчи, таблица
├── imports/                 ImportModule: запуски импорта, ошибки, разбор Football.TXT
├── auth/                    AuthModule: контроллер, сервис, DTO, JWT-стратегия, guard, refresh-cookie, лимиты
├── users/                   UsersModule: аккаунты, админ-операции, безопасный вывод пользователя
├── sessions/                SessionsModule: refresh-сессии, ротация, обнаружение повторного использования
├── one-time-tokens/         одноразовые токены из писем (хеш, срок, одноразовость)
├── email-verification/      EmailVerificationModule: выпуск, проверка, повторная отправка
├── password-recovery/       PasswordRecoveryModule: запрос сброса и новый пароль
├── mail/                    MailModule: отправка писем, шаблоны; ссылки — из FRONTEND_URL
├── authorization/           RolesModule: @Roles и RolesGuard
├── audit/                   AuditLogModule: журнал действий
├── common/                  ошибки, фильтр, валидация, CSRF guard, хеширование паролей, декораторы
└── cli/                     create-admin (первый администратор), import-openfootball (импорт из терминала)
```

## Решения по безопасности

| Требование | Как сделано |
| --- | --- |
| Хранение паролей | Argon2id (19 MiB, 2 итерации, 1 поток — по OWASP), не шифрование; при входе хеш обновляется, если параметры устарели |
| Access token | JWT HS256, 15 минут, проверяются подпись, срок, `iss`, `aud`, алгоритм; без секретов в payload |
| Refresh token | 256 бит случайности, в БД только SHA-256, ротация при каждом обновлении, повторное использование → отзыв всей цепочки |
| Где токены | access — в ответе JSON (держать в памяти), refresh — только `HttpOnly` cookie; в URL, логах и `localStorage` не хранятся |
| Выход | отзыв сессии в БД + удаление cookie с теми же атрибутами; `logout-all` отзывает все |
| Мгновенный эффект | каждый запрос проверяет, что сессия не отозвана и аккаунт активен; роль берётся из БД |
| Одноразовые токены | цель (`purpose`), срок, `used_at`, хеш; погашение в транзакции с блокировкой строки |
| Перебор и спам | `@nestjs/throttler`: строгие лимиты на вход, регистрацию, refresh, письма; не больше 1 письма в минуту на аккаунт |
| Не раскрывать аккаунты | одна ошибка на неверный email/пароль; одинаковый ответ на «забыли пароль» и «отправить письмо ещё раз»; проверка пароля «вхолостую» для несуществующего email |
| CSRF | заголовок `X-CSRF-Protection` + проверка Origin для cookie-маршрутов, только JSON, `SameSite=Lax` |
| CORS | только origin из `CORS_ORIGINS`, `credentials: true` |
| Роли | публичная регистрация всегда `user`, лишние поля (`role`) отклоняются; админ — только через `create-admin` |
| Ошибки | единый формат и коды 400/401/403/409/429/500; стек и секреты наружу не уходят |
| Секреты | в `.env` (в git не попадает); в production сервер не запустится со стандартным секретом или без `Secure` cookie |
| Журнал | вход/выход, ошибки входа (без пароля и email), сброс пароля, отзыв сессий, роль/статус; без токенов и ссылок |

## Что дальше

- Подключить frontend к настоящему API (см. docs/FRONTEND.md).
- Приглашения администратора и двухфакторный вход — следующие этапы (на frontend экраны уже есть).
