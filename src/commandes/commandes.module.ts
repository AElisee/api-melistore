import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Utilisateur } from '../auth/entites/utilisateur.entity.js';
import { Declinaison } from '../boutique/entites/declinaison.entity.js';
import { PhotoProduit } from '../boutique/entites/photo-produit.entity.js';
import { Produit } from '../boutique/entites/produit.entity.js';
import { Parametres } from '../parametres/entites/parametres.entity.js';
import { AdminCommandesController } from './admin-commandes.controller.js';
import { CommandesController } from './commandes.controller.js';
import { CommandesService } from './commandes.service.js';
import { Commande } from './entites/commande.entity.js';
import { CompteurCommandes } from './entites/compteur-commandes.entity.js';

@Module({
  imports: [
    // Compte (coordonnées copiées), produits et déclinaisons (prix, stock verrouillé) et paramètres
    // (frais de livraison) lus directement dans la transaction de commande. Photos : vignettes des
    // articles dans l'admin.
    TypeOrmModule.forFeature([
      Commande,
      CompteurCommandes,
      Utilisateur,
      Produit,
      Declinaison,
      PhotoProduit,
      Parametres,
    ]),
  ],
  controllers: [CommandesController, AdminCommandesController],
  providers: [CommandesService],
})
export class CommandesModule {}
