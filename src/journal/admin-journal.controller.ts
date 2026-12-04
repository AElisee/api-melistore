import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, ExigePermission } from '../auth/decorateurs.js';
import { JournalRequeteDto, PageJournalDto } from './dto/journal.dto.js';
import { JournalService } from './journal.service.js';

/**
 * Journal d'activité, en lecture seule : les entrées sont écrites par l'API elle-même (`@Journaliser`
 * sur chaque route d'écriture) et ne se modifient ni ne se suppriment. Conservé un an.
 */
@ApiTags('Journal (admin)')
@ApiCookieAuth('admin')
@AdminOnly()
@ExigePermission('journal.consulter')
@Controller('admin/journal')
export class AdminJournalController {
  constructor(private readonly journal: JournalService) {}

  /**
   * Connexions (réussies et refusées), inscriptions et toutes les actions qui modifient les données :
   * commandes, boutique, avis, paramètres et équipe. Chaque entrée porte son auteur, l'élément touché,
   * l'adresse IP et le navigateur. Filtré (catégorie, auteur, membre, résultat, période, recherche),
   * du plus récent au plus ancien, paginé ; `parCategorie` compte les entrées de chaque catégorie
   * avec les autres filtres.
   */
  @Get()
  lister(@Query() requete: JournalRequeteDto): Promise<PageJournalDto> {
    return this.journal.lister(requete);
  }
}
