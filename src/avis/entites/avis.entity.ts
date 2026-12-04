import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Utilisateur } from '../../auth/entites/utilisateur.entity.js';
import { Commande } from '../../commandes/entites/commande.entity.js';
import { STATUTS_AVIS, type StatutAvis } from '../constantes.js';

/**
 * Avis laissé par un client sur l'une de ses commandes livrées (un seul par commande), publié ou
 * masqué par l'admin. Le nom affiché et le lieu sont figés à l'envoi.
 */
@Entity('avis')
@Index(['statut', 'creeLe'])
export class Avis {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  commandeId: string;

  @OneToOne(() => Commande, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'commandeId' })
  commande: Relation<Commande>;

  @Column()
  utilisateurId: number;

  @ManyToOne(() => Utilisateur, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'utilisateurId' })
  utilisateur: Relation<Utilisateur>;

  /** De 1 à 5 étoiles. */
  @Column({ type: 'tinyint', unsigned: true })
  note: number;

  @Column({ length: 1000 })
  commentaire: string;

  /** « Awa K. » : prénom et initiale du nom, figés à l'envoi. */
  @Column({ length: 120 })
  auteur: string;

  /** Zone de livraison de la commande (« Cocody »), `null` pour un retrait. */
  @Column({ type: 'varchar', length: 80, nullable: true })
  lieu: string | null;

  @Column({ type: 'enum', enum: STATUTS_AVIS, default: 'en_attente' })
  statut: StatutAvis;

  /** Affiché dans la section « Avis » de l'accueil (seulement s'il est publié). */
  @Column({ default: false })
  surAccueil: boolean;

  @CreateDateColumn()
  creeLe: Date;

  /** Dernière décision de l'admin. */
  @Column({ type: 'datetime', nullable: true })
  modereLe: Date | null;
}
