/**
 * Создание первого администратора (не через публичный API):
 *   npm run create-admin -- --email admin@example.com --name "Имя"
 * Пароль генерируется случайно и показывается один раз.
 */
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { randomBytes } from 'node:crypto';
import { AppModule } from '../app.module';
import { AuditAction } from '../audit/audit-log.entity';
import { AuditService } from '../audit/audit.service';
import { PasswordService } from '../common/security/password.service';
import { UserRole, UserStatus } from '../users/user.enums';
import { normalizeEmail } from '../users/user.mapper';
import { UsersService } from '../users/users.service';

function readArg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function generatePassword(): string {
  const body = randomBytes(16).toString('base64url').replace(/[-_]/g, 'x').slice(0, 16);
  return `${body}A7`;
}

async function main() {
  const email = readArg('email');
  const name = readArg('name') ?? 'Администратор';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    console.error('Укажите email: npm run create-admin -- --email admin@example.com --name "Имя"');
    process.exit(1);
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const users = app.get(UsersService);
    const passwords = app.get(PasswordService);
    const audit = app.get(AuditService);

    if (await users.findByEmail(email)) {
      console.error(`Пользователь ${normalizeEmail(email)} уже существует.`);
      process.exitCode = 1;
      return;
    }

    const password = generatePassword();
    const user = await users.create({
      email,
      passwordHash: await passwords.hash(password),
      displayName: name,
      role: UserRole.Admin,
      status: UserStatus.Active,
      emailVerifiedAt: new Date(),
    });
    await audit.log({ action: AuditAction.AdminCreated, userId: user.id, metadata: { via: 'cli' } });

    console.log('\nАдминистратор создан.');
    console.log(`  Email:  ${user.email}`);
    console.log(`  Пароль: ${password}`);
    console.log('\nПароль показан один раз и нигде не сохранён. Запишите его или смените через «Забыли пароль?».\n');
  } finally {
    await app.close();
  }
}

main().catch((error: Error) => {
  Logger.error(error.message, 'create-admin');
  process.exit(1);
});
