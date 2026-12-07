import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
  PayloadTooLargeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import {
  DataSource,
  type EntityManager,
  In,
  Repository,
  type SelectQueryBuilder,
} from 'typeorm';
import { analyserImage } from '../parametres/analyser-image.js';
import { TAILLE_MAX_IMAGE } from '../parametres/constantes.js';
import {
  MAX_MIS_EN_AVANT,
  MAX_PHOTOS,
  type NiveauStock,
  SEUIL_STOCK_FAIBLE_DEFAUT,
} from './constantes.js';
import type {
  CreerProduitDto,
  EtatProduitDto,
  ModifierProduitDto,
  PageProduitsAdminDto,
  PageProduitsPublicsDto,
  PhotoDto,
  ProduitAdminDto,
  ProduitPublicDto,
  ProduitResumeDto,
  ProduitsAdminRequeteDto,
  ProduitsPublicsRequeteDto,
} from './dto/produits.dto.js';
import { Categorie } from './entites/categorie.entity.js';
import { Declinaison } from './entites/declinaison.entity.js';
import { PhotoProduit } from './entites/photo-produit.entity.js';
import { Produit } from './entites/produit.entity.js';
import {
  echapperLike,
  erreursDeclinaisons,
  erreursOrdre,
  erreursProduit,
  niveauProduit,
  niveauStock,
  normaliserRecherche,
  nouvelIdDeclinaison,
  nouvelIdProduit,
  quantitePublique,
} from './regles.js';

export type FichierRecu = { buffer: Buffer; size: number };

// Même message qu'un produit masqué demandé par la boutique : on n'apprend pas qu'il existe.
const produitIntrouvable = () =>
  new NotFoundException(
    "Produit introuvable : il n'existe pas ou a été retiré de la boutique.",
  );

const photoIntrouvable = () =>
  new NotFoundException(
    "Photo introuvable : elle n'existe pas ou a déjà été supprimée.",
  );

export const urlPhoto = (id: string) => `/boutique/photos/${id}`;

// Conditions SQL de niveau de stock (alias `p` = produits), mêmes règles que `niveauProduit`.
// Le tableau de bord les reprend pour compter les produits épuisés ou en stock faible.
const A_DES_DECLINAISONS =
  'EXISTS (SELECT 1 FROM declinaisons d WHERE d.produitId = p.id)';
const EST_EPUISE = `((NOT ${A_DES_DECLINAISONS} AND p.stock = 0) OR EXISTS (SELECT 1 FROM declinaisons d WHERE d.produitId = p.id AND d.stock = 0))`;
const EST_FAIBLE_OU_EPUISE = `((NOT ${A_DES_DECLINAISONS} AND p.stock <= p.seuilStockFaible) OR EXISTS (SELECT 1 FROM declinaisons d WHERE d.produitId = p.id AND d.stock <= p.seuilStockFaible))`;
export const CONDITIONS_NIVEAU: Record<NiveauStock, string> = {
  epuise: EST_EPUISE,
  faible: `(${EST_FAIBLE_OU_EPUISE} AND NOT ${EST_EPUISE})`,
  ok: `NOT ${EST_FAIBLE_OU_EPUISE}`,
};
/**
 * En vente dans la boutique : non masqué et pas entièrement épuisé (stock sans déclinaisons, ou au
 * moins une déclinaison en stock). Un produit épuisé disparaît de la boutique et revient avec son stock.
 */
export const EN_STOCK = `((NOT ${A_DES_DECLINAISONS} AND p.stock > 0) OR EXISTS (SELECT 1 FROM declinaisons d WHERE d.produitId = p.id AND d.stock > 0))`;
export const EN_VENTE = `(p.masque = false AND ${EN_STOCK})`;

/** Parmi `ids`, les produits en vente dans la boutique (leur page s'ouvre). */
export const produitsEnVente = async (
  produits: Repository<Produit>,
  ids: string[],
) => {
  if (!ids.length) return new Set<string>();
  const lignes = await produits
    .createQueryBuilder('p')
    .select('p.id', 'id')
    .where('p.id IN (:...ids)', { ids })
    .andWhere(EN_VENTE)
    .getRawMany<{ id: string }>();
  return new Set(lignes.map((l) => l.id));
};

const STOCK_TOTAL =
  'COALESCE((SELECT SUM(d.stock) FROM declinaisons d WHERE d.produitId = p.id), p.stock)';

