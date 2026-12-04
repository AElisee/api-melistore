import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { Administrateur } from '../auth/entites/administrateur.entity.js';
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
    private readonly motsDePasse: MotsDePasseService,
    private readonly sessions: SessionsService,
  ) {}

  /** Le propriétaire d'abord, puis les membres actifs, puis les suspendus, chacun par nom. */
  async lister(): Promise<MembreDto[]> {
    const membres = await this.administrateurs.find({
      order: { proprietaire: 'DESC', actif: 'DESC', nom: 'ASC', id: 'ASC' },
    });
    return membres.map((m) => MembreDto.depuis(m));
  }

  /** 403 si le membre recevrait une permission que `acteur` n'a pas. */
  async creer(
    acteur: Administrateur,
    { nom, email, motDePasse, permissions }: CreerMembreDto,
  ): Promise<MembreDto> {
    const refus = refusPermissions(
      permissionsEffectives(acteur),
      [],
      normaliserPermissions(permissions),
    );
    if (refus) throw new ForbiddenException(refus);
    if (await this.administrateurs.existsBy({ email })) throw emailPris(email);
    const { identifiers } = await this.administrateurs.insert({
      nom,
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

    await this.administrateurs.update(id, {
      ...(dto.nom !== undefined && { nom: dto.nom }),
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

  private async trouver(id: number) {
    const membre = await this.administrateurs.findOneBy({ id });
    if (!membre) {
      throw new NotFoundException(
        `Le membre n°${id} n'existe pas (ou plus) dans l'équipe.`,
      );
    }
    return membre;
  }
}
