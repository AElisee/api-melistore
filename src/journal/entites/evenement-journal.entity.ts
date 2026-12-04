import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import {
  ACTEURS,
  CATEGORIES,
  RESULTATS,
  type Categorie,
  type Resultat,
  type TypeActeur,
} from '../regles.js';

/**
 * Une entrée du journal d'activité. Jamais modifiée : écrite par l'API après l'action, supprimée
 * seulement au-delà de la durée de conservation (`CONSERVATION_JOURS`). Les noms de l'auteur et de
 * l'élément sont copiés au moment de l'action : l'entrée reste lisible s'ils changent ou disparaissent.
 */
@Entity('journal')
@Index(['categorie', 'le'])
@Index(['acteurType', 'acteurId'])
export class EvenementJournal {
  /** Croissant : départage deux entrées de la même milliseconde. */
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Index()
  @CreateDateColumn({ type: 'datetime', precision: 3 })
  le: Date;

  /** « 2026-12-03 », jour de la boutique (`FUSEAU_BOUTIQUE`) : filtres `du` et `au`. */
  @Index()
  @Column({ type: 'char', length: 10 })
  jour: string;

  /** Déduite de l'action, gardée en colonne pour filtrer avec l'index. */
  @Column({ type: 'enum', enum: CATEGORIES })
  categorie: Categorie;

  /** Code du catalogue `ACTIONS` (`regles.ts`). */
  @Column({ length: 50 })
  action: string;

  @Column({ type: 'enum', enum: RESULTATS })
  resultat: Resultat;

  @Column({ type: 'enum', enum: ACTEURS })
  acteurType: TypeActeur;

  /** Membre de l'équipe ou compte client ; `null` pour une personne non connectée. */
  @Column({ type: 'int', nullable: true })
  acteurId: number | null;

  /** Nom du membre, « Prénom Nom » du client, ou e-mail saisi lors d'une connexion refusée. */
  @Column({ type: 'varchar', length: 254, nullable: true })
  acteurNom: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  cibleType: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  cibleId: string | null;

  /** Référence (CMD-…), nom du produit, de la collection ou du membre… */
  @Column({ type: 'varchar', length: 200, nullable: true })
  cibleLibelle: string | null;

  /** Précision : motif d'annulation, raison d'un refus de connexion, sections modifiées… */
  @Column({ type: 'varchar', length: 500, nullable: true })
  detail: string | null;

  /** IPv6 au plus : 45 caractères. */
  @Column({ type: 'varchar', length: 45, nullable: true })
  ip: string | null;

  /** User-Agent, tronqué. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  navigateur: string | null;

  /** Libellé de l'action, auteur, élément, précision et IP : la collation ignore accents et majuscules. */
  @Column({ length: 1000, default: '', select: false })
  recherche: string;
}
