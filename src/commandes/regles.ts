import { QUANTITE_MAX_PAR_LIGNE } from '../boutique/constantes.js';
import { formatPrix } from '../boutique/regles.js';
import { FUSEAU_BOUTIQUE, type ModeRemise, type Statut } from './constantes.js';

/**
 * Règles des commandes, sans base de données (testées dans `regles.spec.ts`).
 * Les écrans Panier et Commande du front vérifient les mêmes règles ; l'API les revérifie.
 */

const FORMAT_JOUR = new Intl.DateTimeFormat('fr-FR', {
  timeZone: FUSEAU_BOUTIQUE,
  day: '2-digit',
  month: '2-digit',
  year: '2-digit',
});

/** « 271126 » pour le 27 novembre 2026 : jour, mois et année, à l'heure de la boutique. */
export const jourReference = (date: Date) => {
  const parties = Object.fromEntries(
    FORMAT_JOUR.formatToParts(date).map((p) => [p.type, p.value]),
  );
  return `${parties.day}${parties.month}${parties.year}`;
};

/** « CMD-271126-001 » : `numero`-ième commande du jour, sur trois chiffres au moins. */
export const referenceCommande = (jour: string, numero: number) =>
  `CMD-${jour}-${String(numero).padStart(3, '0')}`;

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

    const nom = declinaison
      ? `${produit.nom} · ${declinaison.nom}`
      : produit.nom;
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

/** Point GPS partagé par le client à la commande (degrés décimaux ; précision en mètres). */
export type Position = {
  latitude: number;
  longitude: number;
  /** Rayon d'incertitude annoncé par le téléphone, `null` s'il n'en donne pas. */
  precision: number | null;
};

/** Ce que la boutique propose pour la remise (paramètres). */
export type OffreRemise = {
  /** Livraison à domicile : le client indique où il se trouve, les frais sont fixés à la confirmation. */
  livraisonActive: boolean;
  retraitActif: boolean;
  /** `null` : l'adresse est communiquée à la confirmation. */
  adresseRetrait: string | null;
};

/** Position arrondie au dixième de mètre près (6 décimales), précision en mètres entiers. */
const arrondirPosition = (p: Position): Position => ({
  latitude: Math.round(p.latitude * 1e6) / 1e6,
  longitude: Math.round(p.longitude * 1e6) / 1e6,
  precision: p.precision == null ? null : Math.round(p.precision),
});

/**
 * Remise demandée, ou chaque écart. Livraison : le client dit où il se trouve (commune ou quartier,
 * adresse ou repère, et sa position GPS s'il la partage) ; les frais restent `null` jusqu'à ce que la
 * boutique les fixe en confirmant. Retrait : sans frais, `adresse` est l'adresse du retrait au moment
 * de la commande (figée).
 */
export const resoudreRemise = (
  offre: OffreRemise,
  demande: {
    mode: ModeRemise;
    destination?: string;
    adresse?: string;
    position?: Position;
  },
):
  | {
      fraisLivraison: number | null;
      destination: string | null;
      adresse: string | null;
      position: Position | null;
    }
  | { erreurs: string[] } => {
  const erreurs: string[] = [];

  if (demande.mode === 'retrait') {
    if (!offre.retraitActif) {
      erreurs.push(
        offre.livraisonActive
          ? 'La boutique ne propose pas le retrait : choisissez la livraison.'
          : 'La boutique ne propose pas le retrait.',
      );
    }
    if (demande.destination) {
      erreurs.push('Pas de commune de livraison pour un retrait en boutique.');
    }
    if (demande.adresse) {
      erreurs.push("Pas d'adresse de livraison pour un retrait en boutique.");
    }
    if (demande.position) {
      erreurs.push('Pas de position de livraison pour un retrait en boutique.');
    }
    return erreurs.length
      ? { erreurs }
      : {
          fraisLivraison: 0,
          destination: null,
          adresse: offre.adresseRetrait?.trim() || null,
          position: null,
        };
  }

  if (!offre.livraisonActive) {
    erreurs.push(
      offre.retraitActif
        ? 'La boutique ne livre pas : choisissez le retrait en boutique.'
        : 'La boutique ne livre pas.',
    );
  }
  if (!demande.destination || demande.destination.length < 2) {
    erreurs.push('Indiquez la commune ou le quartier de livraison.');
  }
  if (!demande.adresse || demande.adresse.length < 5) {
    erreurs.push(
      "Indiquez l'adresse de livraison ou un repère précis (5 caractères au moins).",
    );
  }
  return erreurs.length
    ? { erreurs }
    : {
        fraisLivraison: null,
        destination: demande.destination!,
        adresse: demande.adresse!,
        position: demande.position ? arrondirPosition(demande.position) : null,
      };
};

/** Le total a changé depuis que le client l'a vu : message du refus (409). */
export const messageTotalChange = (total: number, attendu: number) =>
  `Le total de votre commande est maintenant de ${formatPrix(total)} (et non ${formatPrix(attendu)}) : ` +
  'un prix a changé, vérifiez votre panier avant de confirmer.';

const PHRASES_STATUT: Record<Statut, string> = {
  en_attente: 'est en attente',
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

/**
 * Refus de fixer les frais de livraison d'une commande, `null` s'ils peuvent l'être : seulement pour
 * une livraison en attente et pas encore payée (le montant encaissé ne doit plus changer).
 */
export const refusFrais = (commande: {
  reference: string;
  mode: ModeRemise;
  statut: Statut;
  payee: boolean;
}) => {
  if (commande.mode === 'retrait') {
    return `La commande ${commande.reference} est à retirer en boutique : elle n'a pas de frais de livraison.`;
  }
  if (commande.statut !== 'en_attente') {
    return `La commande ${commande.reference} ${PHRASES_STATUT[commande.statut]} : ses frais de livraison ne peuvent plus changer.`;
  }
  if (commande.payee) {
    return `La commande ${commande.reference} est déjà payée : ses frais de livraison ne peuvent plus changer.`;
  }
  return null;
};
