import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, ExigePermission } from '../auth/decorateurs.js';
import { VisitesDto, VisitesRequeteDto } from './dto/visites.dto.js';
import { VisitesService } from './visites.service.js';

@ApiTags('Visites (admin)')
@ApiCookieAuth('admin')
@AdminOnly()
@ExigePermission('visites.consulter')
@Controller('admin/visites')
export class AdminVisitesController {
  constructor(private readonly visites: VisitesService) {}

  /**
   * Fréquentation de la boutique sur 7 jours, 30 jours (par défaut) ou 12 mois, comparée à la période
   * précédente : visiteurs, moyenne par jour, jour le plus fréquenté, aujourd'hui et hier, évolution
   * par jour ou par mois et chaque jour compté.
   */
  @Get()
  lire(@Query() requete: VisitesRequeteDto): Promise<VisitesDto> {
    return this.visites.lire(requete.periode);
  }
}
