import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ImportError } from './entities/import-error.entity';
import { ImportJob } from './entities/import-job.entity';
import { ImportsController } from './imports.controller';
import { ImportsService } from './imports.service';
import { OpenfootballImporter } from './openfootball/openfootball.importer';

@Module({
  imports: [TypeOrmModule.forFeature([ImportJob, ImportError])],
  controllers: [ImportsController],
  providers: [ImportsService, OpenfootballImporter],
  exports: [ImportsService],
})
export class ImportsModule {}
