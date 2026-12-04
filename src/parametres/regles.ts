import { JOURS, type Jour, type ReseauSocial } from './constantes.js';

/** Horaires d'un jour ; un jour fermé garde ses heures pour les retrouver à la réouverture. */
export type HoraireJour = {
  jour: Jour;
  ouvert: boolean;
  /** `HH:MM`, sur 24 heures. */
  ouverture: string | null;
  fermeture: string | null;
};

export type ReseauxSociaux = Partial<Record<ReseauSocial, string>>;

const NOMS_JOURS: Record<Jour, string> = {
  lundi: 'Lundi',
  mardi: 'Mardi',
  mercredi: 'Mercredi',
  jeudi: 'Jeudi',
  vendredi: 'Vendredi',
  samedi: 'Samedi',
  dimanche: 'Dimanche',
};

/** Semaine type d'une nouvelle installation : du lundi au samedi, de 9 h à 19 h. */
export const HORAIRES_PAR_DEFAUT: HoraireJour[] = JOURS.map((jour) => ({
  jour,
  ouvert: jour !== 'dimanche',
  ouverture: '09:00',
  fermeture: '19:00',
}));

/** Horaires jamais réglés : tous les jours fermés (la boutique n'en affiche aucun). */
export const horairesOuDefaut = (horaires: HoraireJour[] | null) =>
  horaires ??
  JOURS.map((jour) => ({
    jour,
    ouvert: false,
    ouverture: null,
    fermeture: null,
  }));

/**
 * Les sept jours, chacun une fois, dans l'ordre ; un jour ouvert a ses deux heures et ferme
 * après avoir ouvert. Les formats (`HH:MM`) sont vérifiés par le DTO.
 */
export const erreursHoraires = (horaires: HoraireJour[]) => {
  const erreurs: string[] = [];
  const jours = horaires.map((h) => h.jour);
  if (jours.join() !== JOURS.join()) {
    erreurs.push(
      `Les horaires doivent donner les sept jours, une fois chacun, du lundi au dimanche (reçu : ${jours.join(', ') || 'aucun'}).`,
    );
  }
  for (const { jour, ouvert, ouverture, fermeture } of horaires) {
    if (!ouvert) continue;
    const nom = NOMS_JOURS[jour] ?? jour;
    if (!ouverture || !fermeture) {
      erreurs.push(
        `${nom} est ouvert : indiquez l'heure d'ouverture et l'heure de fermeture.`,
      );
    } else if (ouverture >= fermeture) {
      erreurs.push(
        `${nom} : la fermeture (${fermeture}) doit venir après l'ouverture (${ouverture}).`,
      );
    }
  }
  return erreurs;
};

/** Retire les réseaux laissés vides : seuls les liens renseignés sont gardés. */
export const reseauxRenseignes = (reseaux: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(reseaux).filter(
      ([, url]) => typeof url === 'string' && url !== '',
    ),
  ) as ReseauxSociaux;
