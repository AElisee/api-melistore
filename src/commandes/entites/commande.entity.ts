import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { CIVILITES, type Civilite } from '../../auth/constantes.js';
import { Utilisateur } from '../../auth/entites/utilisateur.entity.js';
import {
  ANNULEE_PAR,
  type AnnuleePar,
  MODES_PAIEMENT,
  MODES_REMISE,
  type ModePaiement,
  type ModeRemise,
  STATUTS,
  type Statut,
} from '../constantes.js';
import type { LigneCommande, Position } from '../regles.js';

/**
 * Commande passée par un utilisateur connecté. Articles, prix, frais et coordonnées sont figés à la
 * commande : modifier le catalogue, les paramètres ou le compte ne change pas l'historique.
 */
@Entity('commandes')
@Index(['utilisateurId', 'creeLe'])
@Index(['statut', 'creeLe'])
export class Commande {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** « CMD-271126-001 » (jour de la commande, puis son numéro dans le jour), communiquée au client. */
  @Column({ length: 20, unique: true })
  reference: string;

  @Column()
  utilisateurId: number;

  /** RESTRICT : un compte qui a des commandes ne peut pas être supprimé. */
  @ManyToOne(() => Utilisateur, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'utilisateurId' })
  utilisateur: Relation<Utilisateur>;

  @Column({ type: 'enum', enum: STATUTS, default: 'en_attente' })
  statut: Statut;

  /** Pas de clé étrangère vers les produits : en supprimer un ne touche pas l'historique. */
  @Column({ type: 'json' })
  lignes: LigneCommande[];

  /** Montants en francs CFA, figés à la commande. */
  @Column({ type: 'int', unsigned: true })
  sousTotal: number;

  /**
   * 0 pour un retrait. Livraison : `null` (à confirmer) jusqu'à ce que la boutique les fixe selon
   * l'endroit indiqué par le client ; ils ne changent plus une fois la commande payée ou expédiée.
   */
  @Column({ type: 'int', unsigned: true, nullable: true })
  fraisLivraison: number | null;

  /** Articles + frais de livraison (les articles seuls tant que les frais sont à confirmer). */
  @Column({ type: 'int', unsigned: true })
  total: number;

  @Column({ type: 'enum', enum: MODES_REMISE })
  mode: ModeRemise;

  /** Commune ou quartier de livraison indiqué par le client, `null` pour un retrait. */
  @Column({ type: 'varchar', length: 80, nullable: true })
  destination: string | null;

  /**
   * Livraison : adresse ou repère du client. Retrait : adresse du retrait figée à la commande,
   * `null` si la boutique n'en avait pas donné.
   */
  @Column({ type: 'varchar', length: 200, nullable: true })
  adresse: string | null;

  /** Position GPS partagée par le client pour la livraison, `null` s'il ne l'a pas donnée. */
  @Column({ type: 'json', nullable: true })
  position: Position | null;

  @Column({ type: 'enum', enum: MODES_PAIEMENT })
  modePaiement: ModePaiement;

  @Column({ default: false })
  payee: boolean;

  @Column({ type: 'datetime', nullable: true })
  payeeLe: Date | null;

  // Coordonnées copiées du compte (le téléphone est saisi ou confirmé à la commande).
  @Column({ type: 'enum', enum: CIVILITES, nullable: true })
  civilite: Civilite | null;

  @Column({ length: 100 })
  prenom: string;

  @Column({ length: 100 })
  nom: string;

  @Column({ length: 254 })
  email: string;

  @Column({ length: 30 })
  telephone: string;

  /** Précision du client ; chaîne vide s'il n'en a pas laissé. */
  @Column({ length: 500, default: '' })
  note: string;

  /** Qui a annulé : le client (motif facultatif) ou la boutique (motif obligatoire). */
  @Column({ type: 'enum', enum: ANNULEE_PAR, nullable: true })
  annuleePar: AnnuleePar | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  motifAnnulation: string | null;

  @CreateDateColumn()
  creeLe: Date;

  /** Dernier changement de statut. */
  @Column({ type: 'datetime', nullable: true })
  traiteeLe: Date | null;
}
