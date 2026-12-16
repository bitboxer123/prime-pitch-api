import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { ImportJob } from './import-job.entity';

@Entity({ name: 'import_errors' })
export class ImportError {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'job_id', type: 'uuid' })
  jobId: string;

  @ManyToOne(() => ImportJob, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'job_id' })
  job: ImportJob;

  /** Набор данных, например nl.1/2025-26 */
  @Column({ type: 'varchar', length: 64 })
  dataset: string;

  @Column({ name: 'line_number', type: 'integer', nullable: true })
  lineNumber: number | null;

  /** Проблемная строка источника (обрезается до 500 символов) */
  @Column({ name: 'raw_record', type: 'text', nullable: true })
  rawRecord: string | null;

  @Column({ type: 'varchar', length: 500 })
  message: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
