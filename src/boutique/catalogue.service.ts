import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import type {
  CreerCategorieDto,
  CreerCollectionDto,
  ModifierCategorieDto,
  ModifierCollectionDto,
  StructureAdminDto,
  StructurePubliqueDto,
} from './dto/catalogue.dto.js';
import { Categorie } from './entites/categorie.entity.js';
import { Collection } from './entites/collection.entity.js';
import { Produit } from './entites/produit.entity.js';
import { EN_VENTE } from './produits.service.js';
import { erreursOrdre, nouvelIdentifiantLisible } from './regles.js';

const collectionIntrouvable = (id: string) =>
  new NotFoundException(
    `La collection « ${id} » n'existe pas ou a été supprimée : rechargez la page.`,
  );

const categorieIntrouvable = (id: string) =>
  new NotFoundException(
    `La catégorie « ${id} » n'existe pas ou a été supprimée : rechargez la page.`,
  );

/** Par catégorie : tous ses produits, les masqués, et ceux en vente dans la boutique. */
type Comptes = Map<string, { total: number; masques: number; enVente: number }>;

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/**
 * Collections et catégories : la structure de la boutique. Une catégorie appartient à une
 * collection au plus ; `collectionId` à `null` la laisse hors collection.
 */
@Injectable()
export class CatalogueService {
  constructor(
    private readonly base: DataSource,
    @InjectRepository(Collection)
    private readonly collections: Repository<Collection>,
    @InjectRepository(Categorie)
    private readonly categories: Repository<Categorie>,
  ) {}

  // ───────────── Lecture ─────────────

  /** Boutique : collections et catégories qui ont au moins un produit en vente (visible et en stock), dans l'ordre. */
  async listerPubliques(): Promise<StructurePubliqueDto> {
    const [{ collections, horsCollection }, comptes] = await Promise.all([
      this.chargerTout(),
      this.compterProduits(),
    ]);
    const nonVides = (categories: Categorie[]) =>
      categories
        .map((cat) => {
          const c = comptes.get(cat.id);
          return {
            id: cat.id,
            nom: cat.nom,
            description: cat.description,
            nombreProduits: c?.enVente ?? 0,
          };
        })
        .filter((cat) => cat.nombreProduits > 0);
    return {
      collections: collections
        .map((col) => {
          const categories = nonVides(col.categories);
          return {
            id: col.id,
            nom: col.nom,
            description: col.description,
            nombreProduits: categories.reduce(
              (s, c) => s + c.nombreProduits,
              0,
            ),
            categories,
          };
        })
        .filter((col) => col.nombreProduits > 0),
      horsCollection: nonVides(horsCollection),
    };
  }

  /** Admin : toute la structure, avec le nombre de produits (masqués compris). */
  async listerAdmin(): Promise<StructureAdminDto> {
    const [{ collections, horsCollection }, comptes] = await Promise.all([
      this.chargerTout(),
      this.compterProduits(),
    ]);
    const versAdmin = (cat: Categorie) => ({
      id: cat.id,
      collectionId: cat.collectionId,
      nom: cat.nom,
      description: cat.description,
      position: cat.position,
      nombreProduits: comptes.get(cat.id)?.total ?? 0,
      nombreProduitsMasques: comptes.get(cat.id)?.masques ?? 0,
    });
    return {
      collections: collections.map((col) => {
        const categories = col.categories.map(versAdmin);
        return {
          id: col.id,
          nom: col.nom,
          description: col.description,
          position: col.position,
          nombreProduits: categories.reduce((s, c) => s + c.nombreProduits, 0),
          categories,
        };
      }),
      horsCollection: horsCollection.map(versAdmin),
    };
  }

  // ───────────── Collections ─────────────

  async creerCollection(dto: CreerCollectionDto): Promise<StructureAdminDto> {
    await this.base.transaction(async (m) => {
      const existantes = await m.find(Collection, {
        select: { id: true, nom: true },
      });
      this.verifierNomLibre(existantes, dto.nom, 'Une collection');
      const position = ((await m.maximum(Collection, 'position')) ?? -1) + 1;
      await m.insert(Collection, {
        id: nouvelIdentifiantLisible(
          dto.nom,
          existantes.map((c) => c.id),
          'collection',
        ),
        nom: dto.nom,
        description: dto.description ?? '',
        position,
      });
    });
    return this.listerAdmin();
  }

