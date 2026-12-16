import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, type FindOptionsOrder, type Repository } from 'typeorm';
import { errors } from '../common/errors/app.exception';
import { pageOffset, toPage, type Page } from '../common/http/pagination.dto';
import type {
  CompetitionsQueryDto,
  MatchesQueryDto,
  SeasonsQueryDto,
  TeamStatsQueryDto,
} from './dto/football-query.dto';
import type {
  CompetitionDto,
  MatchDto,
  SeasonDto,
  SeasonRefDto,
  StandingRowDto,
  StandingsDto,
  SummaryDto,
  TeamDto,
  TeamStatsDto,
} from './dto/football.dto';
import { Competition } from './entities/competition.entity';
import { Match, MatchStatus } from './entities/match.entity';
import { Season } from './entities/season.entity';
import { Team } from './entities/team.entity';

/** Показатели, которых нет в openfootball/europe. Страница показывает по ним «Нет данных» */
export const UNAVAILABLE_STATS = ['possession', 'shots', 'shotsOnTarget', 'corners', 'yellowCards', 'redCards'];

const today = () => new Date().toISOString().slice(0, 10);

function isCurrent(season: Season, date = today()): boolean {
  return Boolean(season.startDate && season.endDate && season.startDate <= date && date <= season.endDate);
}

/** Текущий сезон: тот, в даты которого попадает сегодня, иначе самый поздний */
function pickCurrent(seasons: Season[]): Season | undefined {
  return seasons.find((season) => isCurrent(season)) ?? [...seasons].sort((a, b) => b.label.localeCompare(a.label))[0];
}

@Injectable()
export class FootballService {
  constructor(
    @InjectRepository(Competition) private readonly competitions: Repository<Competition>,
    @InjectRepository(Season) private readonly seasons: Repository<Season>,
    @InjectRepository(Team) private readonly teams: Repository<Team>,
    @InjectRepository(Match) private readonly matches: Repository<Match>,
  ) {}

  async listCompetitions(query: CompetitionsQueryDto): Promise<Page<CompetitionDto>> {
    const [items, total] = await this.competitions.findAndCount({
      order: { [query.sort]: query.order === 'desc' ? 'DESC' : 'ASC', id: 'ASC' } as FindOptionsOrder<Competition>,
      skip: pageOffset(query),
      take: query.limit,
    });
    return toPage(await this.toCompetitionDtos(items), total, query);
  }

  async getCompetition(id: string): Promise<CompetitionDto> {
    const competition = await this.competitions.findOne({ where: { id } });
    if (!competition) throw errors.notFound();
    const [dto] = await this.toCompetitionDtos([competition]);
    return dto;
  }

  async listSeasons(competitionId: string, query: SeasonsQueryDto): Promise<Page<SeasonDto>> {
    if (!(await this.competitions.exists({ where: { id: competitionId } }))) throw errors.notFound();
    const [items, total] = await this.seasons.findAndCount({
      where: { competitionId },
      order: { label: query.order === 'desc' ? 'DESC' : 'ASC' },
      skip: pageOffset(query),
      take: query.limit,
    });
    const all = await this.seasons.find({ where: { competitionId } });
    const currentId = pickCurrent(all)?.id;
    const counts = await this.countMatchesBy(
      'seasonId',
      items.map((season) => season.id),
    );
    return toPage(
      items.map((season) => ({
        id: season.id,
        competitionId: season.competitionId,
        label: season.label,
        startDate: season.startDate,
        endDate: season.endDate,
        isCurrent: season.id === currentId,
        matchesCount: counts.get(season.id) ?? 0,
      })),
      total,
      query,
    );
  }

  async listMatches(query: MatchesQueryDto): Promise<Page<MatchDto>> {
    const builder = this.matches
      .createQueryBuilder('match')
      .innerJoinAndSelect('match.competition', 'competition')
      .innerJoinAndSelect('match.season', 'season')
      .innerJoinAndSelect('match.homeTeam', 'homeTeam')
      .innerJoinAndSelect('match.awayTeam', 'awayTeam')
      .innerJoinAndSelect('match.source', 'source');

    if (query.competitionId?.length)
      builder.andWhere('match.competitionId IN (:...competitionIds)', { competitionIds: query.competitionId });
    if (query.seasonId) builder.andWhere('match.seasonId = :seasonId', { seasonId: query.seasonId });
    if (query.opponentId && !query.teamId) throw errors.validation({ opponentId: 'teamIdRequired' });
    if (query.teamId && query.opponentId) {
      builder.andWhere(
        new Brackets((where) => {
          where
            .where('(match.homeTeamId = :teamId AND match.awayTeamId = :opponentId)')
            .orWhere('(match.homeTeamId = :opponentId AND match.awayTeamId = :teamId)');
        }),
        { teamId: query.teamId, opponentId: query.opponentId },
      );
    } else if (query.teamId) {
      builder.andWhere('(match.homeTeamId = :teamId OR match.awayTeamId = :teamId)', { teamId: query.teamId });
    }
    if (query.excludeMatchId) builder.andWhere('match.id <> :excludeMatchId', { excludeMatchId: query.excludeMatchId });
    if (query.status?.length) builder.andWhere('match.status IN (:...statuses)', { statuses: query.status });
    if (query.dateFrom) builder.andWhere('match.kickoffAt >= :dateFrom', { dateFrom: new Date(query.dateFrom) });
    if (query.dateTo) builder.andWhere('match.kickoffAt < :dateTo', { dateTo: new Date(query.dateTo) });
    if (query.team?.trim()) {
      const pattern = `%${query.team.trim().replace(/[\\%_]/g, '\\$&')}%`;
      builder.andWhere(
        new Brackets((where) => {
          where.where('homeTeam.name ILIKE :pattern', { pattern }).orWhere('awayTeam.name ILIKE :pattern', { pattern });
        }),
      );
    }

    const direction = query.order === 'desc' ? 'DESC' : 'ASC';
    const [items, total] = await builder
      .orderBy('match.kickoffAt', direction)
      .addOrderBy('match.id', direction)
      .skip(pageOffset(query))
      .take(query.limit)
      .getManyAndCount();

    return toPage(
      items.map((match) => this.toMatchDto(match)),
      total,
      query,
    );
  }

