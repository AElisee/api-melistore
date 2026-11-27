import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../auth/decorateurs.js';
import { CatalogueService } from './catalogue.service.js';
import { StructurePubliqueDto } from './dto/catalogue.dto.js';
import {
  PageProduitsPublicsDto,
  ProduitPublicDto,
  ProduitsPublicsRequeteDto,
} from './dto/produits.dto.js';
import { ProduitsService } from './produits.service.js';

@ApiTags('Boutique')
@Public()
@Controller('boutique')
export class BoutiqueController {
  constructor(
    private readonly catalogue: CatalogueService,
    private readonly produits: ProduitsService,
  ) {}

  /**
   * Collections et catégories qui ont au moins un produit visible, dans l'ordre de la boutique,
   * puis les catégories hors collection.
   */
  @Get('structure')
  structure(): Promise<StructurePubliqueDto> {
    return this.catalogue.listerPubliques();
  }

  /** Produits visibles, filtrés et paginés. */
  @Get('produits')
  lister(
    @Query() requete: ProduitsPublicsRequeteDto,
  ): Promise<PageProduitsPublicsDto> {
    return this.produits.listerPublics(requete);
  }

  /** Fiche d'un produit visible (404 s'il est masqué ou n'existe pas). */
  @Get('produits/:id')
  lire(@Param('id') id: string): Promise<ProduitPublicDto> {
    return this.produits.lirePublic(id);
  }

  /** Photo d'un produit. Elle ne change jamais : elle peut être gardée en cache un an. */
  @Get('photos/:id')
  async photo(
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const photo = await this.produits.lirePhoto(id);
    res.set({
      'Cache-Control': 'public, max-age=31536000, immutable',
      // Le front (autre origine) affiche ces photos publiques.
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    return new StreamableFile(photo.donnees, {
      type: photo.typeMime,
      length: photo.donnees.length,
    });
  }
}
