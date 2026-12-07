import {
  detailModificationMembre,
  listePermissions,
  refusModification,
  refusPermissions,
  refusReinitialisation,
  refusSuppression,
  refusSuppressionRole,
} from './regles.js';

const moi = { id: 2 };
const proprietaire = { id: 1, proprietaire: true };
const collegue = { id: 3, proprietaire: false };
const moiMembre = { id: 2, proprietaire: false };

describe('refusModification', () => {
  it('laisse le propriétaire changer son nom, et personne d’autre toucher à son compte', () => {
    expect(refusModification(proprietaire, proprietaire, {})).toBeNull();
    expect(
      refusModification(proprietaire, proprietaire, { permissions: [] }),
    ).toMatch(/vos propres permissions/);

    expect(
      refusModification(moi, proprietaire, { nom: 'X' } as object),
    ).toMatch(/propriétaire/);
  });

  it('interdit de changer ses propres permissions, son rôle ou de se suspendre', () => {
    expect(refusModification(moi, moiMembre, { permissions: [] })).toMatch(
      /vos propres permissions/,
    );
    expect(refusModification(moi, moiMembre, { roleId: 4 })).toMatch(
      /votre rôle/,
    );
    expect(refusModification(moi, moiMembre, { actif: false })).toMatch(
      /suspendre/,
    );
  });

  it('laisse changer son nom ou son e-mail, et tout chez un autre membre', () => {
    expect(refusModification(moi, moiMembre, {})).toBeNull();
    expect(
      refusModification(moi, collegue, { permissions: [], actif: false }),
    ).toBeNull();
  });
});

describe('refusSuppression et refusReinitialisation', () => {
  it('protègent le propriétaire et soi-même', () => {
    expect(refusSuppression(moi, proprietaire)).toMatch(/propriétaire/);
    expect(refusSuppression(moi, moiMembre)).toMatch(/propre compte/);
    expect(refusSuppression(moi, collegue)).toBeNull();
    expect(refusReinitialisation(moi, proprietaire)).toMatch(/propriétaire/);
    expect(refusReinitialisation(moi, moiMembre)).toMatch(
      /menu de votre compte/,
    );
    expect(refusReinitialisation(moi, collegue)).toBeNull();
  });
});

describe('refusSuppressionRole', () => {
  it('laisse supprimer un rôle que personne ne porte, et nomme ses membres sinon', () => {
    expect(refusSuppressionRole('Modérateur', [])).toBeNull();
    expect(refusSuppressionRole('Modérateur', ['Awa Koné'])).toBe(
      'Le rôle « Modérateur » est encore celui de Awa Koné : donnez-lui un autre rôle avant de le supprimer.',
    );
    expect(
      refusSuppressionRole('Vendeur', ['Awa Koné', 'Koffi Yao', 'Inès']),
    ).toBe(
      'Le rôle « Vendeur » est encore celui de Awa Koné, Koffi Yao et Inès : donnez-leur un autre rôle avant de le supprimer.',
    );
  });
});

describe('refusPermissions', () => {
  it('laisse accorder et retirer les permissions que l’auteur a', () => {
    expect(
      refusPermissions(
        ['commandes.consulter', 'commandes.traiter', 'avis.consulter'],
        ['commandes.consulter', 'avis.consulter', 'journal.consulter'],
        ['commandes.consulter', 'commandes.traiter', 'journal.consulter'],
      ),
    ).toBeNull();
  });

  it('refuse d’accorder ou de retirer une permission que l’auteur n’a pas, en la nommant', () => {
    expect(
      refusPermissions(
        ['commandes.consulter'],
        ['journal.consulter'],
        ['commandes.consulter', 'commandes.annuler'],
      ),
    ).toBe(
      "Vous ne pouvez accorder ou retirer que des permissions que vous avez vous-même ; ce n'est pas le cas de « Commandes : annuler », « Journal d'activité : consulter ».",
    );
  });
});

describe('listePermissions et detailModificationMembre', () => {
  it('nomment les permissions par module et les changements', () => {
    expect(
      listePermissions([
        'avis.moderer',
        'commandes.consulter',
        'avis.supprimer',
      ]),
    ).toBe('Commandes (consulter), Avis (consulter, modérer, supprimer)');
    expect(listePermissions([])).toBe('aucune');
    expect(detailModificationMembre({ actif: false })).toBe('Suspendu');
    expect(
      detailModificationMembre({
        nom: 'Awa',
        roleId: 2,
        permissions: ['equipe.consulter'],
      }),
    ).toBe('Nom · Rôle · Permissions : Équipe (consulter)');
    expect(detailModificationMembre({})).toBeUndefined();
  });
});
