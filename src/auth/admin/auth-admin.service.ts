import {
  ForbiddenException,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { ConnexionDto } from '../dto/connexion.dto.js';
import type { ChangementMotDePasseDto } from '../dto/mot-de-passe.dto.js';
import { Administrateur } from '../entites/administrateur.entity.js';
import { MotsDePasseService } from '../mots-de-passe.service.js';
import { SessionsService } from '../sessions.service.js';

@Injectable()
export class AuthAdminService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AuthAdminService.name);

  constructor(
    @InjectRepository(Administrateur)
    private readonly administrateurs: Repository<Administrateur>,
    private readonly motsDePasse: MotsDePasseService,
    private readonly sessions: SessionsService,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap() {
    await this.creerAdminInitial();
    const purgees = await this.sessions.purgerExpirees();
    if (purgees > 0)
      this.logger.log(`${purgees} session(s) expirée(s) supprimée(s).`);
  }

  /**
   * Crée le compte `ADMIN_EMAIL` / `ADMIN_PASSWORD` s'il n'existe pas encore : c'est le propriétaire de
   * la boutique, qui a toutes les permissions. Un compte existant n'est jamais modifié (changer
   * `ADMIN_PASSWORD` ensuite ne change pas son mot de passe), sauf pour le désigner propriétaire quand
   * l'équipe n'en a aucun (base créée avant les permissions).
   */
  private async creerAdminInitial() {
    const email = this.config
      .getOrThrow<string>('ADMIN_EMAIL')
      .trim()
      .toLowerCase();
    const motDePasse = this.config.getOrThrow<string>('ADMIN_PASSWORD');
    if (!email || !motDePasse) {
      throw new Error(
        'ADMIN_EMAIL et ADMIN_PASSWORD doivent être renseignés dans .env pour créer le compte administrateur.',
      );
    }
    if (motDePasse.length < 8) {
      throw new Error(
        `ADMIN_PASSWORD doit contenir au moins 8 caractères (il en contient ${motDePasse.length}).`,
      );
    }

    if (await this.administrateurs.existsBy({ email })) {
      if (!(await this.administrateurs.existsBy({ proprietaire: true }))) {
        await this.administrateurs.update(
          { email },
          { proprietaire: true, actif: true },
        );
        this.logger.log(`Compte administrateur ${email} désigné propriétaire.`);
      }
      return;
    }

    await this.administrateurs.insert({
      email,
      nom: this.config.get<string>('ADMIN_NOM') || 'Administrateur',
      motDePasse: await this.motsDePasse.hacher(motDePasse),
      proprietaire: !(await this.administrateurs.existsBy({
        proprietaire: true,
      })),
    });
    this.logger.log(`Compte administrateur ${email} créé.`);
  }

  /**
   * Vérifie l'e-mail et le mot de passe d'un administrateur.
   * Renvoie le compte avec la date de sa connexion précédente, puis enregistre celle-ci.
   */
  async connecter({
    email,
    motDePasse,
  }: ConnexionDto): Promise<Administrateur> {
    const admin = await this.administrateurs
      .createQueryBuilder('admin')
      .addSelect('admin.motDePasse')
      .where('admin.email = :email', { email })
      .getOne();

    const valide = await this.motsDePasse.verifier(
      admin?.motDePasse ?? null,
      motDePasse,
    );
    if (!admin || !valide) {
      throw new UnauthorizedException('E-mail ou mot de passe incorrect.');
    }
    // Dit seulement après un mot de passe correct : un inconnu n'apprend pas que le compte existe.
    if (!admin.actif) {
      throw new UnauthorizedException(
        "Ce compte est suspendu : demandez à la personne qui gère l'équipe de le réactiver.",
      );
    }

    await this.administrateurs.update(admin.id, {
      derniereConnexionLe: new Date(),
    });
    return admin;
  }

  /**
   * Change le mot de passe du membre connecté (403 si le mot de passe actuel est faux) et ferme ses
   * autres sessions ; celle en cours reste ouverte.
   */
  async changerMotDePasse(
    admin: Administrateur,
    sessionId: number,
    { motDePasseActuel, nouveauMotDePasse }: ChangementMotDePasseDto,
  ) {
    const avecHachage = await this.administrateurs
      .createQueryBuilder('admin')
      .addSelect('admin.motDePasse')
      .where('admin.id = :id', { id: admin.id })
      .getOneOrFail();
    if (
      !(await this.motsDePasse.verifier(
        avecHachage.motDePasse,
        motDePasseActuel,
      ))
    ) {
      throw new ForbiddenException('Le mot de passe actuel est incorrect.');
    }
    await this.administrateurs.update(admin.id, {
      motDePasse: await this.motsDePasse.hacher(nouveauMotDePasse),
    });
    await this.sessions.fermerSessionsAdmin(admin.id, sessionId);
  }
}
