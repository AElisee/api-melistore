import type { Page } from '../constantes.js';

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

/** Tout ce que la boutique affiche dans l'en-tête et le hero. */
export class ParametresPublicsDto {
  nomBoutique: string;
  logo: ImagePubliqueDto | null;
  /** Toutes les entrées, dans l'ordre ; le front n'affiche que celles qui sont visibles. */
  menu: ElementMenuPublicDto[];
  hero: HeroDto;
  version: number;
  misAJourLe: Date;
}
