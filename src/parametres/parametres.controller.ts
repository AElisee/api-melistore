import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../auth/decorateurs.js';
import type { EmplacementImage } from './constantes.js';
import { ParametresPublicsDto } from './dto/parametres-publics.dto.js';
import { EmplacementPipe } from './emplacement.pipe.js';
import { ParametresService } from './parametres.service.js';

@ApiTags('Paramètres')
@Public()
@Controller('parametres')
export class ParametresController {
  constructor(private readonly parametres: ParametresService) {}

  /** Nom, logo, menu et hero de la boutique. */
  @Get()
  lire(): Promise<ParametresPublicsDto> {
    return this.parametres.lire();
  }

  /**
   * Image d'un emplacement (`logo`, `hero-fond`, `hero-decor`, `boutique-1` à `boutique-3`).
   * L'URL renvoyée par `GET /parametres` change à chaque nouvelle image : elle peut être gardée en cache un an.
   */
  @Get('images/:emplacement')
  async image(
    @Param('emplacement', EmplacementPipe) emplacement: EmplacementImage,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const image = await this.parametres.lireImage(emplacement);
    res.set({
      'Cache-Control': 'public, max-age=31536000, immutable',
      // Le front (autre origine) affiche ces images publiques.
      'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    return new StreamableFile(image.donnees, {
      type: image.typeMime,
      length: image.donnees.length,
    });
  }
}
