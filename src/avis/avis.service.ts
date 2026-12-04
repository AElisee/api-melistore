import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { Commande } from '../commandes/entites/commande.entity.js';
import {
  MAX_AVIS_ACCUEIL,
  MAX_AVIS_PRODUIT,
  STATUTS_AVIS,
  type StatutAvis,
} from './constantes.js';
import type {
  AvisAccueilDto,
  AvisAdminDto,
  AvisProduitDto,
  AvisPublicDto,
  AvisRequeteDto,
  DonnerAvisDto,
  EtatAvisDto,
  ModererAvisDto,
  PageAvisDto,
} from './dto/avis.dto.js';
import { Avis } from './entites/avis.entity.js';
import { moderer, nomAuteur, refusAvis, syntheseNotes } from './regles.js';

const commandeIntrouvable = () =>
  new NotFoundException(
    "Commande introuvable : elle n'existe pas ou n'est pas liée à votre compte.",
  );

const avisIntrouvable = (id: number) =>
  new NotFoundException(
    `Avis n° ${id} introuvable : il a peut-être été supprimé.`,
  );

const versPublic = (a: Avis): AvisPublicDto => ({
  id: a.id,
  note: a.note,
  commentaire: a.commentaire,
  auteur: a.auteur,
  lieu: a.lieu,
  creeLe: a.creeLe,
});

const versAdmin = (a: Avis): AvisAdminDto =>
  Object.assign(versPublic(a), {
    statut: a.statut,
    surAccueil: a.surAccueil,
    modereLe: a.modereLe,
    commande: { id: a.commande.id, reference: a.commande.reference },
    utilisateur: {
      id: a.utilisateur.id,
      prenom: a.utilisateur.prenom,
      nom: a.utilisateur.nom,
      email: a.utilisateur.email,
    },
  });

@Injectable()
export class AvisService {
  constructor(
    @InjectRepository(Avis) private readonly avis: Repository<Avis>,
    @InjectRepository(Commande)
    private readonly commandes: Repository<Commande>,
  ) {}

  // ───────────── Boutique ─────────────

  /** Avis choisis pour l'accueil, et la note moyenne de tous les avis publiés. */
  async accueil(): Promise<AvisAccueilDto> {
    const [avis, stats] = await Promise.all([
      this.avis.find({
        where: { statut: 'publie', surAccueil: true },
        order: { creeLe: 'DESC' },
        take: MAX_AVIS_ACCUEIL,
      }),
      this.avis
        .createQueryBuilder('a')
        .select('COUNT(*)', 'nombre')
        .addSelect('AVG(a.note)', 'moyenne')
        .where('a.statut = :statut', { statut: 'publie' })
        .getRawOne<{ nombre: string; moyenne: string | null }>(),
    ]);
    const nombre = Number(stats?.nombre ?? 0);
    return {
      avis: avis.map(versPublic),
      nombre,
      moyenne: nombre > 0 ? Math.round(Number(stats?.moyenne) * 10) / 10 : null,
    };
  }

  /**
   * Avis publiés des commandes qui contiennent le produit : un avis porte sur toute la commande, il
   * apparaît donc sur chacun de ses produits. Aucun avis pour un produit inconnu (pas de 404 : le
   * nom figé sur la commande survit au produit).
   */
  async duProduit(produitId: string): Promise<AvisProduitDto> {
    const requete = () =>
      this.avis
        .createQueryBuilder('a')
        .innerJoin('a.commande', 'c')
        .where('a.statut = :statut', { statut: 'publie' })
        .andWhere(
          "JSON_CONTAINS(c.lignes, JSON_OBJECT('produitId', :produitId))",
          {
            produitId,
          },
        );
    const [avis, stats] = await Promise.all([
      requete().orderBy('a.creeLe', 'DESC').take(MAX_AVIS_PRODUIT).getMany(),
      requete()
        .select('COUNT(*)', 'nombre')
        .addSelect('AVG(a.note)', 'moyenne')
        .getRawOne<{ nombre: string; moyenne: string | null }>(),
    ]);
    const nombre = Number(stats?.nombre ?? 0);
    return {
      avis: avis.map(versPublic),
      nombre,
      moyenne: nombre > 0 ? Math.round(Number(stats?.moyenne) * 10) / 10 : null,
    };
  }

  // ───────────── Client ─────────────

  private async commandeDuClient(utilisateurId: number, commandeId: string) {
    const commande = await this.commandes.findOneBy({
      id: commandeId,
      utilisateurId,
    });
    if (!commande) throw commandeIntrouvable();
    return commande;
  }

