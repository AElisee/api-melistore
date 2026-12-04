import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { Avis } from '../avis/entites/avis.entity.js';
import { PhotoProduit } from '../boutique/entites/photo-produit.entity.js';
import { Produit } from '../boutique/entites/produit.entity.js';
import { CONDITIONS_NIVEAU, urlPhoto } from '../boutique/produits.service.js';
import type { Statut } from '../commandes/constantes.js';
import { Commande } from '../commandes/entites/commande.entity.js';
import { VisitesJour } from '../visites/entites/visites-jour.entity.js';
import { DUREES, NOMBRE_COMMANDES_EN_ATTENTE } from './constantes.js';
import type {
  ATraiterDto,
  MeilleureVenteDto,
  TableauDeBordDto,
  TableauDeBordRequeteDto,
} from './dto/tableau-de-bord.dto.js';
import {
  agregerVentes,
  agregerVisites,
  cleJour,
  debutLecture,
  type MeilleureVente,
} from './regles.js';

@Injectable()
export class TableauDeBordService {
  constructor(
    @InjectRepository(Commande)
    private readonly commandes: Repository<Commande>,
    @InjectRepository(Avis)
    private readonly avis: Repository<Avis>,
    @InjectRepository(Produit)
    private readonly produits: Repository<Produit>,
    @InjectRepository(PhotoProduit)
    private readonly photos: Repository<PhotoProduit>,
    @InjectRepository(VisitesJour)
    private readonly visites: Repository<VisitesJour>,
  ) {}

  async lire({ periode }: TableauDeBordRequeteDto): Promise<TableauDeBordDto> {
    const maintenant = new Date();
    const debut = debutLecture(periode, maintenant);

    const [vendues, jours, aTraiter, enAttente] = await Promise.all([
      // Les jours et les mois sont ceux de la boutique : le regroupement se fait en JavaScript.
      this.commandes.find({
        select: { creeLe: true, total: true, lignes: true },
        where: { statut: Not('annulee'), creeLe: MoreThanOrEqual(debut) },
        order: { creeLe: 'ASC' },
      }),
      this.visites.find({ where: { jour: MoreThanOrEqual(cleJour(debut)) } }),
      this.aTraiter(),
      this.commandes.find({
        where: { statut: 'en_attente' },
        order: { creeLe: 'ASC' },
        take: NOMBRE_COMMANDES_EN_ATTENTE,
      }),
    ]);

    const ventes = agregerVentes(periode, maintenant, vendues);
    const visites = agregerVisites(periode, maintenant, jours);
    return {
      periode,
      unite: DUREES[periode].unite,
      ventes: ventes.courant,
      ventesPrecedentes: ventes.precedent,
      serie: ventes.serie.map((point) => ({
        ...point,
        visiteurs: visites.parCle.get(point.cle) ?? 0,
      })),
      aTraiter,
      commandesEnAttente: enAttente.map((c) => ({
        id: c.id,
        reference: c.reference,
        prenom: c.prenom,
        nom: c.nom,
        total: c.total,
        nombreArticles: c.lignes.reduce((n, l) => n + l.quantite, 0),
        mode: c.mode,
        creeLe: c.creeLe,
      })),
      meilleuresVentes: await this.avecPhotos(ventes.meilleuresVentes),
    };
  }

  private async aTraiter(): Promise<ATraiterDto> {
    const [parStatut, aEncaisser, avisARelire, stockEpuise, stockFaible] =
      await Promise.all([
        this.commandes
          .createQueryBuilder('c')
          .select('c.statut', 'statut')
          .addSelect('COUNT(*)', 'n')
          .where({ statut: In(['en_attente', 'prete']) })
          .groupBy('c.statut')
          .getRawMany<{ statut: Statut; n: string }>(),
        this.commandes.count({
          where: { payee: false, statut: Not('annulee') },
        }),
        this.avis.count({ where: { statut: 'en_attente' } }),
        this.produits
          .createQueryBuilder('p')
          .where(CONDITIONS_NIVEAU.epuise)
          .getCount(),
        this.produits
          .createQueryBuilder('p')
          .where(CONDITIONS_NIVEAU.faible)
          .getCount(),
      ]);
    const nombre = (statut: Statut) =>
      Number(parStatut.find((l) => l.statut === statut)?.n ?? 0);
    return {
      enAttente: nombre('en_attente'),
      pretes: nombre('prete'),
      aEncaisser,
      avisARelire,
      stockEpuise,
      stockFaible,
    };
  }

  /** Première photo actuelle de chaque produit, et s'il est encore en vente. */
  private async avecPhotos(
    ventes: MeilleureVente[],
  ): Promise<MeilleureVenteDto[]> {
    const ids = ventes.map((v) => v.produitId);
    if (!ids.length) return [];
    const [photos, visibles] = await Promise.all([
      this.photos.find({
        select: { id: true, produitId: true },
        where: { produitId: In(ids) },
        order: { position: 'ASC' },
      }),
      this.produits.find({
        select: { id: true },
        where: { id: In(ids), masque: false },
      }),
    ]);
    const premieres = new Map<string, string>();
    for (const ph of photos) {
      if (!premieres.has(ph.produitId))
        premieres.set(ph.produitId, urlPhoto(ph.id));
    }
    const enVente = new Set(visibles.map((p) => p.id));
    return ventes.map((v) => ({
      ...v,
      photo: premieres.get(v.produitId) ?? null,
      enVente: enVente.has(v.produitId),
    }));
  }
}
