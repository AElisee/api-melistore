import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { EspaceSession } from '../constantes.js';
import { Administrateur } from './administrateur.entity.js';
import { Utilisateur } from './utilisateur.entity.js';

@Entity('sessions')
export class Session {
  @PrimaryGeneratedColumn()
  id: number;

  /** SHA-256 du jeton envoyé dans le cookie : le jeton lui-même n'est jamais stocké. */
  @Index({ unique: true })
  @Column({ type: 'char', length: 64 })
  jetonHash: string;

  @Column({ type: 'enum', enum: ['client', 'admin'] })
  espace: EspaceSession;

  @ManyToOne(() => Utilisateur, { nullable: true, onDelete: 'CASCADE' })
  client: Utilisateur | null;

  @ManyToOne(() => Administrateur, { nullable: true, onDelete: 'CASCADE' })
  administrateur: Administrateur | null;

  @Index()
  @Column({ type: 'datetime' })
  expireLe: Date;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent: string | null;

  @CreateDateColumn()
  creeLe: Date;
}
