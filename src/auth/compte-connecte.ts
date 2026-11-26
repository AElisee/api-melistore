import type { Administrateur } from './entites/administrateur.entity.js';
import type { Client } from './entites/client.entity.js';

/** Compte rattaché à la requête par le garde d'authentification. */
export type CompteConnecte =
  | { espace: 'client'; sessionId: number; client: Client }
  | { espace: 'admin'; sessionId: number; administrateur: Administrateur };

declare global {
  // oxlint-disable-next-line typescript/no-namespace
  namespace Express {
    interface Request {
      compte?: CompteConnecte;
    }
  }
}
