import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  MOTIF_TELEPHONE,
  messageTelephone,
  Nettoyer,
  NormaliserTelephone,
} from '../../auth/dto/transformations.js';
import { JOURS, type Jour, PAGES, type Page } from '../constantes.js';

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

/** Lien web complet, `http://` ou `https://`. */
const Lien = (nom: string) =>
  IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    {
      message: `${nom} doit être une adresse web complète, commençant par https://.`,
    },
  );

const MOTIF_HEURE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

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

/** Lien de chaque réseau (`facebook`, `instagram`, `tiktok`, `pinterest`, `snapchat`) ; vide = non affiché. */
export class ReseauxSociauxDto {
  @IsOptional()
  @NettoyerOuVider()
  @IsString({ message: 'Le lien Facebook doit être un texte.' })
  @MaxLength(300, { message: 'Le lien Facebook dépasse 300 caractères.' })
  @Lien('Le lien Facebook')
  facebook?: string | null;

  @IsOptional()
  @NettoyerOuVider()
  @IsString({ message: 'Le lien Instagram doit être un texte.' })
  @MaxLength(300, { message: 'Le lien Instagram dépasse 300 caractères.' })
  @Lien('Le lien Instagram')
  instagram?: string | null;

  @IsOptional()
  @NettoyerOuVider()
  @IsString({ message: 'Le lien TikTok doit être un texte.' })
  @MaxLength(300, { message: 'Le lien TikTok dépasse 300 caractères.' })
  @Lien('Le lien TikTok')
  tiktok?: string | null;

  @IsOptional()
  @NettoyerOuVider()
  @IsString({ message: 'Le lien Pinterest doit être un texte.' })
  @MaxLength(300, { message: 'Le lien Pinterest dépasse 300 caractères.' })
  @Lien('Le lien Pinterest')
  pinterest?: string | null;

  @IsOptional()
  @NettoyerOuVider()
  @IsString({ message: 'Le lien Snapchat doit être un texte.' })
  @MaxLength(300, { message: 'Le lien Snapchat dépasse 300 caractères.' })
  @Lien('Le lien Snapchat')
  snapchat?: string | null;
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
   * @example "Des bijoux choisis pour *durer*."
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

  /** Livraison à domicile proposée (le client indique où il se trouve, frais fixés à la confirmation). */
  @SiPresent()
  @IsBoolean({ message: 'La livraison à domicile doit être vraie ou fausse.' })
  livraisonActive?: boolean;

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

  /** Rue ou quartier de la boutique ; vide pour l'effacer. */
  @IsOptional()
  @NettoyerOuVider()
  @IsString({ message: "L'adresse de la boutique doit être un texte." })
  @MaxLength(200, {
    message: "L'adresse de la boutique dépasse 200 caractères.",
  })
  adresseBoutique?: string | null;

  /** @example "Abidjan" */
  @IsOptional()
  @NettoyerOuVider()
  @IsString({ message: 'La ville doit être un texte.' })
  @MaxLength(80, { message: 'La ville dépasse 80 caractères.' })
  villeBoutique?: string | null;

  /** @example "Côte d'Ivoire" */
  @IsOptional()
  @NettoyerOuVider()
  @IsString({ message: 'Le pays doit être un texte.' })
  @MaxLength(80, { message: 'Le pays dépasse 80 caractères.' })
  paysBoutique?: string | null;

  /** Repère pour trouver la boutique ; vide pour l'effacer. */
  @IsOptional()
  @NettoyerOuVider()
  @IsString({ message: "Les indications d'accès doivent être un texte." })
  @MaxLength(300, {
    message: "Les indications d'accès dépassent 300 caractères.",
  })
  indicationsBoutique?: string | null;

  /** Lien vers la boutique sur une carte (Google Maps…) ; vide pour l'effacer. */
  @IsOptional()
  @NettoyerOuVider()
  @IsString({ message: 'Le lien de la carte doit être un texte.' })
  @MaxLength(500, { message: 'Le lien de la carte dépasse 500 caractères.' })
  @Lien('Le lien de la carte')
  lienCarte?: string | null;

  /** @example "+225 07 00 00 00 00" */
  @IsOptional()
  @NormaliserTelephone(null)
  @IsString({ message: 'Le téléphone de contact doit être un texte.' })
  @Matches(MOTIF_TELEPHONE, {
    message: messageTelephone('Le téléphone de contact'),
  })
  telephoneContact?: string | null;

  /** Ligne fixe de la boutique. @example "+225 27 22 00 00 00" */
  @IsOptional()
  @NormaliserTelephone(null)
  @IsString({ message: 'Le téléphone fixe doit être un texte.' })
  @Matches(MOTIF_TELEPHONE, {
    message: messageTelephone('Le téléphone fixe'),
  })
  telephoneFixeContact?: string | null;

  /** @example "+225 07 00 00 00 00" */
  @IsOptional()
  @NormaliserTelephone(null)
  @IsString({ message: 'Le numéro WhatsApp doit être un texte.' })
  @Matches(MOTIF_TELEPHONE, {
    message: messageTelephone('Le numéro WhatsApp'),
  })
  whatsappContact?: string | null;

  /** @example "contact@melistore.ci" */
  @IsOptional()
  @NettoyerOuVider()
  @IsEmail({}, { message: "L'e-mail de contact n'est pas valide." })
  @MaxLength(254, { message: "L'e-mail de contact dépasse 254 caractères." })
  emailContact?: string | null;

  /** Liens des réseaux sociaux ; un réseau absent ou vide n'est pas affiché. */
  @SiPresent()
  @ValidateNested()
  @Type(() => ReseauxSociauxDto)
  reseauxSociaux?: ReseauxSociauxDto;

  /** Les sept jours, du lundi au dimanche. */
  @SiPresent()
  @IsArray({ message: 'Les horaires doivent être une liste.' })
  @ArrayMaxSize(JOURS.length, {
    message: `Les horaires donnent les ${JOURS.length} jours de la semaine, pas plus.`,
  })
  @ValidateNested({ each: true })
  @Type(() => HoraireJourDto)
  horaires?: HoraireJourDto[];
}

/** Horaires d'un jour. */
export class HoraireJourDto {
  @IsIn(JOURS, { message: `Le jour doit être l'un de : ${JOURS.join(', ')}.` })
  jour: Jour;

  @IsBoolean({ message: "L'ouverture d'un jour doit être vrai ou faux." })
  ouvert: boolean;

  /** Heure d'ouverture, `HH:MM` sur 24 heures. @example "09:00" */
  @IsOptional()
  @Matches(MOTIF_HEURE, {
    message: "Une heure d'ouverture n'est pas au format HH:MM (ex. 09:00).",
  })
  ouverture: string | null;

  /** Heure de fermeture, `HH:MM` sur 24 heures. @example "19:00" */
  @IsOptional()
  @Matches(MOTIF_HEURE, {
    message: "Une heure de fermeture n'est pas au format HH:MM (ex. 19:00).",
  })
  fermeture: string | null;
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
