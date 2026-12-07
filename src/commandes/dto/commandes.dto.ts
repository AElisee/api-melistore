import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { Civilite } from '../../auth/constantes.js';
import {
  MOTIF_TELEPHONE,
  messageTelephone,
  Nettoyer,
  NormaliserTelephone,
} from '../../auth/dto/transformations.js';
import { QUANTITE_MAX_PAR_LIGNE } from '../../boutique/constantes.js';
import {
  ANNULEE_PAR,
  type AnnuleePar,
  type FiltrePaiement,
  MAX_LIGNES,
  MODES_PAIEMENT,
  MODES_REMISE,
  type ModePaiement,
  type ModeRemise,
  PAIEMENTS,
  STATUTS,
  type Statut,
  TRIS_COMMANDES,
  type TriCommandes,
} from '../constantes.js';

/** Champ texte facultatif : une chaîne vide (ou d'espaces) vaut « absent ». */
const VideCommeAbsent = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const nettoyee = value.trim();
    return nettoyee === '' ? undefined : nettoyee;
  });

// ───────────── Réponses ─────────────

/** Article figé au moment de la commande (le catalogue peut changer ensuite). */
export class LigneCommandeDto {
  /** @example "bague-solitaire-a1b2c3" */
  produitId: string;

  /** `null` si le produit n'a pas de modèles au choix. @example "9f3e2a1b" */
  declinaisonId: string | null;

  /** @example "Bague Solitaire" */
  nom: string;

  /** Modèle choisi, `null` si aucun. @example "Taille 54" */
  declinaison: string | null;

  /** Prix unitaire en francs CFA au moment de la commande. @example 45000 */
  prixUnitaire: number;

  /** @example 1 */
  quantite: number;
}

/** Coordonnées copiées du compte à la commande. */
export class ContactCommandeDto {
  @ApiProperty({ enum: ['madame', 'monsieur'], nullable: true })
  civilite: Civilite | null;

  /** @example "Awa" */
  prenom: string;

  /** @example "Koné" */
  nom: string;

  /** @example "awa.kone@exemple.fr" */
  email: string;

  /** @example "+225 07 00 00 00 00" */
  telephone: string;
}

const MESSAGE_LATITUDE =
  'La latitude doit être un nombre compris entre -90 et 90.';
const MESSAGE_LONGITUDE =
  'La longitude doit être un nombre compris entre -180 et 180.';
const MESSAGE_PRECISION =
  'La précision de la position doit être un nombre de mètres, de 0 à 1 000 000.';
const NOMBRE = { allowNaN: false, allowInfinity: false };

/** Point GPS partagé par le client (degrés décimaux). Un seul message par coordonnée refusée. */
export class PositionDto {
  /** @example 5.359952 */
  @IsNumber(NOMBRE, { message: MESSAGE_LATITUDE })
  @Min(-90, { message: MESSAGE_LATITUDE })
  @Max(90, { message: MESSAGE_LATITUDE })
  latitude: number;

  /** @example -3.987551 */
  @IsNumber(NOMBRE, { message: MESSAGE_LONGITUDE })
  @Min(-180, { message: MESSAGE_LONGITUDE })
  @Max(180, { message: MESSAGE_LONGITUDE })
  longitude: number;

  /** Rayon d'incertitude en mètres, `null` s'il n'est pas connu. @example 12 */
  @IsOptional()
  @IsNumber(NOMBRE, { message: MESSAGE_PRECISION })
  @Min(0, { message: MESSAGE_PRECISION })
  @Max(1_000_000, { message: MESSAGE_PRECISION })
  precision: number | null;
}

export class CommandeDto {
  /** @example "3f2b8c1e-5d4a-4e7b-9c2f-1a2b3c4d5e6f" */
  id: string;

  /** Référence communiquée au client. @example "CMD-271126-001" */
  reference: string;

  @ApiProperty({ enum: STATUTS, example: 'en_attente' })
  statut: Statut;

  lignes: LigneCommandeDto[];

