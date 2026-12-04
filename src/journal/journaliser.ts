import { SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { DataSource, EntityTarget } from 'typeorm';
import type { Action, TypeActeur, TypeCible } from './regles.js';

export const CLE_JOURNAL = 'melistore:journal';

export interface ActeurJournal {
  type: TypeActeur;
  id?: number | null;
  nom?: string | null;
}

export interface CibleJournal {
  type: TypeCible;
  id?: string | number | null;
  libelle?: string | null;
}

/** Ce que voit un extracteur : la requête, et la réponse une fois l'action réussie. */
export interface ContexteJournal<R = any> {
  req: Request;
  params: Record<string, string>;
  /**
   * Corps brut de la requête : le `ValidationPipe` l'a accepté (l'action a réussi), mais ne l'a ni
   * nettoyé ni converti. À lire prudemment.
   */
  corps: any;
  /** Absente en cas d'échec. */
  reponse?: R;
  /** Valeur lue par `avant`, avant l'exécution de l'action. */
  avant?: string;
}

export interface OptionsJournal<R = any> {
  /** Élément touché par l'action. */
  cible?: (ctx: ContexteJournal<R>) => CibleJournal | undefined;
  /** Précision affichée sous l'action (motif…). */
  detail?: (ctx: ContexteJournal<R>) => unknown;
  /** Auteur, pour une route sans session (connexion, inscription) ; sinon le compte de la requête. */
  acteur?: (ctx: ContexteJournal<R>) => ActeurJournal | undefined;
  /**
   * Lecture faite avant l'action, quand la réponse ne permet plus de nommer la cible
   * (suppression). Un échec de lecture n'empêche pas l'action.
   */
  avant?: (
    ctx: ContexteJournal<never>,
    dataSource: DataSource,
  ) => Promise<string | undefined>;
  /** Journalise aussi les refus 401 (connexion refusée), sous l'action `connexion.refusee`. */
  refus?: boolean;
  /** Condition pour journaliser (ex. déconnexion d'une session réellement ouverte). */
  si?: (ctx: ContexteJournal<R>) => boolean;
}

/**
 * Inscrit l'action au journal une fois réussie (lue par `JournalInterceptor`). L'auteur, l'adresse
 * IP et le navigateur sont tirés de la requête ; les options nomment l'élément touché.
 */
export const Journaliser = <R = any>(
  action: Action,
  options: OptionsJournal<R> = {},
) => SetMetadata(CLE_JOURNAL, { action, options });

/** Pour `avant` : nom de l'élément `:param` avant sa suppression. */
export const nomAvant =
  (entite: EntityTarget<{ id: string | number; nom: string }>, param = 'id') =>
  async ({ params }: ContexteJournal<never>, dataSource: DataSource) => {
    const element = await dataSource
      .getRepository(entite)
      .findOne({ where: { id: params[param] }, select: { nom: true } });
    return element?.nom;
  };

/** Texte du corps, ou `undefined`. */
export const texte = (valeur: unknown) =>
  typeof valeur === 'string' && valeur.trim() ? valeur.trim() : undefined;
