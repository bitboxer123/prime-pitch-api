import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export enum AuditAction {
  UserRegistered = 'user.registered',
  EmailVerified = 'user.email_verified',
  AdminCreated = 'user.admin_created',
  RoleChanged = 'user.role_changed',
  StatusChanged = 'user.status_changed',
  LoginSucceeded = 'auth.login_succeeded',
  LoginFailed = 'auth.login_failed',
  Logout = 'auth.logout',
  LogoutAll = 'auth.logout_all',
  RefreshReuseDetected = 'auth.refresh_reuse_detected',
  SessionRevoked = 'auth.session_revoked',
  PasswordResetRequested = 'password.reset_requested',
  PasswordResetCompleted = 'password.reset_completed',
  ImportStarted = 'import.started',
}

@Entity({ name: 'audit_logs' })
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 64 })
  action: AuditAction;

  @Index()
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId: string | null;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 255, nullable: true })
  userAgent: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @Index()
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
