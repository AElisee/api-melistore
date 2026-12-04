/**
 * Périodes du tableau de bord : les 7 ou 30 derniers jours (aujourd'hui compris), ou les 12 derniers
 * mois (le mois en cours compris). Chacune est comparée à la période de même durée qui la précède.
 */
export const PERIODES = ['7j', '30j', '12m'] as const;
export type Periode = (typeof PERIODES)[number];

export type Unite = 'jour' | 'mois';

export const DUREES: Record<Periode, { unite: Unite; nombre: number }> = {
  '7j': { unite: 'jour', nombre: 7 },
  '30j': { unite: 'jour', nombre: 30 },
  '12m': { unite: 'mois', nombre: 12 },
};

/** Produits listés dans « Meilleures ventes ». */
export const NOMBRE_MEILLEURES_VENTES = 5;

/** Commandes listées dans « Commandes en attente » (les plus anciennes d'abord). */
export const NOMBRE_COMMANDES_EN_ATTENTE = 5;
