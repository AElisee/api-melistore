import { ComparaisonDto } from '../../tableau-de-bord/dto/tableau-de-bord.dto.js';
import type { Periode, Unite } from '../../tableau-de-bord/constantes.js';

export { TableauDeBordRequeteDto as VisitesRequeteDto } from '../../tableau-de-bord/dto/tableau-de-bord.dto.js';

export class MoyenneDto {
  /** Visiteurs par jour sur la période, arrondi au dixième ; `null` si aucun jour n'y a été compté. */
  courant: number | null;

  /** Même durée, juste avant la période. */
  precedent: number | null;
}

export class JourVisitesDto {
  /** « 2026-12-03 », jour de la boutique. */
  jour: string;

  visiteurs: number;
}

export class PointVisitesDto {
  /** Jour (« 2026-12-03 ») ou mois (« 2026-12 ») de la boutique. */
  cle: string;

  /** Visiteurs uniques du jour ; pour un mois, la somme de ceux de chaque jour. */
  visiteurs: number;
}

export class VisitesDto {
  periode: Periode;

  /** Unité des points de `serie`. */
  unite: Unite;

  /** Premier jour où des visiteurs ont été comptés, `null` si aucun ne l'a encore été. */
  depuis: string | null;

  /** Somme des visiteurs uniques de chaque jour, sur la période et sur la précédente. */
  visiteurs: ComparaisonDto;

  /** Les jours d'avant `depuis` n'y comptent pas. */
  moyenneParJour: MoyenneDto;

  /** Jour le plus fréquenté de la période (le plus récent à égalité), `null` sans visiteur. */
  meilleurJour: JourVisitesDto | null;

  /** Visiteurs du jour, en cours. */
  aujourdhui: number;

  hier: number;

  /** Un point par jour ou par mois, du plus ancien au plus récent (le dernier est en cours). */
  serie: PointVisitesDto[];

  /**
   * Chaque jour de la période depuis `depuis`, même sur 12 mois, du plus ancien à aujourd'hui
   * (vide si aucun jour n'a été compté).
   */
  jours: JourVisitesDto[];
}
