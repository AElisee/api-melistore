import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Put,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, ExigePermission } from '../auth/decorateurs.js';
import { type ContexteJournal, Journaliser } from '../journal/journaliser.js';
import { sectionsParametres } from '../journal/regles.js';
import {
  type EmplacementImage,
  LIBELLES_EMPLACEMENTS,
  TAILLE_MAX_IMAGE,
} from './constantes.js';
import {
  ModifierParametresDto,
  TexteAlternatifDto,
} from './dto/modifier-parametres.dto.js';
import { ParametresPublicsDto } from './dto/parametres-publics.dto.js';
import { EmplacementPipe } from './emplacement.pipe.js';
import { FiltreEnvoiImage } from './filtre-envoi-image.js';
import { type FichierRecu, ParametresService } from './parametres.service.js';

/** Image visée, nommée pour le journal (« Le logo »). */
const imageVisee = ({ params }: ContexteJournal) => {
  const libelle =
    LIBELLES_EMPLACEMENTS[params.emplacement as EmplacementImage] ??
    params.emplacement;
  return {
    type: 'parametres' as const,
    id: params.emplacement,
    libelle: libelle.charAt(0).toUpperCase() + libelle.slice(1),
  };
};

@ApiTags('Paramètres (admin)')
@ApiCookieAuth('admin')
@AdminOnly()
@ExigePermission('parametres.modifier')
@Controller('admin/parametres')
export class AdminParametresController {
  constructor(private readonly parametres: ParametresService) {}

  /** Modifie les paramètres : identité, menu, hero, livraison, localisation, contact, horaires (seuls les champs envoyés changent). */
  @Patch()
  @Journaliser('parametres.modifies', {
    detail: ({ corps }) => sectionsParametres(corps),
  })
  modifier(
    @Body() donnees: ModifierParametresDto,
  ): Promise<ParametresPublicsDto> {
    return this.parametres.modifier(donnees);
  }

  /** Remplace l'image d'un emplacement (JPEG, PNG ou WebP, 5 Mo maximum). */
  @Put('images/:emplacement')
  @Journaliser('parametres.image.enregistree', { cible: imageVisee })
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
      properties: {
        image: { type: 'string', format: 'binary' },
        texteAlternatif: { type: 'string', maxLength: 200 },
      },
    },
  })
  enregistrerImage(
    @Param('emplacement', EmplacementPipe) emplacement: EmplacementImage,
    @UploadedFile() fichier: FichierRecu | undefined,
    @Body() { texteAlternatif }: TexteAlternatifDto,
  ): Promise<ParametresPublicsDto> {
    return this.parametres.enregistrerImage(
      emplacement,
      fichier,
      texteAlternatif,
    );
  }

  /** Change la description d'une image déjà envoyée, sans la renvoyer. */
  @Patch('images/:emplacement')
  @Journaliser('parametres.image.decrite', { cible: imageVisee })
  modifierTexteAlternatif(
    @Param('emplacement', EmplacementPipe) emplacement: EmplacementImage,
    @Body() { texteAlternatif }: TexteAlternatifDto,
  ): Promise<ParametresPublicsDto> {
    return this.parametres.modifierTexteAlternatif(
      emplacement,
      texteAlternatif ?? '',
    );
  }

  /** Retire l'image d'un emplacement. */
  @Delete('images/:emplacement')
  @Journaliser('parametres.image.retiree', { cible: imageVisee })
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerImage(
    @Param('emplacement', EmplacementPipe) emplacement: EmplacementImage,
  ): Promise<void> {
    return this.parametres.supprimerImage(emplacement);
  }
}
