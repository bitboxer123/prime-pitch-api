import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Competition } from './entities/competition.entity';
import { FootballDataSource } from './entities/data-source.entity';
import { Match } from './entities/match.entity';
import { Season } from './entities/season.entity';
import { Team } from './entities/team.entity';
import { FootballController } from './football.controller';
import { FootballService } from './football.service';

@Module({
  imports: [TypeOrmModule.forFeature([FootballDataSource, Competition, Season, Team, Match])],
  controllers: [FootballController],
  providers: [FootballService],
})
export class FootballModule {}
