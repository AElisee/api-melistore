import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Commande } from '../commandes/entites/commande.entity.js';
import {
  AdminAvisController,
  AvisClientController,
  AvisController,
} from './avis.controller.js';
import { AvisService } from './avis.service.js';
import { Avis } from './entites/avis.entity.js';

@Module({
  // Commandes : vérifier qu'elle appartient au client et qu'elle est livrée, et figer nom et lieu.
  imports: [TypeOrmModule.forFeature([Avis, Commande])],
  controllers: [AvisController, AvisClientController, AdminAvisController],
  providers: [AvisService],
})
export class AvisModule {}
