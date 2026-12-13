import { Inject, Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { errors } from '../../common/errors/app.exception';
import { appConfig, type AppConfigType } from '../../config/app.config';
import { SessionsService } from '../../sessions/sessions.service';
import { UserStatus } from '../../users/user.enums';
import { UsersService } from '../../users/users.service';
import type { AccessTokenPayload } from '../token-payload';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @Inject(appConfig.KEY) config: AppConfigType,
    private readonly sessions: SessionsService,
    private readonly users: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.jwt.accessSecret,
      issuer: config.jwt.issuer,
      audience: config.jwt.audience,
      algorithms: ['HS256'],
    });
  }

  async validate(payload: AccessTokenPayload): Promise<AuthUser> {
    if (payload.typ !== 'access' || !payload.sub || !payload.sid) throw errors.unauthorized();

    const session = await this.sessions.findActiveById(payload.sid);
    if (!session || session.userId !== payload.sub) throw errors.unauthorized();

    const user = await this.users.findById(payload.sub);
    if (!user || user.status !== UserStatus.Active) throw errors.unauthorized();

    // Роль берём из базы, а не из токена: смена роли действует сразу
    return { id: user.id, email: user.email, role: user.role, sessionId: session.id };
  }
}
