/** Espace auquel appartient une session : boutique (client) ou back-office (admin). */
export type EspaceSession = 'client' | 'admin';

/** Accès exigé par une route : `public` (aucune session) ou un espace. */
export type AccesRoute = 'public' | EspaceSession;

export const CLE_ACCES = 'melistore:acces';

export const NOMS_COOKIES: Record<EspaceSession, string> = {
  client: 'melistore_session',
  admin: 'melistore_admin_session',
};

/** Durée de vie d'une session, en millisecondes. */
export const DUREES_SESSION: Record<EspaceSession, number> = {
  client: 30 * 24 * 60 * 60 * 1000, // 30 jours
  admin: 8 * 60 * 60 * 1000, // 8 heures
};

/** Message renvoyé quand la route exige une session absente ou expirée. */
export const MESSAGES_NON_CONNECTE: Record<EspaceSession, string> = {
  client:
    'Vous devez être connecté à votre compte client pour accéder à cette ressource.',
  admin:
    "Cette ressource est réservée aux administrateurs : connectez-vous à l'espace admin.",
};

export const MESSAGES_SESSION_EXPIREE: Record<EspaceSession, string> = {
  client: 'Votre session a expiré ou a été fermée : reconnectez-vous.',
  admin:
    "Votre session d'administration a expiré ou a été fermée : reconnectez-vous.",
};

/** Civilités proposées à l'inscription d'un client. */
export const CIVILITES = ['madame', 'monsieur'] as const;
export type Civilite = (typeof CIVILITES)[number];
