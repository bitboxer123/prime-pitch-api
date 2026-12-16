import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { In, type DataSource, type EntityManager } from 'typeorm';
import { appConfig, type AppConfigType } from '../../config/app.config';
import { Competition } from '../../football/entities/competition.entity';
import { FootballDataSource } from '../../football/entities/data-source.entity';
import { Match, MatchStatus } from '../../football/entities/match.entity';
import { Season } from '../../football/entities/season.entity';
import { Team } from '../../football/entities/team.entity';
import { ImportError } from '../entities/import-error.entity';
import { ImportJob, ImportJobStatus } from '../entities/import-job.entity';
import { OPENFOOTBALL_DATASETS, OPENFOOTBALL_SOURCE, type OpenfootballDataset } from './datasets';
import { parseFootballTxt, type ParsedMatch } from './football-txt.parser';
import { zonedTimeToUtc } from './timezone';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_ERRORS_PER_JOB = 1000;
const UNKNOWN_TIME = { hour: 12, minute: 0 };

type Counters = { processed: number; created: number; updated: number; skipped: number; errors: number };

type ErrorEntry = { dataset: string; lineNumber?: number | null; raw?: string | null; message: string };

@Injectable()
export class OpenfootballImporter {
  private readonly logger = new Logger(OpenfootballImporter.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(appConfig.KEY) private readonly config: AppConfigType,
  ) {}

  async ensureSource(): Promise<FootballDataSource> {
    const repository = this.dataSource.getRepository(FootballDataSource);
    const existing = await repository.findOne({ where: { code: OPENFOOTBALL_SOURCE.code } });
    if (existing) return existing;
    return repository.save(repository.create(OPENFOOTBALL_SOURCE));
  }

  async run(job: ImportJob): Promise<void> {
    const jobs = this.dataSource.getRepository(ImportJob);
    const source = await this.ensureSource();
    const counters: Counters = { processed: 0, created: 0, updated: 0, skipped: 0, errors: 0 };
    let storedErrors = 0;
    let failedDatasets = 0;

    await jobs.update(job.id, { status: ImportJobStatus.Running, startedAt: new Date(), sourceId: source.id });

    const saveErrors = async (entries: ErrorEntry[]) => {
      counters.errors += entries.length;
      const room = MAX_ERRORS_PER_JOB - storedErrors;
      if (room <= 0 || entries.length === 0) return;
      const rows = entries.slice(0, room).map((entry) => ({
        jobId: job.id,
        dataset: entry.dataset,
        lineNumber: entry.lineNumber ?? null,
        rawRecord: entry.raw ? entry.raw.slice(0, 500) : null,
        message: entry.message.slice(0, 500),
      }));
      storedErrors += rows.length;
      await this.dataSource.getRepository(ImportError).insert(rows);
    };

    const datasets = OPENFOOTBALL_DATASETS.filter((dataset) => job.datasets.includes(dataset.key));

    for (const dataset of datasets) {
      let text: string;
      try {
        text = await this.download(dataset);
      } catch (error) {
        failedDatasets += 1;
        await saveErrors([{ dataset: dataset.key, message: `Download failed: ${(error as Error).message}` }]);
        continue;
      }

      const parsed = parseFootballTxt(text, dataset.startYear);
      const issues: ErrorEntry[] = parsed.issues.map((issue) => ({
        dataset: dataset.key,
        lineNumber: issue.lineNumber,
        raw: issue.raw,
        message: issue.message,
      }));

      const valid = parsed.matches.filter((match) => {
        const problem = this.validate(match, dataset);
        if (problem)
          issues.push({ dataset: dataset.key, lineNumber: match.lineNumber, raw: match.raw, message: problem });
        return !problem;
      });
      counters.processed += issues.length;

      const local: Counters = { processed: 0, created: 0, updated: 0, skipped: 0, errors: 0 };
      try {
        await this.dataSource.transaction((manager) =>
          this.saveDataset(manager, source, dataset, parsed.startDate, parsed.endDate, valid, local),
        );
        counters.processed += local.processed;
        counters.created += local.created;
        counters.updated += local.updated;
        counters.skipped += local.skipped;
      } catch (error) {
        failedDatasets += 1;
        this.logger.error(`Dataset ${dataset.key} failed: ${(error as Error).message}`);
        issues.push({ dataset: dataset.key, message: `Saving failed: ${(error as Error).message}` });
      }

      await saveErrors(issues);
      await jobs.update(job.id, this.counterColumns(counters));
    }

    const allFailed = datasets.length > 0 && failedDatasets === datasets.length;
    const status = allFailed
      ? ImportJobStatus.Failed
      : counters.errors > 0
        ? ImportJobStatus.CompletedWithErrors
        : ImportJobStatus.Completed;

    await jobs.update(job.id, {
      ...this.counterColumns(counters),
      status,
      finishedAt: new Date(),
      errorMessage: allFailed ? 'No dataset could be imported' : null,
    });
  }

  private counterColumns(counters: Counters) {
    return {
      processedCount: counters.processed,
      createdCount: counters.created,
      updatedCount: counters.updated,
      skippedCount: counters.skipped,
      errorCount: counters.errors,
    };
  }

