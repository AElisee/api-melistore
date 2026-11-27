import { randomInt } from 'node:crypto';
import { QUANTITE_MAX_PAR_LIGNE } from '../boutique/constantes.js';
import { formatPrix } from '../boutique/regles.js';
import type { ModeRemise, Statut } from './constantes.js';

/**
 * Règles des commandes, sans base de données (testées dans `regles.spec.ts`).
 * Les écrans Panier et Commande du front vérifient les mêmes règles ; l'API les revérifie.
 */

// Référence courte communiquée au client, sans caractères ambigus (0/O, 1/I).
const ALPHABET_REFERENCE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** « CMD-H9XC3B ». */
export const nouvelleReference = () =>
  `CMD-${Array.from({ length: 6 }, () => ALPHABET_REFERENCE[randomInt(ALPHABET_REFERENCE.length)]).join('')}`;

/** Article demandé par le panier : le prix vient du catalogue, jamais du navigateur. */
export type LigneDemandee = {
  produitId: string;
  declinaisonId?: string;
  quantite: number;
};

/** Article figé dans la commande : modifier ou supprimer le produit ne le change pas. */
export type LigneCommande = {
  produitId: string;
  declinaisonId: string | null;
  nom: string;
  /** Nom de la déclinaison choisie, `null` si le produit n'en a pas. */
  declinaison: string | null;
  /** En francs CFA, au moment de la commande. */
  prixUnitaire: number;
  quantite: number;
};

/** Produit du catalogue tel que lu (et verrouillé) au moment de la commande. */
export type ProduitCommandable = {
  id: string;
  nom: string;
  prix: number;
  stock: number;
  masque: boolean;
  declinaisons: { id: string; nom: string; stock: number }[];
};

const cleLigne = (ligne: Pick<LigneDemandee, 'produitId' | 'declinaisonId'>) =>
  `${ligne.produitId}:${ligne.declinaisonId ?? ''}`;

/** Le même article (produit + déclinaison) demandé sur plusieurs lignes. */
export const erreursLignesEnDouble = (lignes: LigneDemandee[]) => {
  const vues = new Set<string>();
  const erreurs: string[] = [];
  for (const ligne of lignes) {
    const cle = cleLigne(ligne);
    if (vues.has(cle)) {
      erreurs.push(
        `L'article « ${ligne.produitId}${ligne.declinaisonId ? ` / ${ligne.declinaisonId}` : ''} » ` +
          'apparaît sur plusieurs lignes : regroupez les quantités.',
      );
    }
    vues.add(cle);
  }
  return erreurs;
};

/**
 * Lignes figées (nom et prix du catalogue), ou chaque écart constaté. Le stock exact n'est jamais
 * révélé au-delà de `QUANTITE_MAX_PAR_LIGNE`, comme dans la boutique.
 */
export const resoudreLignes = (
  demandees: LigneDemandee[],
  produits: Map<string, ProduitCommandable>,
): { lignes: LigneCommande[] } | { erreurs: string[] } => {
  const erreurs: string[] = [];
  const lignes: LigneCommande[] = [];
  for (const ligne of demandees) {
    const produit = produits.get(ligne.produitId);
    if (!produit || produit.masque) {
      erreurs.push(
        produit
          ? `« ${produit.nom} » n'est plus en vente : retirez-le du panier.`
          : `Le produit « ${ligne.produitId} » n'existe plus : retirez-le du panier.`,
      );
      continue;
    }

    let declinaison: ProduitCommandable['declinaisons'][number] | null = null;
    if (produit.declinaisons.length) {
      if (!ligne.declinaisonId) {
        erreurs.push(
          `Choisissez un modèle de « ${produit.nom} » (${produit.declinaisons.map((d) => d.nom).join(', ')}).`,
        );
        continue;
      }
      declinaison =
        produit.declinaisons.find((d) => d.id === ligne.declinaisonId) ?? null;
      if (!declinaison) {
        erreurs.push(
          `Le modèle choisi de « ${produit.nom} » n'existe plus : retirez-le du panier et choisissez-en un autre.`,
        );
        continue;
      }
    } else if (ligne.declinaisonId) {
      erreurs.push(
        `« ${produit.nom} » n'a plus de modèles au choix : retirez-le du panier et ajoutez-le à nouveau.`,
      );
      continue;
    }

    const nom = declinaison ? `${produit.nom} · ${declinaison.nom}` : produit.nom;
    const stock = declinaison ? declinaison.stock : produit.stock;
    if (stock === 0) {
      erreurs.push(`« ${nom} » est épuisé : retirez-le du panier.`);
      continue;
    }
    if (ligne.quantite > stock) {
      erreurs.push(
        `Il ne reste que ${Math.min(stock, QUANTITE_MAX_PAR_LIGNE)} « ${nom} » : ` +
          `${ligne.quantite} demandé${ligne.quantite > 1 ? 's' : ''}.`,
      );
      continue;
    }
    lignes.push({
      produitId: produit.id,
      declinaisonId: declinaison?.id ?? null,
      nom: produit.nom,
      declinaison: declinaison?.nom ?? null,
      prixUnitaire: produit.prix,
      quantite: ligne.quantite,
    });
  }
  return erreurs.length ? { erreurs } : { lignes };
};

