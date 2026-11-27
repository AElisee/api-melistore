import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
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
  ValidateNested,
} from 'class-validator';
import { Nettoyer } from '../../auth/dto/transformations.js';
import {
  MAX_DECLINAISONS,
  NIVEAUX_STOCK,
  type NiveauStock,
  TRIS_ADMIN,
  TRIS_PUBLICS,
  type TriAdmin,
  type TriPublic,
  VISIBILITES,
  type Visibilite,
} from '../constantes.js';

const PRIX_MAX = 100_000_000;
const STOCK_MAX = 1_000_000;

/** « true » / « false » d'une URL → booléen (les autres valeurs restent et sont refusées). */
const BooleenDeRequete = () =>
  Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  );

/** Chaîne vide d'une URL = filtre absent. */
const VideCommeAbsent = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  );

// ───────────── Filtres des listes ─────────────

class FiltresProduitsDto {
  /** Identifiant de collection. */
  @IsOptional()
  @VideCommeAbsent()
  @IsString({ message: 'Le filtre « collection » doit être un identifiant.' })
  collection?: string;

  /** Identifiant de catégorie. */
  @IsOptional()
  @VideCommeAbsent()
  @IsString({ message: 'Le filtre « categorie » doit être un identifiant.' })
  categorie?: string;

  /** `true` : seulement les produits des catégories hors collection ; `false` : seulement les autres. */
  @IsOptional()
  @BooleenDeRequete()
  @IsBoolean({
    message: 'Le filtre « horsCollection » doit valoir true ou false.',
  })
  horsCollection?: boolean;

  /** Texte cherché dans le nom (sans tenir compte des accents ni des espaces). */
  @IsOptional()
  @VideCommeAbsent()
  @IsString({ message: 'La recherche doit être un texte.' })
  @MaxLength(80, { message: 'La recherche dépasse 80 caractères.' })
  recherche?: string;

  /** Page demandée, à partir de 1. */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La page doit être un nombre entier.' })
  @Min(1, { message: 'La page doit être supérieure ou égale à 1.' })
  page: number = 1;
}

export class ProduitsPublicsRequeteDto extends FiltresProduitsDto {
  /** `true` : seulement les produits mis en avant sur l'accueil. */
  @IsOptional()
  @BooleenDeRequete()
  @IsBoolean({ message: 'Le filtre « misEnAvant » doit valoir true ou false.' })
  misEnAvant?: boolean;

  /** `true` : seulement les produits de la page « Tendance ». */
  @IsOptional()
  @BooleenDeRequete()
  @IsBoolean({ message: 'Le filtre « tendance » doit valoir true ou false.' })
  tendance?: boolean;

  /** Produit à exclure (« Vous aimerez aussi » sur une fiche). */
  @IsOptional()
  @VideCommeAbsent()
  @IsString({
    message: 'Le filtre « sauf » doit être un identifiant de produit.',
  })
  sauf?: string;

  @IsOptional()
  @IsIn(TRIS_PUBLICS, {
    message: `Le tri doit être l'un de : ${TRIS_PUBLICS.join(', ')}.`,
  })
  tri: TriPublic = 'defaut';

  /** Produits par page (48 au plus). */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Le nombre de produits par page doit être un entier.' })
  @Min(1, { message: 'Il faut au moins 1 produit par page.' })
  @Max(48, { message: '48 produits par page au plus.' })
  parPage: number = 12;
}

export class ProduitsAdminRequeteDto extends FiltresProduitsDto {
  @IsOptional()
  @IsIn(NIVEAUX_STOCK, {
    message: `Le filtre de stock doit être l'un de : ${NIVEAUX_STOCK.join(', ')}.`,
  })
  stock?: NiveauStock;

  @IsOptional()
  @IsIn(VISIBILITES, {
    message: `La visibilité doit être l'une de : ${VISIBILITES.join(', ')}.`,
  })
  visibilite?: Visibilite;

  @IsOptional()
  @IsIn(TRIS_ADMIN, {
    message: `Le tri doit être l'un de : ${TRIS_ADMIN.join(', ')}.`,
  })
  tri: TriAdmin = 'recent';

