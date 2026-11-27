import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { Civilite } from '../../auth/constantes.js';
import { TRIS_COMPTES, type TriComptes } from '../constantes.js';

/** Recherche, tri et pagination de la liste des comptes utilisateurs. */
export class ComptesRequeteDto {
  /**
   * Texte cherché dans le prénom, le nom, l'e-mail et le téléphone (accents et majuscules ignorés).
   * @example "kone"
   */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsString({ message: 'La recherche doit être un texte.' })
  @MaxLength(100, { message: 'La recherche dépasse 100 caractères.' })
  recherche?: string;

  /** `true` : seulement les clients (au moins une commande non annulée). */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'Le filtre « clients » doit valoir true ou false.' })
  clients?: boolean;

  /** Inscriptions récentes (par défaut), nom, dernière connexion, ou montant dépensé. */
  @IsOptional()
  @IsIn(TRIS_COMPTES, {
    message: `Le tri doit être l'un de : ${TRIS_COMPTES.join(', ')}.`,
  })
  tri: TriComptes = 'recentes';

  /** Page demandée, à partir de 1. */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La page doit être un nombre entier.' })
  @Min(1, { message: 'La page doit être supérieure ou égale à 1.' })
  page: number = 1;

  /** Comptes par page (100 au plus). */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Le nombre de comptes par page doit être un entier.' })
  @Min(1, { message: 'Il faut au moins 1 compte par page.' })
  @Max(100, { message: '100 comptes par page au plus.' })
  parPage: number = 20;
}

/** Compte client tel que l'admin le voit (sans mot de passe). */
export class CompteClientDto {
  id: number;

  /**
   * `null` pour les comptes créés avant que la civilité soit demandée.
   * @example "madame"
   */
  civilite: Civilite | null;

  /** @example "Awa" */
  prenom: string;

  /** @example "Koné" */
  nom: string;

  /** @example "awa.kone@exemple.fr" */
  email: string;

  /** @example "+225 07 00 00 00 00" */
  telephone: string | null;

  /** Date d'inscription. */
  creeLe: Date;

  /** Dernière connexion (l'inscription en est une). */
  derniereConnexionLe: Date | null;

  /** Commandes passées, annulées exclues. @example 3 */
  nombreCommandes: number;

  /** Total de ces commandes, en francs CFA. @example 135000 */
  montantDepense: number;

  /** Date de la dernière de ces commandes, `null` s'il n'en a aucune. */
  derniereCommandeLe: Date | null;
}

export class PageComptesDto {
  elements: CompteClientDto[];

  /** Nombre de comptes qui correspondent à la recherche. */
  total: number;

  page: number;

  parPage: number;
}
