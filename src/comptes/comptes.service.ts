import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Not, Repository } from 'typeorm';
import { Utilisateur } from '../auth/entites/utilisateur.entity.js';
import { Commande } from '../commandes/entites/commande.entity.js';
import type { TriComptes } from './constantes.js';
import type {
  CompteClientDto,
  ComptesRequeteDto,
  PageComptesDto,
} from './dto/comptes.dto.js';
import { motifsRecherche } from './regles.js';

/** Montant des commandes non annulées du compte `c` (0 s'il n'en a pas). */
const DEPENSE = `(SELECT COALESCE(SUM(cmd.total), 0) FROM commandes cmd WHERE cmd.utilisateurId = c.id AND cmd.statut <> 'annulee')`;

/** Colonnes de tri, jamais tirées de la requête HTTP ; l'identifiant départage. */
const ORDRES: Record<TriComptes, [string, 'ASC' | 'DESC'][]> = {
  recentes: [
    ['c.creeLe', 'DESC'],
    ['c.id', 'DESC'],
  ],
  nom: [
    ['c.nom', 'ASC'],
    ['c.prenom', 'ASC'],
    ['c.id', 'ASC'],
  ],
  // MariaDB range les dates nulles (jamais connecté) en dernier dans un tri décroissant.
  connexion: [
    ['c.derniereConnexionLe', 'DESC'],
    ['c.id', 'DESC'],
  ],
  depense: [
    ['depense', 'DESC'],
    ['c.id', 'DESC'],
  ],
};

/** Téléphone sans espaces, points, tirets ni « + », pour le comparer aux chiffres cherchés. */
const TELEPHONE_CHIFFRES = `REPLACE(REPLACE(REPLACE(REPLACE(c.telephone, ' ', ''), '.', ''), '-', ''), '+', '')`;

type Statistiques = Pick<
  CompteClientDto,
  'nombreCommandes' | 'montantDepense' | 'derniereCommandeLe'
>;

const SANS_COMMANDE: Statistiques = {
  nombreCommandes: 0,
  montantDepense: 0,
  derniereCommandeLe: null,
};

const versDto = (
  utilisateur: Utilisateur,
  statistiques: Statistiques,
): CompteClientDto => ({
  id: utilisateur.id,
  civilite: utilisateur.civilite,
  prenom: utilisateur.prenom,
  nom: utilisateur.nom,
  email: utilisateur.email,
  telephone: utilisateur.telephone,
  creeLe: utilisateur.creeLe,
  derniereConnexionLe: utilisateur.derniereConnexionLe,
  ...statistiques,
});

@Injectable()
export class ComptesService {
  constructor(
    @InjectRepository(Utilisateur)
    private readonly utilisateurs: Repository<Utilisateur>,
    @InjectRepository(Commande)
    private readonly commandes: Repository<Commande>,
  ) {}

  /**
   * Comptes utilisateurs avec leurs commandes. Un « client » est un utilisateur qui a au moins une
   * commande non annulée.
   */
  async lister({
    recherche,
    clients,
    tri,
    page,
    parPage,
  }: ComptesRequeteDto): Promise<PageComptesDto> {
    const qb = this.utilisateurs.createQueryBuilder('c');

    const motifs = recherche ? motifsRecherche(recherche) : null;
    if (motifs) {
      qb.andWhere(
        new Brackets((ou) => {
          ou.where(`CONCAT_WS(' ', c.prenom, c.nom) LIKE :texte`, {
            texte: motifs.texte,
          })
            .orWhere(`CONCAT_WS(' ', c.nom, c.prenom) LIKE :texte`)
            .orWhere('c.email LIKE :texte');
          if (motifs.telephone) {
            ou.orWhere(`${TELEPHONE_CHIFFRES} LIKE :telephone`, {
              telephone: motifs.telephone,
            });
          }
        }),
      );
    }
    if (clients !== undefined) {
      const existe = `EXISTS (SELECT 1 FROM commandes cmd WHERE cmd.utilisateurId = c.id AND cmd.statut <> 'annulee')`;
      qb.andWhere(clients ? existe : `NOT ${existe}`);
    }

    if (tri === 'depense') qb.addSelect(DEPENSE, 'depense');
    for (const [colonne, sens] of ORDRES[tri]) qb.addOrderBy(colonne, sens);

    const [utilisateurs, total] = await qb
      .skip((page - 1) * parPage)
      .take(parPage)
      .getManyAndCount();
    const statistiques = await this.statistiques(utilisateurs.map((u) => u.id));
    return {
      elements: utilisateurs.map((u) =>
        versDto(u, statistiques.get(u.id) ?? SANS_COMMANDE),
      ),
      total,
      page,
      parPage,
    };
  }

  /** Nombre, montant et date de la dernière commande non annulée de chaque compte. */
  private async statistiques(ids: number[]) {
    const resultat = new Map<number, Statistiques>();
    if (!ids.length) return resultat;
    const lignes = await this.commandes
      .createQueryBuilder('cmd')
      .select('cmd.utilisateurId', 'id')
      .addSelect('COUNT(*)', 'n')
      .addSelect('SUM(cmd.total)', 'montant')
      .addSelect('MAX(cmd.creeLe)', 'derniere')
      .where({ utilisateurId: In(ids), statut: Not('annulee') })
      .groupBy('cmd.utilisateurId')
      .getRawMany<{
        id: number;
        n: string;
        montant: string;
        derniere: Date | string;
      }>();
    for (const { id, n, montant, derniere } of lignes) {
      resultat.set(Number(id), {
        nombreCommandes: Number(n),
        montantDepense: Number(montant),
        derniereCommandeLe: new Date(derniere),
      });
    }
    return resultat;
  }
}
