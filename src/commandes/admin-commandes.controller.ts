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
import { AdminOnly } from '../auth/decorateurs.js';
import { CommandesService } from './commandes.service.js';
import {
  AnnulationBoutiqueDto,
  CommandeAdminDto,
  CommandesRequeteDto,
  PageCommandesDto,
} from './dto/commandes.dto.js';

/**
 * Commandes de la boutique. Ni modification ni suppression : une commande s'annule (stock rendu) et
 * l'historique reste intact. Chaque changement de statut renvoie la commande à jour, ou 409 si elle
 * n'est plus au statut attendu.
 */
@ApiTags('Commandes (admin)')
@ApiCookieAuth('admin')
@AdminOnly()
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

  /** En attente → en préparation. */
  @Post(':id/accepter')
  @HttpCode(HttpStatus.OK)
  accepter(@Param('id') id: string): Promise<CommandeAdminDto> {
    return this.commandes.accepter(id);
  }

  /** En préparation → expédiée (livraison) ou prête au retrait. */
  @Post(':id/prete')
  @HttpCode(HttpStatus.OK)
  marquerPrete(@Param('id') id: string): Promise<CommandeAdminDto> {
    return this.commandes.marquerPrete(id);
  }

  /** Expédiée ou prête → livrée ou retirée. Un paiement en espèces est alors marqué encaissé. */
  @Post(':id/remise')
  @HttpCode(HttpStatus.OK)
  marquerRemise(@Param('id') id: string): Promise<CommandeAdminDto> {
    return this.commandes.marquerRemise(id);
  }

  /** Marque le paiement reçu (409 si la commande est déjà payée ou annulée). */
  @Post(':id/encaisser')
  @HttpCode(HttpStatus.OK)
  encaisser(@Param('id') id: string): Promise<CommandeAdminDto> {
    return this.commandes.encaisser(id);
  }

  /**
   * Annule une commande en attente ou en préparation ; le stock est rendu. Le motif est obligatoire
   * et montré au client. Une commande déjà payée reste marquée payée (remboursement à prévoir).
   */
  @Post(':id/annuler')
  @HttpCode(HttpStatus.OK)
  annuler(
    @Param('id') id: string,
    @Body() dto: AnnulationBoutiqueDto,
  ): Promise<CommandeAdminDto> {
    return this.commandes.annulerParBoutique(id, dto);
  }
}
