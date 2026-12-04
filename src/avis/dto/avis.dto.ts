import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Nettoyer } from '../../auth/dto/transformations.js';
import {
  LONGUEUR_MAX_COMMENTAIRE,
  LONGUEUR_MIN_COMMENTAIRE,
  STATUTS_AVIS,
  type StatutAvis,
} from '../constantes.js';

// ───────────── Réponses ─────────────

/** Avis tel que la boutique l'affiche. */
export class AvisPublicDto {
  id: number;
  /** @example 5 */
  note: number;
  commentaire: string;
  /** @example "Awa K." */
  auteur: string;
  /** Zone de livraison de la commande, `null` pour un retrait. @example "Cocody" */
  lieu: string | null;
  creeLe: Date;
}

/** Section « Avis » de l'accueil. */
export class AvisAccueilDto {
  /** Avis choisis par l'admin, le plus récent d'abord. */
  avis: AvisPublicDto[];
  /** Note moyenne des avis publiés, à un chiffre après la virgule ; `null` sans avis publié. @example 4.8 */
  moyenne: number | null;
  /** Avis publiés. @example 23 */
  nombre: number;
}

/** Avis publiés des commandes qui contiennent un produit (page du produit). */
export class AvisProduitDto {
  /** Les plus récents d'abord, 12 au plus. */
  avis: AvisPublicDto[];
  /** Note moyenne de tous ces avis, à un chiffre après la virgule ; `null` sans avis. @example 4.5 */
  moyenne: number | null;
  /** Tous ces avis, même au-delà des 12 renvoyés. @example 3 */
  nombre: number;
}

/** Avis du client sur sa commande. */
export class AvisClientDto {
  note: number;
  commentaire: string;
  @ApiProperty({ enum: STATUTS_AVIS })
  statut: StatutAvis;
  creeLe: Date;
}

/** Ce que la page d'une commande montre au client. */
export class EtatAvisDto {
  /** `null` tant qu'il n'a pas donné son avis. */
  avis: AvisClientDto | null;
  /** Le client peut donner son avis maintenant. */
  possible: boolean;
  /** Pourquoi il ne le peut pas (encore), `null` s'il le peut. */
  raison: string | null;
}

/** Avis vu par l'admin. */
export class AvisAdminDto extends AvisPublicDto {
  @ApiProperty({ enum: STATUTS_AVIS })
  statut: StatutAvis;
  surAccueil: boolean;
  modereLe: Date | null;
  commande: { id: string; reference: string };
  /** Compte du client (nom complet, pour l'admin seulement). */
  utilisateur: { id: number; prenom: string; nom: string; email: string };
}

export class SyntheseNotesDto {
  /** Avis publiés. @example 15 */
  nombre: number;
  /** Note moyenne, à un chiffre après la virgule ; `null` sans avis publié. @example 4.6 */
  moyenne: number | null;
  @ApiProperty({
    type: 'object',
    description: "Nombre d'avis publiés pour chaque note, de 1 à 5.",
    properties: Object.fromEntries(
      ['1', '2', '3', '4', '5'].map((n) => [n, { type: 'integer' }]),
    ),
    example: { '5': 11, '4': 3, '3': 1, '2': 0, '1': 0 },
  })
  parNote: Record<string, number>;
}

export class PageAvisDto {
  elements: AvisAdminDto[];
  /** @example 12 */
  total: number;
  /** @example 1 */
  page: number;
  /** @example 20 */
  parPage: number;
  @ApiProperty({
    type: 'object',
    properties: Object.fromEntries(
      STATUTS_AVIS.map((s) => [s, { type: 'integer' }]),
    ),
    example: { en_attente: 2, publie: 10, masque: 1 },
  })
  parStatut: Record<StatutAvis, number>;
  /** Avis publiés affichés sur l'accueil. @example 3 */
  surAccueil: number;
  /** Notes des avis publiés (ceux que la boutique affiche), quels que soient les filtres. */
  notes: SyntheseNotesDto;
}

// ───────────── Requêtes ─────────────

export class DonnerAvisDto {
  /** De 1 à 5 étoiles. @example 5 */
  @Type(() => Number)
  @IsInt({ message: "La note doit être un nombre entier d'étoiles." })
  @Min(1, { message: 'La note va de 1 à 5 étoiles.' })
  @Max(5, { message: 'La note va de 1 à 5 étoiles.' })
  note: number;

  /** @example "Le collier est encore plus beau qu'en photo." */
  @Nettoyer()
  @IsString({ message: 'Le commentaire doit être un texte.' })
  @MinLength(LONGUEUR_MIN_COMMENTAIRE, {
    message: `Le commentaire doit contenir au moins ${LONGUEUR_MIN_COMMENTAIRE} caractères.`,
  })
  @MaxLength(LONGUEUR_MAX_COMMENTAIRE, {
    message: `Le commentaire dépasse ${LONGUEUR_MAX_COMMENTAIRE} caractères.`,
  })
  commentaire: string;
}

/** Décision de l'admin : seuls les champs envoyés changent. */
export class ModererAvisDto {
  @ApiProperty({ enum: STATUTS_AVIS, required: false })
  @IsOptional()
  @IsIn(STATUTS_AVIS, {
    message: `Le statut doit être l'un de : ${STATUTS_AVIS.join(', ')}.`,
  })
  statut?: StatutAvis;

  /** Afficher l'avis sur l'accueil (il doit être publié). */
  @IsOptional()
  @IsBoolean({ message: "L'affichage sur l'accueil doit être vrai ou faux." })
  surAccueil?: boolean;
}

export class AvisRequeteDto {
  @ApiProperty({ enum: STATUTS_AVIS, required: false })
  @IsOptional()
  @IsIn(STATUTS_AVIS, {
    message: `Le statut doit être l'un de : ${STATUTS_AVIS.join(', ')}.`,
  })
  statut?: StatutAvis;

  /** Seulement les avis affichés sur l'accueil. */
  @IsOptional()
  @IsIn(['true', 'false'], {
    message: 'Le filtre « accueil » doit être true ou false.',
  })
  accueil?: 'true' | 'false';

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La page doit être un nombre entier.' })
  @Min(1, { message: 'La page doit être supérieure ou égale à 1.' })
  page: number = 1;

  /** Avis par page (100 au plus). */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "Le nombre d'avis par page doit être un entier." })
  @Min(1, { message: 'Il faut au moins 1 avis par page.' })
  @Max(100, { message: '100 avis par page au plus.' })
  parPage: number = 20;
}
