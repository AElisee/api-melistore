import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module.js';
import { AvisModule } from './avis/avis.module.js';
import { BoutiqueModule } from './boutique/boutique.module.js';
import { CommandesModule } from './commandes/commandes.module.js';
import { ComptesModule } from './comptes/comptes.module.js';
import { EquipeModule } from './equipe/equipe.module.js';
import { JournalModule } from './journal/journal.module.js';
import { ParametresModule } from './parametres/parametres.module.js';
import { SanteModule } from './sante/sante.module.js';
import { TableauDeBordModule } from './tableau-de-bord/tableau-de-bord.module.js';
import { VisitesModule } from './visites/visites.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Limite par IP sur toute l'API ; les routes d'authentification ont leur propre limite, plus stricte.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql',
        host: config.getOrThrow<string>('DB_HOST'),
        port: Number(config.getOrThrow<string>('DB_PORT')),
        database: config.getOrThrow<string>('DB_NAME'),
        username: config.getOrThrow<string>('DB_USER'),
        // Vide en local avec XAMPP (root sans mot de passe) : la variable doit exister.
        password: config.getOrThrow<string>('DB_PASSWORD'),
        charset: 'utf8mb4_unicode_ci',
        autoLoadEntities: true,
        // Tables créées à partir des entités en développement uniquement :
        // en production, passer par des migrations TypeORM.
        synchronize: config.get('NODE_ENV') !== 'production',
      }),
    }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY || 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET || 'YOUR_APP_SECRET',
      serviceId: 'api',
    }),
    AuthModule,
    AvisModule,
    BoutiqueModule,
    CommandesModule,
    ComptesModule,
    EquipeModule,
    JournalModule,
    ParametresModule,
    SanteModule,
    TableauDeBordModule,
    VisitesModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