  /** Somme des articles, en francs CFA. @example 90000 */
  sousTotal: number;

  /**
   * 0 pour un retrait en boutique ; `null` pour une livraison dont la boutique n'a pas encore fixé
   * les frais (à confirmer). @example 2000
   */
  @ApiProperty({ type: 'integer', nullable: true, example: 2000 })
  fraisLivraison: number | null;

  /** Articles + frais (les articles seuls tant que les frais sont à confirmer). @example 92000 */
  total: number;

  @ApiProperty({ enum: MODES_REMISE, example: 'livraison' })
  mode: ModeRemise;

  /** Commune ou quartier indiqué par le client, `null` pour un retrait. @example "Cocody" */
  destination: string | null;

  /**
   * Livraison : adresse du client. Retrait : adresse du retrait figée à la commande, `null` si
   * la boutique n'en avait pas donné. @example "Angré 7e tranche, près de la pharmacie"
   */
  adresse: string | null;

  /** Position GPS partagée par le client pour la livraison, `null` s'il ne l'a pas donnée. */
  @ApiProperty({ type: PositionDto, nullable: true })
  position: PositionDto | null;

  @ApiProperty({ enum: MODES_PAIEMENT, example: 'mobile_money' })
  modePaiement: ModePaiement;

  /** Paiement reçu par la boutique. */
  payee: boolean;

  contact: ContactCommandeDto;

  /** Précision du client (chaîne vide s'il n'en a pas laissé). */
  note: string;

  /** Qui a annulé ; `null` sauf au statut `annulee`. */
  @ApiProperty({ enum: ANNULEE_PAR, nullable: true, example: null })
  annuleePar: AnnuleePar | null;

  /** Motif de l'annulation (obligatoire pour la boutique, facultatif pour le client). */
  motifAnnulation: string | null;

  /** Date de la commande. */
  creeLe: Date;

  /** Dernier changement de statut, `null` tant qu'elle n'a pas été traitée. */
  traiteeLe: Date | null;
}

/** Commande vue par le client. */
export class CommandeClientDto extends CommandeDto {
  /** Le client peut encore l'annuler en ligne (commande en attente). */
  annulable: boolean;
}

/** Article vu par l'admin, avec l'état actuel du produit. */
export class LigneCommandeAdminDto extends LigneCommandeDto {
  /**
   * Première photo du produit aujourd'hui (elle n'est pas figée à la commande), `null` si le
   * produit a été supprimé. @example "/boutique/photos/3f2b8c1e-5d4a-4e7b-9c2f-1a2b3c4d5e6f"
   */
  photo: string | null;

  /** Le produit existe encore, n'est pas masqué ni épuisé : sa fiche s'ouvre dans la boutique. */
  enVente: boolean;
}

/** Commande vue par l'admin. */
export class CommandeAdminDto extends CommandeDto {
  declare lignes: LigneCommandeAdminDto[];

  /** Compte du client. */
  utilisateurId: number;

  /** Date d'encaissement, `null` si elle n'est pas payée. */
  payeeLe: Date | null;
}

export class PageCommandesDto {
  elements: CommandeAdminDto[];

  /** Commandes qui correspondent aux filtres. @example 42 */
  total: number;

  /** @example 1 */
  page: number;

  /** @example 20 */
  parPage: number;

  /** Commandes de chaque statut avec les mêmes filtres, sans le filtre de statut. */
  @ApiProperty({
    type: 'object',
    properties: Object.fromEntries(
      STATUTS.map((s) => [s, { type: 'integer' }]),
    ),
    example: {
      en_attente: 3,
      prete: 1,
      livree: 30,
      annulee: 4,
    },
  })
  parStatut: Record<Statut, number>;
}

// ───────────── Requêtes ─────────────

/** Article demandé : le prix vient du catalogue, jamais du navigateur. */
export class LigneDemandeeDto {
  /** @example "bague-solitaire-a1b2c3" */
  @IsString({ message: 'Chaque article doit désigner un produit.' })
  @MaxLength(100, {
    message: "L'identifiant d'un produit dépasse 100 caractères.",
  })
  produitId: string;