@Injectable()
export class ProduitsService implements OnApplicationBootstrap {
  private readonly journal = new Logger(ProduitsService.name);

  constructor(
    private readonly base: DataSource,
    @InjectRepository(Produit)
    private readonly produits: Repository<Produit>,
    @InjectRepository(PhotoProduit)
    private readonly photos: Repository<PhotoProduit>,
  ) {}

  /**
   * Le pilote envoie une photo en hexadécimal (2 caractères par octet) : une insertion pèse le
   * double de la photo. Sous ce seuil, MariaDB refuserait les grandes photos.
   */
  async onApplicationBootstrap() {
    const [{ max }] = await this.base.query<{ max: string }[]>(
      'SELECT @@max_allowed_packet AS max',
    );
    const necessaire = 2 * TAILLE_MAX_IMAGE + 64 * 1024;
    if (Number(max) < necessaire) {
      this.journal.error(
        `max_allowed_packet vaut ${Math.round(Number(max) / 1024)} Ko : les photos de plus de ` +
          `${Math.floor((Number(max) - 64 * 1024) / 2048)} Ko seront refusées par la base. ` +
          'Réglez max_allowed_packet = 16M dans la section [mysqld] de my.ini, puis redémarrez MariaDB.',
      );
    }
  }

  // ───────────── Boutique ─────────────

  async listerPublics(
    requete: ProduitsPublicsRequeteDto,
  ): Promise<PageProduitsPublicsDto> {
    const qb = this.filtrer(requete).andWhere(EN_VENTE);
    if (requete.sauf) qb.andWhere('p.id <> :sauf', { sauf: requete.sauf });
    if (requete.misEnAvant !== undefined) {
      qb.andWhere('p.misEnAvant = :misEnAvant', {
        misEnAvant: requete.misEnAvant,
      });
    }
    if (requete.tendance !== undefined) {
      qb.andWhere('p.tendance = :tendance', { tendance: requete.tendance });
    }
    this.trier(qb, requete.tri);
    const { elements, total } = await this.page(
      qb,
      requete.page,
      requete.parPage,
    );
    return {
      elements: elements.map((p) => this.versResume(p)),
      total,
      page: requete.page,
      parPage: requete.parPage,
    };
  }

  async lirePublic(id: string): Promise<ProduitPublicDto> {
    const produit = await this.chargerComplet(id);
    if (!produit || produit.masque) throw produitIntrouvable();
    // Épuisé (toutes ses déclinaisons) : retiré de la boutique jusqu'au retour du stock.
    const stocks = produit.declinaisons.length
      ? produit.declinaisons.map((d) => d.stock)
      : [produit.stock];
    if (stocks.every((s) => s <= 0)) throw produitIntrouvable();
    const declinaisons = produit.declinaisons.map((d) => ({
      id: d.id,
      nom: d.nom,
      quantiteMax: quantitePublique(d.stock),
    }));
    const quantiteMax = declinaisons.length
      ? Math.max(...declinaisons.map((d) => d.quantiteMax))
      : quantitePublique(produit.stock);
    return Object.assign(this.versResume(produit), {
      photos: produit.photos.map((ph) => this.versPhoto(ph)),
      description: produit.description || produit.categorie.description,
      declinaisons,
      quantiteMax,
    });
  }

  /** Octets d'une photo, pour la route qui la sert. */
  async lirePhoto(id: string): Promise<PhotoProduit> {
    // Un identifiant mal formé ne désigne aucune photo : même réponse, sans requête.
    if (!isUUID(id, '4')) throw photoIntrouvable();
    const photo = await this.photos
      .createQueryBuilder('ph')
      .addSelect('ph.donnees')
      .where('ph.id = :id', { id })
      .getOne();
    if (!photo) throw photoIntrouvable();
    return photo;
  }

  // ───────────── Admin : lecture ─────────────

  async listerAdmin(
    requete: ProduitsAdminRequeteDto,
  ): Promise<PageProduitsAdminDto> {
    const qb = this.filtrer(requete);
    if (requete.visibilite) {
      qb.andWhere('p.masque = :masque', {
        masque: requete.visibilite === 'masques',
      });
    }
    if (requete.stock) qb.andWhere(CONDITIONS_NIVEAU[requete.stock]);
    if (requete.tri === 'nom') qb.orderBy('p.recherche', 'ASC');
    else if (requete.tri === 'stock') {
      qb.addSelect(STOCK_TOTAL, 'stock_total').orderBy('stock_total', 'ASC');
    } else this.trier(qb, requete.tri);
    const { elements, total } = await this.page(
      qb,
      requete.page,
      requete.parPage,
    );
    return {
      elements: elements.map((p) => this.versAdmin(p)),
      total,
      page: requete.page,
      parPage: requete.parPage,
    };
  }

