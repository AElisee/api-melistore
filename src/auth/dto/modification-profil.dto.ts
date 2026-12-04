import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { CIVILITES, type Civilite } from '../constantes.js';
import {
  MOTIF_TELEPHONE,
  messageTelephone,
  Nettoyer,
  NormaliserEmail,
  NormaliserTelephone,
} from './transformations.js';

/** Champ absent = inchangé. `null` n'est accepté que pour retirer le téléphone. */
const siPresent = (champ: keyof ModificationProfilDto) =>
  ValidateIf((dto: ModificationProfilDto) => dto[champ] !== undefined);

/** Coordonnées que le client modifie lui-même ; seuls les champs envoyés changent. */
export class ModificationProfilDto {
  /** @example "madame" */
  @siPresent('civilite')
  @IsIn(CIVILITES, {
    message: `La civilité doit être l'une de : ${CIVILITES.join(', ')}.`,
  })
  civilite?: Civilite;

  /** @example "Awa" */
  @siPresent('prenom')
  @Nettoyer()
  @IsString({ message: 'Le prénom doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le prénom est obligatoire.' })
  @MaxLength(100, { message: 'Le prénom dépasse 100 caractères.' })
  prenom?: string;

  /** @example "Koné" */
  @siPresent('nom')
  @Nettoyer()
  @IsString({ message: 'Le nom doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le nom est obligatoire.' })
  @MaxLength(100, { message: 'Le nom dépasse 100 caractères.' })
  nom?: string;

  /**
   * Nouvelle adresse de connexion : exige `motDePasseActuel`.
   * @example "awa.kone@exemple.fr"
   */
  @siPresent('email')
  @NormaliserEmail()
  @IsEmail({}, { message: "L'adresse e-mail n'est pas valide." })
  @MaxLength(254, { message: "L'adresse e-mail dépasse 254 caractères." })
  email?: string;

  /**
   * Téléphone au format « 07 00 00 00 00 » (+225 retiré) ; `null` ou une chaîne vide le retire.
   * @example "07 00 00 00 00"
   */
  @IsOptional()
  @NormaliserTelephone(null)
  @IsString({ message: 'Le téléphone doit être une chaîne de caractères.' })
  @Matches(MOTIF_TELEPHONE, { message: messageTelephone('Le téléphone') })
  telephone?: string | null;

  /** Mot de passe actuel, exigé seulement pour changer d'adresse e-mail. */
  @IsOptional()
  @IsString({
    message: 'Le mot de passe actuel doit être une chaîne de caractères.',
  })
  @MaxLength(128, { message: 'Le mot de passe actuel dépasse 128 caractères.' })
  motDePasseActuel?: string;
}
