import {
  type CallHandler,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Request } from 'express';
import { catchError, from, mergeMap, type Observable, switchMap } from 'rxjs';
import { DataSource } from 'typeorm';
import type { CompteConnecte } from '../auth/compte-connecte.js';
import {
  type ActeurJournal,
  CLE_JOURNAL,
  type ContexteJournal,
  type OptionsJournal,
} from './journaliser.js';
import type { Action, Resultat } from './regles.js';
import { JournalService } from './journal.service.js';

interface MetaJournal {
  action: Action;
  options: OptionsJournal;
}

/** Auteur tiré du compte connecté : nom du membre (ou son e-mail), « Prénom Nom » du client. */
export const acteurDuCompte = (compte: CompteConnecte): ActeurJournal =>
  compte.espace === 'admin'
    ? {
        type: 'admin',
        id: compte.administrateur.id,
        nom: compte.administrateur.nom || compte.administrateur.email,
      }
    : {
        type: 'client',
        id: compte.client.id,
        nom: `${compte.client.prenom} ${compte.client.nom}`,
      };

/**
 * Intercepteur global : inscrit au journal chaque route marquée `@Journaliser`, après la réussite de
 * l'action (et les refus 401 si `refus`). L'écriture est attendue avant de répondre, pour qu'un écran
 * relu aussitôt la voie ; si elle échoue, l'erreur va dans les logs et la réponse part quand même :
 * l'action est faite, la refuser après coup tromperait l'utilisateur.
 */
@Injectable()
export class JournalInterceptor implements NestInterceptor {
  private readonly logger = new Logger(JournalInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly journal: JournalService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  intercept(
    contexte: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    const meta = this.reflector.get<MetaJournal | undefined>(
      CLE_JOURNAL,
      contexte.getHandler(),
    );
    if (!meta) return next.handle();

    const req = contexte.switchToHttp().getRequest<Request>();
    const base = (): ContexteJournal => ({
      req,
      params: req.params as Record<string, string>,
      corps: req.body,
    });

    return from(this.lireAvant(meta, base())).pipe(
      switchMap((avant) =>
        next.handle().pipe(
          mergeMap(async (reponse: unknown) => {
            await this.ecrire(meta, 'succes', { ...base(), avant, reponse });
            return reponse;
          }),
          catchError((erreur: unknown) =>
            from(
              (async () => {
                if (
                  meta.options.refus &&
                  erreur instanceof HttpException &&
                  erreur.getStatus() === (HttpStatus.UNAUTHORIZED as number)
                ) {
                  await this.ecrire(
                    meta,
                    'echec',
                    { ...base(), avant },
                    erreur,
                  );
                }
                throw erreur;
              })(),
            ),
          ),
        ),
      ),
    );
  }

  private async lireAvant(
    { action, options }: MetaJournal,
    ctx: ContexteJournal,
  ) {
    if (!options.avant) return undefined;
    try {
      return await options.avant(
        ctx as ContexteJournal<never>,
        this.dataSource,
      );
    } catch (erreur) {
      this.logger.warn(`Journal (${action}) : lecture préalable impossible`);
      this.logger.debug(erreur);
      return undefined;
    }
  }

  private async ecrire(
    { action, options }: MetaJournal,
    resultat: Resultat,
    ctx: ContexteJournal,
    erreur?: HttpException,
  ) {
    try {
      if (options.si && !options.si(ctx)) return;
      const acteur: ActeurJournal =
        options.acteur?.(ctx) ??
        (ctx.req.compte ? acteurDuCompte(ctx.req.compte) : { type: 'anonyme' });
      await this.journal.enregistrer({
        action: resultat === 'echec' ? 'connexion.refusee' : action,
        resultat,
        acteur,
        cible: options.cible?.(ctx),
        // Refus : la précision de la route (l'espace) puis la raison du refus.
        detail: erreur
          ? [options.detail?.(ctx), erreur.message].filter(Boolean).join(' · ')
          : options.detail?.(ctx),
        ip: ctx.req.ip,
        navigateur: ctx.req.headers['user-agent'],
      });
    } catch (e) {
      this.logger.error(
        `Journal : l'action « ${action} » (${resultat}) n'a pas pu être enregistrée`,
        e instanceof Error ? e.stack : String(e),
      );
    }
  }
}
