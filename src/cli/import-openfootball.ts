/**
 * Импорт из терминала (без запуска сервера):
 *   npm run import:openfootball
 *   npm run import:openfootball -- --datasets nl.1/2025-26
 */
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { ImportsService } from '../imports/imports.service';
import { DATASET_KEYS } from '../imports/openfootball/datasets';

function readDatasets(): string[] | undefined {
  const index = process.argv.indexOf('--datasets');
  if (index < 0) return undefined;
  const keys = (process.argv[index + 1] ?? '')
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean);
  const unknown = keys.filter((key) => !DATASET_KEYS.includes(key));
  if (keys.length === 0 || unknown.length > 0) {
    console.error(`Неизвестный набор: ${unknown.join(', ') || '(пусто)'}. Доступны: ${DATASET_KEYS.join(', ')}`);
    process.exit(1);
  }
  return keys;
}

async function main() {
  const datasets = readDatasets();
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const job = await app.get(ImportsService).runAndWait(datasets);
    console.log(`\nИмпорт ${job.id}: ${job.status}`);
    console.log(`  Наборы:      ${job.datasets.join(', ')}`);
    console.log(`  Обработано:  ${job.processedCount}`);
    console.log(`  Добавлено:   ${job.createdCount}`);
    console.log(`  Обновлено:   ${job.updatedCount}`);
    console.log(`  Без изменений: ${job.skippedCount}`);
    console.log(`  Ошибок:      ${job.errorCount}\n`);
    if (job.status === 'failed') process.exitCode = 1;
  } finally {
    await app.close();
  }
}

main().catch((error: Error) => {
  Logger.error(error.message, 'import-openfootball');
  process.exit(1);
});
