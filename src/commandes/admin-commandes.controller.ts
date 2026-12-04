import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, ExigePermission } from '../auth/decorateurs.js';
import { formatPrix } from '../boutique/regles.js';
import {
  type ContexteJournal,
  Journaliser,
  texte,
} from '../journal/journaliser.js';
import { CommandesService } from './commandes.service.js';
import {
  AnnulationBoutiqueDto,
  CommandeAdminDto,
  CommandesRequeteDto,
  FraisLivraisonDto,
  PageCommandesDto,
} from './dto/commandes.dto.js';

/** Commande renvoyée par l'action. */
const commandeRenvoyee = ({ reponse }: ContexteJournal<CommandeAdminDto>) => ({
  type: 'commande' as const,
  id: reponse?.id,
  libelle: reponse?.reference,
});

/**
 * Commandes de la boutique. Ni modification ni suppression : une commande s'annule (stock rendu) et
 * l'historique reste intact. Chaque changement de statut renvoie la commande à jour, ou 409 si elle
 * n'est plus au statut attendu.
 */
@ApiTags('Commandes (admin)')
@ApiCookieAuth('admin')
@AdminOnly()
@ExigePermission('commandes.consulter')
@Controller('admin/commandes')
export class AdminCommandesController {
  constructor(private readonly commandes: CommandesService) {}

  /**
   * Filtrées par statut, paiement, mode de remise, compte et recherche (référence, nom, e-mail,
   * téléphone), triées et paginées. `parStatut` compte les commandes de chaque statut avec les autres filtres.
   */
  @Get()
  lister(@Query() requete: CommandesRequeteDto): Promise<PageCommandesDto> {
    return this.commandes.lister(requete);
  }

  @Get(':id')
  lire(@Param('id') id: string): Promise<CommandeAdminDto> {
    return this.commandes.lire(id);
  }

  /**
   * Fixe ou corrige les frais d'une livraison en attente et non payée, selon l'endroit indiqué par
   * le client ; le total suit (409 pour un retrait, une commande expédiée ou payée).
   */
  @Post(':id/frais')
  @ExigePermission('commandes.traiter')
  @Journaliser<CommandeAdminDto>('commande.frais', {
    cible: commandeRenvoyee,
    detail: ({ reponse }) =>
      reponse?.fraisLivraison != null
        ? formatPrix(reponse.fraisLivraison)
        : undefined,
  })
  @HttpCode(HttpStatus.OK)
  fixerFrais(
    @Param('id') id: string,
    @Body() dto: FraisLivraisonDto,
  ): Promise<CommandeAdminDto> {
    return this.commandes.fixerFrais(id, dto);
  }

  /** En attente → expédiée (livraison) ou prête au retrait, une fois les frais de livraison fixés. */
  @Post(':id/prete')
  @ExigePermission('commandes.traiter')
  @Journaliser('commande.prete', { cible: commandeRenvoyee })
  @HttpCode(HttpStatus.OK)
  marquerPrete(@Param('id') id: string): Promise<CommandeAdminDto> {
    return this.commandes.marquerPrete(id);
  }

  /** Expédiée ou prête → livrée ou retirée. Un paiement en espèces est alors marqué encaissé. */
  @Post(':id/remise')
  @ExigePermission('commandes.traiter')
  @Journaliser('commande.remise', { cible: commandeRenvoyee })
  @HttpCode(HttpStatus.OK)
  marquerRemise(@Param('id') id: string): Promise<CommandeAdminDto> {
    return this.commandes.marquerRemise(id);
  }

  /** Marque le paiement reçu (409 si la commande est déjà payée ou annulée). */
  @Post(':id/encaisser')
  @ExigePermission('commandes.traiter')
  @Journaliser('commande.encaissee', { cible: commandeRenvoyee })
  @HttpCode(HttpStatus.OK)
  encaisser(@Param('id') id: string): Promise<CommandeAdminDto> {
    return this.commandes.encaisser(id);
  }

  /**
   * Annule une commande en attente ; le stock est rendu. Le motif est obligatoire
   * et montré au client. Une commande déjà payée reste marquée payée (remboursement à prévoir).
   */
  @Post(':id/annuler')
  @ExigePermission('commandes.annuler')
  @Journaliser('commande.annulee', {
    cible: commandeRenvoyee,
    detail: ({ corps }) => texte(corps?.motif),
  })
  @HttpCode(HttpStatus.OK)
  annuler(
    @Param('id') id: string,
    @Body() dto: AnnulationBoutiqueDto,
  ): Promise<CommandeAdminDto> {
    return this.commandes.annulerParBoutique(id, dto);
  }
}
