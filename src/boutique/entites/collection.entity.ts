import {
  Column,
  Entity,
  OneToMany,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { Categorie } from './categorie.entity.js';

/** Collection de la boutique (« Rétro », « Mariage »…), qui regroupe des catégories. */
@Entity('collections')
export class Collection {
  /** Slug tiré du nom à la création, conservé ensuite : filtre `?collection=` de la boutique. */
  @PrimaryColumn({ length: 80 })
  id: string;

  @Column({ length: 60 })
  nom: string;

  /** Phrase d'introduction affichée dans la boutique (chaîne vide = aucune). */
  @Column({ length: 500, default: '' })
  description: string;

  /** Ordre d'affichage (croissant). */
  @Column({ type: 'smallint', unsigned: true })
  position: number;

  @OneToMany(() => Categorie, (categorie) => categorie.collection)
  categories: Relation<Categorie[]>;
}
