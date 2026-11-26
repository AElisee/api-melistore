import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('clients')
export class Client {
  @PrimaryGeneratedColumn()
  id: number;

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
