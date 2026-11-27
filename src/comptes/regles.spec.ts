import { motifsRecherche } from './regles.js';

describe('règles des comptes utilisateurs', () => {
  it('ignore une recherche vide', () => {
    expect(motifsRecherche('   ')).toBeNull();
  });

  it('resserre les espaces et échappe les jokers de LIKE', () => {
    expect(motifsRecherche('  Awa   Koné ')).toEqual({
      texte: '%Awa Koné%',
      telephone: null,
    });
    expect(motifsRecherche('100%_a')?.texte).toBe('%100\\%\\_a%');
  });

  it('cherche le téléphone sans ses séparateurs', () => {
    expect(motifsRecherche('+225 07.00-00')).toEqual({
      texte: '%+225 07.00-00%',
      telephone: '%225070000%',
    });
    expect(motifsRecherche('7')?.telephone).toBeNull();
    expect(motifsRecherche('awa07')?.telephone).toBeNull();
  });
});