  /** Produits par page (100 au plus). */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Le nombre de produits par page doit être un entier.' })
  @Min(1, { message: 'Il faut au moins 1 produit par page.' })
  @Max(100, { message: '100 produits par page au plus.' })
  parPage: number = 20;
}

// ───────────── Écriture ─────────────

export class DeclinaisonEnvoyeeDto {
  /** Identifiant d'une déclinaison existante ; absent pour en créer une. */
  @IsOptional()
  @IsString({ message: "L'identifiant d'une déclinaison doit être un texte." })
  id?: string;

  /**
   * Taille, longueur, métal…
   * @example "T52"
   */
  @Nettoyer()
  @IsString({ message: 'Le nom de chaque déclinaison doit être un texte.' })
  @IsNotEmpty({
    message: 'Chaque déclinaison doit avoir un nom (ex. « T52 »).',
  })
  @MaxLength(40, { message: 'Un nom de déclinaison dépasse 40 caractères.' })
  nom: string;

  @IsInt({
    message: 'Le stock de chaque déclinaison doit être un nombre entier.',
  })
  @Min(0, { message: 'Le stock d’une déclinaison ne peut pas être négatif.' })
  @Max(STOCK_MAX, {
    message: `Le stock d’une déclinaison dépasse ${STOCK_MAX}.`,
  })
  stock: number;
}

/** Tous les champs du produit : la création et la modification envoient la fiche complète. */
export class CreerProduitDto {
  /** @example "bagues" */
  @IsString({ message: 'Choisissez la catégorie du produit.' })
  @IsNotEmpty({ message: 'Choisissez la catégorie du produit.' })
  categorieId: string;

  /** @example "Solitaire Émeraude" */
  @Nettoyer()
  @IsString({ message: 'Le nom du produit doit être un texte.' })
  @IsNotEmpty({ message: 'Donnez un nom au produit.' })
  @MaxLength(80, { message: 'Le nom du produit dépasse 80 caractères.' })
  nom: string;

  /** Prix de vente en francs CFA. */
  @IsInt({ message: 'Le prix doit être un nombre entier de francs CFA.' })
  @Min(0, { message: 'Le prix ne peut pas être négatif.' })
  @Max(PRIX_MAX, { message: `Le prix dépasse ${PRIX_MAX} FCFA.` })
  prix: number;

  /** Ancien prix affiché barré ; `null` ou absent : pas de promotion. */
  @IsOptional()
  @IsInt({ message: 'Le prix barré doit être un nombre entier de francs CFA.' })
  @Min(1, { message: 'Le prix barré doit être positif.' })
  @Max(PRIX_MAX, { message: `Le prix barré dépasse ${PRIX_MAX} FCFA.` })
  prixBarre?: number | null;

  /** Vide : la fiche affiche la description de la catégorie. */
  @IsOptional()
  @Nettoyer()
  @IsString({ message: 'La description doit être un texte.' })
  @MaxLength(3000, { message: 'La description dépasse 3 000 caractères.' })
  description?: string;

  /** Stock d'un produit sans déclinaison. */
  @IsOptional()
  @IsInt({ message: 'Le stock doit être un nombre entier.' })
  @Min(0, { message: 'Le stock ne peut pas être négatif.' })
  @Max(STOCK_MAX, { message: `Le stock dépasse ${STOCK_MAX}.` })
  stock?: number;

  /** Alerte « stock faible » à partir de cette quantité (3 par défaut). */
  @IsOptional()
  @IsInt({ message: 'Le seuil de stock faible doit être un nombre entier.' })
  @Min(0, { message: 'Le seuil de stock faible ne peut pas être négatif.' })
  @Max(1000, { message: 'Le seuil de stock faible dépasse 1 000.' })
  seuilStockFaible?: number;

  /** `true` : absent de la boutique. */
  @IsOptional()
  @IsBoolean({ message: '« Masqué » doit valoir vrai ou faux.' })
  masque?: boolean;

  /** `true` : affiché dans « La sélection » de l'accueil. */
  @IsOptional()
  @IsBoolean({ message: '« Mis en avant » doit valoir vrai ou faux.' })
  misEnAvant?: boolean;

  /** `true` : affiché sur la page « Tendance ». */
  @IsOptional()
  @IsBoolean({ message: '« Tendance » doit valoir vrai ou faux.' })
  tendance?: boolean;

