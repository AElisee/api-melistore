import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ACTEURS,
  CATEGORIES,
  RESULTATS,
  TYPES_CIBLE,
  type Categorie,
  type Resultat,
  type TypeActeur,
} from '../regles.js';

const MOTIF_JOUR = /^\d{4}-\d{2}-\d{2}$/;

/** Auteur de l'action, tel qu'il était au moment de l'action. */
export class ActeurJournalDto {
  @ApiProperty({ enum: ACTEURS, example: 'admin' })
  type: TypeActeur;

  /** Membre de l'équipe ou compte client ; `null` pour une personne non connectée. @example 1 */
  id: number | null;

  /**
   * Nom du membre, « Prénom Nom » du client, ou e-mail saisi lors d'une connexion refusée.
   * @example "Awa Koné"
   */
  nom: string | null;
}

/** Élément touché par l'action. */
export class CibleJournalDto {
  @ApiProperty({ enum: TYPES_CIBLE, example: 'commande' })
  type: string;

  /** Identifiant de l'élément (pour ouvrir sa page), `null` si sans objet. */
  id: string | null;

  /** Nom au moment de l'action : référence, nom du produit… @example "CMD-031226-004" */
  libelle: string | null;
}

export class EvenementJournalDto {
  /** @example 1284 */
  id: number;

  /** Date de l'action (ISO 8601, à la milliseconde). */
  le: Date;

  /** Jour de la boutique. @example "2026-12-03" */
  jour: string;

  @ApiProperty({ enum: CATEGORIES, example: 'commande' })
  categorie: Categorie;

  /** Code de l'action. @example "commande.annulee" */
  action: string;

  /** Libellé lisible de l'action. @example "Commande annulée" */
  libelle: string;

  /** `echec` : connexion refusée. */
  @ApiProperty({ enum: RESULTATS, example: 'succes' })
  resultat: Resultat;

  acteur: ActeurJournalDto;

  /** `null` pour une action sans élément précis. */
  @ApiProperty({ type: CibleJournalDto, nullable: true })
  cible: CibleJournalDto | null;

  /** Précision : motif, raison du refus… @example "Rupture chez le fournisseur" */
  detail: string | null;

  /** Adresse IP de la requête. @example "41.202.219.12" */
  ip: string | null;

  /** User-Agent du navigateur. */
  navigateur: string | null;
}

/** Membre de l'équipe, pour le filtre par auteur. */
export class MembreJournalDto {
  id: number;
  /** @example "Awa Koné" */
  nom: string;
}

export class PageJournalDto {
  /** Du plus récent au plus ancien. */
  elements: EvenementJournalDto[];

  /** Entrées qui correspondent aux filtres. @example 312 */
  total: number;

  /** @example 1 */
  page: number;

  /** @example 50 */
  parPage: number;

  /** Entrées de chaque catégorie avec les autres filtres (compteurs des onglets). */
  @ApiProperty({
    type: 'object',
    properties: Object.fromEntries(
      CATEGORIES.map((c) => [c, { type: 'integer' }]),
    ),
    example: {
      connexion: 120,
      commande: 54,
      boutique: 23,
      avis: 6,
      parametres: 8,
      equipe: 2,
    },
  })
  parCategorie: Record<Categorie, number>;

  /** Membres actuels de l'équipe, pour filtrer par auteur. */
  membres: MembreJournalDto[];
}

/** Filtres et pagination du journal. */
export class JournalRequeteDto {
  @ApiProperty({ enum: CATEGORIES, required: false })
  @IsOptional()
  @IsIn(CATEGORIES, {
    message: `La catégorie doit être l'une de : ${CATEGORIES.join(', ')}.`,
  })
  categorie?: Categorie;

  /** Type d'auteur : équipe, clients ou personnes non connectées. */
  @ApiProperty({ enum: ACTEURS, required: false })
  @IsOptional()
  @IsIn(ACTEURS, {
    message: `L'auteur doit être l'un de : ${ACTEURS.join(', ')}.`,
  })
  acteur?: TypeActeur;

  /** Seulement les actions de ce membre de l'équipe. @example 2 */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Le membre doit être un identifiant entier.' })
  @Min(1, { message: 'Le membre doit être un identifiant entier.' })
  membre?: number;

  /** `echec` : seulement les connexions refusées. */
  @ApiProperty({ enum: RESULTATS, required: false })
  @IsOptional()
  @IsIn(RESULTATS, {
    message: `Le résultat doit être l'un de : ${RESULTATS.join(', ')}.`,
  })
  resultat?: Resultat;

  /** Premier jour (compris), jour de la boutique. @example "2026-11-01" */
  @IsOptional()
  @Matches(MOTIF_JOUR, {
    message: 'La date de début doit être au format AAAA-MM-JJ.',
  })
  @IsISO8601({ strict: true }, { message: "La date de début n'existe pas." })
  du?: string;

  /** Dernier jour (compris), jour de la boutique. @example "2026-12-03" */
  @IsOptional()
  @Matches(MOTIF_JOUR, {
    message: 'La date de fin doit être au format AAAA-MM-JJ.',
  })
  @IsISO8601({ strict: true }, { message: "La date de fin n'existe pas." })
  au?: string;

  /**
   * Texte cherché dans l'action, l'auteur, l'élément, la précision et l'IP (accents et majuscules
   * ignorés). @example "CMD-031226"
   */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsString({ message: 'La recherche doit être un texte.' })
  @MaxLength(100, { message: 'La recherche dépasse 100 caractères.' })
  recherche?: string;

  /** Page demandée, à partir de 1. */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La page doit être un nombre entier.' })
  @Min(1, { message: 'La page doit être supérieure ou égale à 1.' })
  page: number = 1;

  /** Entrées par page (100 au plus). */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "Le nombre d'entrées par page doit être un entier." })
  @Min(1, { message: 'Il faut au moins 1 entrée par page.' })
  @Max(100, { message: '100 entrées par page au plus.' })
  parPage: number = 50;
}
