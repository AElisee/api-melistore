import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Nettoyer } from '../../auth/dto/transformations.js';
import type { Role } from '../../auth/entites/role.entity.js';
import {
  normaliserPermissions,
  type Permission,
  PERMISSIONS,
} from '../../auth/permissions.js';
import { PermissionsMembre } from './equipe.dto.js';

// ───────────── Réponses ─────────────

/** Rôle de l'équipe : un nom et le modèle de permissions coché pour ses nouveaux membres. */
export class RoleDto {
  id: number;

  /** @example "Modérateur" */
  nom: string;

  @ApiProperty({
    enum: PERMISSIONS,
    isArray: true,
    example: ['avis.consulter', 'avis.moderer'],
  })
  permissions: Permission[];

  /** Membres qui portent ce rôle. */
  nombreMembres: number;

  static depuis(role: Role, nombreMembres: number): RoleDto {
    return {
      id: role.id,
      nom: role.nom,
      permissions: normaliserPermissions(role.permissions),
      nombreMembres,
    };
  }
}

// ───────────── Requêtes ─────────────

export class CreerRoleDto {
  /** Unique dans l'équipe (accents et casse ignorés). @example "Modérateur" */
  @Nettoyer()
  @IsString({ message: 'Le nom du rôle doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le nom du rôle est obligatoire.' })
  @MaxLength(60, { message: 'Le nom du rôle dépasse 60 caractères.' })
  nom: string;

  /** Modèle de permissions. La consultation de chaque module touché est ajoutée d'office. */
  @ApiProperty({
    enum: PERMISSIONS,
    isArray: true,
    example: ['avis.consulter', 'avis.moderer'],
  })
  @PermissionsMembre()
  permissions: Permission[];
}

/** Seuls les champs envoyés changent ; les membres qui portent le rôle gardent leurs permissions. */
export class ModifierRoleDto {
  @IsOptional()
  @Nettoyer()
  @IsString({ message: 'Le nom du rôle doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le nom du rôle est obligatoire.' })
  @MaxLength(60, { message: 'Le nom du rôle dépasse 60 caractères.' })
  nom?: string;

  @ApiProperty({ enum: PERMISSIONS, isArray: true, required: false })
  @IsOptional()
  @PermissionsMembre()
  permissions?: Permission[];
}
