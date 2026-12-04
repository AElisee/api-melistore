import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';
import { LessThan, Repository } from 'typeorm';
import type { CompteConnecte } from './compte-connecte.js';
import {
  DUREES_SESSION,
  NOMS_COOKIES,
  type EspaceSession,
} from './constantes.js';
import type { Administrateur } from './entites/administrateur.entity.js';
import type { Utilisateur } from './entites/utilisateur.entity.js';
import { Session } from './entites/session.entity.js';

type Titulaire =
  | { espace: 'client'; client: Utilisateur }
  | { espace: 'admin'; administrateur: Administrateur };

const hacherJeton = (jeton: string) =>
  createHash('sha256').update(jeton).digest('hex');

@Injectable()
export class SessionsService {
  constructor(
    @InjectRepository(Session)
    private readonly sessions: Repository<Session>,
    private readonly config: ConfigService,
  ) {}

  /** Ouvre une session et pose son cookie `httpOnly` sur la réponse. */
  async ouvrir(titulaire: Titulaire, req: Request, res: Response) {
    const jeton = randomBytes(32).toString('base64url');
    const expireLe = new Date(Date.now() + DUREES_SESSION[titulaire.espace]);

    await this.sessions.insert({
      jetonHash: hacherJeton(jeton),
      espace: titulaire.espace,
      client: titulaire.espace === 'client' ? titulaire.client : null,
      administrateur:
        titulaire.espace === 'admin' ? titulaire.administrateur : null,
      expireLe,
      ip: req.ip ?? null,
      userAgent: req.get('user-agent')?.slice(0, 255) ?? null,
    });

    res.cookie(NOMS_COOKIES[titulaire.espace], jeton, {
      ...this.optionsCookie(),
      expires: expireLe,
    });
  }

  /**
   * Retrouve le compte d'une session valide de l'espace demandé.
   * Renvoie `null` si le jeton est inconnu, d'un autre espace ou expiré
   * (une session expirée est supprimée au passage).
   */
  async valider(
    jeton: string,
    espace: EspaceSession,
  ): Promise<CompteConnecte | null> {
    const session = await this.sessions.findOne({
      where: { jetonHash: hacherJeton(jeton), espace },
      relations: { client: true, administrateur: true },
    });
    if (!session) return null;

    if (session.expireLe.getTime() <= Date.now()) {
      await this.sessions.delete(session.id);
      return null;
    }

    if (espace === 'client' && session.client) {
      return { espace, sessionId: session.id, client: session.client };
    }
    // Un membre suspendu perd l'accès aussitôt, même si une session était restée ouverte.
    if (espace === 'admin' && session.administrateur?.actif) {
      return {
        espace,
        sessionId: session.id,
        administrateur: session.administrateur,
      };
    }
    return null;
  }

  /**
   * Ferme la session du cookie de l'espace (s'il y en a une) et efface le cookie.
   * Renvoie le compte de la session fermée (pour le journal), ou `null` s'il n'y en avait pas.
   */
  async fermer(
    espace: EspaceSession,
    req: Request,
    res: Response,
  ): Promise<CompteConnecte | null> {
    const jeton: unknown = req.cookies?.[NOMS_COOKIES[espace]];
    let compte: CompteConnecte | null = null;
    if (typeof jeton === 'string' && jeton) {
      compte = await this.valider(jeton, espace);
      await this.sessions.delete({ jetonHash: hacherJeton(jeton), espace });
    }
    res.clearCookie(NOMS_COOKIES[espace], this.optionsCookie());
    return compte;
  }

  /**
   * Ferme toutes les sessions d'un membre de l'équipe (suspension, nouveau mot de passe), sauf
   * `sauf` : la session en cours quand il change lui-même son mot de passe.
   */
  async fermerSessionsAdmin(administrateurId: number, sauf?: number) {
    const qb = this.sessions
      .createQueryBuilder()
      .delete()
      .where('administrateurId = :administrateurId', { administrateurId });
    if (sauf !== undefined) qb.andWhere('id <> :sauf', { sauf });
    await qb.execute();
  }

  /** Supprime les sessions expirées et renvoie leur nombre. */
  async purgerExpirees(): Promise<number> {
    const resultat = await this.sessions.delete({
      expireLe: LessThan(new Date()),
    });
    return resultat.affected ?? 0;
  }

  private optionsCookie(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.get('NODE_ENV') === 'production',
      path: '/',
    };
  }
}
