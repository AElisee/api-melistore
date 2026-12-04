import { JOURS } from './constantes.js';
import {
  erreursHoraires,
  HORAIRES_PAR_DEFAUT,
  type HoraireJour,
  horairesOuDefaut,
  reseauxRenseignes,
} from './regles.js';

const semaine = (modifier: Partial<HoraireJour> = {}): HoraireJour[] =>
  HORAIRES_PAR_DEFAUT.map((h) => ({ ...h, ...modifier }));

describe('règles des paramètres', () => {
  it('accepte la semaine type', () => {
    expect(erreursHoraires(HORAIRES_PAR_DEFAUT)).toEqual([]);
  });

  it('exige les sept jours, dans l’ordre', () => {
    expect(erreursHoraires(semaine().slice(1))[0]).toContain('sept jours');
    expect(erreursHoraires([...semaine()].reverse())[0]).toContain(
      'sept jours',
    );
  });

  it('exige les deux heures d’un jour ouvert, dans le bon ordre', () => {
    const horaires = semaine();
    horaires[0] = { ...horaires[0], ouverture: null };
    horaires[1] = { ...horaires[1], ouverture: '18:00', fermeture: '09:00' };
    horaires[2] = { ...horaires[2], ouverture: '10:00', fermeture: '10:00' };
    expect(erreursHoraires(horaires)).toEqual([
      "Lundi est ouvert : indiquez l'heure d'ouverture et l'heure de fermeture.",
      "Mardi : la fermeture (09:00) doit venir après l'ouverture (18:00).",
      "Mercredi : la fermeture (10:00) doit venir après l'ouverture (10:00).",
    ]);
  });

  it('ignore les heures d’un jour fermé', () => {
    expect(
      erreursHoraires(semaine({ ouvert: false, ouverture: null })),
    ).toEqual([]);
  });

  it('ferme tous les jours quand les horaires n’ont jamais été réglés', () => {
    const horaires = horairesOuDefaut(null);
    expect(horaires.map((h) => h.jour)).toEqual([...JOURS]);
    expect(horaires.every((h) => !h.ouvert)).toBe(true);
  });

  it('ne garde que les réseaux renseignés', () => {
    expect(
      reseauxRenseignes({
        facebook: 'https://facebook.com/melistore',
        instagram: null,
        tiktok: '',
      }),
    ).toEqual({ facebook: 'https://facebook.com/melistore' });
  });
});
