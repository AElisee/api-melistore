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
 * - `hero-decor` : couche décorative détourée (PNG/WebP transparent) qui défile plus vite que la photo.
 */
export const EMPLACEMENTS_IMAGE = ['logo', 'hero-fond', 'hero-decor'] as const;
export type EmplacementImage = (typeof EMPLACEMENTS_IMAGE)[number];

export const LIBELLES_EMPLACEMENTS: Record<EmplacementImage, string> = {
  logo: 'le logo',
  'hero-fond': 'la photo du hero',
  'hero-decor': 'le décor du hero',
};

/** Taille maximale d'une image envoyée (le front les réduit avant l'envoi). */
export const TAILLE_MAX_IMAGE = 5 * 1024 * 1024;
