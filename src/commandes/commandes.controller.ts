import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ClientConnecte, ClientOnly } from '../auth/decorateurs.js';
import type { Utilisateur } from '../auth/entites/utilisateur.entity.js';
import {
  type ContexteJournal,
  Journaliser,
  texte,
} from '../journal/journaliser.js';
import { CommandesService } from './commandes.service.js';
import {
  AnnulationClientDto,
  CommandeClientDto,
  CreerCommandeDto,
} from './dto/commandes.dto.js';

/**
 * Commande, suivi et annulation par le client connecté. Pas de commande sans compte : les e-mails ne
 * sont pas vérifiés, rattacher des commandes par e-mail les exposerait.
 */
/** Commande renvoyée par l'action. */
const commandeRenvoyee = ({ reponse }: ContexteJournal<CommandeClientDto>) => ({
  type: 'commande' as const,
  id: reponse?.id,
  libelle: reponse?.reference,
});

@ApiTags('Commandes (client)')
@ApiCookieAuth('client')
@ClientOnly()
@Controller()
export class CommandesController {
  constructor(private readonly commandes: CommandesService) {}

  /**
   * Passe commande : coordonnées tirées du compte, nom et prix des articles du catalogue, frais des
   * paramètres (figés ensuite). Le stock est retiré dans la même transaction et rendu à l'annulation.
   * `totalAttendu` doit égaler le total recalculé (409 sinon) ; 3 commandes en attente au plus par compte (409).
   */
  @Post('commandes')
  @Journaliser('commande.creee', { cible: commandeRenvoyee })
  // Les refus (400, 409) comptent aussi : 10 essais par minute laissent corriger un panier.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  creer(
    @ClientConnecte() client: Utilisateur,
    @Body() dto: CreerCommandeDto,
  ): Promise<CommandeClientDto> {
    return this.commandes.creer(client.id, dto);
  }

  /** Commandes du client connecté, la plus récente d'abord. */
  @Get('me/commandes')
  lister(@ClientConnecte() client: Utilisateur): Promise<CommandeClientDto[]> {
    return this.commandes.listerPourClient(client.id);
  }

  /** Une commande du client connecté (404 si elle appartient à un autre compte). */
  @Get('me/commandes/:id')
  lire(
    @ClientConnecte() client: Utilisateur,
    @Param('id') id: string,
  ): Promise<CommandeClientDto> {
    return this.commandes.lirePourClient(client.id, id);
  }

  /**
   * Annule la commande tant qu'elle est en attente (409 une fois expédiée ou prête au retrait).
   * Le stock est rendu ; le motif est facultatif et transmis à la boutique.
   */
  @Post('me/commandes/:id/annuler')
  @Journaliser('commande.annulee', {
    cible: commandeRenvoyee,
    detail: ({ corps }) => texte(corps?.motif),
  })
  @HttpCode(HttpStatus.OK)
  annuler(
    @ClientConnecte() client: Utilisateur,
    @Param('id') id: string,
    @Body() dto: AnnulationClientDto,
  ): Promise<CommandeClientDto> {
    return this.commandes.annulerParClient(client.id, id, dto);
  }
}
