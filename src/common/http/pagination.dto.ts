import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'integerRequired' })
  @Min(1, { message: 'pageInvalid' })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'integerRequired' })
  @Min(1, { message: 'limitInvalid' })
  @Max(100, { message: 'limitInvalid' })
  limit: number = 20;

  @IsOptional()
  @IsIn(['asc', 'desc'], { message: 'orderInvalid' })
  order: 'asc' | 'desc' = 'asc';
}

export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
};

export function toPage<T>(items: T[], total: number, query: PaginationQueryDto): Page<T> {
  return { items, total, page: query.page, limit: query.limit };
}

export function pageOffset(query: PaginationQueryDto): number {
  return (query.page - 1) * query.limit;
}
