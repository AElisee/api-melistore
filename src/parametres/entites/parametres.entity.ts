import {
  Column,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import type { Page } from '../constantes.js';
import type { HoraireJour, ReseauxSociaux } from '../regles.js';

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

  /**
   * Livraison à domicile proposée : le client indique où il se trouve à la commande, et la boutique
   * fixe les frais en la confirmant.
   */
  @Column({ default: true })
  livraisonActive: boolean;

  /** Le client peut retirer sa commande à la boutique, sans frais. */
  @Column({ default: true })
  retraitActif: boolean;

  /** Adresse du retrait, affichée à la commande ; `null` = communiquée à la confirmation. */
  @Column({ type: 'varchar', length: 200, nullable: true })
  adresseRetrait: string | null;

  /** Localisation de la boutique : rue ou quartier ; `null` = non renseignée. */
  @Column({ type: 'varchar', length: 200, nullable: true })
  adresseBoutique: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  villeBoutique: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  paysBoutique: string | null;

  /** Repère pour trouver la boutique (« face à la pharmacie… »). */
  @Column({ type: 'varchar', length: 300, nullable: true })
  indicationsBoutique: string | null;

  /** Lien vers la boutique sur une carte (Google Maps…), en `https://`. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  lienCarte: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  telephoneContact: string | null;

  /** Ligne fixe de la boutique. */
  @Column({ type: 'varchar', length: 30, nullable: true })
  telephoneFixeContact: string | null;

  /** Numéro WhatsApp, au format international de préférence (+225…). */
  @Column({ type: 'varchar', length: 30, nullable: true })
  whatsappContact: string | null;

  @Column({ type: 'varchar', length: 254, nullable: true })
  emailContact: string | null;

  /** Liens des réseaux renseignés ; `null` = jamais réglés (aucun). */
  @Column({ type: 'simple-json', nullable: true })
  reseauxSociaux: ReseauxSociaux | null;

  /** Les sept jours, du lundi au dimanche ; `null` = jamais réglés (tous fermés). */
  @Column({ type: 'simple-json', nullable: true })
  horaires: HoraireJour[] | null;

  /** Incrémentée à chaque modification : refuse un enregistrement fait sur une version périmée. */
  @VersionColumn()
  version: number;

  @UpdateDateColumn()
  misAJourLe: Date;
}
