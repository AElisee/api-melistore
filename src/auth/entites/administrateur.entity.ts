import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Permission } from '../permissions.js';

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
