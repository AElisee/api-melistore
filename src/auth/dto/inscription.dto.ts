import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CIVILITES, type Civilite } from '../constantes.js';
import {
  MOTIF_TELEPHONE,
  messageTelephone,
  Nettoyer,
  NormaliserEmail,
  NormaliserTelephone,
} from './transformations.js';

export class InscriptionDto {
  /**
   * Civilité du client.
   * @example "madame"
   */
  @IsIn(CIVILITES, {
    message: `La civilité est obligatoire et doit être l'une de : ${CIVILITES.join(', ')}.`,
  })
  civilite: Civilite;

  /**
   * Prénom du client.
   * @example "Awa"
   */
  @Nettoyer()
  @IsString({ message: 'Le prénom doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le prénom est obligatoire.' })
  @MaxLength(100, { message: 'Le prénom dépasse 100 caractères.' })
  prenom: string;

  /**
   * Nom de famille du client.
   * @example "Koné"
   */
  @Nettoyer()
  @IsString({ message: 'Le nom doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le nom est obligatoire.' })
  @MaxLength(100, { message: 'Le nom dépasse 100 caractères.' })
  nom: string;

  /**
   * Adresse e-mail, qui sert d'identifiant de connexion.
   * @example "awa.kone@exemple.fr"
   */
  @NormaliserEmail()
  @IsEmail({}, { message: "L'adresse e-mail n'est pas valide." })
  @MaxLength(254, { message: "L'adresse e-mail dépasse 254 caractères." })
  email: string;

  /**
   * Téléphone (facultatif), enregistré au format « 07 00 00 00 00 » (+225 retiré).
   * @example "07 00 00 00 00"
   */
  @NormaliserTelephone(undefined)
  @IsOptional()
  @IsString({ message: 'Le téléphone doit être une chaîne de caractères.' })
  @Matches(MOTIF_TELEPHONE, { message: messageTelephone('Le téléphone') })
  telephone?: string;

  /** Mot de passe : 8 à 128 caractères. */
  @IsString({ message: 'Le mot de passe doit être une chaîne de caractères.' })
  @MinLength(8, {
    message: 'Le mot de passe doit contenir au moins 8 caractères.',
  })
  @MaxLength(128, { message: 'Le mot de passe dépasse 128 caractères.' })
  motDePasse: string;
}
