import { CompetitionType } from '../entities/competition.entity';
import { MatchStatus } from '../entities/match.entity';

export class SeasonRefDto {
  id: string;
  label: string;
}

export class CompetitionDto {
  id: string;
  code: string;
  name: string;
  country: string;
  type: CompetitionType;
  seasonsCount: number;
  matchesCount: number;
  currentSeason: SeasonRefDto | null;
}

export class CompetitionPageDto {
  items: CompetitionDto[];
  total: number;
  page: number;
  limit: number;
}

export class SeasonDto {
  id: string;
  competitionId: string;
  label: string;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  matchesCount: number;
}

export class SeasonPageDto {
  items: SeasonDto[];
  total: number;
  page: number;
  limit: number;
}

export class TeamRefDto {
  id: string;
  name: string;
}

export class CompetitionRefDto {
  id: string;
  code: string;
  name: string;
}

export class MatchSourceDto {
  code: string;
  externalId: string;
}

export class MatchDto {
  id: string;
  competition: CompetitionRefDto;
  season: SeasonRefDto;
  round: string | null;
  roundNumber: number | null;
  kickoffAt: string;
  kickoffTimeKnown: boolean;
  status: MatchStatus;
  homeTeam: TeamRefDto;
  awayTeam: TeamRefDto;
  homeScore: number | null;
  awayScore: number | null;
  homeScoreHalfTime: number | null;
  awayScoreHalfTime: number | null;
  source: MatchSourceDto;
}

export class MatchPageDto {
  items: MatchDto[];
  total: number;
  page: number;
  limit: number;
}

export class StandingRowDto {
  position: number;
  team: TeamRefDto;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  /** Последние до 5 результатов, от старых к новым: W, D или L */
  form: string[];
}

export class StandingsDto {
  season: SeasonRefDto;
  competition: CompetitionRefDto;
  /** Таблица рассчитана по сыгранным матчам из базы: 3 очка за победу, 1 за ничью */
  rows: StandingRowDto[];
}

export class TeamDto {
  id: string;
  name: string;
  country: string;
}

export class StatsPeriodDto {
  /** Сколько сыгранных матчей вошло в расчёт */
  matches: number;
  /** Сколько матчей запрошено */
  requested: number;
  from: string | null;
  to: string | null;
  before: string | null;
  seasonId: string | null;
}

export class HalvesStatsDto {
  /** Матчей, где в источнике есть счёт первого тайма */
  matchesWithData: number;
  firstHalfFor: number;
  firstHalfAgainst: number;
  secondHalfFor: number;
  secondHalfAgainst: number;
}

export class TeamStatsDto {
  team: TeamRefDto;
  period: StatsPeriodDto;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  cleanSheets: number;
  failedToScore: number;
  halves: HalvesStatsDto | null;
  /** Показатели, которых нет в источнике данных: на странице — «Нет данных» */
  unavailable: string[];
}

export class SummaryDto {
  competitions: number;
  seasons: number;
  teams: number;
  matches: number;
  finishedMatches: number;
  scheduledMatches: number;
}
