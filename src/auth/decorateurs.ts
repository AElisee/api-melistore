import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import { CLE_ACCES, type AccesRoute } from './constantes.js';
import type { Administrateur } from './entites/administrateur.entity.js';
import type { Utilisateur } from './entites/utilisateur.entity.js';
import { CLE_PERMISSION, type Permission } from './permissions.js';

const acces = (valeur: AccesRoute) => SetMetadata(CLE_ACCES, valeur);

/** Route ouverte à tous, sans session. */
export const Public = () => acces('public');

/** Route réservée aux clients connectés (cookie de la boutique). */
export const ClientOnly = () => acces('client');

/**
 * Route réservée aux administrateurs connectés (cookie de l'espace admin).
 * C'est aussi le comportement d'une route sans décorateur :
 * oublier le décorateur ne l'ouvre jamais au public.
 */
export const AdminOnly = () => acces('admin');

/**
 * Route admin réservée aux membres qui ont l'une de ces permissions (403 sinon) ; le propriétaire
 * les a toutes. Sur un contrôleur, vaut pour toutes ses routes ; sur une méthode, remplace celle du
 * contrôleur.
 */
export const ExigePermission = (
  ...permissions: [Permission, ...Permission[]]
) => SetMetadata(CLE_PERMISSION, permissions);

/** Client de la session courante, sur une route `@ClientOnly()`. */
export const ClientConnecte = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): Utilisateur => {
    const compte = ctx.switchToHttp().getRequest<Request>().compte;
    if (compte?.espace !== 'client') {
      throw new Error(
        "@ClientConnecte() est utilisé sur une route qui n'est pas marquée @ClientOnly().",
      );
    }
    return compte.client;
  },
);

/** Administrateur de la session courante, sur une route admin. */
export const AdminConnecte = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): Administrateur => {
    const compte = ctx.switchToHttp().getRequest<Request>().compte;
    if (compte?.espace !== 'admin') {
      throw new Error(
        "@AdminConnecte() est utilisé sur une route qui n'est pas réservée aux administrateurs.",
      );
    }
    return compte.administrateur;
  },
);
