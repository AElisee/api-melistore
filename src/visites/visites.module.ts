import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmpreinteVisiteur } from './entites/empreinte-visiteur.entity.js';
import { SelVisites } from './entites/sel-visites.entity.js';
import { VisitesJour } from './entites/visites-jour.entity.js';
import { AdminVisitesController } from './admin-visites.controller.js';
import { VisitesController } from './visites.controller.js';
import { VisitesService } from './visites.service.js';

/**
 * Visiteurs uniques par jour (`visites_par_jour`) : comptés depuis la boutique, lus par la page
 * « Visites » et le tableau de bord de l'admin.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([VisitesJour, EmpreinteVisiteur, SelVisites]),
  ],
  controllers: [VisitesController, AdminVisitesController],
  providers: [VisitesService],
})
export class VisitesModule {}
