import { IsIn, IsOptional } from 'class-validator';
import type { ModeRemise } from '../../commandes/constantes.js';
import { PERIODES, type Periode, type Unite } from '../constantes.js';

export class TableauDeBordRequeteDto {
  /** 7 derniers jours, 30 derniers jours (par défaut) ou 12 derniers mois. */
  @IsOptional()
  @IsIn(PERIODES, {
    message: `La période doit être l'une de : ${PERIODES.join(', ')}.`,
  })
  periode: Periode = '30j';
}

export class VentesDto {
  /** Commandes non annulées passées sur la période. @example 12 */
  commandes: number;

  /** Leur total (frais de livraison compris), en francs CFA. @example 540000 */
  montant: number;
}

export class ComparaisonDto {
  courant: number;
  /** Même durée, juste avant la période. */
  precedent: number;
}

export class PointSerieDto extends VentesDto {
  /** Jour (« 2026-12-03 ») ou mois (« 2026-12 ») de la boutique. */
  cle: string;

  /** Visiteurs uniques du jour ; pour un mois, la somme de ceux de chaque jour. */
  visiteurs: number;
}

export class ATraiterDto {
  /** Commandes à expédier ou à préparer pour le retrait. */
  enAttente: number;

  /** Expédiées ou prêtes au retrait, pas encore remises. */
  pretes: number;

  /** Commandes non annulées pas encore payées. */
  aEncaisser: number;

  /** Avis laissés par les clients, pas encore modérés. */
  avisARelire: number;

  /** Produits (masqués compris) dont le stock, ou celui d'une déclinaison, est à zéro. */
  stockEpuise: number;

  /** Produits sous leur seuil de stock faible, sans être épuisés. */
  stockFaible: number;
}

export class CommandeEnAttenteDto {
  id: string;

  /** @example "CMD-271126-001" */
  reference: string;

  /** @example "Awa" */
  prenom: string;

  /** @example "Koné" */
  nom: string;

  total: number;

  nombreArticles: number;

  mode: ModeRemise;

  creeLe: Date;
}

export class MeilleureVenteDto {
  produitId: string;

  /** Nom figé dans la commande la plus récente. */
  nom: string;

  /** Articles vendus sur la période. */
  quantite: number;

  /** Montant de ces articles (sans frais de livraison), en francs CFA. */
  montant: number;

  /** URL de la première photo actuelle, `null` si le produit a été supprimé. */
  photo: string | null;

  /** Le produit existe, n'est pas masqué ni épuisé : sa fiche s'ouvre dans la boutique. */
  enVente: boolean;
}

export class TableauDeBordDto {
  periode: Periode;

  /** Unité des points de `serie`. */
  unite: Unite;

  ventes: VentesDto;

  /** Ventes de la période de même durée qui précède. */
  ventesPrecedentes: VentesDto;

  /** Un point par jour ou par mois, du plus ancien au plus récent (le dernier est en cours). */
  serie: PointSerieDto[];

  /** Ce qui attend l'admin, quelle que soit la période. */
  aTraiter: ATraiterDto;

  /** Les plus anciennes commandes en attente. */
  commandesEnAttente: CommandeEnAttenteDto[];

  meilleuresVentes: MeilleureVenteDto[];
}
