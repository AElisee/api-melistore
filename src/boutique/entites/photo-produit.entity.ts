import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Produit } from './produit.entity.js';

/**
 * Photo d'un produit, vérifiée sur son contenu. Jamais modifiée : une nouvelle photo a un nouvel
 * identifiant, ce qui permet un cache navigateur d'un an.
 */
@Entity('photos_produits')
@Index(['produitId', 'position'])
export class PhotoProduit {
  /** UUID v4 aléatoire : l'adresse de la photo ne se devine pas. */
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  produitId: string;

  @ManyToOne(() => Produit, (produit) => produit.photos, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'produitId' })
  produit: Relation<Produit>;

  /** image/jpeg, image/png ou image/webp, reconnu d'après le contenu. */
  @Column({ length: 20 })
  typeMime: string;

  /** Contenu de la photo (16 Mo max). Jamais lu par défaut : `addSelect` pour l'envoyer. */
  @Column({ type: 'mediumblob', select: false })
  donnees: Buffer;

  @Column({ type: 'int', unsigned: true })
  taille: number;

  @Column({ type: 'smallint', unsigned: true })
  largeur: number;

  @Column({ type: 'smallint', unsigned: true })
  hauteur: number;

  /** La première photo sert de visuel principal, la deuxième s'affiche au survol de la carte. */
  @Column({ type: 'smallint', unsigned: true })
  position: number;

  @CreateDateColumn()
  creeLe: Date;
}
