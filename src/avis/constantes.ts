/**
 * Modération d'un avis : en_attente (laissé par le client, pas encore lu) → publie ou masque.
 * L'admin peut revenir sur sa décision ; seul un avis publié peut figurer sur l'accueil.
 */
export const STATUTS_AVIS = ['en_attente', 'publie', 'masque'] as const;
export type StatutAvis = (typeof STATUTS_AVIS)[number];

/** Avis affichés au plus sur l'accueil (trois colonnes sur ordinateur). */
export const MAX_AVIS_ACCUEIL = 6;

/** Avis affichés au plus sur la page d'un produit, les plus récents (la moyenne les compte tous). */
export const MAX_AVIS_PRODUIT = 12;

export const LONGUEUR_MIN_COMMENTAIRE = 10;
export const LONGUEUR_MAX_COMMENTAIRE = 1000;
