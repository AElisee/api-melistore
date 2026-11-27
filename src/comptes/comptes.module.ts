import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Utilisateur } from '../auth/entites/utilisateur.entity.js';
import { Commande } from '../commandes/entites/commande.entity.js';
import { AdminComptesController } from './admin-comptes.controller.js';
import { ComptesService } from './comptes.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Utilisateur, Commande])],
  controllers: [AdminComptesController],
  providers: [ComptesService],
})
export class ComptesModule {}
