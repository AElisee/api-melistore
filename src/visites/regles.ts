import { createHash } from 'node:crypto';
import { DUREES, type Periode } from '../tableau-de-bord/constantes.js';
import {
  agregerVisites,
  cleJour,
  intervalles,
  type JourVisites,
} from '../tableau-de-bord/regles.js';

/**
 * Règles du comptage des visiteurs, sans base de données (testées dans `regles.spec.ts`).
 */

/** Robots, aperçus de liens et outils en ligne de commande : jamais comptés comme visiteurs. */
const MOTIF_ROBOT =
  /bot|crawl|spider|slurp|archiver|facebookexternalhit|whatsapp|telegram|preview|headless|lighthouse|pagespeed|curl|wget|python|java\/|okhttp|axios|node-fetch|undici|postman|insomnia/i;

/** Vrai si la requête ne vient pas d'une personne : navigateur absent ou robot. */
export const estRobot = (navigateur: string | undefined) =>
  !navigateur?.trim() || MOTIF_ROBOT.test(navigateur);

/** Empreinte anonyme d'un visiteur pour la journée du sel. */
export const empreinte = (sel: string, ip: string, navigateur: string) =>
  createHash('sha256').update(`${sel}\n${ip}\n${navigateur}`).digest('hex');

const JOUR_MS = 86_400_000;

/** Jours de `premier` à `dernier` compris (« 2026-12-03 »), du plus ancien au plus récent. */
const joursEntre = (premier: string, dernier: string) => {
  const jours: string[] = [];
  const fin = Date.parse(`${dernier}T00:00:00Z`);
  for (let t = Date.parse(`${premier}T00:00:00Z`); t <= fin; t += JOUR_MS)
    jours.push(new Date(t).toISOString().slice(0, 10));
  return jours;
};

const veille = (jour: string) =>
  new Date(Date.parse(`${jour}T00:00:00Z`) - JOUR_MS)
    .toISOString()
    .slice(0, 10);

/**
 * Jours de la période (aujourd'hui compris) et de la précédente. Sur 12 mois : du premier jour du
 * mois le plus ancien jusqu'à aujourd'hui, et les 12 mois entiers d'avant.
 */
export const joursDesPeriodes = (periode: Periode, maintenant: Date) => {
  const { courants, precedents } = intervalles(periode, maintenant);
  if (DUREES[periode].unite === 'jour') return { courants, precedents };
  const debutCourant = `${courants[0]}-01`;
  return {
    courants: joursEntre(debutCourant, cleJour(maintenant)),
    precedents: joursEntre(`${precedents[0]}-01`, veille(debutCourant)),
  };
};

const arrondi = (n: number) => Math.round(n * 10) / 10;

/**
 * Chiffres de la page « Visites ». `depuis` est le premier jour compté (toutes périodes) : les jours
 * d'avant ne comptent pas dans les moyennes, sans quoi des zéros les feraient baisser. Une moyenne
 * est `null` quand aucun jour de la période n'a été compté.
 */
export const statistiquesVisites = (
  periode: Periode,
  maintenant: Date,
  jours: JourVisites[],
  depuis: string | null,
) => {
  const { parCle, courant, precedent } = agregerVisites(
    periode,
    maintenant,
    jours,
  );
  const parJour = new Map(jours.map((j) => [j.jour.slice(0, 10), j.visiteurs]));
  const visiteursDu = (jour: string) => parJour.get(jour) ?? 0;
  const comptes = (liste: string[]) =>
    depuis ? liste.filter((j) => j >= depuis) : [];
  const moyenne = (liste: string[]) =>
    liste.length
      ? arrondi(liste.reduce((n, j) => n + visiteursDu(j), 0) / liste.length)
      : null;

  const periodes = joursDesPeriodes(periode, maintenant);
  const courants = comptes(periodes.courants);

  // Le plus fréquenté ; à égalité, le plus récent.
  let meilleurJour: JourVisites | null = null;
  for (const jour of courants) {
    const visiteurs = visiteursDu(jour);
    if (visiteurs && visiteurs >= (meilleurJour?.visiteurs ?? 0))
      meilleurJour = { jour, visiteurs };
  }

  const aujourdhui = cleJour(maintenant);
  return {
    visiteurs: { courant, precedent },
    moyenneParJour: {
      courant: moyenne(courants),
      precedent: moyenne(comptes(periodes.precedents)),
    },
    meilleurJour,
    aujourdhui: visiteursDu(aujourdhui),
    hier: visiteursDu(veille(aujourdhui)),
    serie: [...parCle].map(([cle, visiteurs]) => ({ cle, visiteurs })),
    jours: courants.map((jour) => ({ jour, visiteurs: visiteursDu(jour) })),
  };
};
