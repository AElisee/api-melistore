import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, QueryFailedError, Repository } from 'typeorm';
import type { ConnexionDto } from '../dto/connexion.dto.js';
import type { InscriptionDto } from '../dto/inscription.dto.js';
import type { ModificationProfilDto } from '../dto/modification-profil.dto.js';
import { Utilisateur } from '../entites/utilisateur.entity.js';
import { MotsDePasseService } from '../mots-de-passe.service.js';

const estDoublon = (erreur: unknown) =>
  erreur instanceof QueryFailedError &&
  (erreur.driverError as { code?: string } | undefined)?.code ===
    'ER_DUP_ENTRY';

@Injectable()
export class AuthClientService {
  constructor(
    @InjectRepository(Utilisateur)
    private readonly clients: Repository<Utilisateur>,
    private readonly motsDePasse: MotsDePasseService,
  ) {}

  async inscrire(donnees: InscriptionDto): Promise<Utilisateur> {
    const conflit = () =>
      new ConflictException(
        `Un compte client existe déjà avec l'adresse ${donnees.email}.`,
      );
    if (await this.clients.existsBy({ email: donnees.email })) throw conflit();

    try {
      const { identifiers } = await this.clients.insert({
        civilite: donnees.civilite,
        prenom: donnees.prenom,
        nom: donnees.nom,
        email: donnees.email,
        telephone: donnees.telephone ?? null,
        motDePasse: await this.motsDePasse.hacher(donnees.motDePasse),
        derniereConnexionLe: new Date(),
      });
      return await this.clients.findOneByOrFail({
        id: identifiers[0].id as number,
      });
    } catch (erreur) {
      // Deux inscriptions simultanées avec la même adresse : l'index unique tranche.
      if (estDoublon(erreur)) throw conflit();
      throw erreur;
    }
  }

  /** Vérifie l'e-mail et le mot de passe ; le message ne dit pas lequel des deux est faux. */
  async connecter({ email, motDePasse }: ConnexionDto): Promise<Utilisateur> {
    const client = await this.clients
      .createQueryBuilder('client')
      .addSelect('client.motDePasse')
      .where('client.email = :email', { email })
      .getOne();

    const valide = await this.motsDePasse.verifier(
      client?.motDePasse ?? null,
      motDePasse,
    );
    if (!client || !valide) {
      throw new UnauthorizedException('E-mail ou mot de passe incorrect.');
    }

    await this.clients.update(client.id, { derniereConnexionLe: new Date() });
    return client;
  }

  /**
   * Coordonnées modifiées par le client lui-même. Changer d'adresse e-mail (l'identifiant de
   * connexion) exige le mot de passe actuel.
   */
  async modifierProfil(
    client: Utilisateur,
    { motDePasseActuel, ...donnees }: ModificationProfilDto,
  ): Promise<Utilisateur> {
    const nouvelEmail =
      donnees.email !== undefined && donnees.email !== client.email
        ? donnees.email
        : undefined;
    const conflit = () =>
      new ConflictException(
        `Un autre compte client utilise déjà l'adresse ${nouvelEmail}.`,
      );

    if (nouvelEmail) {
      if (!motDePasseActuel) {
        throw new BadRequestException([
          "Saisissez votre mot de passe actuel pour changer d'adresse e-mail.",
        ]);
      }
      const avecMotDePasse = await this.clients
        .createQueryBuilder('client')
        .addSelect('client.motDePasse')
        .where('client.id = :id', { id: client.id })
        .getOneOrFail();
      const valide = await this.motsDePasse.verifier(
        avecMotDePasse.motDePasse,
        motDePasseActuel,
      );
      if (!valide) {
        throw new ForbiddenException(
          "Le mot de passe actuel est incorrect : l'adresse e-mail n'a pas été changée.",
        );
      }
      if (
        await this.clients.existsBy({ email: nouvelEmail, id: Not(client.id) })
      ) {
        throw conflit();
      }
    }

    const modifications = Object.fromEntries(
      Object.entries(donnees).filter(([, valeur]) => valeur !== undefined),
    ) as Partial<Utilisateur>;
    if (Object.keys(modifications).length > 0) {
      try {
        await this.clients.update(client.id, modifications);
      } catch (erreur) {
        // Deux comptes qui prennent la même adresse au même instant : l'index unique tranche.
        if (estDoublon(erreur)) throw conflit();
        throw erreur;
      }
    }
    return this.clients.findOneByOrFail({ id: client.id });
  }
}
