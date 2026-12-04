import { applyDecorators } from '@nestjs/common';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

/** Nouveau mot de passe : 8 à 128 caractères. `nom` commence le message (« Le mot de passe »). */
export const NouveauMotDePasse = (nom = 'Le mot de passe') =>
  applyDecorators(
    IsString({ message: `${nom} doit être une chaîne de caractères.` }),
    MinLength(8, { message: `${nom} doit contenir au moins 8 caractères.` }),
    MaxLength(128, { message: `${nom} dépasse 128 caractères.` }),
  );

/** Changement de mot de passe par le membre de l'équipe connecté. */
export class ChangementMotDePasseDto {
  /** Mot de passe utilisé jusqu'ici. */
  @IsString({
    message: 'Le mot de passe actuel doit être une chaîne de caractères.',
  })
  @IsNotEmpty({ message: 'Le mot de passe actuel est obligatoire.' })
  @MaxLength(128, { message: 'Le mot de passe actuel dépasse 128 caractères.' })
  motDePasseActuel: string;

  /** 8 à 128 caractères. */
  @NouveauMotDePasse('Le nouveau mot de passe')
  nouveauMotDePasse: string;
}
