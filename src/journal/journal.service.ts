import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository, type SelectQueryBuilder } from 'typeorm';
import { Administrateur } from '../auth/entites/administrateur.entity.js';
import { echapperLike } from '../comptes/regles.js';
import { cleJour } from '../tableau-de-bord/regles.js';
import type {
  EvenementJournalDto,
  JournalRequeteDto,
  PageJournalDto,
} from './dto/journal.dto.js';
import { EvenementJournal } from './entites/evenement-journal.entity.js';
import type { ActeurJournal, CibleJournal } from './journaliser.js';
import {
  ACTIONS,
  type Action,
  CATEGORIES,
  type Categorie,
  CONSERVATION_JOURS,
  erreursPeriode,
  libelleAction,
  type Resultat,
  tronquer,
} from './regles.js';

const JOUR_MS = 24 * 60 * 60 * 1000;

export interface EntreeJournal {
  action: Action;
  resultat: Resultat;
  acteur: ActeurJournal;
  cible?: CibleJournal;
  detail?: unknown;
  ip?: string;
  navigateur?: string;
}

const versDto = (e: EvenementJournal): EvenementJournalDto => ({
  id: e.id,
  le: e.le,
  jour: e.jour,
  categorie: e.categorie,
  action: e.action,
  libelle: libelleAction(e.action),
  resultat: e.resultat,
  acteur: { type: e.acteurType, id: e.acteurId, nom: e.acteurNom },
  cible: e.cibleType
    ? { type: e.cibleType, id: e.cibleId, libelle: e.cibleLibelle }
    : null,
  detail: e.detail,
  ip: e.ip,
  navigateur: e.navigateur,
});

@Injectable()
export class JournalService {
  private readonly logger = new Logger(JournalService.name);
  /** Jour de la dernière purge sur cette instance : au plus une par jour. */
  private purgeLe: string | undefined;

  constructor(
    @InjectRepository(EvenementJournal)
    private readonly evenements: Repository<EvenementJournal>,
    @InjectRepository(Administrateur)
    private readonly administrateurs: Repository<Administrateur>,
  ) {}

  async enregistrer({
    action,
    resultat,
    acteur,
    cible,
    detail,
    ip,
    navigateur,
  }: EntreeJournal) {
    const entree = {
      jour: cleJour(new Date()),
      categorie: ACTIONS[action].categorie,
      action,
      resultat,
      acteurType: acteur.type,
      acteurId: acteur.id ?? null,
      acteurNom: tronquer(acteur.nom, 254),
      cibleType: cible?.type ?? null,
      cibleId: tronquer(cible?.id == null ? null : String(cible.id), 100),
      cibleLibelle: tronquer(cible?.libelle, 200),
      detail: tronquer(detail, 500),
      ip: tronquer(ip, 45),
      navigateur: tronquer(navigateur, 255),
    };
    await this.evenements.insert({
      ...entree,
      recherche: [
        libelleAction(action),
        entree.acteurNom,
        entree.cibleLibelle,
        entree.cibleId,
        entree.detail,
        entree.ip,
      ]
        .filter(Boolean)
        .join(' ')
        .slice(0, 1000),
    });
    await this.purger();
  }

  /** Entrées filtrées, de la plus récente à la plus ancienne, avec le nombre de chaque catégorie. */
  async lister({
    categorie,
    acteur,
    membre,
    resultat,
    du,
    au,
    recherche,
    page,
    parPage,
  }: JournalRequeteDto): Promise<PageJournalDto> {
    const erreurs = erreursPeriode(du, au);
    if (erreurs.length) throw new BadRequestException(erreurs);

    // Filtres communs à la liste et aux compteurs par catégorie (sauf la catégorie elle-même).
    const filtrer = (qb: SelectQueryBuilder<EvenementJournal>) => {
      if (membre) {
        qb.andWhere("e.acteurType = 'admin' AND e.acteurId = :membre", {
          membre,
        });
      } else if (acteur) {
        qb.andWhere('e.acteurType = :acteur', { acteur });
      }
      if (resultat) qb.andWhere('e.resultat = :resultat', { resultat });
      if (du) qb.andWhere('e.jour >= :du', { du });
      if (au) qb.andWhere('e.jour <= :au', { au });
      const texte = recherche?.trim().replace(/\s+/g, ' ');
      if (texte) {
        qb.andWhere('e.recherche LIKE :texte', {
          texte: `%${echapperLike(texte)}%`,
        });
      }
      return qb;
    };

    const liste = filtrer(this.evenements.createQueryBuilder('e'));
    if (categorie) liste.andWhere('e.categorie = :categorie', { categorie });

    const [[lignes, total], comptes, membres] = await Promise.all([
      liste
        .orderBy('e.le', 'DESC')
        .addOrderBy('e.id', 'DESC')
        .skip((page - 1) * parPage)
        .take(parPage)
        .getManyAndCount(),
      filtrer(this.evenements.createQueryBuilder('e'))
        .select('e.categorie', 'categorie')
        .addSelect('COUNT(*)', 'nombre')
        .groupBy('e.categorie')
        .getRawMany<{ categorie: Categorie; nombre: string | number }>(),
      this.administrateurs.find({
        select: { id: true, nom: true, email: true },
        order: { nom: 'ASC', id: 'ASC' },
      }),
    ]);

    const parCategorie = Object.fromEntries(
      CATEGORIES.map((c) => [c, 0]),
    ) as Record<Categorie, number>;
    for (const { categorie: c, nombre } of comptes) {
      parCategorie[c] = Number(nombre);
    }
    return {
      elements: lignes.map(versDto),
      total,
      page,
      parPage,
      parCategorie,
      membres: membres.map((m) => ({ id: m.id, nom: m.nom || m.email })),
    };
  }

  private async purger() {
    const jour = cleJour(new Date());
    if (this.purgeLe === jour) return;
    this.purgeLe = jour;
    const { affected } = await this.evenements.delete({
      le: LessThan(new Date(Date.now() - CONSERVATION_JOURS * JOUR_MS)),
    });
    if (affected) {
      this.logger.log(
        `Journal : ${affected} entrée(s) de plus de ${CONSERVATION_JOURS} jours supprimée(s).`,
      );
    }
  }
}
