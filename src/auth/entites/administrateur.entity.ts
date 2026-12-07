import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';
import type { Permission } from '../permissions.js';
import { Role } from './role.entity.js';

/** Membre de l'équipe : compte de l'espace admin. */
@Entity('administrateurs')
export class Administrateur {
  @PrimaryGeneratedColumn()
  id: number;

  @Index({ unique: true })
  @Column({ length: 254 })
  email: string;

  @Column({ length: 100 })
  nom: string;

  /**
   * Rôle choisi à l'ajout (`null` pour le propriétaire et les comptes plus anciens). Ses permissions
   * ont servi de modèle ; ce sont celles du membre qui comptent. Un rôle porté ne se supprime pas.
   */
  @ManyToOne(() => Role, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'roleId' })
  role: Relation<Role> | null;

  @Column({ type: 'int', nullable: true })
  roleId: number | null;

  /** Hachage argon2id. Jamais lu par défaut : `addSelect` pour la connexion. */
  @Column({ length: 255, select: false })
  motDePasse: string;

  /**
   * Compte `ADMIN_EMAIL` créé au démarrage : il a toutes les permissions et ne peut être ni modifié,
   * ni suspendu, ni supprimé depuis l'équipe.
   */
  @Column({ default: false })
  proprietaire: boolean;

  /** Permissions accordées (ignorées pour le propriétaire, qui les a toutes). */
  @Column({ type: 'simple-json', nullable: true })
  permissions: Permission[] | null;

  /** Un compte suspendu ne peut plus se connecter ; ses sessions sont fermées à la suspension. */
  @Column({ default: true })
  actif: boolean;

  @Column({ type: 'datetime', nullable: true })
  derniereConnexionLe: Date | null;

  @CreateDateColumn()
  creeLe: Date;

  @UpdateDateColumn()
  misAJourLe: Date;
}