  async modifierCollection(
    id: string,
    dto: ModifierCollectionDto,
  ): Promise<StructureAdminDto> {
    const collection = await this.collections.findOneBy({ id });
    if (!collection) throw collectionIntrouvable(id);
    if (dto.nom !== undefined) {
      const autres = (await this.collections.find()).filter((c) => c.id !== id);
      this.verifierNomLibre(autres, dto.nom, 'Une collection');
    }
    await this.collections.update({ id }, dto);
    return this.listerAdmin();
  }

  async supprimerCollection(id: string): Promise<StructureAdminDto> {
    const collection = await this.collections.findOne({
      where: { id },
      relations: { categories: true },
      order: { categories: { position: 'ASC' } },
    });
    if (!collection) throw collectionIntrouvable(id);
    if (collection.categories.length) {
      throw new ConflictException(
        `La collection « ${collection.nom} » contient encore ${pluriel(collection.categories.length, 'catégorie')} ` +
          `(${collection.categories.map((c) => c.nom).join(', ')}) : sortez-les de la collection, déplacez-les ou supprimez-les d'abord.`,
      );
    }
    await this.collections.delete({ id });
    return this.listerAdmin();
  }

  async ordonnerCollections(ids: string[]): Promise<StructureAdminDto> {
    await this.base.transaction(async (m) => {
      const existantes = await m.find(Collection, {
        order: { position: 'ASC' },
      });
      const erreurs = erreursOrdre(ids, existantes, 'La collection');
      if (erreurs.length) {
        throw new BadRequestException([
          'Ordre non enregistré : la liste envoyée ne correspond pas aux collections de la boutique, rechargez la page.',
          ...erreurs,
        ]);
      }
      for (const [position, id] of ids.entries()) {
        await m.update(Collection, { id }, { position });
      }
    });
    return this.listerAdmin();
  }

  // ───────────── Catégories ─────────────

  async creerCategorie(dto: CreerCategorieDto): Promise<StructureAdminDto> {
    await this.base.transaction(async (m) => {
      const collectionId = dto.collectionId ?? null;
      const groupe = await this.groupe(m, collectionId);
      const toutes = await m.find(Categorie, {
        select: { id: true, nom: true, collectionId: true },
      });
      this.verifierNomLibre(
        toutes.filter((c) => c.collectionId === collectionId),
        dto.nom,
        groupe.quoi,
      );
      const position =
        ((await m.maximum(Categorie, 'position', {
          collectionId: collectionId ?? IsNull(),
        })) ?? -1) + 1;
      await m.insert(Categorie, {
        id: nouvelIdentifiantLisible(
          dto.nom,
          toutes.map((c) => c.id),
          'categorie',
        ),
        collectionId,
        nom: dto.nom,
        description: dto.description ?? '',
        position,
      });
    });
    return this.listerAdmin();
  }

  async modifierCategorie(
    id: string,
    dto: ModifierCategorieDto,
  ): Promise<StructureAdminDto> {
    await this.base.transaction(async (m) => {
      const categorie = await m.findOneBy(Categorie, { id });
      if (!categorie) throw categorieIntrouvable(id);
      // Absente : inchangée ; `null` : la catégorie sort de sa collection.
      const collectionId =
        dto.collectionId === undefined
          ? categorie.collectionId
          : dto.collectionId;
      const groupe = await this.groupe(m, collectionId);
      const voisines = await m.find(Categorie, {
        where: { collectionId: collectionId ?? IsNull() },
      });
      this.verifierNomLibre(
        voisines.filter((c) => c.id !== id),
        dto.nom ?? categorie.nom,
        groupe.quoi,
      );
      const changements: Partial<Categorie> = {};
      if (dto.nom !== undefined) changements.nom = dto.nom;
      if (dto.description !== undefined)
        changements.description = dto.description;
      // Autre collection, ou sortie de la collection : la catégorie se range en dernier.
      if (collectionId !== categorie.collectionId) {
        changements.collectionId = collectionId;
        changements.position =
          Math.max(-1, ...voisines.map((c) => c.position)) + 1;
      }
      if (Object.keys(changements).length) {
        await m.update(Categorie, { id }, changements);
      }
    });
    return this.listerAdmin();
  }

