import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { CSRF_HEADER } from './common/guards/csrf.guard';
import { appValidationPipe } from './common/http/validation.pipe';
import { appConfig, type AppConfigType } from './config/app.config';
import { loadConfig } from './config/env';
import { describeDatabaseError } from './database/database-errors';
import { ImportsService } from './imports/imports.service';

const API_PREFIX = 'api/v1';

async function bootstrap() {
  // Только JSON: HTML-форма с чужого сайта не сможет отправить запрос (защита от CSRF)
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false, abortOnError: false });
  const config = app.get<AppConfigType>(appConfig.KEY);

  if (config.trustProxy) app.set('trust proxy', 1);

  app.use(helmet());
  app.useBodyParser('json', { limit: '100kb' });
  app.use(cookieParser());
  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', CSRF_HEADER],
    maxAge: 600,
  });
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(appValidationPipe);
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  if (config.swaggerEnabled) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Prime Pitch API')
        .setDescription('Авторизация, футбольные данные и импорт. Ошибки: { statusCode, code, message, fieldErrors? }')
        .setVersion('1.0')
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.get(ImportsService).failInterruptedJobs();
  await app.listen(config.port);
  Logger.log(`API: http://localhost:${config.port}/${API_PREFIX}`, 'Bootstrap');
  if (config.swaggerEnabled) Logger.log(`Swagger: http://localhost:${config.port}/api/docs`, 'Bootstrap');
}

bootstrap().catch((error: unknown) => {
  let databaseUrl = '';
  try {
    databaseUrl = loadConfig(process.env).databaseUrl;
  } catch {
    databaseUrl = process.env.DATABASE_URL ?? '';
  }
  const friendly = describeDatabaseError(error, databaseUrl);
  Logger.error(friendly ?? (error instanceof Error ? error.message : String(error)), 'Bootstrap');
  process.exit(1);
});
