import {
  messagePermissionManquante,
  normaliserPermissions,
  PERMISSIONS,
  permissionsEffectives,
} from './permissions.js';

describe('normaliserPermissions', () => {
  it('retire les doublons et les codes inconnus, et range dans l’ordre du menu', () => {
    expect(
      normaliserPermissions([
        'journal.consulter',
        'inconnue',
        'commandes.consulter',
        'journal.consulter',
      ]),
    ).toEqual(['commandes.consulter', 'journal.consulter']);
  });

  it('ajoute la consultation du module de chaque action accordée', () => {
    expect(
      normaliserPermissions(['commandes.annuler', 'parametres.modifier']),
    ).toEqual([
      'commandes.consulter',
      'commandes.annuler',
      'parametres.modifier',
    ]);
  });

  it('traduit les anciens codes en toutes les actions de leurs modules', () => {
    expect(normaliserPermissions(['statistiques', 'avis'])).toEqual([
      'tableau-de-bord.consulter',
      'avis.consulter',
      'avis.moderer',
      'avis.supprimer',
      'visites.consulter',
    ]);
    expect(normaliserPermissions(['boutique'])).toEqual([
      'categories.consulter',
      'categories.ajouter',
      'categories.modifier',
      'categories.supprimer',
      'produits.consulter',
      'produits.ajouter',
      'produits.modifier',
      'produits.supprimer',
    ]);
  });
});

describe('permissionsEffectives', () => {
  it('donne toutes les permissions au propriétaire', () => {
    expect(
      permissionsEffectives({ proprietaire: true, permissions: null }),
    ).toEqual([...PERMISSIONS]);
  });

  it('garde les permissions accordées aux autres membres', () => {
    expect(
      permissionsEffectives({
        proprietaire: false,
        permissions: ['journal', 'commandes.traiter'],
      }),
    ).toEqual([
      'commandes.consulter',
      'commandes.traiter',
      'journal.consulter',
    ]);
    expect(
      permissionsEffectives({ proprietaire: false, permissions: null }),
    ).toEqual([]);
  });
});

describe('messagePermissionManquante', () => {
  it('nomme le module et l’action', () => {
    expect(messagePermissionManquante(['commandes.annuler'])).toBe(
      "Votre compte n'a pas la permission « Commandes : annuler » : demandez-la à la personne qui gère l'équipe.",
    );
    expect(
      messagePermissionManquante([
        'categories.consulter',
        'produits.consulter',
      ]),
    ).toContain(
      '« Collections et catégories : consulter » ni « Produits : consulter »',
    );
  });
});
