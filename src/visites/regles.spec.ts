import {
  empreinte,
  estRobot,
  joursDesPeriodes,
  statistiquesVisites,
} from './regles.js';

const MAINTENANT = new Date('2026-12-03T10:00:00Z');

describe('règles des visites', () => {
  it('compte un navigateur', () => {
    expect(
      estRobot(
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36',
      ),
    ).toBe(false);
  });

  it('écarte les robots, les aperçus de liens et un navigateur absent', () => {
    expect(estRobot('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true);
    expect(estRobot('WhatsApp/2.23.20.0')).toBe(true);
    expect(estRobot('Mozilla/5.0 HeadlessChrome/130.0')).toBe(true);
    expect(estRobot('curl/8.4.0')).toBe(true);
    expect(estRobot(undefined)).toBe(true);
    expect(estRobot('  ')).toBe(true);
  });

  it('change d’empreinte avec le sel, l’IP ou le navigateur', () => {
    const base = empreinte('sel', '1.2.3.4', 'ua');
    expect(base).toMatch(/^[0-9a-f]{64}$/);
    expect(empreinte('sel', '1.2.3.4', 'ua')).toBe(base);
    expect(empreinte('autre', '1.2.3.4', 'ua')).not.toBe(base);
    expect(empreinte('sel', '1.2.3.5', 'ua')).not.toBe(base);
    expect(empreinte('sel', '1.2.3.4', 'ua2')).not.toBe(base);
  });

  it('découpe 12 mois en jours, mois en cours jusqu’à aujourd’hui', () => {
    const { courants, precedents } = joursDesPeriodes('12m', MAINTENANT);
    expect(courants[0]).toBe('2026-01-01');
    expect(courants.at(-1)).toBe('2026-12-03');
    expect(precedents[0]).toBe('2025-01-01');
    expect(precedents.at(-1)).toBe('2025-12-31');
    expect(precedents).toHaveLength(365);
  });

  it('calcule moyennes et meilleur jour depuis le premier jour compté', () => {
    const jours = [
      { jour: '2026-11-24', visiteurs: 9 }, // période précédente
      { jour: '2026-11-30', visiteurs: 6 },
      { jour: '2026-12-01', visiteurs: 12 },
      { jour: '2026-12-02', visiteurs: 12 },
      { jour: '2026-12-03', visiteurs: 3 }, // aujourd'hui
    ];
    const s = statistiquesVisites('7j', MAINTENANT, jours, '2026-11-24');
    expect(s.visiteurs).toEqual({ courant: 33, precedent: 9 });
    // 7 jours comptés sur la période, 3 sur la précédente (du 24 au 26).
    expect(s.moyenneParJour).toEqual({ courant: 4.7, precedent: 3 });
    expect(s.meilleurJour).toEqual({ jour: '2026-12-02', visiteurs: 12 });
    expect([s.aujourdhui, s.hier]).toEqual([3, 12]);
    expect(s.serie).toHaveLength(7);
  });

  it('ne fait pas de moyenne sur des jours jamais comptés', () => {
    const s = statistiquesVisites('7j', MAINTENANT, [], null);
    expect(s.moyenneParJour).toEqual({ courant: null, precedent: null });
    expect(s.meilleurJour).toBeNull();

    const recent = statistiquesVisites(
      '7j',
      MAINTENANT,
      [{ jour: '2026-12-02', visiteurs: 4 }],
      '2026-12-02',
    );
    expect(recent.moyenneParJour).toEqual({ courant: 2, precedent: null });
  });

  it('liste chaque jour compté de la période, même sur 12 mois', () => {
    expect(statistiquesVisites('12m', MAINTENANT, [], null).jours).toEqual([]);

    const s = statistiquesVisites(
      '12m',
      MAINTENANT,
      [{ jour: '2026-11-30', visiteurs: 5 }],
      '2026-11-29',
    );
    expect(s.serie.at(-1)).toEqual({ cle: '2026-12', visiteurs: 0 });
    expect(s.jours).toEqual([
      { jour: '2026-11-29', visiteurs: 0 },
      { jour: '2026-11-30', visiteurs: 5 },
      { jour: '2026-12-01', visiteurs: 0 },
      { jour: '2026-12-02', visiteurs: 0 },
      { jour: '2026-12-03', visiteurs: 0 },
    ]);
  });
});
