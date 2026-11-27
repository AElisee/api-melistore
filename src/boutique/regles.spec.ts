import {
  erreursDeclinaisons,
  erreursOrdre,
  erreursProduit,
  niveauProduit,
  normaliserRecherche,
  nouvelIdentifiantLisible,
  nouvelIdProduit,
  quantitePublique,
  slugifier,
} from './regles.js';

describe('règles du catalogue', () => {
  it('fait un slug sans accents ni apostrophes', () => {
    expect(slugifier("Boucles d'oreilles")).toBe('boucles-d-oreilles');
    expect(slugifier('  Été 2027 ! ')).toBe('ete-2027');
  });

  it('normalise la recherche', () => {
    expect(normaliserRecherche('Solitaire Émeraude')).toBe('solitaireemeraude');
  });

  it('suffixe un identifiant déjà pris et évite les segments réservés', () => {
    expect(nouvelIdentifiantLisible('Bagues', ['bagues'], 'categorie')).toBe(
      'bagues-2',
    );
    expect(
      nouvelIdentifiantLisible('Bagues', ['bagues', 'bagues-2'], 'categorie'),
    ).toBe('bagues-3');
    expect(nouvelIdentifiantLisible('Ordre', [], 'categorie')).toBe('ordre-2');
    expect(nouvelIdentifiantLisible('!!!', [], 'categorie')).toBe('categorie');
  });

  it('donne au produit un identifiant lisible et imprévisible', () => {
    expect(nouvelIdProduit('Jonc Serti')).toMatch(/^jonc-serti-[0-9a-f]{6}$/);
  });

  it('retient le niveau de stock le plus critique', () => {
    expect(niveauProduit(10, [], 3)).toBe('ok');
    expect(niveauProduit(2, [], 3)).toBe('faible');
    expect(niveauProduit(0, [{ stock: 5 }, { stock: 0 }], 3)).toBe('epuise');
    expect(niveauProduit(0, [{ stock: 5 }, { stock: 1 }], 3)).toBe('faible');
  });

  it('plafonne la quantité annoncée à la boutique', () => {
    expect(quantitePublique(250)).toBe(10);
    expect(quantitePublique(3)).toBe(3);
    expect(quantitePublique(-1)).toBe(0);
  });

  it('refuse un prix barré inférieur au prix et un stock incohérent', () => {
    expect(
      erreursProduit({
        nom: 'Jonc',
        prix: 1000,
        prixBarre: 900,
        stock: 1,
        declinaisons: [],
      }),
    ).toEqual([
      '« Jonc » : le prix barré (900 FCFA) doit être supérieur au prix de vente (1 000 FCFA).',
    ]);
    expect(
      erreursProduit({ nom: 'Jonc', prix: 1000, declinaisons: [] }),
    ).toEqual(['« Jonc » : indiquez la quantité en stock.']);
    expect(
      erreursProduit({ nom: 'Jonc', prix: 1000, stock: 4, declinaisons: [{}] }),
    ).toHaveLength(1);
  });

  it('signale les déclinaisons inconnues, envoyées deux fois ou homonymes', () => {
    expect(
      erreursDeclinaisons(
        [
          { id: 'a', nom: 'T52' },
          { id: 'a', nom: 'T54' },
          { id: 'z', nom: 'T56' },
          { nom: 't 52' },
        ],
        ['a'],
      ),
    ).toEqual([
      'La déclinaison « T54 » est envoyée deux fois.',
      "La déclinaison « T56 » n'appartient pas à ce produit ou a été supprimée : rechargez la fiche.",
      'Deux déclinaisons portent le même nom : « T52 » et « t 52 ».',
    ]);
  });

  it("vérifie qu'un ordre reprend chaque élément une fois", () => {
    const existants = [
      { id: 'a', nom: 'Bagues' },
      { id: 'b', nom: 'Colliers' },
    ];
    expect(erreursOrdre(['b', 'a'], existants, 'La catégorie')).toEqual([]);
    expect(erreursOrdre(['a', 'a', 'x'], existants, 'La catégorie')).toEqual([
      'La catégorie « Bagues » apparaît plusieurs fois.',
      "La catégorie « x » n'existe pas ou a été supprimée.",
      'La catégorie « Colliers » manque dans la liste.',
    ]);
  });
});
