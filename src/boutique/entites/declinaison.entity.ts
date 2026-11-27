import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { Produit } from './produit.entity.js';

/**
 * Déclinaison d'un produit (taille de bague, longueur de chaîne, taille de vêtement…),
 * au prix du produit, avec son propre stock.
 */
@Entity('declinaisons')
@Index(['produitId', 'position'])
export class Declinaison {
  /** 8 caractères aléatoires, conservés tant que la déclinaison existe (les commandes y renverront). */
  @PrimaryColumn({ length: 16 })
  id: string;

  @Column({ length: 100 })
  produitId: string;

  @ManyToOne(() => Produit, (produit) => produit.declinaisons, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'produitId' })
  produit: Relation<Produit>;

  @Column({ length: 40 })
  nom: string;

  @Column({ type: 'int', unsigned: true })
  stock: number;

  @Column({ type: 'smallint', unsigned: true })
  position: number;
}
