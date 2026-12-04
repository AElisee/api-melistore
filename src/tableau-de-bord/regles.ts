import { FUSEAU_BOUTIQUE } from '../commandes/constantes.js';
import type { LigneCommande } from '../commandes/regles.js';
import {
  DUREES,
  NOMBRE_MEILLEURES_VENTES,
  type Periode,
} from './constantes.js';

/**
 * Règles du tableau de bord, sans base de données (testées dans `regles.spec.ts`).
 * Les jours et les mois sont ceux de la boutique (`FUSEAU_BOUTIQUE`), pas ceux du serveur.
 */

const JOUR_MS = 86_400_000;

const FORMAT_JOUR = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSEAU_BOUTIQUE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** « 2026-12-03 » : jour de `date` à l'heure de la boutique. */
export const cleJour = (date: Date) => FORMAT_JOUR.format(date);

/** « 2026-12 » : mois de `date` à l'heure de la boutique. */
export const cleMois = (date: Date) => cleJour(date).slice(0, 7);

/**
 * Clés des intervalles de la période (jours ou mois, du plus ancien au plus récent, le dernier étant
 * celui de `maintenant`) et de la période de même durée qui la précède.
 */
export const intervalles = (periode: Periode, maintenant: Date) => {
  const { unite, nombre } = DUREES[periode];
  const [annee, mois, jour] = cleJour(maintenant).split('-').map(Number);
  const cles = Array.from({ length: 2 * nombre }, (_, i) => {
    const recul = 2 * nombre - 1 - i;
    return unite === 'jour'
      ? new Date(Date.UTC(annee, mois - 1, jour) - recul * JOUR_MS)
          .toISOString()
          .slice(0, 10)
      : new Date(Date.UTC(annee, mois - 1 - recul, 1))
          .toISOString()
          .slice(0, 7);
  });
  return { precedents: cles.slice(0, nombre), courants: cles.slice(nombre) };
};

/**
 * Date à partir de laquelle lire la base : un peu avant le premier intervalle de la période
 * précédente. Les lignes lues en trop tombent hors des clés et sont ignorées.
 */
export const debutLecture = (periode: Periode, maintenant: Date) => {
  const { unite, nombre } = DUREES[periode];
  const jours = unite === 'jour' ? 2 * nombre + 1 : (2 * nombre + 1) * 31;
  return new Date(maintenant.getTime() - jours * JOUR_MS);
};

export type CommandeVendue = {
  creeLe: Date;
  /** Montant payé par le client (frais de livraison compris), en francs CFA. */
  total: number;
  lignes: Pick<
    LigneCommande,
    'produitId' | 'nom' | 'prixUnitaire' | 'quantite'
  >[];
};

export type Ventes = { commandes: number; montant: number };

export type PointSerie = Ventes & {
  /** « 2026-12-03 » (jour) ou « 2026-12 » (mois). */
  cle: string;
};

export type MeilleureVente = {
  produitId: string;
  /** Nom figé dans la commande la plus récente. */
  nom: string;
  quantite: number;
  montant: number;
};

/**
 * Ventes de la période (commandes non annulées, à passer triées de la plus ancienne à la plus
 * récente) : un point par jour ou par mois, totaux de la période et de la précédente, et produits
 * les plus vendus (en quantité, puis en montant) sur la période.
 */
export const agregerVentes = (
  periode: Periode,
  maintenant: Date,
  commandes: CommandeVendue[],
) => {
  const { courants, precedents } = intervalles(periode, maintenant);
  const cle = DUREES[periode].unite === 'jour' ? cleJour : cleMois;
  const points = new Map<string, PointSerie>(
    courants.map((c) => [c, { cle: c, commandes: 0, montant: 0 }]),
  );
  const avant = new Set(precedents);
  const courant: Ventes = { commandes: 0, montant: 0 };
  const precedent: Ventes = { commandes: 0, montant: 0 };
  const produits = new Map<string, MeilleureVente>();

  for (const commande of commandes) {
    const k = cle(commande.creeLe);
    const point = points.get(k);
    if (point) {
      point.commandes++;
      point.montant += commande.total;
      courant.commandes++;
      courant.montant += commande.total;
      for (const l of commande.lignes) {
        const produit = produits.get(l.produitId) ?? {
          produitId: l.produitId,
          nom: l.nom,
          quantite: 0,
          montant: 0,
        };
        produit.nom = l.nom;
        produit.quantite += l.quantite;
        produit.montant += l.prixUnitaire * l.quantite;
        produits.set(l.produitId, produit);
      }
    } else if (avant.has(k)) {
      precedent.commandes++;
      precedent.montant += commande.total;
    }
  }

  const meilleuresVentes = [...produits.values()]
    .sort((a, b) => b.quantite - a.quantite || b.montant - a.montant)
    .slice(0, NOMBRE_MEILLEURES_VENTES);

  return { serie: [...points.values()], courant, precedent, meilleuresVentes };
};

/** Visiteurs uniques d'un jour de la boutique, tels que gardés par le module `visites`. */
export type JourVisites = { jour: string; visiteurs: number };

/**
 * Visiteurs de chaque point de la période et totaux de la période et de la précédente. Sur 12 mois,
 * un point additionne les visiteurs uniques de chaque jour du mois : quelqu'un revenu deux jours
 * différents compte deux fois.
 */
export const agregerVisites = (
  periode: Periode,
  maintenant: Date,
  jours: JourVisites[],
) => {
  const { courants, precedents } = intervalles(periode, maintenant);
  const parMois = DUREES[periode].unite === 'mois';
  const parCle = new Map(courants.map((c) => [c, 0]));
  const avant = new Set(precedents);
  let courant = 0;
  let precedent = 0;
  for (const { jour, visiteurs } of jours) {
    const k = parMois ? jour.slice(0, 7) : jour.slice(0, 10);
    const point = parCle.get(k);
    if (point !== undefined) {
      parCle.set(k, point + visiteurs);
      courant += visiteurs;
    } else if (avant.has(k)) {
      precedent += visiteurs;
    }
  }
  return { parCle, courant, precedent };
};
