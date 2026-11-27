import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminBoutiqueController } from './admin-boutique.controller.js';
import { BoutiqueController } from './boutique.controller.js';
import { CatalogueExempleService } from './catalogue-exemple.service.js';
import { CatalogueService } from './catalogue.service.js';
import { Categorie } from './entites/categorie.entity.js';
import { Collection } from './entites/collection.entity.js';
import { Declinaison } from './entites/declinaison.entity.js';
import { Installation } from './entites/installation.entity.js';
import { PhotoProduit } from './entites/photo-produit.entity.js';
import { Produit } from './entites/produit.entity.js';
import { ProduitsService } from './produits.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Collection,
      Categorie,
      Produit,
      Declinaison,
      PhotoProduit,
      Installation,
    ]),
  ],
  controllers: [BoutiqueController, AdminBoutiqueController],
  providers: [CatalogueService, ProduitsService, CatalogueExempleService],
  // Les commandes liront le catalogue pour figer nom et prix et retirer le stock.
  exports: [ProduitsService],
})
export class BoutiqueModule {}
