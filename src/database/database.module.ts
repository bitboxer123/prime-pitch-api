import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { appConfig, type AppConfigType } from '../config/app.config';
import { entities } from './entities';
import { migrations } from './migrations';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [appConfig.KEY],
      useFactory: (config: AppConfigType) => ({
        type: 'postgres' as const,
        url: config.databaseUrl,
        entities,
        migrations,
        migrationsRun: true,
        synchronize: false,
        retryAttempts: 3,
        retryDelay: 2000,
        logging: config.isProduction ? ['error'] : ['error', 'warn'],
      }),
    }),
  ],
})
export class DatabaseModule {}
