import type { Administrateur } from '../entites/administrateur.entity.js';
import type { Client } from '../entites/client.entity.js';

/** Compte client tel que la boutique l'affiche (sans mot de passe). */
export class ProfilClientDto {
  id: number;
  prenom: string;
  nom: string;
  email: string;
  telephone: string | null;
  /** Date de création du compte. */
  creeLe: Date;

  static depuis(client: Client): ProfilClientDto {
    return {
      id: client.id,
      prenom: client.prenom,
      nom: client.nom,
      email: client.email,
      telephone: client.telephone,
      creeLe: client.creeLe,
    };
  }
}

/** Compte administrateur tel que l'espace admin l'affiche (sans mot de passe). */
export class ProfilAdminDto {
  id: number;
  email: string;
  nom: string;
  /** Date de la connexion précédente, ou `null` à la première connexion. */
  derniereConnexionLe: Date | null;

  static depuis(admin: Administrateur): ProfilAdminDto {
    return {
      id: admin.id,
      email: admin.email,
      nom: admin.nom,
      derniereConnexionLe: admin.derniereConnexionLe,
    };
  }
}
