import { ImportJobStatus, type ImportJob } from '../entities/import-job.entity';
import type { ImportError } from '../entities/import-error.entity';

export class ImportJobDto {
  id: string;
  status: ImportJobStatus;
  datasets: string[];
  startedBy: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  processedCount: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  errorCount: number;
  errorMessage: string | null;
  createdAt: string;
}

export class ImportJobPageDto {
  items: ImportJobDto[];
  total: number;
  page: number;
  limit: number;
}

export class ImportErrorDto {
  id: string;
  dataset: string;
  lineNumber: number | null;
  rawRecord: string | null;
  message: string;
  createdAt: string;
}

export class ImportErrorPageDto {
  items: ImportErrorDto[];
  total: number;
  page: number;
  limit: number;
}

export class ImportDatasetDto {
  key: string;
  competitionCode: string;
  competitionName: string;
  country: string;
  season: string;
  sourceUrl: string;
}

export function toImportJobDto(job: ImportJob): ImportJobDto {
  return {
    id: job.id,
    status: job.status,
    datasets: job.datasets,
    startedBy: job.startedBy,
    startedAt: job.startedAt?.toISOString() ?? null,
    finishedAt: job.finishedAt?.toISOString() ?? null,
    processedCount: job.processedCount,
    createdCount: job.createdCount,
    updatedCount: job.updatedCount,
    skippedCount: job.skippedCount,
    errorCount: job.errorCount,
    errorMessage: job.errorMessage,
    createdAt: job.createdAt.toISOString(),
  };
}

export function toImportErrorDto(error: ImportError): ImportErrorDto {
  return {
    id: error.id,
    dataset: error.dataset,
    lineNumber: error.lineNumber,
    rawRecord: error.rawRecord,
    message: error.message,
    createdAt: error.createdAt.toISOString(),
  };
}
