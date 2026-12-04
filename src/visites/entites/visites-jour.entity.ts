import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Visiteurs uniques d'une journée : seul chiffre gardé une fois la journée finie. */
@Entity('visites_par_jour')
export class VisitesJour {
  /** « 2026-12-03 », jour de la boutique (`FUSEAU_BOUTIQUE`). */
  @PrimaryColumn({ type: 'date' })
  jour: string;

  @Column({ type: 'int', unsigned: true })
  visiteurs: number;
}
