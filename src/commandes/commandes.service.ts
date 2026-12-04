import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import {
  Brackets,
  DataSource,
  type EntityManager,
  type FindOptionsWhere,
  In,
  IsNull,
  Not,
  Repository,
} from 'typeorm';
import { Utilisateur } from '../auth/entites/utilisateur.entity.js';
import { Declinaison } from '../boutique/entites/declinaison.entity.js';
import { PhotoProduit } from '../boutique/entites/photo-produit.entity.js';
import { Produit } from '../boutique/entites/produit.entity.js';
import { urlPhoto } from '../boutique/produits.service.js';
import { motifsRecherche } from '../comptes/regles.js';
import { Parametres } from '../parametres/entites/parametres.entity.js';
import {
  ANNULABLES_BOUTIQUE,
  ANNULABLES_CLIENT,
  type AnnuleePar,
  MAX_COMMANDES_EN_ATTENTE,
  STATUTS,
  type Statut,
  type TriCommandes,
} from './constantes.js';
import type {
  AnnulationBoutiqueDto,
  AnnulationClientDto,
  CommandeAdminDto,
  CommandeClientDto,
  CommandesRequeteDto,
  CreerCommandeDto,
  FraisLivraisonDto,
  PageCommandesDto,
} from './dto/commandes.dto.js';
import { Commande } from './entites/commande.entity.js';
import { CompteurCommandes } from './entites/compteur-commandes.entity.js';
import {
  conflitStatut,
  erreursLignesEnDouble,
  type LigneCommande,
  messageTotalChange,
  jourReference,
  referenceCommande,
  type ProduitCommandable,
  refusFrais,
  resoudreLignes,
  resoudreRemise,
  sousTotal,
} from './regles.js';

const ID_PARAMETRES = 1;

const versDto = (c: Commande) => ({
  id: c.id,
  reference: c.reference,
  statut: c.statut,
  lignes: c.lignes,
  sousTotal: c.sousTotal,
  fraisLivraison: c.fraisLivraison,
  total: c.total,
  mode: c.mode,
  destination: c.destination,
  adresse: c.adresse,
  position: c.position,
  modePaiement: c.modePaiement,
  payee: c.payee,
  contact: {
    civilite: c.civilite,
    prenom: c.prenom,
    nom: c.nom,
    email: c.email,
    telephone: c.telephone,
  },
  note: c.note,
  annuleePar: c.annuleePar,
  motifAnnulation: c.motifAnnulation,
  creeLe: c.creeLe,
  traiteeLe: c.traiteeLe,
});

const versDtoClient = (c: Commande): CommandeClientDto => ({
  ...versDto(c),
  annulable: ANNULABLES_CLIENT.includes(c.statut),
});

/**
 * `photos` : première photo de chaque produit ; `enVente` : produits qui existent encore et ne
 * sont pas masqués (leur fiche s'ouvre dans la boutique).
 */
const versDtoAdmin = (
  c: Commande,
  photos: Map<string, string>,
  enVente: Set<string>,
): CommandeAdminDto => ({
  ...versDto(c),
  lignes: c.lignes.map((l) => ({
    ...l,
    photo: photos.get(l.produitId) ?? null,
    enVente: enVente.has(l.produitId),
  })),
  utilisateurId: c.utilisateurId,
  payeeLe: c.payeeLe,
});

/** Colonnes de tri, jamais tirées de la requête HTTP ; l'identifiant départage. */
const ORDRES: Record<TriCommandes, [string, 'ASC' | 'DESC'][]> = {
  recentes: [
    ['c.creeLe', 'DESC'],
    ['c.id', 'DESC'],
  ],
  anciennes: [
    ['c.creeLe', 'ASC'],
    ['c.id', 'ASC'],
  ],
  'total-desc': [
    ['c.total', 'DESC'],
    ['c.creeLe', 'DESC'],
  ],
  nom: [
    ['c.nom', 'ASC'],
    ['c.prenom', 'ASC'],
    ['c.creeLe', 'DESC'],
  ],
};

/** Téléphone sans espaces, points, tirets ni « + », pour le comparer aux chiffres cherchés. */
const TELEPHONE_CHIFFRES = `REPLACE(REPLACE(REPLACE(REPLACE(c.telephone, ' ', ''), '.', ''), '-', ''), '+', '')`;

const commandeIntrouvable = () =>
  new NotFoundException(
    "Commande introuvable : elle n'existe pas ou l'identifiant est erroné.",
  );

