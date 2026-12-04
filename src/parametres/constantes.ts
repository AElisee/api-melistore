/** Pages de la boutique qui peuvent figurer dans le menu, dans l'ordre par défaut. */
export const PAGES = [
  'accueil',
  'boutique',
  'tendance',
  'a-propos',
  'contact',
] as const;
export type Page = (typeof PAGES)[number];

/** Chemin de chaque page côté front. */
export const CHEMINS_PAGES: Record<Page, string> = {
  accueil: '/',
  boutique: '/boutique',
  tendance: '/tendance',
  'a-propos': '/a-propos',
  contact: '/contact',
};

/**
 * Emplacements d'image paramétrables :
 * - `logo` : logo de l'en-tête (le nom de la boutique s'affiche s'il n'y en a pas) ;
 * - `hero-fond` : grande photo du hero ;
 * - `hero-decor` : couche décorative détourée (PNG/WebP transparent) qui défile plus vite que la photo ;
 * - `boutique-1` à `boutique-3` : photos de la boutique, sous le plan de la page Contact.
 */
export const EMPLACEMENTS_IMAGE = [
  'logo',
  'hero-fond',
  'hero-decor',
  'boutique-1',
  'boutique-2',
  'boutique-3',
] as const;
export type EmplacementImage = (typeof EMPLACEMENTS_IMAGE)[number];

export const LIBELLES_EMPLACEMENTS: Record<EmplacementImage, string> = {
  logo: 'le logo',
  'hero-fond': 'la photo du hero',
  'hero-decor': 'le décor du hero',
  'boutique-1': 'la photo 1 de la boutique',
  'boutique-2': 'la photo 2 de la boutique',
  'boutique-3': 'la photo 3 de la boutique',
};

/** Photos de la boutique, dans l'ordre d'affichage. */
export const EMPLACEMENTS_PHOTOS_BOUTIQUE = [
  'boutique-1',
  'boutique-2',
  'boutique-3',
] as const satisfies readonly EmplacementImage[];

/** Taille maximale d'une image envoyée (le front les réduit avant l'envoi). */
export const TAILLE_MAX_IMAGE = 5 * 1024 * 1024;

/** Jours de la semaine, dans l'ordre d'affichage des horaires. */
export const JOURS = [
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
  'dimanche',
] as const;
export type Jour = (typeof JOURS)[number];

/** Réseaux sociaux proposés dans l'admin, dans l'ordre d'affichage. */
export const RESEAUX_SOCIAUX = [
  'facebook',
  'instagram',
  'tiktok',
  'pinterest',
  'snapchat',
] as const;
export type ReseauSocial = (typeof RESEAUX_SOCIAUX)[number];
