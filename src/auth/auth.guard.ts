import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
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
import {
  CLE_PERMISSION,
  messagePermissionManquante,
  type Permission,
  permissionsEffectives,
} from './permissions.js';
import { SessionsService } from './sessions.service.js';

/**
 * Garde global : chaque route exige une session admin, sauf `@Public()` ou `@ClientOnly()`.
 * Une route admin marquée `@ExigePermission(...)` exige en plus l'une de ces permissions (403 sinon).
 * Le décorateur d'une méthode l'emporte sur celui de son contrôleur.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(contexte: ExecutionContext): Promise<boolean> {
    const cibles = [contexte.getHandler(), contexte.getClass()];
    const acces =
      this.reflector.getAllAndOverride<AccesRoute | undefined>(
        CLE_ACCES,
        cibles,
      ) ?? 'admin';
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

    const exigees = this.reflector.getAllAndOverride<
      readonly Permission[] | undefined
    >(CLE_PERMISSION, cibles);
    if (exigees?.length && compte.espace === 'admin') {
      const accordees = permissionsEffectives(compte.administrateur);
      if (!exigees.some((p) => accordees.includes(p))) {
        throw new ForbiddenException(messagePermissionManquante(exigees));
      }
    }
    return true;
  }
}