  private async download(dataset: OpenfootballDataset): Promise<string> {
    const url = `${this.config.openfootball.baseUrl}/${dataset.path}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(this.config.openfootball.timeoutMs) });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${dataset.path}`);
    const text = await response.text();
    if (Buffer.byteLength(text) > MAX_FILE_BYTES) throw new Error(`File ${dataset.path} is too large`);
    return text;
  }

  private validate(match: ParsedMatch, dataset: OpenfootballDataset): string | null {
    const { year } = match.date;
    if (year < dataset.startYear || year > dataset.startYear + 1)
      return `Date ${year} is outside season ${dataset.season}`;
    if (match.homeTeam.length > 120 || match.awayTeam.length > 120) return 'Team name is too long';
    const scores = [match.fullTime?.home, match.fullTime?.away, match.halfTime?.home, match.halfTime?.away];
    if (scores.some((score) => score !== undefined && (score < 0 || score > 99))) return 'Score is out of range';
    if (match.fullTime && match.halfTime) {
      if (match.halfTime.home > match.fullTime.home || match.halfTime.away > match.fullTime.away) {
        return 'Half-time score is greater than full-time score';
      }
    }
    return null;
  }

  private async saveDataset(
    manager: EntityManager,
    source: FootballDataSource,
    dataset: OpenfootballDataset,
    startDate: string | null,
    endDate: string | null,
    parsedMatches: ParsedMatch[],
    counters: Counters,
  ): Promise<void> {
    const competition = await this.upsertCompetition(manager, source, dataset);
    const season = await this.upsertSeason(manager, competition, dataset.season, startDate, endDate);
    const teamIds = await this.upsertTeams(
      manager,
      dataset.competition.country,
      parsedMatches.flatMap((match) => [match.homeTeam, match.awayTeam]),
    );

    const repository = manager.getRepository(Match);
    const existing = await repository.find({ where: { sourceId: source.id, seasonId: season.id } });
    const byExternalId = new Map<string, Match>(existing.map((match: Match) => [match.externalId, match]));
    const occurrences = new Map<string, number>();

    for (const parsed of parsedMatches) {
      counters.processed += 1;
      const pairKey = `${dataset.competition.code}/${dataset.season}/${parsed.homeTeam}/${parsed.awayTeam}`;
      const occurrence = (occurrences.get(pairKey) ?? 0) + 1;
      occurrences.set(pairKey, occurrence);
      const externalId = occurrence > 1 ? `${pairKey}#${occurrence}` : pairKey;

      const values = {
        competitionId: competition.id,
        seasonId: season.id,
        homeTeamId: teamIds.get(parsed.homeTeam) as string,
        awayTeamId: teamIds.get(parsed.awayTeam) as string,
        kickoffAt: zonedTimeToUtc(parsed.date, parsed.time ?? UNKNOWN_TIME, dataset.competition.timeZone),
        kickoffTimeKnown: parsed.time !== null,
        round: parsed.round,
        roundNumber: parsed.roundNumber,
        status: parsed.status as MatchStatus,
        homeScore: parsed.fullTime?.home ?? null,
        awayScore: parsed.fullTime?.away ?? null,
        homeScoreHalfTime: parsed.halfTime?.home ?? null,
        awayScoreHalfTime: parsed.halfTime?.away ?? null,
      };

      const current = byExternalId.get(externalId);
      if (!current) {
        await repository.insert({ ...values, sourceId: source.id, externalId });
        counters.created += 1;
      } else if (this.hasChanges(current, values)) {
        await repository.update(current.id, values);
        counters.updated += 1;
      } else {
        counters.skipped += 1;
      }
    }
  }

  private hasChanges(current: Match, next: Partial<Match>): boolean {
    return (Object.keys(next) as (keyof Match)[]).some((key) => {
      const a = current[key];
      const b = next[key];
      if (a instanceof Date && b instanceof Date) return a.getTime() !== b.getTime();
      return a !== b;
    });
  }

  private async upsertCompetition(
    manager: EntityManager,
    source: FootballDataSource,
    dataset: OpenfootballDataset,
  ): Promise<Competition> {
    const repository = manager.getRepository(Competition);
    const { code, name, country, type } = dataset.competition;
    const existing = await repository.findOne({ where: { code } });
    if (!existing) return repository.save(repository.create({ code, name, country, type, sourceId: source.id }));
    if (existing.name !== name || existing.country !== country || existing.type !== type) {
      await repository.update(existing.id, { name, country, type });
    }
    return existing;
  }

  private async upsertSeason(
    manager: EntityManager,
    competition: Competition,
    label: string,
    startDate: string | null,
    endDate: string | null,
  ): Promise<Season> {
    const repository = manager.getRepository(Season);
    const existing = await repository.findOne({ where: { competitionId: competition.id, label } });
    if (!existing)
      return repository.save(repository.create({ competitionId: competition.id, label, startDate, endDate }));
    if ((startDate && existing.startDate !== startDate) || (endDate && existing.endDate !== endDate)) {
      await repository.update(existing.id, {
        startDate: startDate ?? existing.startDate,
        endDate: endDate ?? existing.endDate,
      });
    }
    return existing;
  }

  private async upsertTeams(manager: EntityManager, country: string, names: string[]): Promise<Map<string, string>> {
    const repository = manager.getRepository(Team);
    const unique = [...new Set(names)];
    const ids = new Map<string, string>();
    if (unique.length === 0) return ids;

    const existing = await repository.find({ where: { country, name: In(unique) } });
    existing.forEach((team) => ids.set(team.name, team.id));

    const missing = unique.filter((name) => !ids.has(name));
    if (missing.length > 0) {
      const created = await repository.save(missing.map((name) => repository.create({ name, country })));
      created.forEach((team) => ids.set(team.name, team.id));
    }
    return ids;
  }
}
