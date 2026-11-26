import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AdminConnecte, AdminOnly, Public } from '../decorateurs.js';
import { ConnexionDto } from '../dto/connexion.dto.js';
import { ProfilAdminDto } from '../dto/profil.dto.js';
import type { Administrateur } from '../entites/administrateur.entity.js';
import { SessionsService } from '../sessions.service.js';
import { AuthAdminService } from './auth-admin.service.js';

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
  async deconnecter(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.sessions.fermer('admin', req, res);
  }

  /** Compte de l'administrateur connecté. */
  @AdminOnly()
  @ApiCookieAuth('admin')
  @Get('me')
  profil(@AdminConnecte() admin: Administrateur): ProfilAdminDto {
    return ProfilAdminDto.depuis(admin);
  }
}
