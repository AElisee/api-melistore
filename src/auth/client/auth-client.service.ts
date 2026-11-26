import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import type { ConnexionDto } from '../dto/connexion.dto.js';
import type { InscriptionDto } from '../dto/inscription.dto.js';
import { Client } from '../entites/client.entity.js';
import { MotsDePasseService } from '../mots-de-passe.service.js';

const estDoublon = (erreur: unknown) =>
  erreur instanceof QueryFailedError &&
  (erreur.driverError as { code?: string } | undefined)?.code ===
    'ER_DUP_ENTRY';

@Injectable()
export class AuthClientService {
  constructor(
    @InjectRepository(Client)
    private readonly clients: Repository<Client>,
    private readonly motsDePasse: MotsDePasseService,
  ) {}

  async inscrire(donnees: InscriptionDto): Promise<Client> {
    const conflit = () =>
      new ConflictException(
        `Un compte client existe déjà avec l'adresse ${donnees.email}.`,
      );
    if (await this.clients.existsBy({ email: donnees.email })) throw conflit();

    try {
      const { identifiers } = await this.clients.insert({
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
  async connecter({ email, motDePasse }: ConnexionDto): Promise<Client> {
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
}
