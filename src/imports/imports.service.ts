import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, type Repository } from 'typeorm';
import { AuditAction } from '../audit/audit-log.entity';
import { AuditService } from '../audit/audit.service';
import { errors } from '../common/errors/app.exception';
import type { RequestMeta } from '../common/http/request-meta';
import { pageOffset, toPage, type Page } from '../common/http/pagination.dto';
import { appConfig, type AppConfigType } from '../config/app.config';
import {
  toImportErrorDto,
  toImportJobDto,
  type ImportDatasetDto,
  type ImportErrorDto,
  type ImportJobDto,
} from './dto/import-job.dto';
import type { ImportErrorsQueryDto, ImportJobsQueryDto } from './dto/import-query.dto';
import { ImportError } from './entities/import-error.entity';
import { ImportJob, ImportJobStatus } from './entities/import-job.entity';
import { DATASET_KEYS, OPENFOOTBALL_DATASETS } from './openfootball/datasets';
import { OpenfootballImporter } from './openfootball/openfootball.importer';

const ACTIVE = [ImportJobStatus.Pending, ImportJobStatus.Running];

@Injectable()
export class ImportsService {
  private readonly logger = new Logger(ImportsService.name);
  private busy = false;

  constructor(
    @InjectRepository(ImportJob) private readonly jobs: Repository<ImportJob>,
    @InjectRepository(ImportError) private readonly errorsRepository: Repository<ImportError>,
    private readonly importer: OpenfootballImporter,
    private readonly audit: AuditService,
    @Inject(appConfig.KEY) private readonly config: AppConfigType,
  ) {}

  /** Вызывается при старте сервера: запуски, прерванные его остановкой, помечаются как failed */
  async failInterruptedJobs() {
    await this.jobs.update(
      { status: In(ACTIVE) },
      { status: ImportJobStatus.Failed, finishedAt: new Date(), errorMessage: 'Interrupted: server was restarted' },
    );
  }

  datasets(): ImportDatasetDto[] {
    return OPENFOOTBALL_DATASETS.map((dataset) => ({
      key: dataset.key,
      competitionCode: dataset.competition.code,
      competitionName: dataset.competition.name,
      country: dataset.competition.country,
      season: dataset.season,
      sourceUrl: `${this.config.openfootball.baseUrl}/${dataset.path}`,
    }));
  }

  /** Создаёт запуск и выполняет его в фоне. Одновременно может идти только один импорт */
  async start(datasets: string[] | undefined, userId: string | null, meta?: RequestMeta): Promise<ImportJobDto> {
    const job = await this.createJob(datasets, userId, meta);
    setImmediate(() => {
      void this.execute(job.id).finally(() => {
        this.busy = false;
      });
    });
    return toImportJobDto(job);
  }

  /** Для команды в терминале: ждёт окончания импорта */
  async runAndWait(datasets: string[] | undefined): Promise<ImportJobDto> {
    const job = await this.createJob(datasets, null);
    try {
      await this.execute(job.id);
    } finally {
      this.busy = false;
    }
    return this.getJob(job.id);
  }

  private async createJob(
    datasets: string[] | undefined,
    userId: string | null,
    meta?: RequestMeta,
  ): Promise<ImportJob> {
    if (this.busy) throw errors.importRunning();
    this.busy = true;
    try {
      if (await this.jobs.exists({ where: { status: In(ACTIVE) } })) throw errors.importRunning();
      const job = await this.jobs.save(
        this.jobs.create({ status: ImportJobStatus.Pending, datasets: datasets ?? DATASET_KEYS, startedBy: userId }),
      );
      await this.audit.log({
        action: AuditAction.ImportStarted,
        userId,
        actorId: userId,
        meta,
        metadata: { jobId: job.id, datasets: job.datasets },
      });
      return job;
    } catch (error) {
      this.busy = false;
      throw error;
    }
  }

  private async execute(jobId: string): Promise<void> {
    const job = await this.jobs.findOneOrFail({ where: { id: jobId } });
    try {
      await this.importer.run(job);
    } catch (error) {
      this.logger.error(`Import ${jobId} failed: ${(error as Error).message}`);
      await this.jobs.update(jobId, {
        status: ImportJobStatus.Failed,
        finishedAt: new Date(),
        errorMessage: (error as Error).message.slice(0, 1000),
      });
    }
  }

  async listJobs(query: ImportJobsQueryDto): Promise<Page<ImportJobDto>> {
    const [items, total] = await this.jobs.findAndCount({
      order: { createdAt: query.order === 'asc' ? 'ASC' : 'DESC' },
      skip: pageOffset(query),
      take: query.limit,
    });
    return toPage(items.map(toImportJobDto), total, query);
  }

  async getJob(id: string): Promise<ImportJobDto> {
    const job = await this.jobs.findOne({ where: { id } });
    if (!job) throw errors.notFound();
    return toImportJobDto(job);
  }

  async listErrors(jobId: string, query: ImportErrorsQueryDto): Promise<Page<ImportErrorDto>> {
    if (!(await this.jobs.exists({ where: { id: jobId } }))) throw errors.notFound();
    const [items, total] = await this.errorsRepository.findAndCount({
      where: { jobId },
      order: { createdAt: query.order === 'desc' ? 'DESC' : 'ASC', lineNumber: 'ASC' },
      skip: pageOffset(query),
      take: query.limit,
    });
    return toPage(items.map(toImportErrorDto), total, query);
  }
}
