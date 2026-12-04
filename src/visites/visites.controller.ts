import { Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { NOMS_COOKIES } from '../auth/constantes.js';
import { Public } from '../auth/decorateurs.js';
import { estRobot } from './regles.js';
import { VisitesService } from './visites.service.js';

@ApiTags('Visites')
@Controller('visites')
export class VisitesController {
  constructor(private readonly visites: VisitesService) {}

  /**
   * Appelé par la boutique à l'arrivée d'un visiteur. Chaque personne est comptée une fois par jour,
   * reconnue par une empreinte anonyme (hachage de l'IP et du navigateur avec un sel changé chaque
   * jour) : aucun cookie posé, aucune IP stockée. Ne sont pas comptés : les robots et les navigateurs
   * connectés à l'admin. Répond 204, compté ou non.
   */
  @Post()
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  // Limite large : derrière un opérateur mobile, beaucoup de téléphones partagent la même IP.
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async compter(@Req() requete: Request): Promise<void> {
    const navigateur = requete.headers['user-agent'];
    // Simple présence du cookie : la boutique qui consulte son propre site ne gonfle pas les chiffres.
    const cookies = requete.cookies as Record<string, string> | undefined;
    const admin = !!cookies?.[NOMS_COOKIES.admin];
    if (!requete.ip || !navigateur || admin || estRobot(navigateur)) return;
    await this.visites.compter(requete.ip, navigateur);
  }
}
