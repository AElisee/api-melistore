import {
  conflitStatut,
  erreursLignesEnDouble,
  jourReference,
  referenceCommande,
  type ProduitCommandable,
  refusFrais,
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
  it('numérote les références par jour, à l’heure de la boutique', () => {
    expect(jourReference(new Date('2026-11-27T12:00:00Z'))).toBe('271126');
    expect(jourReference(new Date('2026-01-05T23:59:59Z'))).toBe('050126');
    expect(referenceCommande('271126', 1)).toBe('CMD-271126-001');
    expect(referenceCommande('271126', 42)).toBe('CMD-271126-042');
    expect(referenceCommande('271126', 1234)).toBe('CMD-271126-1234');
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

  it('ne révèle pas le stock exact au-delà de 10', () => {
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
      livraisonActive: true,
      retraitActif: true,
      adresseRetrait: 'Riviera 2, rue des Jardins',
    };

    it("garde l'endroit indiqué par le client et laisse les frais à confirmer", () => {
      expect(
        resoudreRemise(offre, {
          mode: 'livraison',
          destination: 'Bouaké',
          adresse: 'Quartier Commerce',
          position: {
            latitude: 7.6900123456,
            longitude: -5.03,
            precision: 12.6,
          },
        }),
      ).toEqual({
        fraisLivraison: null,
        destination: 'Bouaké',
        adresse: 'Quartier Commerce',
        position: { latitude: 7.690012, longitude: -5.03, precision: 13 },
      });
      expect(
        resoudreRemise(offre, {
          mode: 'livraison',
          destination: 'Cocody',
          adresse: 'Angré, près de la pharmacie',
        }),
      ).toMatchObject({ fraisLivraison: null, position: null });
    });

    it("fige l'adresse du retrait sur la commande", () => {
      expect(resoudreRemise(offre, { mode: 'retrait' })).toEqual({
        fraisLivraison: 0,
        destination: null,
        adresse: 'Riviera 2, rue des Jardins',
        position: null,
      });
      expect(
        resoudreRemise({ ...offre, adresseRetrait: null }, { mode: 'retrait' }),
      ).toEqual({
        fraisLivraison: 0,
        destination: null,
        adresse: null,
        position: null,
      });
    });

    it('refuse une livraison sans commune ni adresse précise', () => {
      expect(
        resoudreRemise(offre, { mode: 'livraison', adresse: 'ici' }),
      ).toEqual({
        erreurs: [
          'Indiquez la commune ou le quartier de livraison.',
          "Indiquez l'adresse de livraison ou un repère précis (5 caractères au moins).",
        ],
      });
    });

    it('refuse une position pour un retrait', () => {
      expect(
        resoudreRemise(offre, {
          mode: 'retrait',
          position: { latitude: 5.3, longitude: -4, precision: null },
        }),
      ).toEqual({
        erreurs: ['Pas de position de livraison pour un retrait en boutique.'],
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
          { ...offre, livraisonActive: false },
          {
            mode: 'livraison',
            destination: 'Cocody',
            adresse: 'Rue des Jardins',
          },
        ),
      ).toEqual({
        erreurs: [
          'La boutique ne livre pas : choisissez le retrait en boutique.',
        ],
      });
    });
  });

  it('dit où en est une commande qui ne peut pas changer de statut', () => {
    expect(conflitStatut('CMD-AAAAAA', 'livree', 'annulée')).toBe(
      'La commande CMD-AAAAAA est déjà livrée ou retirée : elle ne peut pas être annulée.',
    );
  });

  it("ne fixe les frais que d'une livraison en attente et non payée", () => {
    const commande = {
      reference: 'CMD-031226-001',
      mode: 'livraison' as const,
      statut: 'en_attente' as const,
      payee: false,
    };
    expect(refusFrais(commande)).toBeNull();
    expect(refusFrais({ ...commande, mode: 'retrait' })).toBe(
      "La commande CMD-031226-001 est à retirer en boutique : elle n'a pas de frais de livraison.",
    );
    expect(refusFrais({ ...commande, statut: 'prete' })).toBe(
      'La commande CMD-031226-001 est déjà expédiée ou prête au retrait : ses frais de livraison ne peuvent plus changer.',
    );
    expect(refusFrais({ ...commande, payee: true })).toBe(
      'La commande CMD-031226-001 est déjà payée : ses frais de livraison ne peuvent plus changer.',
    );
  });
});
