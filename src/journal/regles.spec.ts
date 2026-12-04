import {
  ACTIONS,
  CATEGORIES,
  detailEtatProduit,
  detailModeration,
  erreursPeriode,
  libelleAction,
  sectionsParametres,
  tronquer,
} from './regles.js';

describe('ACTIONS', () => {
  it('range chaque action dans une catégorie connue', () => {
    for (const { categorie } of Object.values(ACTIONS)) {
      expect(CATEGORIES).toContain(categorie);
    }
  });

  it('tient chaque code dans sa colonne (50 caractères)', () => {
    for (const code of Object.keys(ACTIONS)) {
      expect(code.length).toBeLessThanOrEqual(50);
    }
  });
});

describe('libelleAction', () => {
  it('donne le libellé du catalogue, ou le code s’il est inconnu', () => {
    expect(libelleAction('commande.annulee')).toBe('Commande annulée');
    expect(libelleAction('ancienne.action')).toBe('ancienne.action');
  });
});

describe('tronquer', () => {
  it('nettoie les espaces et coupe à la taille de la colonne', () => {
    expect(tronquer('  Rupture\n chez   le fournisseur ', 100)).toBe(
      'Rupture chez le fournisseur',
    );
    expect(tronquer('abcdef', 4)).toBe('abc…');
    expect(tronquer('abcd', 4)).toBe('abcd');
  });

  it('rend null pour un texte vide ou qui n’en est pas un', () => {
    expect(tronquer('   ', 10)).toBeNull();
    expect(tronquer(undefined, 10)).toBeNull();
    expect(tronquer(42, 10)).toBeNull();
  });
});

describe('erreursPeriode', () => {
  it('accepte une borne seule et une période dans l’ordre', () => {
    expect(erreursPeriode()).toEqual([]);
    expect(erreursPeriode('2026-11-01')).toEqual([]);
    expect(erreursPeriode(undefined, '2026-12-03')).toEqual([]);
    expect(erreursPeriode('2026-12-03', '2026-12-03')).toEqual([]);
  });

  it('refuse une période inversée', () => {
    expect(erreursPeriode('2026-12-04', '2026-12-03')).toEqual([
      'La date de début (2026-12-04) est après la date de fin (2026-12-03).',
    ]);
  });
});

describe('sectionsParametres', () => {
  it('nomme les sections touchées, dans l’ordre du menu Paramètres', () => {
    expect(
      sectionsParametres({ version: 3, horaires: [], nomBoutique: 'Meli' }),
    ).toBe('Général, Horaires');
    expect(sectionsParametres({ reseauxSociaux: {} })).toBe(
      'Contact et réseaux',
    );
  });

  it('ne dit rien sans champ connu', () => {
    expect(sectionsParametres({ version: 3 })).toBeUndefined();
    expect(sectionsParametres(null)).toBeUndefined();
  });
});

describe('detailEtatProduit', () => {
  it('décrit chaque changement demandé', () => {
    expect(detailEtatProduit({ masque: true })).toBe('Masqué');
    expect(detailEtatProduit({ misEnAvant: false, tendance: true })).toBe(
      "Retiré de l'accueil · Ajouté à Tendance",
    );
    expect(detailEtatProduit({})).toBeUndefined();
  });
});

describe('detailModeration', () => {
  it('décrit la décision', () => {
    expect(detailModeration({ statut: 'publie' })).toBe('Publié');
    expect(detailModeration({ surAccueil: true })).toBe("Mis sur l'accueil");
    expect(detailModeration({ statut: 'en_attente' })).toBe('Remis à relire');
  });
});
