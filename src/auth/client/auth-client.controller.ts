import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ClientConnecte, ClientOnly, Public } from '../decorateurs.js';
import { Journaliser } from '../../journal/journaliser.js';
import { ConnexionDto } from '../dto/connexion.dto.js';
import { InscriptionDto } from '../dto/inscription.dto.js';
import { ModificationProfilDto } from '../dto/modification-profil.dto.js';
import { ProfilClientDto } from '../dto/profil.dto.js';
import type { Utilisateur } from '../entites/utilisateur.entity.js';
import { SessionsService } from '../sessions.service.js';
import { AuthClientService } from './auth-client.service.js';

/** Client qui vient de s'inscrire ou de se connecter, d'après sa fiche renvoyée. */
const acteurConnecte = ({ reponse }: { reponse?: ProfilClientDto }) =>
  reponse
    ? {
        type: 'client' as const,
        id: reponse.id,
        nom: `${reponse.prenom} ${reponse.nom}`,
      }
    : undefined;

/** Limite stricte sur les routes qui testent un mot de passe ou créent un compte. */
const LIMITE_AUTH = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('Authentification client')
@Controller()
export class AuthClientController {
  constructor(
    private readonly authClient: AuthClientService,
    private readonly sessions: SessionsService,
  ) {}

  /** Crée un compte client et le connecte (cookie `melistore_session`). */
  @Public()
  @Throttle(LIMITE_AUTH)
  @Post('auth/sign-up')
  @Journaliser<ProfilClientDto>('compte.cree', {
    acteur: acteurConnecte,
    cible: ({ reponse }) => ({
      type: 'compte',
      id: reponse?.id,
      libelle: reponse?.email,
    }),
  })
  async inscrire(
    @Body() donnees: InscriptionDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ProfilClientDto> {
    const client = await this.authClient.inscrire(donnees);
    await this.sessions.ouvrir({ espace: 'client', client }, req, res);
    return ProfilClientDto.depuis(client);
  }

  /** Connecte un client (cookie `melistore_session`, valable 30 jours). */
  @Public()
  @Throttle(LIMITE_AUTH)
  @HttpCode(HttpStatus.OK)
  @Post('auth/sign-in')
  @Journaliser<ProfilClientDto>('connexion.reussie', {
    // Un refus (401) est journalisé avec l'e-mail saisi.
    acteur: (ctx) =>
      acteurConnecte(ctx) ?? {
        type: 'anonyme',
        nom: typeof ctx.corps?.email === 'string' ? ctx.corps.email : null,
      },
    detail: () => 'Boutique',
    refus: true,
  })
  async connecter(
    @Body() identifiants: ConnexionDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ProfilClientDto> {
    const client = await this.authClient.connecter(identifiants);
    await this.sessions.ouvrir({ espace: 'client', client }, req, res);
    return ProfilClientDto.depuis(client);
  }

  /** Ferme la session client courante. Répond 204 même sans session ouverte. */
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('auth/sign-out')
  @Journaliser('deconnexion', {
    si: ({ req }) => !!req.compte,
    detail: () => 'Boutique',
  })
  async deconnecter(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    // Rattaché à la requête pour que le journal nomme qui s'est déconnecté.
    req.compte = (await this.sessions.fermer('client', req, res)) ?? undefined;
  }

  /** Compte du client connecté. */
  @ClientOnly()
  @ApiCookieAuth('client')
  @Get('me')
  profil(@ClientConnecte() client: Utilisateur): ProfilClientDto {
    return ProfilClientDto.depuis(client);
  }

  /**
   * Modifie les coordonnées du client connecté (seuls les champs envoyés changent).
   * Une nouvelle adresse e-mail exige `motDePasseActuel` : 400 s'il manque, 403 s'il est faux,
   * 409 si un autre compte utilise déjà l'adresse.
   */
  @ClientOnly()
  @ApiCookieAuth('client')
  @Throttle(LIMITE_AUTH)
  @Patch('me')
  @Journaliser<ProfilClientDto>('compte.modifie', {
    cible: ({ reponse }) => ({
      type: 'compte',
      id: reponse?.id,
      libelle: reponse?.email,
    }),
  })
  async modifierProfil(
    @ClientConnecte() client: Utilisateur,
    @Body() donnees: ModificationProfilDto,
  ): Promise<ProfilClientDto> {
    return ProfilClientDto.depuis(
      await this.authClient.modifierProfil(client, donnees),
    );
  }
}
