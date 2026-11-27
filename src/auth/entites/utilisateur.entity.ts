import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { CIVILITES, type Civilite } from '../constantes.js';

/** Compte de la boutique. Un utilisateur devient « client » à sa première commande (statut calculé). */
@Entity('utilisateurs')
export class Utilisateur {
  @PrimaryGeneratedColumn()
  id: number;

  /** Demandée à l'inscription ; `null` pour les comptes créés avant. */
  @Column({ type: 'enum', enum: CIVILITES, nullable: true })
  civilite: Civilite | null;

  @Column({ length: 100 })
  prenom: string;

  @Column({ length: 100 })
  nom: string;

  @Index({ unique: true })
  @Column({ length: 254 })
  email: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  telephone: string | null;

  /** Hachage argon2id. Jamais lu par défaut : `addSelect` pour la connexion. */
  @Column({ length: 255, select: false })
  motDePasse: string;

  @Column({ type: 'datetime', nullable: true })
  derniereConnexionLe: Date | null;

  @CreateDateColumn()
  creeLe: Date;

  @UpdateDateColumn()
  misAJourLe: Date;
}
