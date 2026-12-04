import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, ExigePermission } from '../auth/decorateurs.js';
import {
  TableauDeBordDto,
  TableauDeBordRequeteDto,
} from './dto/tableau-de-bord.dto.js';
import { TableauDeBordService } from './tableau-de-bord.service.js';

@ApiTags('Tableau de bord (admin)')
@ApiCookieAuth('admin')
@AdminOnly()
@ExigePermission('tableau-de-bord.consulter')
@Controller('admin/tableau-de-bord')
export class AdminTableauDeBordController {
  constructor(private readonly tableauDeBord: TableauDeBordService) {}

  /**
   * Ventes de la période (commandes non annulées) comparées à la période précédente,
   * ventes par jour ou par mois, meilleures ventes, et ce qui attend l'admin (commandes, avis,
   * stock).
   */
  @Get()
  lire(@Query() requete: TableauDeBordRequeteDto): Promise<TableauDeBordDto> {
    return this.tableauDeBord.lire(requete);
  }
}
