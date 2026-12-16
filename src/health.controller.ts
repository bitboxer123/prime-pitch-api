import { Controller, Get } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { SkipThrottle } from '@nestjs/throttler';
import type { DataSource } from 'typeorm';
import { Public } from './common/decorators/public.decorator';
import { errors } from './common/errors/app.exception';

@Controller('health')
export class HealthController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @Public()
  @SkipThrottle()
  @Get()
  async check() {
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      throw errors.databaseUnavailable();
    }
    return { status: 'ok', database: 'up' };
  }
}
