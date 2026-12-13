import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { CSRF_HEADER } from './common/guards/csrf.guard';
import { appValidationPipe } from './common/http/validation.pipe';
import { appConfig, type AppConfigType } from './config/app.config';

const API_PREFIX = 'api/v1';

async function bootstrap() {
  // Только JSON: HTML-форма с чужого сайта не сможет отправить запрос (защита от CSRF)
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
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

  await app.listen(config.port);
  Logger.log(`API: http://localhost:${config.port}/${API_PREFIX}`, 'Bootstrap');
}

void bootstrap();
