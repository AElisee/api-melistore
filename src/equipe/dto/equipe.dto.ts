import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { NouveauMotDePasse } from '../../auth/dto/mot-de-passe.dto.js';
import { Nettoyer, NormaliserEmail } from '../../auth/dto/transformations.js';
import type { Administrateur } from '../../auth/entites/administrateur.entity.js';
import {
  type Permission,
  PERMISSIONS,
  permissionsEffectives,
} from '../../auth/permissions.js';

const LISTE_PERMISSIONS = PERMISSIONS.join(', ');

// ───────────── Réponses ─────────────

/** Membre de l'équipe (compte de l'espace admin), sans mot de passe. */
export class MembreDto {
  id: number;

  /** @example "Awa Koné" */
  nom: string;

  /** @example "awa@melistore.ci" */
  email: string;

  /** Compte `ADMIN_EMAIL` créé au démarrage : toutes les permissions, intouchable depuis l'équipe. */
  proprietaire: boolean;

  /** `false` : compte suspendu, qui ne peut plus se connecter. */
  actif: boolean;

  /** Permissions du membre, par module et par action (toutes pour le propriétaire). */
  @ApiProperty({
    enum: PERMISSIONS,
    isArray: true,
    example: ['commandes.consulter', 'avis.consulter', 'avis.moderer'],
  })
  permissions: Permission[];

  /** `null` s'il ne s'est jamais connecté. */
  derniereConnexionLe: Date | null;

  creeLe: Date;

  static depuis(admin: Administrateur): MembreDto {
    return {
      id: admin.id,
      nom: admin.nom,
      email: admin.email,
      proprietaire: admin.proprietaire,
      actif: admin.actif,
      permissions: permissionsEffectives(admin),
      derniereConnexionLe: admin.derniereConnexionLe,
      creeLe: admin.creeLe,
    };
  }
}

// ───────────── Requêtes ─────────────

/** Nom affiché dans l'admin et le journal. */
const NomMembre = () =>
  applyDecorators(
    Nettoyer(),
    IsString({ message: 'Le nom doit être une chaîne de caractères.' }),
    IsNotEmpty({ message: 'Le nom du membre est obligatoire.' }),
    MaxLength(100, { message: 'Le nom dépasse 100 caractères.' }),
  );

const EmailMembre = () =>
  applyDecorators(
    NormaliserEmail(),
    IsEmail({}, { message: "L'adresse e-mail n'est pas valide." }),
    MaxLength(254, { message: "L'adresse e-mail dépasse 254 caractères." }),
  );

const PermissionsMembre = () =>
  applyDecorators(
    IsArray({ message: 'Les permissions doivent être une liste.' }),
    ArrayMaxSize(PERMISSIONS.length, {
      message: `${PERMISSIONS.length} permissions au plus.`,
    }),
    IsIn(PERMISSIONS, {
      each: true,
      message: `Chaque permission doit être l'une de : ${LISTE_PERMISSIONS}.`,
    }),
  );

export class CreerMembreDto {
  /** @example "Awa Koné" */
  @NomMembre()
  nom: string;

  /** Adresse de connexion à l'admin. @example "awa@melistore.ci" */
  @EmailMembre()
  email: string;

  /** Mot de passe de la première connexion (8 à 128 caractères), à transmettre au membre. */
  @NouveauMotDePasse()
  motDePasse: string;

  /** Permissions accordées, par module et par action (liste vide : aucune). La consultation de chaque module touché est ajoutée d'office. */
  @ApiProperty({
    enum: PERMISSIONS,
    isArray: true,
    example: ['commandes.consulter', 'commandes.traiter'],
  })
  @PermissionsMembre()
  permissions: Permission[];
}

/** Seuls les champs envoyés changent. */
export class ModifierMembreDto {
  @IsOptional()
  @NomMembre()
  nom?: string;

  @IsOptional()
  @EmailMembre()
  email?: string;

  @ApiProperty({ enum: PERMISSIONS, isArray: true, required: false })
  @IsOptional()
  @PermissionsMembre()
  permissions?: Permission[];

  /** `false` suspend le compte (ses sessions sont fermées), `true` le réactive. */
  @IsOptional()
  @IsBoolean({ message: "L'état du compte (actif) doit être vrai ou faux." })
  actif?: boolean;
}

export class ReinitialisationMotDePasseDto {
  /** Nouveau mot de passe (8 à 128 caractères), à transmettre au membre. */
  @NouveauMotDePasse('Le nouveau mot de passe')
  motDePasse: string;
}
