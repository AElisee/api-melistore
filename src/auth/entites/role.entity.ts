import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Permission } from '../permissions.js';

/**
 * Rôle de l'équipe (« Modérateur ») : un nom et un modèle de permissions. Le choisir pour un membre
 * coche ces permissions, que l'on peut encore ajuster pour lui ; changer le rôle ensuite ne touche
 * pas aux permissions de ses membres.
 */
@Entity('roles')
export class Role {
  @PrimaryGeneratedColumn()
  id: number;

  /** Unique ; la collation ignore les accents et la casse. */
  @Index({ unique: true })
  @Column({ length: 60 })
  nom: string;

  @Column({ type: 'simple-json' })
  permissions: Permission[];

  @CreateDateColumn()
  creeLe: Date;

  @UpdateDateColumn()
  misAJourLe: Date;
}
