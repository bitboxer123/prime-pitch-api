import { IsIn } from 'class-validator';
import { UserStatus } from '../user.enums';

export class UpdateStatusDto {
  @IsIn([UserStatus.Active, UserStatus.Blocked], { message: 'statusInvalid' })
  status: UserStatus.Active | UserStatus.Blocked;
}