export const sousTotal = (
  lignes: Pick<LigneCommande, 'prixUnitaire' | 'quantite'>[],
) => lignes.reduce((somme, l) => somme + l.prixUnitaire * l.quantite, 0);

export type ZoneLivraison = { destination: string; frais: number };

/** Ce que la boutique propose pour la remise (paramètres). */
export type OffreRemise = {
  zones: ZoneLivraison[];
  retraitActif: boolean;
  /** `null` : l'adresse est communiquée à la confirmation. */
  adresseRetrait: string | null;
};

/**
 * Remise demandée : frais tirés des paramètres (jamais du navigateur), ou chaque écart.
 * `destination` est l'une des zones de livraison de la boutique. Pour un retrait, `adresse` est
 * l'adresse du retrait au moment de la commande (figée, comme les frais).
 */
export const resoudreRemise = (
  offre: OffreRemise,
  demande: { mode: ModeRemise; destination?: string; adresse?: string },
):
  | { fraisLivraison: number; destination: string | null; adresse: string | null }
  | { erreurs: string[] } => {
  const erreurs: string[] = [];

  if (demande.mode === 'retrait') {
    if (!offre.retraitActif) {
      erreurs.push(
        offre.zones.length
          ? 'La boutique ne propose pas le retrait : choisissez la livraison.'
          : 'La boutique ne propose pas le retrait.',
      );
    }
    if (demande.destination) {
      erreurs.push('Pas de zone de livraison pour un retrait en boutique.');
    }
    if (demande.adresse) {
      erreurs.push("Pas d'adresse de livraison pour un retrait en boutique.");
    }
    return erreurs.length
      ? { erreurs }
      : {
          fraisLivraison: 0,
          destination: null,
          adresse: offre.adresseRetrait?.trim() || null,
        };
  }

  const zone = demande.destination
    ? offre.zones.find((z) => z.destination === demande.destination)
    : undefined;
  if (!offre.zones.length) {
    erreurs.push(
      offre.retraitActif
        ? 'La boutique ne livre pas encore : choisissez le retrait en boutique.'
        : 'La boutique ne livre pas encore.',
    );
  } else if (!demande.destination) {
    erreurs.push('Choisissez la zone de livraison.');
  } else if (!zone) {
    erreurs.push(
      `La boutique ne livre pas à « ${demande.destination} » : choisissez parmi ${offre.zones.map((z) => z.destination).join(', ')}.`,
    );
  }
  if (!demande.adresse || demande.adresse.length < 5) {
    erreurs.push(
      "Indiquez l'adresse de livraison ou un repère précis (5 caractères au moins).",
    );
  }
  return erreurs.length || !zone
    ? { erreurs }
    : {
        fraisLivraison: zone.frais,
        destination: zone.destination,
        adresse: demande.adresse!,
      };
};

/** Le total a changé depuis que le client l'a vu : message du refus (409). */
export const messageTotalChange = (total: number, attendu: number) =>
  `Le total de votre commande est maintenant de ${formatPrix(total)} (et non ${formatPrix(attendu)}) : ` +
  'un prix ou des frais de livraison ont changé, vérifiez votre panier avant de confirmer.';

const PHRASES_STATUT: Record<Statut, string> = {
  en_attente: 'est en attente',
  en_preparation: 'est déjà en préparation',
  prete: 'est déjà expédiée ou prête au retrait',
  livree: 'est déjà livrée ou retirée',
  annulee: 'a été annulée',
};

/** Refus d'un changement de statut : dit où en est la commande. */
export const conflitStatut = (
  reference: string,
  statut: Statut,
  action: string,
) =>
  `La commande ${reference} ${PHRASES_STATUT[statut]} : elle ne peut pas être ${action}.`;

/** Zones de livraison en double (même nom, accents et majuscules ignorés). */
export const erreursZones = (zones: ZoneLivraison[]) => {
  const vues = new Map<string, string>();
  const erreurs: string[] = [];
  for (const { destination } of zones) {
    const cle = destination
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/\s+/g, ' ');
    const jumelle = vues.get(cle);
    if (jumelle !== undefined) {
      erreurs.push(
        `Deux zones de livraison portent le même nom : « ${jumelle} » et « ${destination} ».`,
      );
    } else vues.set(cle, destination);
  }
  return erreurs;
};