  async lireAdmin(id: string): Promise<ProduitAdminDto> {
    const produit = await this.chargerComplet(id);
    if (!produit) throw produitIntrouvable();
    return this.versAdmin(produit);
  }

  // ───────────── Admin : écriture ─────────────

  /**
   * Crée le produit sans photo : elles s'ajoutent ensuite, une par une. Il en faut au moins une
   * pour l'enregistrer de nouveau, et la dernière ne peut pas être retirée.
   */
  async creer(dto: CreerProduitDto): Promise<ProduitAdminDto> {
    const id = nouvelIdProduit(dto.nom);
    await this.base.transaction(async (m) => {
      await this.verifier(
        m,
        dto,
        erreursDeclinaisons(dto.declinaisons ?? [], []),
        null,
      );
      await m.insert(Produit, { id, ...this.colonnes(dto), version: 1 });
      await this.enregistrerDeclinaisons(m, id, dto, []);
    });
    return this.lireAdmin(id);
  }

  /**
   * Remplace tous les champs et les déclinaisons. Refusé (409) si la version envoyée n'est plus
   * la bonne : le stock a pu bouger (commande, autre onglet) et serait écrasé.
   */
  async modifier(
    id: string,
    dto: ModifierProduitDto,
  ): Promise<ProduitAdminDto> {
    await this.base.transaction(async (m) => {
      const produit = await this.verrouiller(m, id);
      if (produit.version !== dto.version) {
        throw new ConflictException(
          `« ${produit.nom} » a été modifié entre-temps (stock vendu ou autre modification) : ` +
            "vos changements n'ont pas été enregistrés, rechargez la fiche.",
        );
      }
      const existantes = await m.find(Declinaison, {
        where: { produitId: id },
        select: { id: true },
      });
      await this.verifier(
        m,
        dto,
        erreursDeclinaisons(
          dto.declinaisons ?? [],
          existantes.map((d) => d.id),
        ),
        produit,
      );
      await m.update(
        Produit,
        { id },
        { ...this.colonnes(dto), version: produit.version + 1 },
      );
      await this.enregistrerDeclinaisons(
        m,
        id,
        dto,
        existantes.map((d) => d.id),
      );
    });
    return this.lireAdmin(id);
  }

  /**
   * Masque ou affiche le produit, l'ajoute à l'accueil ou à la page Tendance (ou l'en retire),
   * sans toucher au reste de la fiche.
   * La version avance : une fiche ouverte ailleurs avant ce changement ne l'écrasera pas.
   */
  async changerEtat(id: string, dto: EtatProduitDto): Promise<ProduitAdminDto> {
    if (
      dto.masque === undefined &&
      dto.misEnAvant === undefined &&
      dto.tendance === undefined
    ) {
      throw new BadRequestException([
        'Rien à changer : envoyez au moins « masque », « misEnAvant » ou « tendance ».',
      ]);
    }
    await this.base.transaction(async (m) => {
      const produit = await this.verrouiller(m, id);
      if (dto.misEnAvant && !produit.misEnAvant) {
        await this.verifierPlaceSelection(m, produit.nom);
      }
      await m.update(
        Produit,
        { id },
        {
          masque: dto.masque ?? produit.masque,
          misEnAvant: dto.misEnAvant ?? produit.misEnAvant,
          tendance: dto.tendance ?? produit.tendance,
          version: produit.version + 1,
        },
      );
    });
    return this.lireAdmin(id);
  }

  /**
   * Photos et déclinaisons partent avec le produit ; les commandes passées garderont nom et prix.
   * `sansPhotoSeulement` : le membre n'a que « Produits : ajouter », qui ne retire qu'une création
   * interrompue (403 pour un produit qui a des photos).
   */
  async supprimer(
    id: string,
    { sansPhotoSeulement = false } = {},
  ): Promise<void> {
    if (sansPhotoSeulement && (await this.photos.existsBy({ produitId: id }))) {
      throw new ForbiddenException(
        "Votre compte n'a pas la permission « Produits : supprimer » : sans elle, seul un produit encore sans photo (création interrompue) peut être retiré.",
      );
    }
    const { affected } = await this.produits.delete({ id });
    if (!affected) throw produitIntrouvable();
  }

