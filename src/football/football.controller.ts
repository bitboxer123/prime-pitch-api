import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { CompetitionsQueryDto, MatchesQueryDto, SeasonsQueryDto, TeamStatsQueryDto } from './dto/football-query.dto';
import {
  CompetitionDto,
  CompetitionPageDto,
  MatchDto,
  MatchPageDto,
  SeasonDto,
  SeasonPageDto,
  StandingsDto,
  SummaryDto,
  TeamDto,
  TeamStatsDto,
} from './dto/football.dto';
import { FootballService } from './football.service';

/** Футбольные данные из открытого источника: чтение доступно без входа */
@Public()
@ApiTags('football (public)')
@Controller()
export class FootballController {
  constructor(private readonly football: FootballService) {}

  @Get('competitions')
  competitions(@Query() query: CompetitionsQueryDto): Promise<CompetitionPageDto> {
    return this.football.listCompetitions(query);
  }

  @Get('competitions/:id')
  competition(@Param('id', new ParseUUIDPipe()) id: string): Promise<CompetitionDto> {
    return this.football.getCompetition(id);
  }

  @Get('competitions/:id/seasons')
  seasons(@Param('id', new ParseUUIDPipe()) id: string, @Query() query: SeasonsQueryDto): Promise<SeasonPageDto> {
    return this.football.listSeasons(id, query);
  }

  @Get('seasons/:id')
  season(@Param('id', new ParseUUIDPipe()) id: string): Promise<SeasonDto> {
    return this.football.getSeason(id);
  }

  @Get('seasons/:id/standings')
  standings(@Param('id', new ParseUUIDPipe()) id: string): Promise<StandingsDto> {
    return this.football.getStandings(id);
  }

  @Get('matches')
  matches(@Query() query: MatchesQueryDto): Promise<MatchPageDto> {
    return this.football.listMatches(query);
  }

  @Get('matches/:id')
  match(@Param('id', new ParseUUIDPipe()) id: string): Promise<MatchDto> {
    return this.football.getMatch(id);
  }

  @Get('teams/:id')
  team(@Param('id', new ParseUUIDPipe()) id: string): Promise<TeamDto> {
    return this.football.getTeam(id);
  }

  @Get('teams/:id/stats')
  teamStats(@Param('id', new ParseUUIDPipe()) id: string, @Query() query: TeamStatsQueryDto): Promise<TeamStatsDto> {
    return this.football.getTeamStats(id, query);
  }

  @Get('stats/summary')
  summary(): Promise<SummaryDto> {
    return this.football.summary();
  }
}
