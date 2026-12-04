import { MAX_AVIS_ACCUEIL } from './constantes.js';
import { moderer, nomAuteur, refusAvis, syntheseNotes } from './regles.js';

describe('règles des avis', () => {
  it('affiche le prénom et l’initiale du nom', () => {
    expect(nomAuteur(' Awa Marie ', 'koné')).toBe('Awa K.');
    expect(nomAuteur('Awa', '  ')).toBe('Awa');
  });

  it('n’accepte un avis que sur une commande livrée, une seule fois', () => {
    expect(refusAvis('livree', false)).toBeNull();
    expect(refusAvis('livree', true)).toContain('déjà donné');
    expect(refusAvis('prete', false)).toContain('une fois la commande remise');
    expect(refusAvis('annulee', false)).toContain('annulée');
  });

  it('publie puis met un avis sur l’accueil', () => {
    const publie = moderer(
      { statut: 'en_attente', surAccueil: false },
      { statut: 'publie', surAccueil: true },
      0,
    );
    expect(publie).toEqual({ statut: 'publie', surAccueil: true });
  });

  it('refuse l’accueil à un avis non publié', () => {
    expect(
      moderer(
        { statut: 'en_attente', surAccueil: false },
        { surAccueil: true },
        0,
      ),
    ).toContain('Publiez cet avis');
  });

  it('retire de l’accueil un avis masqué', () => {
    expect(
      moderer({ statut: 'publie', surAccueil: true }, { statut: 'masque' }, 3),
    ).toEqual({ statut: 'masque', surAccueil: false });
  });

  it(`limite l’accueil à ${MAX_AVIS_ACCUEIL} avis`, () => {
    expect(
      moderer(
        { statut: 'publie', surAccueil: false },
        { surAccueil: true },
        MAX_AVIS_ACCUEIL,
      ),
    ).toContain(`déjà ${MAX_AVIS_ACCUEIL} avis`);
    // Un avis déjà sur l'accueil y reste, même si la limite est atteinte.
    expect(
      moderer({ statut: 'publie', surAccueil: true }, {}, MAX_AVIS_ACCUEIL),
    ).toEqual({ statut: 'publie', surAccueil: true });
  });

  it('résume les notes : moyenne et nombre d’avis par note', () => {
    expect(
      syntheseNotes([
        { note: 5, nombre: 3 },
        { note: 4, nombre: 1 },
        { note: 2, nombre: 1 },
      ]),
    ).toEqual({
      nombre: 5,
      moyenne: 4.2,
      parNote: { '5': 3, '4': 1, '3': 0, '2': 1, '1': 0 },
    });
    expect(syntheseNotes([])).toEqual({
      nombre: 0,
      moyenne: null,
      parNote: { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 },
    });
  });
});
