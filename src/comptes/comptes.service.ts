import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { Utilisateur } from '../auth/entites/utilisateur.entity.js';
import type { TriComptes } from './constantes.js';
import type {
  CompteClientDto,
  ComptesRequeteDto,
  PageComptesDto,
} from './dto/comptes.dto.js';
import { motifsRecherche } from './regles.js';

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
};

/** Téléphone sans espaces, points, tirets ni « + », pour le comparer aux chiffres cherchés. */
const TELEPHONE_CHIFFRES = `REPLACE(REPLACE(REPLACE(REPLACE(c.telephone, ' ', ''), '.', ''), '-', ''), '+', '')`;

const versDto = (utilisateur: Utilisateur): CompteClientDto => ({
  id: utilisateur.id,
  civilite: utilisateur.civilite,
  prenom: utilisateur.prenom,
  nom: utilisateur.nom,
  email: utilisateur.email,
  telephone: utilisateur.telephone,
  creeLe: utilisateur.creeLe,
  derniereConnexionLe: utilisateur.derniereConnexionLe,
});

@Injectable()
export class ComptesService {
  constructor(
    @InjectRepository(Utilisateur)
    private readonly utilisateurs: Repository<Utilisateur>,
  ) {}

  async lister({
    recherche,
    tri,
    page,
    parPage,
  }: ComptesRequeteDto): Promise<PageComptesDto> {
    const qb = this.utilisateurs.createQueryBuilder('c');

    const motifs = recherche ? motifsRecherche(recherche) : null;
    if (motifs) {
      qb.where(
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

    for (const [colonne, sens] of ORDRES[tri]) qb.addOrderBy(colonne, sens);

    const [utilisateurs, total] = await qb
      .skip((page - 1) * parPage)
      .take(parPage)
      .getManyAndCount();
    return { elements: utilisateurs.map(versDto), total, page, parPage };
  }
}