  async getMatch(id: string): Promise<MatchDto> {
    const match = await this.matches.findOne({
      where: { id },
      relations: { competition: true, season: true, homeTeam: true, awayTeam: true, source: true },
    });
    if (!match) throw errors.notFound();
    return this.toMatchDto(match);
  }

  async getSeason(id: string): Promise<SeasonDto> {
    const season = await this.seasons.findOne({ where: { id } });
    if (!season) throw errors.notFound();
    const siblings = await this.seasons.find({ where: { competitionId: season.competitionId } });
    const counts = await this.countMatchesBy('seasonId', [season.id]);
    return {
      id: season.id,
      competitionId: season.competitionId,
      label: season.label,
      startDate: season.startDate,
      endDate: season.endDate,
      isCurrent: pickCurrent(siblings)?.id === season.id,
      matchesCount: counts.get(season.id) ?? 0,
    };
  }

  /** Таблица считается по завершённым матчам сезона: 3 очка за победу, 1 за ничью */
  async getStandings(seasonId: string): Promise<StandingsDto> {
    const season = await this.seasons.findOne({ where: { id: seasonId }, relations: { competition: true } });
    if (!season) throw errors.notFound();

    const finished = await this.matches.find({
      where: { seasonId, status: MatchStatus.Finished },
      relations: { homeTeam: true, awayTeam: true },
      order: { kickoffAt: 'ASC' },
    });

    const rows = new Map<string, StandingRowDto>();
    const row = (team: Team) => {
      let current = rows.get(team.id);
      if (!current) {
        current = {
          position: 0,
          team: { id: team.id, name: team.name },
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          goalDifference: 0,
          points: 0,
          form: [],
        };
        rows.set(team.id, current);
      }
      return current;
    };

    for (const match of finished) {
      if (match.homeScore === null || match.awayScore === null) continue;
      const sides: [StandingRowDto, number, number][] = [
        [row(match.homeTeam), match.homeScore, match.awayScore],
        [row(match.awayTeam), match.awayScore, match.homeScore],
      ];
      for (const [entry, scored, conceded] of sides) {
        entry.played += 1;
        entry.goalsFor += scored;
        entry.goalsAgainst += conceded;
        const result = scored > conceded ? 'W' : scored === conceded ? 'D' : 'L';
        if (result === 'W') entry.won += 1;
        else if (result === 'D') entry.drawn += 1;
        else entry.lost += 1;
        entry.form = [...entry.form, result].slice(-5);
      }
    }

    const sorted = [...rows.values()]
      .map((entry) => ({
        ...entry,
        goalDifference: entry.goalsFor - entry.goalsAgainst,
        points: entry.won * 3 + entry.drawn,
      }))
      .sort(
        (a, b) =>
          b.points - a.points ||
          b.goalDifference - a.goalDifference ||
          b.goalsFor - a.goalsFor ||
          a.team.name.localeCompare(b.team.name),
      )
      .map((entry, index) => ({ ...entry, position: index + 1 }));

    return {
      season: { id: season.id, label: season.label },
      competition: { id: season.competition.id, code: season.competition.code, name: season.competition.name },
      rows: sorted,
    };
  }

  async getTeam(id: string): Promise<TeamDto> {
    const team = await this.teams.findOne({ where: { id } });
    if (!team) throw errors.notFound();
    return { id: team.id, name: team.name, country: team.country };
  }

