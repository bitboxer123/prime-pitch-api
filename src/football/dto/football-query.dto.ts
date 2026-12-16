import { Transform } from 'class-transformer';
import { IsIn, IsISO8601, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/http/pagination.dto';
import { MatchStatus } from '../entities/match.entity';

const toList = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : value;

export class CompetitionsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['name', 'country', 'createdAt'], { message: 'sortInvalid' })
  sort: 'name' | 'country' | 'createdAt' = 'name';
}

export class SeasonsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['asc', 'desc'], { message: 'orderInvalid' })
  order: 'asc' | 'desc' = 'desc';
}

export class MatchesQueryDto extends PaginationQueryDto {
  /** Один или несколько id через запятую */
  @IsOptional()
  @Transform(toList)
  @IsUUID('all', { each: true, message: 'uuidInvalid' })
  competitionId?: string[];

  @IsOptional()
  @IsUUID('all', { message: 'uuidInvalid' })
  seasonId?: string;

  /** Один или несколько статусов через запятую */
  @IsOptional()
  @Transform(toList)
  @IsIn(Object.values(MatchStatus), { each: true, message: 'statusInvalid' })
  status?: MatchStatus[];

  /** Начало периода (ISO 8601), включительно */
  @IsOptional()
  @IsISO8601({}, { message: 'dateInvalid' })
  dateFrom?: string;

  /** Конец периода (ISO 8601), не включительно */
  @IsOptional()
  @IsISO8601({}, { message: 'dateInvalid' })
  dateTo?: string;

  /** Поиск по названию команды */
  @IsOptional()
  @IsString({ message: 'required' })
  @MaxLength(80, { message: 'searchTooLong' })
  team?: string;

  @IsOptional()
  @IsIn(['kickoffAt'], { message: 'sortInvalid' })
  sort: 'kickoffAt' = 'kickoffAt';
}
