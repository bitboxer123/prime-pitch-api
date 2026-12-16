import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/http/pagination.dto';

export class ImportJobsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['asc', 'desc'], { message: 'orderInvalid' })
  order: 'asc' | 'desc' = 'desc';
}

export class ImportErrorsQueryDto extends PaginationQueryDto {}
