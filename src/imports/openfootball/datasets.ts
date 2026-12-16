import { CompetitionType } from '../../football/entities/competition.entity';

export type OpenfootballCompetition = {
  code: string;
  name: string;
  country: string;
  type: CompetitionType;
  timeZone: string;
};

export type OpenfootballDataset = {
  key: string;
  competition: OpenfootballCompetition;
  season: string;
  startYear: number;
  path: string;
};

export const OPENFOOTBALL_SOURCE = {
  code: 'openfootball-europe',
  name: 'openfootball/europe',
  url: 'https://github.com/openfootball/europe',
  license: 'CC0-1.0',
};

const eredivisie: OpenfootballCompetition = {
  code: 'nl.1',
  name: 'Eredivisie',
  country: 'Netherlands',
  type: CompetitionType.League,
  timeZone: 'Europe/Amsterdam',
};

/** Первый импорт: одно соревнование, два сезона. Новый набор добавляется сюда одной записью */
export const OPENFOOTBALL_DATASETS: OpenfootballDataset[] = [
  {
    key: 'nl.1/2025-26',
    competition: eredivisie,
    season: '2025/26',
    startYear: 2025,
    path: 'netherlands/2025-26_nl1.txt',
  },
  {
    key: 'nl.1/2026-27',
    competition: eredivisie,
    season: '2026/27',
    startYear: 2026,
    path: 'netherlands/2026-27_nl1.txt',
  },
];

export const DATASET_KEYS = OPENFOOTBALL_DATASETS.map((dataset) => dataset.key);
