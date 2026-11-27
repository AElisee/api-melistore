import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { Collection } from './collection.entity.js';
import { Produit } from './produit.entity.js';

/**
 * Catégorie de produits (« Bagues », « Bracelets »…). Elle peut appartenir à une collection
 * (« Rétro », « Mariage »…) ou rester hors collection.
 */
@Entity('categories')
@Index(['collectionId', 'position'])
export class Categorie {
  /** Slug tiré du nom à la création, unique dans toute la boutique : filtre `?categorie=`. */
  @PrimaryColumn({ length: 80 })
  id: string;

  /** `null` : catégorie hors collection. */
  @Column({ type: 'varchar', length: 80, nullable: true })
  collectionId: string | null;

  /** RESTRICT : une collection qui contient encore des catégories ne peut pas être supprimée. */
  @ManyToOne(() => Collection, (collection) => collection.categories, {
    onDelete: 'RESTRICT',
    nullable: true,
  })
  @JoinColumn({ name: 'collectionId' })
  collection: Relation<Collection> | null;

  @Column({ length: 60 })
  nom: string;

  /** Texte des fiches produit qui n'ont pas de description propre (chaîne vide = aucun). */
  @Column({ length: 500, default: '' })
  description: string;

  /** Ordre d'affichage dans sa collection, ou parmi les catégories hors collection (croissant). */
  @Column({ type: 'smallint', unsigned: true })
  position: number;

  @OneToMany(() => Produit, (produit) => produit.categorie)
  produits: Relation<Produit[]>;
}
