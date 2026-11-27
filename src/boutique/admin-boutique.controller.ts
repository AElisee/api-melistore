import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly } from '../auth/decorateurs.js';
import { TAILLE_MAX_IMAGE } from '../parametres/constantes.js';
import { FiltreEnvoiImage } from '../parametres/filtre-envoi-image.js';
import { CatalogueService } from './catalogue.service.js';
import {
  CreerCategorieDto,
  CreerCollectionDto,
  ModifierCategorieDto,
  ModifierCollectionDto,
  OrdreCategoriesDto,
  OrdreDto,
  StructureAdminDto,
} from './dto/catalogue.dto.js';
import {
  CreerProduitDto,
  EtatProduitDto,
  ModifierProduitDto,
  PageProduitsAdminDto,
  ProduitAdminDto,
  ProduitsAdminRequeteDto,
} from './dto/produits.dto.js';
import { type FichierRecu, ProduitsService } from './produits.service.js';

/**
 * Gestion du catalogue. Chaque écriture sur les collections ou catégories renvoie toute la
 * structure à jour ; chaque écriture sur un produit renvoie sa fiche complète.
 */
@ApiTags('Boutique (admin)')
@ApiCookieAuth('admin')
@AdminOnly()
@Controller('admin/boutique')
export class AdminBoutiqueController {
  constructor(
    private readonly catalogue: CatalogueService,
    private readonly produits: ProduitsService,
  ) {}

  /**
   * Toute la structure : les collections et leurs catégories, puis les catégories hors collection,
   * avec le nombre de produits (masqués compris).
   */
  @Get('structure')
  structure(): Promise<StructureAdminDto> {
    return this.catalogue.listerAdmin();
  }

  // ───────────── Collections ─────────────

  @Post('collections')
  creerCollection(@Body() dto: CreerCollectionDto): Promise<StructureAdminDto> {
    return this.catalogue.creerCollection(dto);
  }

  /** Nouvel ordre des collections : tous les identifiants, chacun une fois. */
  @Put('collections/ordre')
  ordonnerCollections(@Body() { ids }: OrdreDto): Promise<StructureAdminDto> {
    return this.catalogue.ordonnerCollections(ids);
  }

  @Patch('collections/:id')
  modifierCollection(
    @Param('id') id: string,
    @Body() dto: ModifierCollectionDto,
  ): Promise<StructureAdminDto> {
    return this.catalogue.modifierCollection(id, dto);
  }

  /** Refusé (409) tant que la collection contient des catégories. */
  @Delete('collections/:id')
  supprimerCollection(@Param('id') id: string): Promise<StructureAdminDto> {
    return this.catalogue.supprimerCollection(id);
  }

  // ───────────── Catégories ─────────────

  /** Sans `collectionId` (ou à `null`) : catégorie hors collection. */
  @Post('categories')
  creerCategorie(@Body() dto: CreerCategorieDto): Promise<StructureAdminDto> {
    return this.catalogue.creerCategorie(dto);
  }

  /** Nouvel ordre des catégories d'une collection, ou de celles hors collection (`collectionId: null`). */
  @Put('categories/ordre')
  ordonnerCategories(
    @Body() { collectionId, ids }: OrdreCategoriesDto,
  ): Promise<StructureAdminDto> {
    return this.catalogue.ordonnerCategories(collectionId, ids);
  }

  /** `collectionId: null` sort la catégorie de sa collection. */
  @Patch('categories/:id')
  modifierCategorie(
    @Param('id') id: string,
    @Body() dto: ModifierCategorieDto,
  ): Promise<StructureAdminDto> {
    return this.catalogue.modifierCategorie(id, dto);
  }

  /** Refusé (409) tant que la catégorie contient des produits, masqués compris. */
  @Delete('categories/:id')
  supprimerCategorie(@Param('id') id: string): Promise<StructureAdminDto> {
    return this.catalogue.supprimerCategorie(id);
  }

  // ───────────── Produits ─────────────

  /** Tous les produits (masqués compris), filtrés et paginés, avec leur stock. */
  @Get('produits')
  listerProduits(
    @Query() requete: ProduitsAdminRequeteDto,
  ): Promise<PageProduitsAdminDto> {
    return this.produits.listerAdmin(requete);
  }

  @Get('produits/:id')
  lireProduit(@Param('id') id: string): Promise<ProduitAdminDto> {
    return this.produits.lireAdmin(id);
  }

  /** Crée un produit (sans photo : elles s'ajoutent ensuite, une par une). */
  @Post('produits')
  creerProduit(@Body() dto: CreerProduitDto): Promise<ProduitAdminDto> {
    return this.produits.creer(dto);
  }

  /** Remplace la fiche complète. Refusé (409) si `version` n'est plus celle du produit. */
  @Put('produits/:id')
  modifierProduit(
    @Param('id') id: string,
    @Body() dto: ModifierProduitDto,
  ): Promise<ProduitAdminDto> {
    return this.produits.modifier(id, dto);
  }

  /** Masque ou affiche, ajoute à l'accueil ou à la page Tendance (ou retire), sans toucher au reste. */
  @Patch('produits/:id')
  changerEtatProduit(
    @Param('id') id: string,
    @Body() dto: EtatProduitDto,
  ): Promise<ProduitAdminDto> {
    return this.produits.changerEtat(id, dto);
  }

  @Delete('produits/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerProduit(@Param('id') id: string): Promise<void> {
    return this.produits.supprimer(id);
  }

  /** Ajoute une photo (JPEG, PNG ou WebP, 5 Mo maximum ; 4 photos au plus par produit). */
  @Post('produits/:id/photos')
  @UseFilters(FiltreEnvoiImage)
  @UseInterceptors(
    FileInterceptor('image', {
      // Un peu au-dessus de la limite : au-delà, multer coupe ; en dessous, le service explique.
      limits: { fileSize: TAILLE_MAX_IMAGE * 2, files: 1 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image'],
      properties: { image: { type: 'string', format: 'binary' } },
    },
  })
  ajouterPhoto(
    @Param('id') id: string,
    @UploadedFile() fichier: FichierRecu | undefined,
  ): Promise<ProduitAdminDto> {
    return this.produits.ajouterPhoto(id, fichier);
  }

  /** Nouvel ordre des photos : la première devient le visuel principal. */
  @Put('produits/:id/photos/ordre')
  ordonnerPhotos(
    @Param('id') id: string,
    @Body() { ids }: OrdreDto,
  ): Promise<ProduitAdminDto> {
    return this.produits.ordonnerPhotos(id, ids);
  }

  @Delete('produits/:id/photos/:photoId')
  supprimerPhoto(
    @Param('id') id: string,
    @Param('photoId') photoId: string,
  ): Promise<ProduitAdminDto> {
    return this.produits.supprimerPhoto(id, photoId);
  }
}
