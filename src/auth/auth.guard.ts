import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  type AccesRoute,
  CLE_ACCES,
  MESSAGES_NON_CONNECTE,
  MESSAGES_SESSION_EXPIREE,
  NOMS_COOKIES,
} from './constantes.js';
import { SessionsService } from './sessions.service.js';

/**
 * Garde global : chaque route exige une session admin, sauf `@Public()` ou `@ClientOnly()`.
 * Le décorateur d'une méthode l'emporte sur celui de son contrôleur.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(contexte: ExecutionContext): Promise<boolean> {
    const acces =
      this.reflector.getAllAndOverride<AccesRoute | undefined>(CLE_ACCES, [
        contexte.getHandler(),
        contexte.getClass(),
      ]) ?? 'admin';
    if (acces === 'public') return true;

    const req = contexte.switchToHttp().getRequest<Request>();
    const jeton: unknown = req.cookies?.[NOMS_COOKIES[acces]];
    if (typeof jeton !== 'string' || !jeton) {
      throw new UnauthorizedException(MESSAGES_NON_CONNECTE[acces]);
    }

    const compte = await this.sessions.valider(jeton, acces);
    if (!compte) {
      throw new UnauthorizedException(MESSAGES_SESSION_EXPIREE[acces]);
    }
    req.compte = compte;
    return true;
  }
}
