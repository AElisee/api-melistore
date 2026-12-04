import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * Nombre de commandes passées chaque jour, pour numéroter les références (« CMD-271126-001 »).
 * La ligne du jour est verrouillée par la transaction de commande : deux commandes simultanées
 * ne reçoivent jamais le même numéro, et une commande refusée ne laisse pas de trou.
 */
@Entity('compteurs_commandes')
export class CompteurCommandes {
  /** Jour, mois et année sur deux chiffres, à l'heure de la boutique. @example "271126" */
  @PrimaryColumn({ type: 'char', length: 6 })
  jour: string;

  /** Numéro de la dernière commande du jour. */
  @Column({ type: 'int', unsigned: true })
  dernier: number;
}