  async ajouterPhoto(
    id: string,
    fichier: FichierRecu | undefined,
  ): Promise<ProduitAdminDto> {
    const produit = await this.produits.findOneBy({ id });
    if (!produit) throw produitIntrouvable();
    if (!fichier) {
      throw new BadRequestException(
        `Aucune photo reçue pour « ${produit.nom} » : envoyez-la dans le champ « image ».`,
      );
    }
    if (fichier.size > TAILLE_MAX_IMAGE) {
      throw new PayloadTooLargeException(
        `La photo pour « ${produit.nom} » pèse ${(fichier.size / 1024 / 1024).toFixed(1)} Mo : 5 Mo maximum.`,
      );
    }
    const analyse = analyserImage(fichier.buffer);
    if (!analyse) {
      throw new BadRequestException(
        `Le fichier envoyé pour « ${produit.nom} » n'est pas une image JPEG, PNG ou WebP valide.`,
      );
    }
    await this.base.transaction(async (m) => {
      // Verrou sur le produit : deux ajouts simultanés ne dépassent pas la limite.
      await this.verrouiller(m, id);
      const nombre = await m.countBy(PhotoProduit, { produitId: id });
      if (nombre >= MAX_PHOTOS) {
        throw new ConflictException(
          `« ${produit.nom} » a déjà ${MAX_PHOTOS} photos : retirez-en une avant d'en ajouter.`,
        );
      }
      const max = await m.maximum(PhotoProduit, 'position', { produitId: id });
      await m.insert(PhotoProduit, {
        produitId: id,
        typeMime: analyse.typeMime,
        donnees: fichier.buffer,
        taille: fichier.size,
        largeur: analyse.largeur,
        hauteur: analyse.hauteur,
        position: (max ?? -1) + 1,
      });
    });
    return this.lireAdmin(id);
  }

  /** La dernière photo reste : un produit en garde toujours au moins une. */
  async supprimerPhoto(id: string, photoId: string): Promise<ProduitAdminDto> {
    if (!isUUID(photoId, '4')) {
      if (!(await this.produits.existsBy({ id }))) throw produitIntrouvable();
      throw photoIntrouvable();
    }
    await this.base.transaction(async (m) => {
      const produit = await this.verrouiller(m, id);
      if (!(await m.existsBy(PhotoProduit, { id: photoId, produitId: id }))) {
        throw photoIntrouvable();
      }
      if ((await m.countBy(PhotoProduit, { produitId: id })) === 1) {
        throw new ConflictException(
          `« ${produit.nom} » doit garder au moins une photo : ajoutez-en une autre avant de retirer celle-ci.`,
        );
      }
      await m.delete(PhotoProduit, { id: photoId, produitId: id });
    });
    return this.lireAdmin(id);
  }

  async ordonnerPhotos(id: string, ids: string[]): Promise<ProduitAdminDto> {
    const produit = await this.produits.findOneBy({ id });
    if (!produit) throw produitIntrouvable();
    const photos = await this.photos.find({
      where: { produitId: id },
      order: { position: 'ASC' },
      select: { id: true },
    });
    const erreurs = erreursOrdre(
      ids,
      photos.map((p, i) => ({ id: p.id, nom: `n° ${i + 1}` })),
      'La photo',
    );
    if (erreurs.length) {
      throw new BadRequestException([
        `Ordre non enregistré : la liste envoyée ne correspond pas aux photos de « ${produit.nom} », rechargez la fiche.`,
        ...erreurs,
      ]);
    }
    await this.base.transaction(async (m) => {
      for (const [position, photoId] of ids.entries()) {
        await m.update(PhotoProduit, { id: photoId }, { position });
      }
    });
    return this.lireAdmin(id);
  }

  // ───────────── Interne ─────────────

