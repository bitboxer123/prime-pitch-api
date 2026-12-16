import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../authorization/roles.decorator';
import { CurrentUser, type AuthUser } from '../common/decorators/current-user.decorator';
import { Meta, type RequestMeta } from '../common/http/request-meta';
import { UserRole } from '../users/user.enums';
import { ImportDatasetDto, ImportErrorPageDto, ImportJobDto, ImportJobPageDto } from './dto/import-job.dto';
import { ImportErrorsQueryDto, ImportJobsQueryDto } from './dto/import-query.dto';
import { StartImportDto } from './dto/start-import.dto';
import { ImportsService } from './imports.service';

@ApiTags('imports (admin)')
@ApiBearerAuth()
@Controller('imports')
@Roles(UserRole.Admin)
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Get('datasets')
  datasets(): ImportDatasetDto[] {
    return this.imports.datasets();
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  start(@CurrentUser() user: AuthUser, @Body() dto: StartImportDto, @Meta() meta: RequestMeta): Promise<ImportJobDto> {
    return this.imports.start(dto.datasets, user.id, meta);
  }

  @Get()
  list(@Query() query: ImportJobsQueryDto): Promise<ImportJobPageDto> {
    return this.imports.listJobs(query);
  }

  @Get(':id')
  get(@Param('id', new ParseUUIDPipe()) id: string): Promise<ImportJobDto> {
    return this.imports.getJob(id);
  }

  @Get(':id/errors')
  errors(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ImportErrorsQueryDto,
  ): Promise<ImportErrorPageDto> {
    return this.imports.listErrors(id, query);
  }
}
