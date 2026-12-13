import { IsEnum } from 'class-validator';
import { UserRole } from '../user.enums';

export class UpdateRoleDto {
  @IsEnum(UserRole, { message: 'roleInvalid' })
  role: UserRole;
}
