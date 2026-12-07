import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  AdminConnecte,
  AdminOnly,
  ExigePermission,
} from '../auth/decorateurs.js';
import { Administrateur } from '../auth/entites/administrateur.entity.js';
import { Role } from '../auth/entites/role.entity.js';
import { Journaliser, nomAvant } from '../journal/journaliser.js';
import { CreerRoleDto, ModifierRoleDto, RoleDto } from './dto/roles.dto.js';
import { detailModificationMembre, listePermissions } from './regles.js';
import { RolesService } from './roles.service.js';

/** `:id` entier ; 404 sinon, comme un rôle inconnu. */
const IdRole = new ParseIntPipe({
  exceptionFactory: () =>
    new NotFoundException(
      "Rôle introuvable : l'identifiant doit être un nombre.",
    ),
});

/**
 * Rôles de l'équipe (« Modérateur ») : un nom et un modèle de permissions, choisis à l'ajout d'un
 * membre. Mêmes permissions que l'équipe ; personne ne met dans un rôle une permission qu'il n'a pas.
 */
@ApiTags('Équipe (admin)')
@ApiCookieAuth('admin')
@AdminOnly()
@ExigePermission('equipe.consulter')
@Controller('admin/equipe/roles')
export class AdminRolesController {
  constructor(private readonly roles: RolesService) {}

  /** Tous les rôles par nom, avec leur nombre de membres. */
  @Get()
  lister(): Promise<RoleDto[]> {
    return this.roles.lister();
  }

  /** 409 si le nom est pris, 403 pour une permission que l'auteur n'a pas. */
  @Post()
  @ExigePermission('equipe.ajouter')
  @Journaliser<RoleDto>('role.ajoute', {
    cible: ({ reponse }) => ({
      type: 'role',
      id: reponse?.id,
      libelle: reponse?.nom,
    }),
    detail: ({ reponse }) =>
      `Permissions : ${listePermissions(reponse?.permissions)}`,
  })
  creer(
    @AdminConnecte() acteur: Administrateur,
    @Body() dto: CreerRoleDto,
  ): Promise<RoleDto> {
    return this.roles.creer(acteur, dto);
  }

  /** Nom ou modèle de permissions ; les membres qui portent le rôle gardent les leurs. */
  @Patch(':id')
  @ExigePermission('equipe.modifier')
  @Journaliser<RoleDto>('role.modifie', {
    cible: ({ reponse }) => ({
      type: 'role',
      id: reponse?.id,
      libelle: reponse?.nom,
    }),
    detail: ({ corps }) => detailModificationMembre(corps),
  })
  modifier(
    @AdminConnecte() acteur: Administrateur,
    @Param('id', IdRole) id: number,
    @Body() dto: ModifierRoleDto,
  ): Promise<RoleDto> {
    return this.roles.modifier(acteur, id, dto);
  }

  /** 409 tant qu'un membre porte le rôle. */
  @Delete(':id')
  @ExigePermission('equipe.supprimer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Journaliser('role.supprime', {
    avant: nomAvant(Role),
    cible: ({ avant }) => ({ type: 'role', libelle: avant }),
  })
  supprimer(@Param('id', IdRole) id: number): Promise<void> {
    return this.roles.supprimer(id);
  }
}
