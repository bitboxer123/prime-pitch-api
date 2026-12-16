import { AuditLog } from '../audit/audit-log.entity';
import { Competition } from '../football/entities/competition.entity';
import { FootballDataSource } from '../football/entities/data-source.entity';
import { Match } from '../football/entities/match.entity';
import { Season } from '../football/entities/season.entity';
import { Team } from '../football/entities/team.entity';
import { ImportError } from '../imports/entities/import-error.entity';
import { ImportJob } from '../imports/entities/import-job.entity';
import { OneTimeToken } from '../one-time-tokens/one-time-token.entity';
import { RefreshSession } from '../sessions/refresh-session.entity';
import { User } from '../users/user.entity';

export const entities = [
  User,
  RefreshSession,
  OneTimeToken,
  AuditLog,
  FootballDataSource,
  Competition,
  Season,
  Team,
  Match,
  ImportJob,
  ImportError,
];
