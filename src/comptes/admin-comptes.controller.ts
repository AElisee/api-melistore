import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, ExigePermission } from '../auth/decorateurs.js';
import { ComptesService } from './comptes.service.js';
import { ComptesRequeteDto, PageComptesDto } from './dto/comptes.dto.js';

/** Comptes utilisateurs, en lecture seule : un compte se crée par l'inscription dans la boutique. */
@ApiTags('Comptes utilisateurs (admin)')
@ApiCookieAuth('admin')
@AdminOnly()
@ExigePermission('clients.consulter')
@Controller('admin/comptes')
export class AdminComptesController {
  constructor(private readonly comptes: ComptesService) {}

  /**
   * Comptes utilisateurs avec le nombre et le montant de leurs commandes (annulées exclues) :
   * recherche (nom, e-mail, téléphone), `?clients=true` pour les clients seulement, tri et pagination.
   */
  @Get()
  lister(@Query() requete: ComptesRequeteDto): Promise<PageComptesDto> {
    return this.comptes.lister(requete);
  }
}