  /** Obligatoire si le produit a des modèles au choix, absent sinon. @example "9f3e2a1b" */
  @IsOptional()
  @IsString({
    message: 'Le modèle choisi doit être désigné par son identifiant.',
  })
  @MaxLength(16, {
    message: "L'identifiant d'un modèle dépasse 16 caractères.",
  })
  declinaisonId?: string;

  /** @example 1 */
  @IsInt({
    message: `La quantité doit être un nombre entier de 1 à ${QUANTITE_MAX_PAR_LIGNE}.`,
  })
  @Min(1, { message: 'La quantité doit être au moins de 1.' })
  @Max(QUANTITE_MAX_PAR_LIGNE, {
    message: `${QUANTITE_MAX_PAR_LIGNE} pièces au plus par article.`,
  })
  quantite: number;
}

/** Commande : l'identité vient du compte connecté, les prix du catalogue, les frais des paramètres. */
export class CreerCommandeDto {
  @IsArray({ message: 'Le panier doit être une liste d’articles.' })
  @ArrayMinSize(1, { message: 'Le panier est vide.' })
  @ArrayMaxSize(MAX_LIGNES, {
    message: `${MAX_LIGNES} articles différents au plus par commande.`,
  })
  @ValidateNested({ each: true })
  @Type(() => LigneDemandeeDto)
  lignes: LigneDemandeeDto[];

  @ApiProperty({ enum: MODES_REMISE, example: 'livraison' })
  @IsIn(MODES_REMISE, {
    message: 'Le mode de remise doit être « livraison » ou « retrait ».',
  })
  mode: ModeRemise;

  /** Commune ou quartier, seulement pour une livraison. @example "Cocody" */
  @IsOptional()
  @VideCommeAbsent()
  @IsString({ message: 'La commune ou le quartier doit être un texte.' })
  @MaxLength(80, {
    message: 'La commune ou le quartier dépasse 80 caractères.',
  })
  destination?: string;

  /** Adresse ou repère, seulement pour une livraison. @example "Angré 7e tranche, près de la pharmacie" */
  @IsOptional()
  @VideCommeAbsent()
  @IsString({ message: "L'adresse doit être un texte." })
  @MaxLength(200, { message: "L'adresse dépasse 200 caractères." })
  adresse?: string;

  /** Position GPS du téléphone, facultative, seulement pour une livraison. */
  @IsOptional()
  @ValidateNested({ message: 'La position doit être un point GPS.' })
  @Type(() => PositionDto)
  position?: PositionDto;

  /**
   * Téléphone où joindre le client pour la remise, au format « 07 00 00 00 00 » (+225 retiré).
   * Enregistré aussi dans son compte s'il n'en avait pas.
   * @example "07 00 00 00 00"
   */
  @NormaliserTelephone('')
  @IsString({ message: 'Indiquez un numéro de téléphone.' })
  @Matches(MOTIF_TELEPHONE, { message: messageTelephone('Le téléphone') })
  telephone: string;

  @ApiProperty({ enum: MODES_PAIEMENT, example: 'mobile_money' })
  @IsIn(MODES_PAIEMENT, {
    message: 'Le paiement doit être « mobile_money » ou « especes ».',
  })
  modePaiement: ModePaiement;

  /**
   * Total affiché au client : les articles, plus les frais pour un retrait (0). Les frais d'une
   * livraison sont fixés ensuite par la boutique. Si un prix a changé depuis, la commande est
   * refusée (409) au lieu d'être passée à un autre prix.
   * @example 92000
   */
  @IsInt({
    message: 'Le total attendu doit être un montant entier en francs CFA.',
  })
  @Min(0, { message: 'Le total attendu ne peut pas être négatif.' })
  totalAttendu: number;

