import { describe, expect, it } from 'vitest';
import { formaterTelephone, MOTIF_TELEPHONE } from './transformations.js';

describe('formaterTelephone', () => {
  it('groupe les 10 chiffres par deux', () => {
    expect(formaterTelephone('0700000000')).toBe('07 00 00 00 00');
    expect(formaterTelephone(' 07.11-22 33 44 ')).toBe('07 11 22 33 44');
  });

  it("retire l'indicatif de la Côte d'Ivoire", () => {
    expect(formaterTelephone('+225 07 11 22 33 44')).toBe('07 11 22 33 44');
    expect(formaterTelephone('00225 27 22 00 00 00')).toBe('27 22 00 00 00');
  });

  it("laisse tel quel un numéro qui n'a pas 10 chiffres, pour qu'il soit refusé", () => {
    expect(formaterTelephone(' 07 00 00 ')).toBe('07 00 00');
    expect(MOTIF_TELEPHONE.test(formaterTelephone('07 00 00'))).toBe(false);
    expect(MOTIF_TELEPHONE.test(formaterTelephone('+33 6 12 34 56 78'))).toBe(
      false,
    );
  });
});
