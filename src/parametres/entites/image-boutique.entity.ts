import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import type { EmplacementImage } from '../constantes.js';

/** Image paramétrable de la boutique (logo, hero, photos de la boutique) : une par emplacement. */
@Entity('images_boutique')
export class ImageBoutique {
  @PrimaryColumn({ type: 'varchar', length: 20 })
  emplacement: EmplacementImage;

  @Column({ length: 20 })
  typeMime: string;

  /** Contenu de l'image (16 Mo max). Jamais lu par défaut : `addSelect` pour l'envoyer. */
  @Column({ type: 'mediumblob', select: false })
  donnees: Buffer;

  @Column()
  taille: number;

  @Column({ type: 'smallint', unsigned: true })
  largeur: number;

  @Column({ type: 'smallint', unsigned: true })
  hauteur: number;

  /** Description de l'image pour les lecteurs d'écran ; vide pour une image purement décorative. */
  @Column({ type: 'varchar', length: 200, default: '' })
  texteAlternatif: string;

  @UpdateDateColumn()
  misAJourLe: Date;
}
