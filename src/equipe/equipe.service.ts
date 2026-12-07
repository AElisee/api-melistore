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
import { MotsDePasseService } from '../auth/mots-de-passe.service.js';
import { SessionsService } from '../auth/sessions.service.js';
import {
  type CreerMembreDto,
  MembreDto,
  type ModifierMembreDto,
  type ReinitialisationMotDePasseDto,
} from './dto/equipe.dto.js';
import {
  normaliserPermissions,
  permissionsEffectives,
} from '../auth/permissions.js';
import {
  refusModification,
  refusPermissions,
  refusReinitialisation,
  refusSuppression,
} from './regles.js';

const emailPris = (email: string) =>
  new ConflictException(
    `L'adresse ${email} est déjà celle d'un membre de l'équipe.`,
  );

@Injectable()
export class EquipeService {
  constructor(
    @InjectRepository(Administrateur)
    private readonly administrateurs: Repository<Administrateur>,
    @InjectRepository(Role)
    private readonly roles: Repository<Role>,
    private readonly motsDePasse: MotsDePasseService,
    private readonly sessions: SessionsService,
  ) {}

  /** Le propriétaire d'abord, puis les membres actifs, puis les suspendus, chacun par nom. */
  async lister(): Promise<MembreDto[]> {
    const membres = await this.administrateurs.find({
      relations: { role: true },
      order: { proprietaire: 'DESC', actif: 'DESC', nom: 'ASC', id: 'ASC' },
    });
    return membres.map((m) => MembreDto.depuis(m));
  }

  /** 403 si le membre recevrait une permission que `acteur` n'a pas. */
  async creer(
    acteur: Administrateur,
    { nom, roleId, email, motDePasse, permissions }: CreerMembreDto,
  ): Promise<MembreDto> {
    const refus = refusPermissions(
      permissionsEffectives(acteur),
      [],
      normaliserPermissions(permissions),
    );
    if (refus) throw new ForbiddenException(refus);
    if (await this.administrateurs.existsBy({ email })) throw emailPris(email);
    await this.verifierRole(roleId);
    const { identifiers } = await this.administrateurs.insert({
      nom,
      roleId,
      email,
      motDePasse: await this.motsDePasse.hacher(motDePasse),
      permissions: normaliserPermissions(permissions),
      proprietaire: false,
      actif: true,
    });
    return MembreDto.depuis(await this.trouver(Number(identifiers[0].id)));
  }

  /**
   * Seuls les champs envoyés changent. Suspendre ferme les sessions du membre ; ses permissions
   * changent dès sa requête suivante (403 pour une permission ajoutée ou retirée que `acteur` n'a pas).
   */
  async modifier(
    acteur: Administrateur,
    id: number,
    dto: ModifierMembreDto,
  ): Promise<MembreDto> {
    const membre = await this.trouver(id);
    const refus =
      refusModification(acteur, membre, dto) ??
      (dto.permissions === undefined
        ? null
        : refusPermissions(
            permissionsEffectives(acteur),
            permissionsEffectives(membre),
            normaliserPermissions(dto.permissions),
          ));
    if (refus) throw new ForbiddenException(refus);

    if (
      dto.email !== undefined &&
      dto.email !== membre.email &&
      (await this.administrateurs.existsBy({ email: dto.email, id: Not(id) }))
    ) {
      throw emailPris(dto.email);
    }
    if (dto.roleId !== undefined && dto.roleId !== membre.roleId) {
      await this.verifierRole(dto.roleId);
    }

    await this.administrateurs.update(id, {
      ...(dto.nom !== undefined && { nom: dto.nom }),
      ...(dto.roleId !== undefined && { roleId: dto.roleId }),
      ...(dto.email !== undefined && { email: dto.email }),
      ...(dto.permissions !== undefined && {
        permissions: normaliserPermissions(dto.permissions),
      }),
      ...(dto.actif !== undefined && { actif: dto.actif }),
    });
    if (dto.actif === false) await this.sessions.fermerSessionsAdmin(id);
    return MembreDto.depuis(await this.trouver(id));
  }

  /** Donne un nouveau mot de passe au membre et ferme ses sessions. */
  async reinitialiserMotDePasse(
    acteur: Administrateur,
    id: number,
    { motDePasse }: ReinitialisationMotDePasseDto,
  ): Promise<void> {
    const membre = await this.trouver(id);
    const refus = refusReinitialisation(acteur, membre);
    if (refus) throw new ForbiddenException(refus);
    await this.administrateurs.update(id, {
      motDePasse: await this.motsDePasse.hacher(motDePasse),
    });
    await this.sessions.fermerSessionsAdmin(id);
  }

  /** Supprime le compte et ses sessions ; le journal garde son nom sur ses actions passées. */
  async supprimer(acteur: Administrateur, id: number): Promise<void> {
    const membre = await this.trouver(id);
    const refus = refusSuppression(acteur, membre);
    if (refus) throw new ForbiddenException(refus);
    await this.administrateurs.delete(id);
  }

  /** 404 si le rôle choisi n'existe pas (ou plus). */
  private async verifierRole(id: number) {
    if (!(await this.roles.existsBy({ id }))) {
      throw new NotFoundException(
        `Le rôle n°${id} n'existe pas (ou plus) : choisissez-en un autre.`,
      );
    }
  }

  private async trouver(id: number) {
    const membre = await this.administrateurs.findOne({
      where: { id },
      relations: { role: true },
    });
    if (!membre) {
      throw new NotFoundException(
        `Le membre n°${id} n'existe pas (ou plus) dans l'équipe.`,
      );
    }
    return membre;
  }
}
