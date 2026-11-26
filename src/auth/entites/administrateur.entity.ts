import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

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

  @Column({ type: 'datetime', nullable: true })
  derniereConnexionLe: Date | null;

  @CreateDateColumn()
  creeLe: Date;

  @UpdateDateColumn()
  misAJourLe: Date;
}
