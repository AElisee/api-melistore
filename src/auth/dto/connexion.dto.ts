import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { NormaliserEmail } from './transformations.js';

export class ConnexionDto {
  /**
   * Adresse e-mail du compte.
   * @example "cliente@exemple.fr"
   */
  @NormaliserEmail()
  @IsEmail({}, { message: "L'adresse e-mail n'est pas valide." })
  @MaxLength(254, {
    message: "L'adresse e-mail dépasse 254 caractères.",
  })
  email: string;

  /** Mot de passe du compte. */
  @IsString({ message: 'Le mot de passe doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le mot de passe est obligatoire.' })
  @MaxLength(128, { message: 'Le mot de passe dépasse 128 caractères.' })
  motDePasse: string;
}
