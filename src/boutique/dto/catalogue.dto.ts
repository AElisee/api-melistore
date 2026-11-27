import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Nettoyer } from '../../auth/dto/transformations.js';

/** Champ facultatif mais non effaçable : absent = inchangé, `null` = refusé. */
export const SiPresent = () =>
  ValidateIf((_objet: object, valeur: unknown) => valeur !== undefined);

// ───────────── Entrées ─────────────

export class CreerCollectionDto {
  /**
   * Nom affiché dans la boutique.
   * @example "Rétro"
   */
  @Nettoyer()
  @IsString({ message: 'Le nom de la collection doit être un texte.' })
  @IsNotEmpty({ message: 'Donnez un nom à la collection.' })
  @MaxLength(60, { message: 'Le nom de la collection dépasse 60 caractères.' })
  nom: string;

  /** Phrase d'introduction affichée dans la boutique. */
  @IsOptional()
  @Nettoyer()
  @IsString({ message: 'La description de la collection doit être un texte.' })
  @MaxLength(500, {
    message: 'La description de la collection dépasse 500 caractères.',
  })
  description?: string;
}

/** Seuls les champs envoyés changent. L'identifiant (et donc l'URL) reste le même. */
export class ModifierCollectionDto {
  @SiPresent()
  @Nettoyer()
  @IsString({ message: 'Le nom de la collection doit être un texte.' })
  @IsNotEmpty({ message: 'Le nom de la collection ne peut pas être vide.' })
  @MaxLength(60, { message: 'Le nom de la collection dépasse 60 caractères.' })
  nom?: string;

  @SiPresent()
  @Nettoyer()
  @IsString({ message: 'La description de la collection doit être un texte.' })
  @MaxLength(500, {
    message: 'La description de la collection dépasse 500 caractères.',
  })
  description?: string;
}

export class CreerCategorieDto {
  /**
   * Collection qui contient la catégorie ; absente ou `null` : catégorie hors collection.
   * @example "retro"
   */
  @IsOptional()
  @IsString({
    message:
      'La collection de la catégorie doit être un identifiant (texte) ou null.',
  })
  @IsNotEmpty({
    message:
      'La collection de la catégorie ne peut pas être vide : envoyez null pour aucune.',
  })
  collectionId?: string | null;

  /**
   * Nom affiché dans la boutique.
   * @example "Bagues"
   */
  @Nettoyer()
  @IsString({ message: 'Le nom de la catégorie doit être un texte.' })
  @IsNotEmpty({ message: 'Donnez un nom à la catégorie.' })
  @MaxLength(60, { message: 'Le nom de la catégorie dépasse 60 caractères.' })
  nom: string;

  /** Texte des fiches produit de la catégorie qui n'ont pas de description propre. */
  @IsOptional()
  @Nettoyer()
  @IsString({ message: 'La description de la catégorie doit être un texte.' })
  @MaxLength(500, {
    message: 'La description de la catégorie dépasse 500 caractères.',
  })
  description?: string;
}

/**
 * Seuls les champs envoyés changent. `collectionId: null` sort la catégorie de sa collection ;
 * changer de collection la place en dernier.
 */
export class ModifierCategorieDto {
  @IsOptional()
  @IsString({
    message:
      'La collection de la catégorie doit être un identifiant (texte) ou null.',
  })
  @IsNotEmpty({
    message:
      'La collection de la catégorie ne peut pas être vide : envoyez null pour aucune.',
  })
  collectionId?: string | null;

  @SiPresent()
  @Nettoyer()
  @IsString({ message: 'Le nom de la catégorie doit être un texte.' })
  @IsNotEmpty({ message: 'Le nom de la catégorie ne peut pas être vide.' })
  @MaxLength(60, { message: 'Le nom de la catégorie dépasse 60 caractères.' })
  nom?: string;

  @SiPresent()
  @Nettoyer()
  @IsString({ message: 'La description de la catégorie doit être un texte.' })
  @MaxLength(500, {
    message: 'La description de la catégorie dépasse 500 caractères.',
  })
  description?: string;
}

/** Nouvel ordre d'affichage : tous les identifiants, chacun une fois. */
export class OrdreDto {
  /** @example ["bagues", "colliers", "bracelets"] */
  @IsArray({ message: "L'ordre doit être une liste d'identifiants." })
  @ArrayMaxSize(200, { message: "L'ordre contient plus de 200 éléments." })
  @IsString({
    each: true,
    message: "Chaque élément de l'ordre doit être un identifiant (texte).",
  })
  ids: string[];
}

/** Nouvel ordre des catégories d'une collection, ou des catégories hors collection. */
export class OrdreCategoriesDto extends OrdreDto {
  /** Collection dont on range les catégories ; `null` : les catégories hors collection. */
  @ValidateIf((_o: object, v: unknown) => v !== null)
  @IsString({
    message:
      'Indiquez la collection des catégories à ranger (identifiant), ou null pour celles hors collection.',
  })
  @IsNotEmpty({
    message:
      'Indiquez la collection des catégories à ranger (identifiant), ou null pour celles hors collection.',
  })
  collectionId: string | null;
}

// ───────────── Réponses ─────────────

export class CategoriePubliqueDto {
  /** @example "bagues" */
  id: string;
  /** @example "Bagues" */
  nom: string;
  description: string;
  /** Produits visibles de la catégorie. */
  nombreProduits: number;
}

/** Collection de la boutique, avec ses catégories qui ont au moins un produit visible. */
export class CollectionPubliqueDto {
  /** @example "retro" */
  id: string;
  /** @example "Rétro" */
  nom: string;
  description: string;
  /** Produits visibles de la collection. */
  nombreProduits: number;
  categories: CategoriePubliqueDto[];
}

/** Structure de la boutique : collections, puis catégories hors collection (non vides seulement). */
export class StructurePubliqueDto {
  collections: CollectionPubliqueDto[];
  horsCollection: CategoriePubliqueDto[];
}

export class CategorieAdminDto {
  id: string;
  /** `null` : hors collection. */
  collectionId: string | null;
  nom: string;
  description: string;
  position: number;
  /** Tous les produits de la catégorie, masqués compris. */
  nombreProduits: number;
  /** Dont masqués. */
  nombreProduitsMasques: number;
}

export class CollectionAdminDto {
  id: string;
  nom: string;
  description: string;
  position: number;
  /** Tous les produits de la collection, masqués compris. */
  nombreProduits: number;
  categories: CategorieAdminDto[];
}

/** Toute la structure : collections et leurs catégories, puis catégories hors collection. */
export class StructureAdminDto {
  collections: CollectionAdminDto[];
  horsCollection: CategorieAdminDto[];
}