  /** Tailles, longueurs… dans l'ordre d'affichage. Sans déclinaison, le produit a son propre stock. */
  @IsOptional()
  @IsArray({ message: 'Les déclinaisons doivent être une liste.' })
  @ArrayMaxSize(MAX_DECLINAISONS, {
    message: `${MAX_DECLINAISONS} déclinaisons au plus par produit.`,
  })
  @ValidateNested({ each: true })
  @Type(() => DeclinaisonEnvoyeeDto)
  declinaisons?: DeclinaisonEnvoyeeDto[];
}

export class ModifierProduitDto extends CreerProduitDto {
  /** Version lue avant la modification (refus 409 si le produit a changé entre-temps). */
  @IsInt({ message: 'La version doit être un nombre entier.' })
  @Min(1, { message: 'La version doit être supérieure ou égale à 1.' })
  version: number;
}

/**
 * Bascule rapide depuis la liste de l'admin : seuls les champs envoyés changent, le reste de la
 * fiche (stock compris) est laissé tel quel, d'où l'absence de version.
 */
export class EtatProduitDto {
  /** `true` : absent de la boutique. */
  @IsOptional()
  @IsBoolean({ message: '« Masqué » doit valoir vrai ou faux.' })
  masque?: boolean;

  /** `true` : affiché dans « La sélection » de l'accueil. */
  @IsOptional()
  @IsBoolean({ message: '« Mis en avant » doit valoir vrai ou faux.' })
  misEnAvant?: boolean;

  /** `true` : affiché sur la page « Tendance ». */
  @IsOptional()
  @IsBoolean({ message: '« Tendance » doit valoir vrai ou faux.' })
  tendance?: boolean;
}

// ───────────── Réponses ─────────────

export class PhotoDto {
  id: string;
  /** Chemin relatif à l'API, à garder en cache (la photo ne change jamais). */
  url: string;
  largeur: number;
  hauteur: number;
}

export class RepereDto {
  id: string;
  nom: string;
}

/** Carte produit de la boutique. */
export class ProduitResumeDto {
  id: string;
  nom: string;
  prix: number;
  prixBarre: number | null;
  categorie: RepereDto;
  /** Collection de la catégorie ; `null` : catégorie hors collection. */
  collection: RepereDto | null;
  /** Les deux premières photos : visuel principal et photo du survol. */
  photos: PhotoDto[];
  epuise: boolean;
  /** Produit de la page « Tendance » (badge sur sa photo). */
  tendance: boolean;
}

export class DeclinaisonPubliqueDto {
  id: string;
  nom: string;
  /** Quantité commandable (10 au plus) ; 0 = épuisée. */
  quantiteMax: number;
}

/** Fiche produit de la boutique. */
export class ProduitPublicDto extends ProduitResumeDto {
  /** Description du produit, ou à défaut celle de sa catégorie. */
  description: string;
  declinaisons: DeclinaisonPubliqueDto[];
  /** Quantité commandable du produit (la plus grande de ses déclinaisons). */
  quantiteMax: number;
}

export class PageProduitsPublicsDto {
  elements: ProduitResumeDto[];
  total: number;
  page: number;
  parPage: number;
}

export class DeclinaisonAdminDto {
  id: string;
  nom: string;
  stock: number;
  niveauStock: NiveauStock;
}

export class ProduitAdminDto {
  id: string;
  nom: string;
  categorie: RepereDto;
  /** Collection de la catégorie ; `null` : catégorie hors collection. */
  collection: RepereDto | null;
  prix: number;
  prixBarre: number | null;
  /** Description propre du produit (vide = celle de la catégorie). */
  description: string;
  /** Stock propre (0 si le produit a des déclinaisons). */
  stock: number;
  /** Stock du produit ou somme de ses déclinaisons. */
  stockTotal: number;
  seuilStockFaible: number;
  niveauStock: NiveauStock;
  masque: boolean;
  misEnAvant: boolean;
  tendance: boolean;
  declinaisons: DeclinaisonAdminDto[];
  photos: PhotoDto[];
  version: number;
  creeLe: Date;
  modifieLe: Date;
}

export class PageProduitsAdminDto {
  elements: ProduitAdminDto[];
  total: number;
  page: number;
  parPage: number;
}
