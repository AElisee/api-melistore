import {
  agregerVentes,
  agregerVisites,
  cleJour,
  cleMois,
  debutLecture,
  intervalles,
} from './regles.js';

const MAINTENANT = new Date('2026-12-03T10:00:00Z');

const ligne = (produitId: string, quantite: number, prixUnitaire = 1000) => ({
  produitId,
  nom: `Produit ${produitId}`,
  prixUnitaire,
  quantite,
});

describe('règles du tableau de bord', () => {
  it('donne le jour et le mois à l’heure de la boutique', () => {
    expect(cleJour(new Date('2026-12-03T23:30:00Z'))).toBe('2026-12-03');
    expect(cleMois(new Date('2026-01-31T12:00:00Z'))).toBe('2026-01');
  });

  it('découpe 7 jours et les 7 précédents, aujourd’hui en dernier', () => {
    const { courants, precedents } = intervalles('7j', MAINTENANT);
    expect(courants).toEqual([
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
    ]);
    expect(precedents[0]).toBe('2026-11-20');
    expect(precedents.at(-1)).toBe('2026-11-26');
  });

  it('découpe 12 mois en passant l’année', () => {
    const { courants, precedents } = intervalles('12m', MAINTENANT);
    expect(courants[0]).toBe('2026-01');
    expect(courants.at(-1)).toBe('2026-12');
    expect(precedents).toHaveLength(12);
    expect(precedents[0]).toBe('2025-01');
  });

  it('lit la base assez loin pour la période précédente', () => {
    const { precedents } = intervalles('30j', MAINTENANT);
    expect(cleJour(debutLecture('30j', MAINTENANT)) < precedents[0]).toBe(true);
    const mois = intervalles('12m', MAINTENANT).precedents[0];
    expect(cleMois(debutLecture('12m', MAINTENANT)) <= mois).toBe(true);
  });

  it('additionne les ventes par jour et compare à la période précédente', () => {
    const { serie, courant, precedent, meilleuresVentes } = agregerVentes(
      '7j',
      MAINTENANT,
      [
        // Trop ancienne pour les deux périodes : ignorée.
        {
          creeLe: new Date('2026-11-01T09:00:00Z'),
          total: 99_000,
          lignes: [ligne('z', 9)],
        },
        {
          creeLe: new Date('2026-11-22T09:00:00Z'),
          total: 5000,
          lignes: [ligne('a', 5)],
        },
        {
          creeLe: new Date('2026-12-01T09:00:00Z'),
          total: 3500,
          lignes: [ligne('a', 1), ligne('b', 2)],
        },
        {
          creeLe: new Date('2026-12-03T08:00:00Z'),
          total: 2000,
          lignes: [{ ...ligne('b', 1, 2000), nom: 'Nouveau nom' }],
        },
      ],
    );
    expect(serie).toHaveLength(7);
    expect(serie.find((p) => p.cle === '2026-12-01')).toEqual({
      cle: '2026-12-01',
      commandes: 1,
      montant: 3500,
    });
    expect(courant).toEqual({ commandes: 2, montant: 5500 });
    expect(precedent).toEqual({ commandes: 1, montant: 5000 });
    // b : 3 vendus (le nom le plus récent l'emporte), a : 1 sur la période.
    expect(meilleuresVentes).toEqual([
      { produitId: 'b', nom: 'Nouveau nom', quantite: 3, montant: 4000 },
      { produitId: 'a', nom: 'Produit a', quantite: 1, montant: 1000 },
    ]);
  });

  it('additionne les visiteurs par jour, ou par mois sur 12 mois', () => {
    const jours = [
      { jour: '2026-11-20', visiteurs: 4 },
      { jour: '2026-12-01', visiteurs: 10 },
      { jour: '2026-12-03', visiteurs: 7 },
      { jour: '2025-12-15', visiteurs: 3 },
    ];
    const semaine = agregerVisites('7j', MAINTENANT, jours);
    expect(semaine.parCle.get('2026-12-01')).toBe(10);
    expect(semaine.parCle.get('2026-11-30')).toBe(0);
    expect([semaine.courant, semaine.precedent]).toEqual([17, 4]);

    const annee = agregerVisites('12m', MAINTENANT, jours);
    expect(annee.parCle.get('2026-12')).toBe(17);
    expect(annee.parCle.get('2026-11')).toBe(4);
    expect([annee.courant, annee.precedent]).toEqual([21, 3]);
  });
});
