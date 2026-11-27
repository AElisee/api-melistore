import { CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/**
 * Données de départ déjà posées (une ligne par jeu de données, ex. `catalogue-exemple`).
 * Grâce à cette trace, un catalogue vidé par l'admin n'est jamais recréé au redémarrage.
 */
@Entity('installations')
export class Installation {
  @PrimaryColumn({ length: 40 })
  donnees: string;

  @CreateDateColumn()
  faiteLe: Date;
}
