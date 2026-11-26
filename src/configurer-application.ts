import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { erreursValidation } from './erreurs-validation.js';

/**
 * Réglages HTTP communs au serveur (`main.ts`) et aux tests e2e,
 * pour que les tests passent par les mêmes cookies, la même validation et le même préfixe.
 * L'application doit être créée avec `bodyParser: false`.
 */
export const configurerApplication = (app: NestExpressApplication) => {
  const config = app.get(ConfigService);

  // Derrière Nginx / Passenger : IP réelle du visiteur (nécessaire au throttler).
  if (config.get('TRUST_PROXY') === 'true') {
    app.set('trust proxy', 1);
  }

  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { limit: '1mb', extended: true });

  app.setGlobalPrefix('api');
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config.getOrThrow<string>('FRONT_URL'),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: erreursValidation,
    }),
  );
};
