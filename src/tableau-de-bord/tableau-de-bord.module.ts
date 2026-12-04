import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Avis } from '../avis/entites/avis.entity.js';
import { PhotoProduit } from '../boutique/entites/photo-produit.entity.js';
import { Produit } from '../boutique/entites/produit.entity.js';
import { Commande } from '../commandes/entites/commande.entity.js';
import { VisitesJour } from '../visites/entites/visites-jour.entity.js';
import { AdminTableauDeBordController } from './admin-tableau-de-bord.controller.js';
import { TableauDeBordService } from './tableau-de-bord.service.js';

/** Tableau de bord de l'admin, en lecture seule : il ne fait que compter. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Commande,
      Avis,
      Produit,
      PhotoProduit,
      VisitesJour,
    ]),
  ],
  controllers: [AdminTableauDeBordController],
  providers: [TableauDeBordService],
})
export class TableauDeBordModule {}
