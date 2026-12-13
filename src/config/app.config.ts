import { registerAs, type ConfigType } from '@nestjs/config';
import { loadConfig } from './env';

export const appConfig = registerAs('app', () => loadConfig(process.env));

export type AppConfigType = ConfigType<typeof appConfig>;
