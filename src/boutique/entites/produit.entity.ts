import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';
import { Categorie } from './categorie.entity.js';
import { Declinaison } from './declinaison.entity.js';
import { PhotoProduit } from './photo-produit.entity.js';

/**
 * Produit de la boutique. Les commandes en garderont une copie (nom, prix) : le modifier ou le
 * supprimer ne changera pas les commandes passées.
 */
@Entity('produits')
@Index(['masque', 'categorieId'])
@Index(['masque', 'misEnAvant'])
@Index(['masque', 'tendance'])
export class Produit {
  /** Slug du nom + suffixe aléatoire, fixé à la création. */
  @PrimaryColumn({ length: 100 })
  id: string;

  @Column({ length: 80 })
  categorieId: string;

  /** RESTRICT : une catégorie qui a encore des produits (masqués compris) ne peut pas être supprimée. */
  @ManyToOne(() => Categorie, (categorie) => categorie.produits, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'categorieId' })
  categorie: Relation<Categorie>;

  @Column({ length: 80 })
  nom: string;

  /** Prix de vente, en francs CFA. */
  @Column({ type: 'int', unsigned: true })
  prix: number;

  /** Prix d'origine affiché barré (promotion), `null` sinon. */
  @Column({ type: 'int', unsigned: true, nullable: true })
  prixBarre: number | null;

  /** Chaîne vide = la fiche affiche la description de la catégorie. */
  @Column({ type: 'text' })
  description: string;

  /** Stock d'un produit sans déclinaison (0 si le produit a des déclinaisons). */
  @Column({ type: 'int', unsigned: true, default: 0 })
  stock: number;

  /** Alerte « stock faible » dans l'admin à partir de cette quantité restante. */
  @Column({ type: 'smallint', unsigned: true })
  seuilStockFaible: number;

  /** Masqué : absent de la boutique, ne peut pas être commandé. */
  @Column({ default: false })
  masque: boolean;

  /** Affiché dans la section « La sélection » de l'accueil. */
  @Column({ default: false })
  misEnAvant: boolean;

  /** Affiché sur la page « Tendance » de la boutique. */
  @Column({ default: false })
  tendance: boolean;

  /** Nom normalisé (sans accents, minuscules, sans espaces) pour la recherche. */
  @Column({ length: 80 })
  recherche: string;

  /**
   * Incrémentée à chaque écriture du produit ou de son stock : une modification envoyée avec une
   * version dépassée est refusée (409) au lieu d'écraser le stock vendu entre-temps.
   */
  @Column({ type: 'int', unsigned: true, default: 1 })
  version: number;

  @CreateDateColumn()
  creeLe: Date;

  @UpdateDateColumn()
  modifieLe: Date;

  @OneToMany(() => Declinaison, (declinaison) => declinaison.produit)
  declinaisons: Relation<Declinaison[]>;

  @OneToMany(() => PhotoProduit, (photo) => photo.produit)
  photos: Relation<PhotoProduit[]>;
}