  /** Статистика команды по последним сыгранным матчам: только то, что есть в базе */
  async getTeamStats(teamId: string, query: TeamStatsQueryDto): Promise<TeamStatsDto> {
    const team = await this.teams.findOne({ where: { id: teamId } });
    if (!team) throw errors.notFound();

    const builder = this.matches
      .createQueryBuilder('match')
      .where('match.status = :status', { status: MatchStatus.Finished })
      .andWhere('(match.homeTeamId = :teamId OR match.awayTeamId = :teamId)', { teamId })
      .andWhere('match.homeScore IS NOT NULL AND match.awayScore IS NOT NULL');
    if (query.before) builder.andWhere('match.kickoffAt < :before', { before: new Date(query.before) });
    if (query.seasonId) builder.andWhere('match.seasonId = :seasonId', { seasonId: query.seasonId });

    const matches = await builder.orderBy('match.kickoffAt', 'DESC').take(query.limit).getMany();

    const stats: TeamStatsDto = {
      team: { id: team.id, name: team.name },
      period: {
        matches: matches.length,
        requested: query.limit,
        from: matches.length ? matches[matches.length - 1].kickoffAt.toISOString() : null,
        to: matches.length ? matches[0].kickoffAt.toISOString() : null,
        before: query.before ?? null,
        seasonId: query.seasonId ?? null,
      },
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      points: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      cleanSheets: 0,
      failedToScore: 0,
      halves: null,
      unavailable: UNAVAILABLE_STATS,
    };

    const halves = { matchesWithData: 0, firstHalfFor: 0, firstHalfAgainst: 0, secondHalfFor: 0, secondHalfAgainst: 0 };

    for (const match of matches) {
      const home = match.homeTeamId === teamId;
      const scored = (home ? match.homeScore : match.awayScore) as number;
      const conceded = (home ? match.awayScore : match.homeScore) as number;
      stats.played += 1;
      stats.goalsFor += scored;
      stats.goalsAgainst += conceded;
      if (scored > conceded) stats.won += 1;
      else if (scored === conceded) stats.drawn += 1;
      else stats.lost += 1;
      if (conceded === 0) stats.cleanSheets += 1;
      if (scored === 0) stats.failedToScore += 1;

      if (match.homeScoreHalfTime !== null && match.awayScoreHalfTime !== null) {
        const firstFor = home ? match.homeScoreHalfTime : match.awayScoreHalfTime;
        const firstAgainst = home ? match.awayScoreHalfTime : match.homeScoreHalfTime;
        halves.matchesWithData += 1;
        halves.firstHalfFor += firstFor;
        halves.firstHalfAgainst += firstAgainst;
        halves.secondHalfFor += scored - firstFor;
        halves.secondHalfAgainst += conceded - firstAgainst;
      }
    }

    stats.points = stats.won * 3 + stats.drawn;
    stats.halves = halves.matchesWithData > 0 ? halves : null;
    return stats;
  }

  async summary(): Promise<SummaryDto> {
    const [competitions, seasons, teams, matches, finishedMatches, scheduledMatches] = await Promise.all([
      this.competitions.count(),
      this.seasons.count(),
      this.teams.count(),
      this.matches.count(),
      this.matches.count({ where: { status: MatchStatus.Finished } }),
      this.matches.count({ where: { status: MatchStatus.Scheduled } }),
    ]);
    return { competitions, seasons, teams, matches, finishedMatches, scheduledMatches };
  }

  private async toCompetitionDtos(items: Competition[]): Promise<CompetitionDto[]> {
    if (items.length === 0) return [];
    const ids = items.map((item) => item.id);
    const seasons = await this.seasons.find({ where: { competitionId: In(ids) } });
    const matchCounts = await this.countMatchesBy('competitionId', ids);

    return items.map((competition) => {
      const own = seasons.filter((season) => season.competitionId === competition.id);
      const current = pickCurrent(own);
      const currentSeason: SeasonRefDto | null = current ? { id: current.id, label: current.label } : null;
      return {
        id: competition.id,
        code: competition.code,
        name: competition.name,
        country: competition.country,
        type: competition.type,
        seasonsCount: own.length,
        matchesCount: matchCounts.get(competition.id) ?? 0,
        currentSeason,
      };
    });
  }

  private async countMatchesBy(column: 'competitionId' | 'seasonId', ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows: { id: string; count: string }[] = await this.matches
      .createQueryBuilder('match')
      .select(`match.${column}`, 'id')
      .addSelect('COUNT(*)', 'count')
      .where(`match.${column} IN (:...ids)`, { ids })
      .groupBy(`match.${column}`)
      .getRawMany();
    return new Map(rows.map((row) => [row.id, Number(row.count)]));
  }

  private toMatchDto(match: Match): MatchDto {
    return {
      id: match.id,
      competition: { id: match.competition.id, code: match.competition.code, name: match.competition.name },
      season: { id: match.season.id, label: match.season.label },
      round: match.round,
      roundNumber: match.roundNumber,
      kickoffAt: match.kickoffAt.toISOString(),
      kickoffTimeKnown: match.kickoffTimeKnown,
      status: match.status,
      homeTeam: { id: match.homeTeam.id, name: match.homeTeam.name },
      awayTeam: { id: match.awayTeam.id, name: match.awayTeam.name },
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      homeScoreHalfTime: match.homeScoreHalfTime,
      awayScoreHalfTime: match.awayScoreHalfTime,
      source: { code: match.source.code, externalId: match.externalId },
    };
  }
}
