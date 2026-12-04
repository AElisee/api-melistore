import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AdminConnecte, AdminOnly, Public } from '../decorateurs.js';
import { Journaliser } from '../../journal/journaliser.js';
import type { CompteConnecte } from '../compte-connecte.js';
import { ConnexionDto } from '../dto/connexion.dto.js';
import { ChangementMotDePasseDto } from '../dto/mot-de-passe.dto.js';
import { ProfilAdminDto } from '../dto/profil.dto.js';
import type { Administrateur } from '../entites/administrateur.entity.js';
import { SessionsService } from '../sessions.service.js';
import { AuthAdminService } from './auth-admin.service.js';

/** Membre qui vient de se connecter, d'après sa fiche renvoyée. */
const acteurConnecte = ({ reponse }: { reponse?: ProfilAdminDto }) =>
  reponse
    ? {
        type: 'admin' as const,
        id: reponse.id,
        nom: reponse.nom || reponse.email,
      }
    : undefined;

@ApiTags('Authentification admin')
@Controller('admin')
export class AuthAdminController {
  constructor(
    private readonly authAdmin: AuthAdminService,
    private readonly sessions: SessionsService,
  ) {}

  /** Connecte un administrateur (cookie `melistore_admin_session`, valable 8 heures). */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('auth/sign-in')
  @Journaliser<ProfilAdminDto>('connexion.reussie', {
    // Un refus (401) est journalisé avec l'e-mail saisi.
    acteur: (ctx) =>
      acteurConnecte(ctx) ?? {
        type: 'anonyme',
        nom: typeof ctx.corps?.email === 'string' ? ctx.corps.email : null,
      },
    detail: () => 'Espace admin',
    refus: true,
  })
  async connecter(
    @Body() identifiants: ConnexionDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ProfilAdminDto> {
    const admin = await this.authAdmin.connecter(identifiants);
    await this.sessions.ouvrir(
      { espace: 'admin', administrateur: admin },
      req,
      res,
    );
    return ProfilAdminDto.depuis(admin);
  }

  /** Ferme la session admin courante. Répond 204 même sans session ouverte. */
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('auth/sign-out')
  @Journaliser('deconnexion', {
    si: ({ req }) => !!req.compte,
    detail: () => 'Espace admin',
  })
  async deconnecter(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    // Rattaché à la requête pour que le journal nomme qui s'est déconnecté.
    req.compte = (await this.sessions.fermer('admin', req, res)) ?? undefined;
  }

  /** Compte de l'administrateur connecté. */
  @AdminOnly()
  @ApiCookieAuth('admin')
  @Get('me')
  profil(@AdminConnecte() admin: Administrateur): ProfilAdminDto {
    return ProfilAdminDto.depuis(admin);
  }

  /**
   * Change le mot de passe du membre connecté : 403 si le mot de passe actuel est faux. Ses autres
   * sessions sont fermées ; celle-ci reste ouverte.
   */
  @AdminOnly()
  @ApiCookieAuth('admin')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Put('me/password')
  @Journaliser('mot-de-passe.modifie', { detail: () => 'Espace admin' })
  async changerMotDePasse(
    @AdminConnecte() admin: Administrateur,
    @Req() req: Request,
    @Body() dto: ChangementMotDePasseDto,
  ): Promise<void> {
    const { sessionId } = req.compte as CompteConnecte;
    await this.authAdmin.changerMotDePasse(admin, sessionId, dto);
  }
}
