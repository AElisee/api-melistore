import {
  Column,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import type { Page } from '../constantes.js';

export type ElementMenu = {
  page: Page;
  libelle: string;
  visible: boolean;
};

/** Paramètres de la boutique : une seule ligne, d'identifiant 1. */
@Entity('parametres')
export class Parametres {
  @PrimaryColumn()
  id: number;

  @Column({ length: 80 })
  nomBoutique: string;

  /** Entrées du menu, dans l'ordre d'affichage. */
  @Column({ type: 'simple-json' })
  menu: ElementMenu[];

  @Column({ type: 'varchar', length: 80, nullable: true })
  heroSurtitre: string | null;

  /** Titre du hero ; un passage entre astérisques (`*durer*`) s'affiche en italique. */
  @Column({ length: 160 })
  heroTitre: string;

  @Column({ type: 'varchar', length: 400, nullable: true })
  heroTexte: string | null;

  /** Libellé du bouton du hero ; pas de bouton s'il est vide. */
  @Column({ type: 'varchar', length: 40, nullable: true })
  heroBoutonLibelle: string | null;

  @Column({ type: 'varchar', length: 20 })
  heroBoutonPage: Page;

  /** Incrémentée à chaque modification : refuse un enregistrement fait sur une version périmée. */
  @VersionColumn()
  version: number;

  @UpdateDateColumn()
  misAJourLe: Date;
}