  async etat(utilisateurId: number, commandeId: string): Promise<EtatAvisDto> {
    const commande = await this.commandeDuClient(utilisateurId, commandeId);
    const avis = await this.avis.findOneBy({ commandeId });
    const raison = refusAvis(commande.statut, !!avis);
    return {
      avis: avis
        ? {
            note: avis.note,
            commentaire: avis.commentaire,
            statut: avis.statut,
            creeLe: avis.creeLe,
          }
        : null,
      possible: raison === null,
      raison,
    };
  }

  async donner(
    utilisateurId: number,
    commandeId: string,
    { note, commentaire }: DonnerAvisDto,
  ): Promise<EtatAvisDto> {
    const commande = await this.commandeDuClient(utilisateurId, commandeId);
    const refus = refusAvis(
      commande.statut,
      await this.avis.existsBy({ commandeId }),
    );
    if (refus) throw new ConflictException(refus);

    try {
      await this.avis.insert({
        commandeId,
        utilisateurId,
        note,
        commentaire,
        auteur: nomAuteur(commande.prenom, commande.nom),
        lieu: commande.mode === 'livraison' ? commande.destination : null,
      });
    } catch (erreur) {
      // Deux envois simultanés : l'index unique sur la commande refuse le second.
      if ((erreur as { code?: string }).code === 'ER_DUP_ENTRY') {
        throw new ConflictException(
          'Vous avez déjà donné votre avis sur cette commande.',
        );
      }
      throw erreur;
    }
    return this.etat(utilisateurId, commandeId);
  }

  // ───────────── Admin ─────────────

  async lister({
    statut,
    accueil,
    page,
    parPage,
  }: AvisRequeteDto): Promise<PageAvisDto> {
    const where = {
      ...(statut && { statut }),
      ...(accueil && { surAccueil: accueil === 'true' }),
    };
    const [[elements, total], parStatutBrut, surAccueil, parNoteBrut] =
      await Promise.all([
        this.avis.findAndCount({
          where,
          relations: { commande: true, utilisateur: true },
          order: { creeLe: 'DESC', id: 'DESC' },
          skip: (page - 1) * parPage,
          take: parPage,
        }),
        this.avis
          .createQueryBuilder('a')
          .select('a.statut', 'statut')
          .addSelect('COUNT(*)', 'nombre')
          .groupBy('a.statut')
          .getRawMany<{ statut: StatutAvis; nombre: string }>(),
        this.avis.countBy({ statut: 'publie', surAccueil: true }),
        // Notes des avis publiés : celles que la boutique affiche.
        this.avis
          .createQueryBuilder('a')
          .select('a.note', 'note')
          .addSelect('COUNT(*)', 'nombre')
          .where('a.statut = :statut', { statut: 'publie' })
          .groupBy('a.note')
          .getRawMany<{ note: number | string; nombre: string }>(),
      ]);
    const parStatut = Object.fromEntries(
      STATUTS_AVIS.map((s) => [
        s,
        Number(parStatutBrut.find((l) => l.statut === s)?.nombre ?? 0),
      ]),
    ) as Record<StatutAvis, number>;
    return {
      elements: elements.map(versAdmin),
      total,
      page,
      parPage,
      parStatut,
      surAccueil,
      notes: syntheseNotes(
        parNoteBrut.map((l) => ({
          note: Number(l.note),
          nombre: Number(l.nombre),
        })),
      ),
    };
  }

  private async lireAdmin(id: number) {
    const avis = await this.avis.findOne({
      where: { id },
      relations: { commande: true, utilisateur: true },
    });
    if (!avis) throw avisIntrouvable(id);
    return avis;
  }

  async moderer(
    id: number,
    changements: ModererAvisDto,
  ): Promise<AvisAdminDto> {
    const avis = await this.lireAdmin(id);
    const autres = await this.avis.countBy({
      id: Not(id),
      statut: 'publie',
      surAccueil: true,
    });
    const resultat = moderer(avis, changements, autres);
    if (typeof resultat === 'string') throw new ConflictException(resultat);

    if (
      resultat.statut !== avis.statut ||
      resultat.surAccueil !== avis.surAccueil
    ) {
      await this.avis.update({ id }, { ...resultat, modereLe: new Date() });
    }
    return versAdmin(await this.lireAdmin(id));
  }

  async supprimer(id: number): Promise<void> {
    const resultat = await this.avis.delete({ id });
    if (resultat.affected === 0) throw avisIntrouvable(id);
  }
}
