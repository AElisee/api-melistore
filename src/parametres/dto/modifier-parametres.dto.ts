import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Nettoyer } from '../../auth/dto/transformations.js';
import { PAGES, type Page } from '../constantes.js';

/** Chaîne nettoyée ; une chaîne vide devient `null` (champ effacé). */
const NettoyerOuVider = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const nettoyee = value.trim();
    return nettoyee === '' ? null : nettoyee;
  });

/** Champ facultatif mais non effaçable : absent = inchangé, `null` = refusé. */
const SiPresent = () =>
  ValidateIf((_objet: object, valeur: unknown) => valeur !== undefined);

const LISTE_PAGES = PAGES.join(', ');

const MAX_ZONES_LIVRAISON = 50;

export class ElementMenuDto {
  /** Page visée par l'entrée du menu. */
  @IsIn(PAGES, { message: `La page doit être l'une de : ${LISTE_PAGES}.` })
  page: Page;

  /**
   * Libellé affiché dans le menu.
   * @example "Boutique"
   */
  @Nettoyer()
  @IsString({
    message: 'Le libellé du menu doit être une chaîne de caractères.',
  })
  @IsNotEmpty({ message: 'Chaque entrée du menu doit avoir un libellé.' })
  @MaxLength(30, { message: 'Un libellé du menu dépasse 30 caractères.' })
  libelle: string;

  /** `false` masque la page du menu. */
  @IsBoolean({
    message: "La visibilité d'une entrée du menu doit être vrai ou faux.",
  })
  visible: boolean;
}

/** Champs à modifier : seuls les champs envoyés sont changés. */
export class ModifierParametresDto {
  /** Version lue avant la modification (refus 409 si les paramètres ont changé entre-temps). */
  @IsInt({ message: 'La version doit être un nombre entier.' })
  @Min(1, { message: 'La version doit être supérieure ou égale à 1.' })
  version: number;

  /**
   * Nom de la boutique, affiché dans l'en-tête et l'onglet du navigateur.
   * @example "Melistore"
   */
  @SiPresent()
  @Nettoyer()
  @IsString({
    message: 'Le nom de la boutique doit être une chaîne de caractères.',
  })
  @IsNotEmpty({ message: 'Le nom de la boutique ne peut pas être vide.' })
  @MaxLength(80, { message: 'Le nom de la boutique dépasse 80 caractères.' })
  nomBoutique?: string;

  /** Les cinq pages du menu, chacune une fois, dans l'ordre d'affichage. */
  @SiPresent()
  @IsArray({ message: 'Le menu doit être une liste.' })
  @ArrayMinSize(PAGES.length, {
    message: `Le menu doit contenir les ${PAGES.length} pages : ${LISTE_PAGES}.`,
  })
  @ArrayMaxSize(PAGES.length, {
    message: `Le menu doit contenir les ${PAGES.length} pages : ${LISTE_PAGES}.`,
  })
  @ValidateNested({ each: true })
  @Type(() => ElementMenuDto)
  menu?: ElementMenuDto[];

  /** Petite ligne au-dessus du titre du hero ; vide pour la retirer. */
  @IsOptional()
  @NettoyerOuVider()
  @IsString({
    message: 'Le surtitre du hero doit être une chaîne de caractères.',
  })
  @MaxLength(80, { message: 'Le surtitre du hero dépasse 80 caractères.' })
  heroSurtitre?: string | null;

  /**
   * Titre du hero ; le passage entre astérisques s'affiche en italique.
   * @example "Des bijoux faits main, pour *durer*."
   */
  @SiPresent()
  @Nettoyer()
  @IsString({ message: 'Le titre du hero doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le titre du hero ne peut pas être vide.' })
  @MaxLength(160, { message: 'Le titre du hero dépasse 160 caractères.' })
  heroTitre?: string;

  /** Paragraphe sous le titre du hero ; vide pour le retirer. */
  @IsOptional()
  @NettoyerOuVider()
  @IsString({ message: 'Le texte du hero doit être une chaîne de caractères.' })
  @MaxLength(400, { message: 'Le texte du hero dépasse 400 caractères.' })
  heroTexte?: string | null;

  /** Libellé du bouton du hero ; vide pour retirer le bouton. */
  @IsOptional()
  @NettoyerOuVider()
  @IsString({
    message: 'Le libellé du bouton doit être une chaîne de caractères.',
  })
  @MaxLength(40, { message: 'Le libellé du bouton dépasse 40 caractères.' })
  heroBoutonLibelle?: string | null;

  /** Page ouverte par le bouton du hero. */
  @SiPresent()
  @IsIn(PAGES, {
    message: `La page du bouton doit être l'une de : ${LISTE_PAGES}.`,
  })
  heroBoutonPage?: Page;

  /** Zones livrées, dans l'ordre affiché à la commande (liste vide : pas de livraison). */
  @SiPresent()
  @IsArray({ message: 'Les zones de livraison doivent être une liste.' })
  @ArrayMaxSize(MAX_ZONES_LIVRAISON, {
    message: `${MAX_ZONES_LIVRAISON} zones de livraison au plus.`,
  })
  @ValidateNested({ each: true })
  @Type(() => ZoneLivraisonDto)
  zonesLivraison?: ZoneLivraisonDto[];

  /** Le client peut retirer sa commande à la boutique. */
  @SiPresent()
  @IsBoolean({ message: 'Le retrait en boutique doit être vrai ou faux.' })
  retraitActif?: boolean;

  /** Adresse du retrait ; vide pour la communiquer à la confirmation. */
  @IsOptional()
  @NettoyerOuVider()
  @IsString({ message: "L'adresse du retrait doit être un texte." })
  @MaxLength(200, { message: "L'adresse du retrait dépasse 200 caractères." })
  adresseRetrait?: string | null;
}

/** Zone livrée et ses frais. */
export class ZoneLivraisonDto {
  /**
   * Commune, quartier ou ville livrée.
   * @example "Cocody"
   */
  @Nettoyer()
  @IsString({ message: 'Le nom de la zone de livraison doit être un texte.' })
  @IsNotEmpty({ message: 'Chaque zone de livraison doit avoir un nom.' })
  @MaxLength(80, { message: 'Un nom de zone de livraison dépasse 80 caractères.' })
  destination: string;

  /**
   * Frais de livraison en francs CFA (0 pour une livraison offerte).
   * @example 2000
   */
  @IsInt({ message: 'Les frais de livraison doivent être un montant entier en francs CFA.' })
  @Min(0, { message: 'Les frais de livraison ne peuvent pas être négatifs.' })
  @Max(1_000_000, { message: 'Les frais de livraison dépassent 1 000 000 F CFA.' })
  frais: number;
}

export class TexteAlternatifDto {
  /**
   * Description de l'image pour les lecteurs d'écran (laisser vide pour le décor).
   * @example "Collier doré posé sur un velours aubergine"
   */
  @IsOptional()
  @Nettoyer()
  @IsString({
    message: 'Le texte alternatif doit être une chaîne de caractères.',
  })
  @MaxLength(200, { message: 'Le texte alternatif dépasse 200 caractères.' })
  texteAlternatif?: string;
}
