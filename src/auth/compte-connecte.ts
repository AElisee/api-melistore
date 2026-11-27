import type { Administrateur } from './entites/administrateur.entity.js';
import type { Utilisateur } from './entites/utilisateur.entity.js';

/** Compte rattaché à la requête par le garde d'authentification. */
export type CompteConnecte =
  | { espace: 'client'; sessionId: number; client: Utilisateur }
  | { espace: 'admin'; sessionId: number; administrateur: Administrateur };

declare global {
  // oxlint-disable-next-line typescript/no-namespace
  namespace Express {
    interface Request {
      compte?: CompteConnecte;
    }
  }
}
