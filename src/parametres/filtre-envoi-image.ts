import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  type ExceptionFilter,
  HttpException,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Response } from 'express';
import { TAILLE_MAX_IMAGE } from './constantes.js';

/** Traduit les erreurs de multer (en anglais) levées pendant la réception d'une image. */
@Catch(HttpException)
export class FiltreEnvoiImage implements ExceptionFilter {
  catch(erreur: HttpException, hote: ArgumentsHost) {
    let traduite = erreur;
    if (
      erreur instanceof PayloadTooLargeException &&
      erreur.message === 'File too large'
    ) {
      traduite = new PayloadTooLargeException(
        `L'image dépasse ${TAILLE_MAX_IMAGE / 1024 / 1024} Mo.`,
      );
    } else if (
      erreur instanceof BadRequestException &&
      [
        'Unexpected field',
        'Too many files',
        'Multipart: Boundary not found',
      ].includes(erreur.message)
    ) {
      traduite = new BadRequestException(
        "Envoyez une seule image, dans le champ « image » d'un formulaire multipart.",
      );
    }
    hote
      .switchToHttp()
      .getResponse<Response>()
      .status(traduite.getStatus())
      .json(traduite.getResponse());
  }
}
