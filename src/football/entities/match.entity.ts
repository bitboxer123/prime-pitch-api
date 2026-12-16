import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Competition } from './competition.entity';
import { FootballDataSource } from './data-source.entity';
import { Season } from './season.entity';
import { Team } from './team.entity';

export enum MatchStatus {
  Scheduled = 'scheduled',
  Finished = 'finished',
  Postponed = 'postponed',
  Cancelled = 'cancelled',
}

@Entity({ name: 'matches' })
@Index(['sourceId', 'externalId'], { unique: true })
export class Match {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'competition_id', type: 'uuid' })
  competitionId: string;

  @ManyToOne(() => Competition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'competition_id' })
  competition: Competition;

  @Index()
  @Column({ name: 'season_id', type: 'uuid' })
  seasonId: string;

  @ManyToOne(() => Season, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'season_id' })
  season: Season;

  @Column({ name: 'home_team_id', type: 'uuid' })
  homeTeamId: string;

  @ManyToOne(() => Team, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'home_team_id' })
  homeTeam: Team;

  @Column({ name: 'away_team_id', type: 'uuid' })
  awayTeamId: string;

  @ManyToOne(() => Team, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'away_team_id' })
  awayTeam: Team;

  @Index()
  @Column({ name: 'kickoff_at', type: 'timestamptz' })
  kickoffAt: Date;

  /** В источнике бывают матчи без времени начала: тогда известна только дата */
  @Column({ name: 'kickoff_time_known', type: 'boolean', default: true })
  kickoffTimeKnown: boolean;

  @Column({ type: 'varchar', length: 64, nullable: true })
  round: string | null;

  @Column({ name: 'round_number', type: 'smallint', nullable: true })
  roundNumber: number | null;

  @Index()
  @Column({ type: 'enum', enum: MatchStatus, enumName: 'match_status' })
  status: MatchStatus;

  @Column({ name: 'home_score', type: 'smallint', nullable: true })
  homeScore: number | null;

  @Column({ name: 'away_score', type: 'smallint', nullable: true })
  awayScore: number | null;

  @Column({ name: 'home_score_half_time', type: 'smallint', nullable: true })
  homeScoreHalfTime: number | null;

  @Column({ name: 'away_score_half_time', type: 'smallint', nullable: true })
  awayScoreHalfTime: number | null;

  @Column({ name: 'source_id', type: 'uuid' })
  sourceId: string;

  @ManyToOne(() => FootballDataSource, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'source_id' })
  source: FootballDataSource;

  /** Идентификатор записи в источнике (см. docs/FOOTBALL_DATA.md) */
  @Column({ name: 'external_id', type: 'varchar', length: 255 })
  externalId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
