import { Body, Controller, Get, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { Roles } from '../authorization/roles.decorator';
import { CurrentUser, type AuthUser } from '../common/decorators/current-user.decorator';
import { Meta, type RequestMeta } from '../common/http/request-meta';
import { UpdateRoleDto } from './dto/update-role.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { UserRole } from './user.enums';
import { UsersAdminService } from './users-admin.service';

@Controller('users')
@Roles(UserRole.Admin)
export class UsersController {
  constructor(private readonly admin: UsersAdminService) {}

  @Get()
  list() {
    return this.admin.list();
  }

  @Patch(':id/role')
  changeRole(
    @CurrentUser() actor: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateRoleDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.admin.changeRole(actor, id, dto.role, meta);
  }

  @Patch(':id/status')
  changeStatus(
    @CurrentUser() actor: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateStatusDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.admin.changeStatus(actor, id, dto.status, meta);
  }
}