  /**
   * Filtres communs à la boutique et à l'admin : collection, catégories hors collection, catégorie,
   * recherche dans le nom.
   */
  private filtrer(requete: {
    collection?: string;
    categorie?: string;
    horsCollection?: boolean;
    recherche?: string;
  }) {
    const qb = this.produits
      .createQueryBuilder('p')
      .innerJoin('p.categorie', 'cat')
      .leftJoin('cat.collection', 'col')
      .select('p.id', 'id');
    if (requete.collection) {
      qb.andWhere('cat.collectionId = :collection', {
        collection: requete.collection,
      });
    }
    if (requete.horsCollection !== undefined) {
      qb.andWhere(
        requete.horsCollection
          ? 'cat.collectionId IS NULL'
          : 'cat.collectionId IS NOT NULL',
      );
    }
    if (requete.categorie) {
      qb.andWhere('p.categorieId = :categorie', {
        categorie: requete.categorie,
      });
    }
    const recherche =
      requete.recherche && normaliserRecherche(requete.recherche);
    if (recherche) {
      qb.andWhere('p.recherche LIKE :recherche', {
        recherche: `%${echapperLike(recherche)}%`,
      });
    }
    return qb;
  }

  private trier(qb: SelectQueryBuilder<Produit>, tri: string) {
    if (tri === 'prix-asc' || tri === 'prix-desc') {
      qb.orderBy('p.prix', tri === 'prix-asc' ? 'ASC' : 'DESC');
    } else if (tri === 'recent') {
      qb.orderBy('p.creeLe', 'DESC');
    } else {
      // Ordre de la boutique : catégories hors collection, puis collections, puis catégories,
      // puis nouveautés d'abord.
      qb.orderBy('COALESCE(col.position, -1)', 'ASC')
        .addOrderBy('cat.position', 'ASC')
        .addOrderBy('p.creeLe', 'DESC');
    }
  }

  /** Page d'identifiants triés, puis produits complets dans cet ordre. */
  private async page(
    qb: SelectQueryBuilder<Produit>,
    page: number,
    parPage: number,
  ) {
    const [lignes, total] = await Promise.all([
      qb
        .clone()
        .addOrderBy('p.id', 'ASC')
        .offset((page - 1) * parPage)
        .limit(parPage)
        .getRawMany<{ id: string }>(),
      qb.clone().orderBy().getCount(),
    ]);
    const ids = lignes.map((l) => l.id);
    const produits = ids.length
      ? await this.produits.find({
          where: { id: In(ids) },
          relations: {
            categorie: { collection: true },
            declinaisons: true,
            photos: true,
          },
          order: {
            declinaisons: { position: 'ASC' },
            photos: { position: 'ASC' },
          },
        })
      : [];
    const parId = new Map(produits.map((p) => [p.id, p]));
    return { elements: ids.flatMap((id) => parId.get(id) ?? []), total };
  }

  private chargerComplet(id: string) {
    return this.produits.findOne({
      where: { id },
      relations: {
        categorie: { collection: true },
        declinaisons: true,
        photos: true,
      },
      order: { declinaisons: { position: 'ASC' }, photos: { position: 'ASC' } },
    });
  }

  private async verrouiller(m: EntityManager, id: string) {
    const produit = await m.findOne(Produit, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!produit) throw produitIntrouvable();
    return produit;
  }

  /** Tous les écarts d'un coup : prix, stock, déclinaisons, catégorie et place dans la sélection. */
  private async verifier(
    m: EntityManager,
    dto: CreerProduitDto,
    problemesDeclinaisons: string[],
    actuel: Produit | null,
  ) {
    const erreurs = [
      ...erreursProduit({
        nom: dto.nom,
        prix: dto.prix,
        prixBarre: dto.prixBarre,
        stock: dto.stock,
        declinaisons: dto.declinaisons ?? [],
      }),
      ...problemesDeclinaisons,
    ];
    // Lue dans la transaction : la clé étrangère RESTRICT empêche sa suppression jusqu'à la fin.
    if (!(await m.existsBy(Categorie, { id: dto.categorieId }))) {
      erreurs.push(
        `La catégorie « ${dto.categorieId} » n'existe pas ou a été supprimée : choisissez-en une autre.`,
      );
    }
    if (actuel && !(await m.existsBy(PhotoProduit, { produitId: actuel.id }))) {
      erreurs.push(
        `« ${actuel.nom} » n'a aucune photo : ajoutez-en au moins une.`,
      );
    }
    if (erreurs.length) throw new BadRequestException(erreurs);

    if (dto.misEnAvant && !actuel?.misEnAvant) {
      await this.verifierPlaceSelection(m, dto.nom);
    }
  }

