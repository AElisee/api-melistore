/** Photos au plus par produit (la première est le visuel principal, la deuxième s'affiche au survol). */
export const MAX_PHOTOS = 4;

/** Déclinaisons au plus par produit (tailles, longueurs, métaux…). */
export const MAX_DECLINAISONS = 30;

/** Alerte « stock faible » par défaut, en nombre de pièces restantes. */
export const SEUIL_STOCK_FAIBLE_DEFAUT = 3;

/**
 * Quantité maximale annoncée à la boutique par produit ou déclinaison : la boutique limite le
 * panier sans connaître le stock exact (information réservée à l'admin).
 */
export const QUANTITE_MAX_PAR_LIGNE = 10;

/** Produits mis en avant sur l'accueil (section « La sélection »). */
export const MAX_MIS_EN_AVANT = 10;

export const NIVEAUX_STOCK = ['ok', 'faible', 'epuise'] as const;
export type NiveauStock = (typeof NIVEAUX_STOCK)[number];

export const TRIS_PUBLICS = [
  'defaut',
  'recent',
  'prix-asc',
  'prix-desc',
] as const;
export type TriPublic = (typeof TRIS_PUBLICS)[number];

export const TRIS_ADMIN = [...TRIS_PUBLICS, 'nom', 'stock'] as const;
export type TriAdmin = (typeof TRIS_ADMIN)[number];

export const VISIBILITES = ['visibles', 'masques'] as const;
export type Visibilite = (typeof VISIBILITES)[number];
