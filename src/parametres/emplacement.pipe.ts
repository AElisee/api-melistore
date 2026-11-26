import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { EMPLACEMENTS_IMAGE, type EmplacementImage } from './constantes.js';

/** Vérifie le paramètre `:emplacement` d'une route d'image. */
export class EmplacementPipe implements PipeTransform<
  string,
  EmplacementImage
> {
  transform(valeur: string): EmplacementImage {
    if ((EMPLACEMENTS_IMAGE as readonly string[]).includes(valeur)) {
      return valeur as EmplacementImage;
    }
    throw new BadRequestException(
      `L'emplacement d'image « ${valeur} » n'existe pas : utilisez ${EMPLACEMENTS_IMAGE.join(', ')}.`,
    );
  }
}
