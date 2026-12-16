import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { FootballDataSource } from './data-source.entity';

export enum CompetitionType {
  League = 'league',
  Cup = 'cup',
}

@Entity({ name: 'competitions' })
export class Competition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Код источника, например nl.1 */
  @Column({ type: 'varchar', length: 32, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 80 })
  country: string;

  @Column({ type: 'enum', enum: CompetitionType, enumName: 'competition_type' })
  type: CompetitionType;

  @Column({ name: 'source_id', type: 'uuid' })
  sourceId: string;

  @ManyToOne(() => FootballDataSource, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'source_id' })
  source: FootballDataSource;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