// Même réponse qu'une commande inexistante : on n'apprend pas qu'elle existe sur un autre compte.
const commandeClientIntrouvable = () =>
  new NotFoundException(
    "Commande introuvable : elle n'existe pas ou n'est pas liée à votre compte.",
  );

@Injectable()
export class CommandesService {
  constructor(
    private readonly base: DataSource,
    @InjectRepository(Commande)
    private readonly commandes: Repository<Commande>,
    @InjectRepository(Parametres)
    private readonly parametres: Repository<Parametres>,
    @InjectRepository(PhotoProduit)
    private readonly photos: Repository<PhotoProduit>,
  ) {}

  // ───────────── Client ─────────────

  async creer(
    utilisateurId: number,
    dto: CreerCommandeDto,
  ): Promise<CommandeClientDto> {
    const parametres = await this.parametres.findOneByOrFail({
      id: ID_PARAMETRES,
    });
    const remise = resoudreRemise(
      {
        livraisonActive: parametres.livraisonActive,
        retraitActif: parametres.retraitActif,
        adresseRetrait: parametres.adresseRetrait,
      },
      dto,
    );
    const erreurs = [
      ...erreursLignesEnDouble(dto.lignes),
      ...('erreurs' in remise ? remise.erreurs : []),
    ];
    if (erreurs.length || 'erreurs' in remise) {
      throw new BadRequestException(erreurs);
    }

    const id = await this.base.transaction(
      'READ COMMITTED',
      async (manager) => {
        // Verrou du compte : les commandes d'un même client passent une à une, la limite de
        // commandes en attente ne peut pas être contournée par des envois simultanés.
        const utilisateur = await manager.findOne(Utilisateur, {
          where: { id: utilisateurId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!utilisateur) {
          throw new UnauthorizedException(
            'Compte introuvable : reconnectez-vous pour commander.',
          );
        }
        const enAttente = await manager.find(Commande, {
          select: { reference: true },
          where: { utilisateurId, statut: 'en_attente' },
        });
        if (enAttente.length >= MAX_COMMANDES_EN_ATTENTE) {
          throw new ConflictException(
            `Vous avez déjà ${enAttente.length} commandes en attente (${enAttente.map((c) => c.reference).join(', ')}) : ` +
              'attendez que la boutique les traite ou annulez-en une pour commander à nouveau.',
          );
        }

        // Verrou des produits : le stock est lu puis retiré sans qu'une autre commande s'intercale.
        const produits = await verrouillerProduits(
          manager,
          dto.lignes.map((l) => l.produitId),
        );
        const resolues = resoudreLignes(dto.lignes, produits);
        if ('erreurs' in resolues) {
          throw new BadRequestException(resolues.erreurs);
        }
        const { lignes } = resolues;
        const montantArticles = sousTotal(lignes);
        // Frais d'une livraison à confirmer : le client valide le montant de ses articles seuls.
        const total = montantArticles + (remise.fraisLivraison ?? 0);
        if (total !== dto.totalAttendu) {
          throw new ConflictException(
            messageTotalChange(total, dto.totalAttendu),
          );
        }

        await deplacerStock(manager, lignes, -1);
        // Premier numéro donné : il est gardé dans le compte pour la prochaine commande.
        if (!utilisateur.telephone) {
          await manager.update(
            Utilisateur,
            { id: utilisateurId },
            { telephone: dto.telephone },
          );
        }
        const commande = await manager.save(
          manager.create(Commande, {
            reference: await prochaineReference(manager),
            utilisateurId,
            statut: 'en_attente',
            lignes,
            sousTotal: montantArticles,
            fraisLivraison: remise.fraisLivraison,
            total,
            mode: dto.mode,
            destination: remise.destination,
            adresse: remise.adresse,
            position: remise.position,
            modePaiement: dto.modePaiement,
            payee: false,
            payeeLe: null,
            civilite: utilisateur.civilite,
            prenom: utilisateur.prenom,
            nom: utilisateur.nom,
            email: utilisateur.email,
            telephone: dto.telephone,
            note: dto.note ?? '',
            annuleePar: null,
            motifAnnulation: null,
            traiteeLe: null,
          }),
        );
        return commande.id;
      },
    );
    return versDtoClient(await this.commandes.findOneByOrFail({ id }));
  }

  /** Commandes du client connecté, la plus récente d'abord. */
  async listerPourClient(utilisateurId: number): Promise<CommandeClientDto[]> {
    const commandes = await this.commandes.find({
      where: { utilisateurId },
      order: { creeLe: 'DESC', id: 'DESC' },
    });
    return commandes.map(versDtoClient);
  }

  async lirePourClient(
    utilisateurId: number,
    id: string,
  ): Promise<CommandeClientDto> {
    const commande = isUUID(id)
      ? await this.commandes.findOneBy({ id, utilisateurId })
      : null;
    if (!commande) throw commandeClientIntrouvable();
    return versDtoClient(commande);
  }

  async annulerParClient(
    utilisateurId: number,
    id: string,
    { motif }: AnnulationClientDto,
  ): Promise<CommandeClientDto> {
    return versDtoClient(
      await this.annuler(
        { id, utilisateurId },
        ANNULABLES_CLIENT,
        'client',
        motif ?? null,
        commandeClientIntrouvable,
      ),
    );
  }

  // ───────────── Admin ─────────────

  async lister({
    statut,
    paiement,
    mode,
    utilisateur,
    recherche,
    tri,
    page,
    parPage,
  }: CommandesRequeteDto): Promise<PageCommandesDto> {
    // Filtres communs à la page et aux compteurs par statut (qui ignorent le filtre de statut).
    const filtrees = () => {
      const qb = this.commandes.createQueryBuilder('c');
      if (paiement) {
        qb.andWhere('c.payee = :payee', { payee: paiement === 'payees' });
        qb.andWhere("c.statut <> 'annulee'");
      }
      if (mode) qb.andWhere('c.mode = :mode', { mode });
      if (utilisateur) {
        qb.andWhere('c.utilisateurId = :utilisateur', { utilisateur });
      }
      const motifs = recherche ? motifsRecherche(recherche) : null;
      if (motifs) {
        qb.andWhere(
          new Brackets((ou) => {
            ou.where('c.reference LIKE :texte', { texte: motifs.texte })
              .orWhere(`CONCAT_WS(' ', c.prenom, c.nom) LIKE :texte`)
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
      return qb;
    };

    const qb = filtrees();
    if (statut) qb.andWhere('c.statut = :statut', { statut });
    for (const [colonne, sens] of ORDRES[tri]) qb.addOrderBy(colonne, sens);

    const [[commandes, total], compteurs] = await Promise.all([
      qb
        .skip((page - 1) * parPage)
        .take(parPage)
        .getManyAndCount(),
      filtrees()
        .select('c.statut', 'statut')
        .addSelect('COUNT(*)', 'n')
        .groupBy('c.statut')
        .getRawMany<{ statut: Statut; n: string }>(),
    ]);
    const parStatut = Object.fromEntries(STATUTS.map((s) => [s, 0])) as Record<
      Statut,
      number
    >;
    for (const { statut: s, n } of compteurs) parStatut[s] = Number(n);
    return {
      elements: await this.versDtosAdmin(commandes),
      total,
      page,
      parPage,
      parStatut,
    };
  }

  async lire(id: string): Promise<CommandeAdminDto> {
    return this.versDtoAdminSeule(await this.charger(id));
  }

  /** Une livraison ne part qu'une fois ses frais fixés (le client doit connaître son total). */
  async marquerPrete(id: string): Promise<CommandeAdminDto> {
    return this.versDtoAdminSeule(
      await this.changerStatut(
        id,
        ['en_attente'],
        'marquée expédiée ou prête au retrait',
        { statut: 'prete' },
        { fraisLivraison: Not(IsNull()) },
      ),
    );
  }

  /**
   * Fixe (ou corrige) les frais d'une livraison en attente, selon l'endroit indiqué par le client ;
   * le total suit. Refusé (409) pour un retrait, une commande déjà expédiée ou déjà payée.
   */
  async fixerFrais(
    id: string,
    { frais }: FraisLivraisonDto,
  ): Promise<CommandeAdminDto> {
    const commande = await this.charger(id);
    const refus = refusFrais(commande);
    if (refus) throw new ConflictException(refus);
    // Mise à jour conditionnelle : la commande n'a pas avancé ni été payée depuis la lecture.
    const { affected } = await this.commandes.update(
      {
        id,
        mode: 'livraison',
        statut: 'en_attente',
        payee: false,
      },
      { fraisLivraison: frais, total: commande.sousTotal + frais },
    );
    const actuelle = await this.charger(id);
    if (!affected) {
      throw new ConflictException(
        refusFrais(actuelle) ??
          `La commande ${actuelle.reference} a changé entre-temps : rechargez-la puis réessayez.`,
      );
    }
    return this.versDtoAdminSeule(actuelle);
  }

  /** La remise vaut encaissement pour un paiement en espèces ; un Mobile Money non reçu reste à encaisser. */
  async marquerRemise(id: string): Promise<CommandeAdminDto> {
    const commande = await this.charger(id);
    const especes = commande.modePaiement === 'especes' && !commande.payee;
    return this.versDtoAdminSeule(
      await this.changerStatut(id, ['prete'], 'marquée livrée ou retirée', {
        statut: 'livree',
        ...(especes && { payee: true, payeeLe: new Date() }),
      }),
    );
  }

  async encaisser(id: string): Promise<CommandeAdminDto> {
    if (!isUUID(id)) throw commandeIntrouvable();
    // Frais à confirmer : le montant à encaisser n'est pas encore connu.
    const { affected } = await this.commandes.update(
      {
        id,
        payee: false,
        statut: Not('annulee'),
        fraisLivraison: Not(IsNull()),
      },
      { payee: true, payeeLe: new Date() },
    );
    const actuelle = await this.charger(id);
    if (!affected) {
      throw new ConflictException(
        actuelle.statut === 'annulee'
          ? `La commande ${actuelle.reference} a été annulée : elle ne peut pas être encaissée.`
          : actuelle.payee
            ? `La commande ${actuelle.reference} est déjà marquée payée` +
              (actuelle.payeeLe
                ? ` (le ${actuelle.payeeLe.toLocaleDateString('fr-FR')}).`
                : '.')
            : `Fixez d'abord les frais de livraison de la commande ${actuelle.reference} : le montant à encaisser n'est pas encore connu.`,
      );
    }
    return this.versDtoAdminSeule(actuelle);
  }

  async annulerParBoutique(
    id: string,
    { motif }: AnnulationBoutiqueDto,
  ): Promise<CommandeAdminDto> {
    return this.versDtoAdminSeule(
      await this.annuler(
        { id },
        ANNULABLES_BOUTIQUE,
        'boutique',
        motif,
        commandeIntrouvable,
      ),
    );
  }

  /**
   * Commandes vues par l'admin, avec l'état actuel de chaque produit : première photo et mise en
   * vente (deux requêtes pour toute la page).
   */
  private async versDtosAdmin(commandes: Commande[]) {
    const ids = [
      ...new Set(commandes.flatMap((c) => c.lignes.map((l) => l.produitId))),
    ];
    const photos = new Map<string, string>();
    const enVente = new Set<string>();
    if (ids.length) {
      const [trouvees, visibles] = await Promise.all([
        this.photos.find({
          select: { id: true, produitId: true },
          where: { produitId: In(ids) },
          order: { position: 'ASC' },
        }),
        this.base.getRepository(Produit).find({
          select: { id: true },
          where: { id: In(ids), masque: false },
        }),
      ]);
      for (const p of visibles) enVente.add(p.id);
      for (const ph of trouvees) {
        if (!photos.has(ph.produitId))
          photos.set(ph.produitId, urlPhoto(ph.id));
      }
    }
    return commandes.map((c) => versDtoAdmin(c, photos, enVente));
  }

  private async versDtoAdminSeule(c: Commande) {
    const [dto] = await this.versDtosAdmin([c]);
    return dto;
  }

  private async charger(id: string) {
    const commande = isUUID(id) ? await this.commandes.findOneBy({ id }) : null;
    if (!commande) throw commandeIntrouvable();
    return commande;
  }

  /**
   * Changement de statut atomique : la mise à jour n'aboutit que si le statut n'a pas changé
   * entre-temps ; sinon, on relit la commande pour dire ce qui s'est passé.
   */
  private async changerStatut(
    id: string,
    depuis: Statut[],
    action: string,
    changements: Partial<Pick<Commande, 'statut' | 'payee' | 'payeeLe'>>,
    conditions: FindOptionsWhere<Commande> = {},
  ) {
    if (!isUUID(id)) throw commandeIntrouvable();
    const { affected } = await this.commandes.update(
      { ...conditions, id, statut: In(depuis) },
      { ...changements, traiteeLe: new Date() },
    );
    const actuelle = await this.charger(id);
    if (!affected) {
      throw new ConflictException(
        depuis.includes(actuelle.statut) && actuelle.fraisLivraison === null
          ? `Fixez d'abord les frais de livraison de la commande ${actuelle.reference} : le client doit connaître son total.`
          : conflitStatut(actuelle.reference, actuelle.statut, action),
      );
    }
    return actuelle;
  }

  /**
   * Annulation et retour du stock dans la même transaction : la commande verrouillée ne peut pas
   * être annulée deux fois (stock rendu deux fois) ni avancer pendant ce temps.
   */
  private async annuler(
    filtre: { id: string; utilisateurId?: number },
    depuis: readonly Statut[],
    annuleePar: AnnuleePar,
    motif: string | null,
    introuvable: () => NotFoundException,
  ) {
    if (!isUUID(filtre.id)) throw introuvable();
    const id = await this.base.transaction(
      'READ COMMITTED',
      async (manager) => {
        const commande = await manager.findOne(Commande, {
          where: filtre,
          lock: { mode: 'pessimistic_write' },
        });
        if (!commande) throw introuvable();
        if (!depuis.includes(commande.statut)) {
          throw new ConflictException(
            conflitStatut(commande.reference, commande.statut, 'annulée'),
          );
        }
        await manager.update(
          Commande,
          { id: commande.id },
          {
            statut: 'annulee',
            annuleePar,
            motifAnnulation: motif,
            traiteeLe: new Date(),
          },
        );
        await deplacerStock(manager, commande.lignes, +1);
        return commande.id;
      },
    );
    return this.commandes.findOneByOrFail({ id });
  }
}

/**
 * Produits (et leurs déclinaisons) verrouillés jusqu'à la fin de la transaction, toujours dans
 * l'ordre des identifiants pour que deux commandes croisées ne s'attendent pas mutuellement.
 */
const verrouillerProduits = async (
  manager: EntityManager,
  ids: string[],
): Promise<Map<string, ProduitCommandable>> => {
  const uniques = [...new Set(ids)].sort();
  if (!uniques.length) return new Map();
  const produits = await manager.find(Produit, {
    where: { id: In(uniques) },
    order: { id: 'ASC' },
    lock: { mode: 'pessimistic_write' },
  });
  const declinaisons = await manager.find(Declinaison, {
    where: { produitId: In(uniques) },
    order: { produitId: 'ASC', position: 'ASC' },
    lock: { mode: 'pessimistic_write' },
  });
  return new Map(
    produits.map((p) => [
      p.id,
      {
        id: p.id,
        nom: p.nom,
        prix: p.prix,
        stock: p.stock,
        masque: p.masque,
        declinaisons: declinaisons
          .filter((d) => d.produitId === p.id)
          .map(({ id, nom, stock }) => ({ id, nom, stock })),
      },
    ]),
  );
};

/**
 * Retire (-1) ou rend (+1) le stock des lignes et incrémente la `version` des produits touchés,
 * pour qu'une fiche admin ouverte avant ne l'écrase pas. Au retour, un produit ou une déclinaison
 * supprimé depuis est ignoré (rien à rendre) ; une ligne sans déclinaison n'est rendue que si le
 * produit n'en a toujours pas.
 */
const deplacerStock = async (
  manager: EntityManager,
  lignes: LigneCommande[],
  sens: -1 | 1,
) => {
  const produits = await verrouillerProduits(
    manager,
    lignes.map((l) => l.produitId),
  );
  const touches = new Set<string>();
  for (const ligne of lignes) {
    const produit = produits.get(ligne.produitId);
    if (!produit) continue;
    const delta = sens * ligne.quantite;
    if (ligne.declinaisonId) {
      const declinaison = produit.declinaisons.find(
        (d) => d.id === ligne.declinaisonId,
      );
      if (!declinaison) continue;
      declinaison.stock += delta;
      await manager.update(
        Declinaison,
        { id: declinaison.id },
        { stock: declinaison.stock },
      );
    } else {
      if (produit.declinaisons.length) continue;
      produit.stock += delta;
      await manager.update(
        Produit,
        { id: produit.id },
        { stock: produit.stock },
      );
    }
    touches.add(produit.id);
  }
  if (touches.size) {
    await manager.increment(Produit, { id: In([...touches]) }, 'version', 1);
  }
};

/** Référence unique : 32⁶ combinaisons, une collision est improbable mais vérifiée. */
/**
 * « CMD-271126-001 » : numéro suivant du jour. Le compteur du jour reste verrouillé jusqu'à la
 * fin de la transaction : une commande simultanée attend son tour, et un refus rend le numéro.
 */
const prochaineReference = async (manager: EntityManager) => {
  const jour = jourReference(new Date());
  await manager.query(
    'INSERT INTO compteurs_commandes (jour, dernier) VALUES (?, 1) ' +
      'ON DUPLICATE KEY UPDATE dernier = dernier + 1',
    [jour],
  );
  const { dernier } = await manager.findOneByOrFail(CompteurCommandes, {
    jour,
  });
  return referenceCommande(jour, dernier);
};
