import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { Administrateur } from '../auth/entites/administrateur.entity.js';
import { Role } from '../auth/entites/role.entity.js';
import {
  normaliserPermissions,
  permissionsEffectives,
} from '../auth/permissions.js';
import {
  type CreerRoleDto,
  type ModifierRoleDto,
  RoleDto,
} from './dto/roles.dto.js';
import { refusPermissions, refusSuppressionRole } from './regles.js';

const nomPris = (nom: string) =>
  new ConflictException(`Le rôle « ${nom} » existe déjà dans l'équipe.`);

/**
 * Rôles de l'équipe : des modèles de permissions, choisis à l'ajout d'un membre. Comme pour un
 * membre, personne ne met dans un rôle (ni n'en retire) une permission qu'il n'a pas.
 */
@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private readonly roles: Repository<Role>,
    @InjectRepository(Administrateur)
    private readonly administrateurs: Repository<Administrateur>,
  ) {}

  /** Tous les rôles par nom, avec le nombre de membres qui portent chacun. */
  async lister(): Promise<RoleDto[]> {
    const [roles, comptes] = await Promise.all([
      this.roles.find({ order: { nom: 'ASC', id: 'ASC' } }),
      this.administrateurs
        .createQueryBuilder('a')
        .select('a.roleId', 'roleId')
        .addSelect('COUNT(*)', 'nombre')
        .where('a.roleId IS NOT NULL')
        .groupBy('a.roleId')
        .getRawMany<{ roleId: number; nombre: string }>(),
    ]);
    const parRole = new Map(
      comptes.map((c) => [Number(c.roleId), Number(c.nombre)]),
    );
    return roles.map((r) => RoleDto.depuis(r, parRole.get(r.id) ?? 0));
  }

  /** 409 si le nom est pris, 403 pour une permission que `acteur` n'a pas. */
  async creer(
    acteur: Administrateur,
    { nom, permissions }: CreerRoleDto,
  ): Promise<RoleDto> {
    const choisies = normaliserPermissions(permissions);
    const refus = refusPermissions(permissionsEffectives(acteur), [], choisies);
    if (refus) throw new ForbiddenException(refus);
    if (await this.roles.existsBy({ nom })) throw nomPris(nom);
    const { identifiers } = await this.roles.insert({
      nom,
      permissions: choisies,
    });
    return this.depuis(await this.trouver(Number(identifiers[0].id)));
  }

  /** Seuls les champs envoyés changent ; les membres du rôle gardent leurs permissions. */
  async modifier(
    acteur: Administrateur,
    id: number,
    dto: ModifierRoleDto,
  ): Promise<RoleDto> {
    const role = await this.trouver(id);
    const permissions =
      dto.permissions === undefined
        ? undefined
        : normaliserPermissions(dto.permissions);
    if (permissions) {
      const refus = refusPermissions(
        permissionsEffectives(acteur),
        normaliserPermissions(role.permissions),
        permissions,
      );
      if (refus) throw new ForbiddenException(refus);
    }
    if (
      dto.nom !== undefined &&
      (await this.roles.existsBy({ nom: dto.nom, id: Not(id) }))
    ) {
      throw nomPris(dto.nom);
    }
    await this.roles.update(id, {
      ...(dto.nom !== undefined && { nom: dto.nom }),
      ...(permissions && { permissions }),
    });
    return this.depuis(await this.trouver(id));
  }

  /** 409 tant qu'un membre porte le rôle, en les nommant. */
  async supprimer(id: number): Promise<void> {
    const role = await this.trouver(id);
    const membres = await this.administrateurs.find({
      where: { roleId: id },
      select: { nom: true },
      order: { nom: 'ASC' },
    });
    const refus = refusSuppressionRole(
      role.nom,
      membres.map((m) => m.nom),
    );
    if (refus) throw new ConflictException(refus);
    await this.roles.delete(id);
  }

  private async depuis(role: Role) {
    const nombre = await this.administrateurs.countBy({ roleId: role.id });
    return RoleDto.depuis(role, nombre);
  }

  private async trouver(id: number) {
    const role = await this.roles.findOneBy({ id });
    if (!role) {
      throw new NotFoundException(
        `Le rôle n°${id} n'existe pas (ou plus) dans l'équipe.`,
      );
    }
    return role;
  }
}