  /** Précision pour la boutique. @example "Paquet cadeau, disponible après 17 h" */
  @IsOptional()
  @VideCommeAbsent()
  @IsString({ message: 'La précision doit être un texte.' })
  @MaxLength(500, { message: 'La précision dépasse 500 caractères.' })
  note?: string;
}

/** Frais de livraison fixés par la boutique selon l'endroit indiqué par le client. */
export class FraisLivraisonDto {
  /** En francs CFA, 0 pour une livraison offerte. @example 2000 */
  @IsInt({
    message:
      'Les frais de livraison doivent être un montant entier en francs CFA.',
  })
  @Min(0, { message: 'Les frais de livraison ne peuvent pas être négatifs.' })
  @Max(1_000_000, {
    message: 'Les frais de livraison dépassent 1 000 000 F CFA.',
  })
  frais: number;
}

/** Annulation par le client : le motif est facultatif. */
export class AnnulationClientDto {
  /** @example "Je me suis trompée de taille" */
  @IsOptional()
  @VideCommeAbsent()
  @IsString({ message: 'Le motif doit être un texte.' })
  @MaxLength(500, { message: 'Le motif dépasse 500 caractères.' })
  motif?: string;
}

/** Annulation par la boutique : le motif est obligatoire et montré au client. */
export class AnnulationBoutiqueDto {
  /** @example "Pièce abîmée à la réception : nous vous recontactons pour un remplacement." */
  @Nettoyer()
  @IsString({ message: "Indiquez le motif de l'annulation." })
  @MinLength(5, {
    message: "Le motif de l'annulation doit faire au moins 5 caractères.",
  })
  @MaxLength(500, {
    message: "Le motif de l'annulation dépasse 500 caractères.",
  })
  motif: string;
}

/** Filtres, tri et pagination de la liste des commandes (admin). */
export class CommandesRequeteDto {
  @ApiProperty({ enum: STATUTS, required: false })
  @IsOptional()
  @IsIn(STATUTS, {
    message: `Le statut doit être l'un de : ${STATUTS.join(', ')}.`,
  })
  statut?: Statut;

  /** Commandes payées ou restant à encaisser (annulées exclues). */
  @ApiProperty({ enum: PAIEMENTS, required: false })
  @IsOptional()
  @IsIn(PAIEMENTS, {
    message: 'Le paiement doit être « payees » ou « a-encaisser ».',
  })
  paiement?: FiltrePaiement;

  @ApiProperty({ enum: MODES_REMISE, required: false })
  @IsOptional()
  @IsIn(MODES_REMISE, {
    message: 'Le mode de remise doit être « livraison » ou « retrait ».',
  })
  mode?: ModeRemise;

  /** Commandes d'un seul compte. @example 12 */
  @IsOptional()
  @Type(() => Number)
  @IsInt({
    message:
      "L'utilisateur doit être désigné par son identifiant (nombre entier).",
  })
  @Min(1, { message: "L'identifiant de l'utilisateur commence à 1." })
  utilisateur?: number;

  /**
   * Texte cherché dans la référence, le nom, l'e-mail et le téléphone (accents et majuscules ignorés).
   * @example "kone"
   */
  @IsOptional()
  @VideCommeAbsent()
  @IsString({ message: 'La recherche doit être un texte.' })
  @MaxLength(100, { message: 'La recherche dépasse 100 caractères.' })
  recherche?: string;

  @ApiProperty({ enum: TRIS_COMMANDES, required: false, default: 'recentes' })
  @IsOptional()
  @IsIn(TRIS_COMMANDES, {
    message: `Le tri doit être l'un de : ${TRIS_COMMANDES.join(', ')}.`,
  })
  tri: TriCommandes = 'recentes';

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La page doit être un nombre entier.' })
  @Min(1, { message: 'La page doit être supérieure ou égale à 1.' })
  page: number = 1;

  /** Commandes par page (100 au plus). */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Le nombre de commandes par page doit être un entier.' })
  @Min(1, { message: 'Il faut au moins 1 commande par page.' })
  @Max(100, { message: '100 commandes par page au plus.' })
  parPage: number = 20;
}
