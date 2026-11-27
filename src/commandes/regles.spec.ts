import {
  conflitStatut,
  erreursLignesEnDouble,
  erreursZones,
  nouvelleReference,
  type ProduitCommandable,
  resoudreLignes,
  resoudreRemise,
  sousTotal,
} from './regles.js';

const bague: ProduitCommandable = {
  id: 'bague-or-a1b2c3',
  nom: 'Bague Or',
  prix: 45_000,
  stock: 0,
  masque: false,
  declinaisons: [
    { id: 'd52', nom: 'Taille 52', stock: 2 },
    { id: 'd54', nom: 'Taille 54', stock: 0 },
  ],
};
const collier: ProduitCommandable = {
  id: 'collier-perle-d4e5f6',
  nom: 'Collier Perle',
  prix: 30_000,
  stock: 25,
  masque: false,
  declinaisons: [],
};
const masque: ProduitCommandable = {
  ...collier,
  id: 'masque-000000',
  nom: 'Broche',
  masque: true,
};
const catalogue = new Map([bague, collier, masque].map((p) => [p.id, p]));

describe('règles des commandes', () => {
  it('génère une référence sans caractères ambigus', () => {
    for (let i = 0; i < 50; i++) {
      expect(nouvelleReference()).toMatch(/^CMD-[A-HJ-NP-Z2-9]{6}$/);
    }
  });

  it('refuse le même article sur deux lignes', () => {
    expect(
      erreursLignesEnDouble([
        { produitId: 'a', quantite: 1 },
        { produitId: 'a', declinaisonId: 'x', quantite: 1 },
        { produitId: 'a', quantite: 2 },
      ]),
    ).toHaveLength(1);
  });

  it('fige le nom et le prix du catalogue', () => {
    const resultat = resoudreLignes(
      [
        { produitId: bague.id, declinaisonId: 'd52', quantite: 2 },
        { produitId: collier.id, quantite: 1 },
      ],
      catalogue,
    );
    expect(resultat).toEqual({
      lignes: [
        {
          produitId: bague.id,
          declinaisonId: 'd52',
          nom: 'Bague Or',
          declinaison: 'Taille 52',
          prixUnitaire: 45_000,
          quantite: 2,
        },
        {
          produitId: collier.id,
          declinaisonId: null,
          nom: 'Collier Perle',
          declinaison: null,
          prixUnitaire: 30_000,
          quantite: 1,
        },
      ],
    });
    if ('lignes' in resultat) expect(sousTotal(resultat.lignes)).toBe(120_000);
  });

  it('liste chaque article impossible à commander', () => {
    const resultat = resoudreLignes(
      [
        { produitId: 'inconnu', quantite: 1 },
        { produitId: masque.id, quantite: 1 },
        { produitId: bague.id, quantite: 1 },
        { produitId: bague.id, declinaisonId: 'zzz', quantite: 1 },
        { produitId: bague.id, declinaisonId: 'd54', quantite: 1 },
        { produitId: bague.id, declinaisonId: 'd52', quantite: 3 },
        { produitId: collier.id, declinaisonId: 'd52', quantite: 1 },
      ],
      catalogue,
    );
    expect('erreurs' in resultat && resultat.erreurs).toEqual([
      "Le produit « inconnu » n'existe plus : retirez-le du panier.",
      "« Broche » n'est plus en vente : retirez-le du panier.",
      'Choisissez un modèle de « Bague Or » (Taille 52, Taille 54).',
      "Le modèle choisi de « Bague Or » n'existe plus : retirez-le du panier et choisissez-en un autre.",
      '« Bague Or · Taille 54 » est épuisé : retirez-le du panier.',
      'Il ne reste que 2 « Bague Or · Taille 52 » : 3 demandés.',
      "« Collier Perle » n'a plus de modèles au choix : retirez-le du panier et ajoutez-le à nouveau.",
    ]);
  });

  it("ne révèle pas le stock exact au-delà de 10", () => {
    const resultat = resoudreLignes(
      [{ produitId: collier.id, quantite: 26 }],
      catalogue,
    );
    expect('erreurs' in resultat && resultat.erreurs[0]).toMatch(
      /^Il ne reste que 10 /,
    );
  });

  describe('remise', () => {
    const offre = {
      zones: [
        { destination: 'Cocody', frais: 2000 },
        { destination: 'Bouaké', frais: 5000 },
      ],
      retraitActif: true,
      adresseRetrait: 'Riviera 2, rue des Jardins',
    };

    it('tire les frais des paramètres', () => {
      expect(
        resoudreRemise(offre, {
          mode: 'livraison',
          destination: 'Bouaké',
          adresse: 'Quartier Commerce',
        }),
      ).toEqual({
        fraisLivraison: 5000,
        destination: 'Bouaké',
        adresse: 'Quartier Commerce',
      });
    });

    it("fige l'adresse du retrait sur la commande", () => {
      expect(resoudreRemise(offre, { mode: 'retrait' })).toEqual({
        fraisLivraison: 0,
        destination: null,
        adresse: 'Riviera 2, rue des Jardins',
      });
      expect(
        resoudreRemise({ ...offre, adresseRetrait: null }, { mode: 'retrait' }),
      ).toEqual({ fraisLivraison: 0, destination: null, adresse: null });
    });

    it('refuse une zone inconnue et une adresse trop courte', () => {
      expect(
        resoudreRemise(offre, {
          mode: 'livraison',
          destination: 'Paris',
          adresse: 'ici',
        }),
      ).toEqual({
        erreurs: [
          'La boutique ne livre pas à « Paris » : choisissez parmi Cocody, Bouaké.',
          "Indiquez l'adresse de livraison ou un repère précis (5 caractères au moins).",
        ],
      });
    });

    it('refuse un mode que la boutique ne propose pas', () => {
      expect(
        resoudreRemise({ ...offre, retraitActif: false }, { mode: 'retrait' }),
      ).toEqual({
        erreurs: [
          'La boutique ne propose pas le retrait : choisissez la livraison.',
        ],
      });
      expect(
        resoudreRemise(
          { zones: [], retraitActif: true, adresseRetrait: null },
          { mode: 'livraison', adresse: 'Rue des Jardins' },
        ),
      ).toEqual({
        erreurs: [
          'La boutique ne livre pas encore : choisissez le retrait en boutique.',
        ],
      });
    });
  });

  it('dit où en est une commande qui ne peut pas changer de statut', () => {
    expect(conflitStatut('CMD-AAAAAA', 'livree', 'annulée')).toBe(
      'La commande CMD-AAAAAA est déjà livrée ou retirée : elle ne peut pas être annulée.',
    );
  });

  it('refuse deux zones de livraison au même nom', () => {
    expect(
      erreursZones([
        { destination: 'Cocody', frais: 0 },
        { destination: 'cocody', frais: 1000 },
        { destination: 'Bouaké', frais: 0 },
      ]),
    ).toEqual([
      'Deux zones de livraison portent le même nom : « Cocody » et « cocody ».',
    ]);
  });
});