  /** 409 si la sélection de l'accueil est pleine, en nommant les produits qui l'occupent. */
  private async verifierPlaceSelection(m: EntityManager, nom: string) {
    const deja = await m.find(Produit, {
      where: { misEnAvant: true },
      select: { nom: true },
      order: { nom: 'ASC' },
    });
    if (deja.length >= MAX_MIS_EN_AVANT) {
      throw new ConflictException(
        `La sélection de l'accueil compte déjà ${MAX_MIS_EN_AVANT} produits (${deja.map((p) => p.nom).join(', ')}) : ` +
          `retirez-en un avant de mettre « ${nom} » en avant.`,
      );
    }
  }

  private colonnes(dto: CreerProduitDto) {
    const aDesDeclinaisons = !!dto.declinaisons?.length;
    return {
      categorieId: dto.categorieId,
      nom: dto.nom,
      prix: dto.prix,
      prixBarre: dto.prixBarre ?? null,
      description: dto.description ?? '',
      stock: aDesDeclinaisons ? 0 : (dto.stock ?? 0),
      seuilStockFaible: dto.seuilStockFaible ?? SEUIL_STOCK_FAIBLE_DEFAUT,
      masque: dto.masque ?? false,
      misEnAvant: dto.misEnAvant ?? false,
      tendance: dto.tendance ?? false,
      recherche: normaliserRecherche(dto.nom).slice(0, 80),
    };
  }

  /** Les existantes gardent leur identifiant, les autres sont créées, les absentes supprimées. */
  private async enregistrerDeclinaisons(
    m: EntityManager,
    produitId: string,
    dto: CreerProduitDto,
    idsExistants: string[],
  ) {
    const envoyees = dto.declinaisons ?? [];
    const gardees = new Set(envoyees.flatMap((d) => (d.id ? [d.id] : [])));
    const retirees = idsExistants.filter((id) => !gardees.has(id));
    if (retirees.length) await m.delete(Declinaison, { id: In(retirees) });
    for (const [position, { id, nom, stock }] of envoyees.entries()) {
      if (id) await m.update(Declinaison, { id }, { nom, stock, position });
      else {
        await m.insert(Declinaison, {
          id: nouvelIdDeclinaison(),
          produitId,
          nom,
          stock,
          position,
        });
      }
    }
  }

  private versPhoto(ph: PhotoProduit): PhotoDto {
    return {
      id: ph.id,
      url: urlPhoto(ph.id),
      largeur: ph.largeur,
      hauteur: ph.hauteur,
    };
  }

  private versRepereCollection({ categorie: { collection } }: Produit) {
    return collection ? { id: collection.id, nom: collection.nom } : null;
  }

  private versResume(p: Produit): ProduitResumeDto {
    const stocks = p.declinaisons.length
      ? p.declinaisons.map((d) => d.stock)
      : [p.stock];
    return {
      id: p.id,
      nom: p.nom,
      prix: p.prix,
      prixBarre: p.prixBarre,
      categorie: { id: p.categorie.id, nom: p.categorie.nom },
      collection: this.versRepereCollection(p),
      photos: p.photos.slice(0, 2).map((ph) => this.versPhoto(ph)),
      epuise: stocks.every((s) => s <= 0),
      tendance: p.tendance,
    };
  }

  private versAdmin(p: Produit): ProduitAdminDto {
    return {
      id: p.id,
      nom: p.nom,
      categorie: { id: p.categorie.id, nom: p.categorie.nom },
      collection: this.versRepereCollection(p),
      prix: p.prix,
      prixBarre: p.prixBarre,
      description: p.description,
      stock: p.stock,
      stockTotal: p.declinaisons.length
        ? p.declinaisons.reduce((s, d) => s + d.stock, 0)
        : p.stock,
      seuilStockFaible: p.seuilStockFaible,
      niveauStock: niveauProduit(p.stock, p.declinaisons, p.seuilStockFaible),
      masque: p.masque,
      misEnAvant: p.misEnAvant,
      tendance: p.tendance,
      declinaisons: p.declinaisons.map((d) => ({
        id: d.id,
        nom: d.nom,
        stock: d.stock,
        niveauStock: niveauStock(d.stock, p.seuilStockFaible),
      })),
      photos: p.photos.map((ph) => this.versPhoto(ph)),
      version: p.version,
      creeLe: p.creeLe,
      modifieLe: p.modifieLe,
    };
  }
}
