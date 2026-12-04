import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Administrateur } from '../auth/entites/administrateur.entity.js';
import { AdminJournalController } from './admin-journal.controller.js';
import { EvenementJournal } from './entites/evenement-journal.entity.js';
import { JournalInterceptor } from './journal.interceptor.js';
import { JournalService } from './journal.service.js';

@Module({
  // Membres de l'équipe lus pour le filtre par auteur.
  imports: [TypeOrmModule.forFeature([EvenementJournal, Administrateur])],
  controllers: [AdminJournalController],
  providers: [
    JournalService,
    // Global : les autres modules marquent leurs routes avec `@Journaliser`, sans importer ce module.
    { provide: APP_INTERCEPTOR, useClass: JournalInterceptor },
  ],
})
export class JournalModule {}