  async supprimerCategorie(id: string): Promise<StructureAdminDto> {
    const categorie = await this.categories.findOneBy({ id });
    if (!categorie) throw categorieIntrouvable(id);
    const comptes = (await this.compterProduits()).get(id);
    if (comptes?.total) {
      const masques = comptes.masques
        ? ` dont ${pluriel(comptes.masques, 'masqué')}`
        : '';
      throw new ConflictException(
        `La catégorie « ${categorie.nom} » contient encore ${pluriel(comptes.total, 'produit')}${masques} : ` +
          "déplacez-les dans une autre catégorie ou supprimez-les d'abord.",
      );
    }
    await this.categories.delete({ id });
    return this.listerAdmin();
  }

  /** Range les catégories d'une collection, ou celles hors collection (`collectionId` à `null`). */
  async ordonnerCategories(
    collectionId: string | null,
    ids: string[],
  ): Promise<StructureAdminDto> {
    await this.base.transaction(async (m) => {
      const groupe = await this.groupe(m, collectionId, 'ordre');
      const existantes = await m.find(Categorie, {
        where: { collectionId: collectionId ?? IsNull() },
        order: { position: 'ASC' },
      });
      const erreurs = erreursOrdre(ids, existantes, 'La catégorie');
      if (erreurs.length) {
        throw new BadRequestException([
          `Ordre non enregistré : la liste envoyée ne correspond pas aux catégories ${groupe.ou}, rechargez la page.`,
          ...erreurs,
        ]);
      }
      for (const [position, id] of ids.entries()) {
        await m.update(Categorie, { id }, { position });
      }
    });
    return this.listerAdmin();
  }

  // ───────────── Interne ─────────────

  private async chargerTout() {
    const [collections, horsCollection] = await Promise.all([
      this.collections.find({
        relations: { categories: true },
        order: { position: 'ASC', categories: { position: 'ASC' } },
      }),
      this.categories.find({
        where: { collectionId: IsNull() },
        order: { position: 'ASC' },
      }),
    ]);
    return { collections, horsCollection };
  }

  /**
   * Vérifie la collection visée (`null` : hors collection) et renvoie les mots qui désignent ce
   * groupe de catégories dans les messages. Collection inconnue : 400 quand on y range une
   * catégorie (choix du formulaire), 404 pour ranger ses catégories (page périmée).
   */
  private async groupe(
    m: EntityManager,
    collectionId: string | null,
    usage: 'categorie' | 'ordre' = 'categorie',
  ) {
    if (collectionId === null) {
      return { quoi: 'Une catégorie hors collection', ou: 'hors collection' };
    }
    const collection = await m.findOneBy(Collection, { id: collectionId });
    if (!collection) {
      if (usage === 'ordre') throw collectionIntrouvable(collectionId);
      throw new BadRequestException([
        `La collection « ${collectionId} » n'existe pas ou a été supprimée : choisissez-en une autre, ou aucune.`,
      ]);
    }
    return {
      quoi: `Une catégorie de « ${collection.nom} »`,
      ou: `de « ${collection.nom} »`,
    };
  }

  private async compterProduits(): Promise<Comptes> {
    const lignes = await this.base
      .getRepository(Produit)
      .createQueryBuilder('p')
      .select('p.categorieId', 'categorieId')
      .addSelect('COUNT(*)', 'total')
      .addSelect('SUM(p.masque)', 'masques')
      .addSelect(`SUM(CASE WHEN ${EN_VENTE} THEN 1 ELSE 0 END)`, 'enVente')
      .groupBy('p.categorieId')
      .getRawMany<{
        categorieId: string;
        total: string;
        masques: string;
        enVente: string;
      }>();
    return new Map(
      lignes.map((l) => [
        l.categorieId,
        {
          total: Number(l.total),
          masques: Number(l.masques),
          enVente: Number(l.enVente),
        },
      ]),
    );
  }

  /** Deux éléments voisins ne portent pas le même nom (sans tenir compte des accents ni de la casse). */
  private verifierNomLibre(
    voisins: { nom: string }[],
    nom: string,
    quoi: string,
  ) {
    const cle = (t: string) =>
      t
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .trim();
    const doublon = voisins.find((v) => cle(v.nom) === cle(nom));
    if (doublon) {
      throw new ConflictException(
        `${quoi} s'appelle déjà « ${doublon.nom} » : choisissez un autre nom.`,
      );
    }
  }
}
