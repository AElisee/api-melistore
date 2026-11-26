import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule, ObserveInstrument } from './app.module.js';
import { NOMS_COOKIES } from './auth/constantes.js';
import { configurerApplication } from './configurer-application.js';

async function demarrer() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
    bodyParser: false,
  });
  configurerApplication(app);

  const documentation = new DocumentBuilder()
    .setTitle('API Melistore')
    .setDescription('API de la boutique Melistore (espace client et admin)')
    .setVersion('0.0.1')
    .addCookieAuth(
      NOMS_COOKIES.client,
      { type: 'apiKey', in: 'cookie' },
      'client',
    )
    .addCookieAuth(
      NOMS_COOKIES.admin,
      { type: 'apiKey', in: 'cookie' },
      'admin',
    )
    .build();
  SwaggerModule.setup(
    'api/docs',
    app,
    () => SwaggerModule.createDocument(app, documentation),
    { swaggerOptions: { withCredentials: true, tagsSorter: 'alpha' } },
  );

  await app.listen(app.get(ConfigService).get<number>('PORT') ?? 4000);
}
await demarrer();
