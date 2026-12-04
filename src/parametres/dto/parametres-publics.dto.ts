import type { Jour, Page, ReseauSocial } from '../constantes.js';

export class ElementMenuPublicDto {
  page: Page;
  libelle: string;
  /** Chemin de la page côté front, ex. `/boutique`. */
  chemin: string;
  visible: boolean;
}

export class ImagePubliqueDto {
  /** Chemin de l'image, relatif à l'URL de l'API (`/parametres/images/logo?v=…`). */
  url: string;
  largeur: number;
  hauteur: number;
  texteAlternatif: string;
}

export class BoutonHeroDto {
  libelle: string;
  page: Page;
  chemin: string;
}

export class HeroDto {
  surtitre: string | null;
  /** Le passage entre astérisques s'affiche en italique. */
  titre: string;
  texte: string | null;
  /** `null` quand le libellé du bouton est vide. */
  bouton: BoutonHeroDto | null;
  /** Page du bouton, même quand il est masqué (pour le formulaire admin). */
  boutonPage: Page;
  imageFond: ImagePubliqueDto | null;
  imageDecor: ImagePubliqueDto | null;
}

export class RetraitDto {
  actif: boolean;
  /** `null` : l'adresse est communiquée à la confirmation. */
  adresse: string | null;
}

/** Modes de remise proposés à la commande. Ni livraison ni retrait : pas de commande en ligne. */
export class LivraisonDto {
  /** Livraison à domicile : le client indique où il se trouve, les frais sont fixés à la confirmation. */
  active: boolean;
  retrait: RetraitDto;
}

/** Où trouver la boutique ; chaque champ est `null` tant qu'il n'est pas renseigné. */
export class LocalisationDto {
  adresse: string | null;
  ville: string | null;
  pays: string | null;
  /** Repère pour trouver la boutique. */
  indications: string | null;
  /** Lien vers une carte (Google Maps…). */
  lienCarte: string | null;
}

export class ReseauPublicDto {
  reseau: ReseauSocial;
  /** @example "https://instagram.com/melistore" */
  url: string;
}

export class ContactDto {
  telephone: string | null;
  /** Ligne fixe de la boutique. */
  telephoneFixe: string | null;
  whatsapp: string | null;
  email: string | null;
  /** Réseaux renseignés seulement, dans l'ordre d'affichage. */
  reseaux: ReseauPublicDto[];
}

export class HoraireJourDto {
  jour: Jour;
  ouvert: boolean;
  /** `HH:MM` ; gardée quand le jour est fermé (pour le formulaire admin). @example "09:00" */
  ouverture: string | null;
  /** @example "19:00" */
  fermeture: string | null;
}

/** Tout ce que la boutique affiche dans l'en-tête et le hero. */
export class ParametresPublicsDto {
  nomBoutique: string;
  logo: ImagePubliqueDto | null;
  /** Toutes les entrées, dans l'ordre ; le front n'affiche que celles qui sont visibles. */
  menu: ElementMenuPublicDto[];
  hero: HeroDto;
  livraison: LivraisonDto;
  localisation: LocalisationDto;
  /** Photos de la boutique (`boutique-1` à `boutique-3`), toujours trois cases : `null` quand l'emplacement est vide. */
  photosBoutique: (ImagePubliqueDto | null)[];
  contact: ContactDto;
  /** Les sept jours, du lundi au dimanche ; tous fermés tant que l'admin ne les a pas réglés. */
  horaires: HoraireJourDto[];
  version: number;
  misAJourLe: Date;
}
