import {
  actionDe,
  LIBELLES_ACTIONS,
  LIBELLES_MODULES,
  libellePermission,
  MODULES,
  moduleDe,
  normaliserPermissions,
  type Permission,
  PERMISSIONS,
} from '../auth/permissions.js';

/**
 * Règles de l'équipe, sans base de données (testées dans `regles.spec.ts`). Personne d'autre que le
 * propriétaire ne touche à son compte, et personne ne change ses propres permissions ni ne se suspend,
 * ne se supprime ou ne réinitialise son propre mot de passe : l'équipe garde toujours quelqu'un
 * pour la gérer. Un membre n'accorde ni ne retire que des permissions qu'il a lui-même.
 */

type Membre = { id: number; proprietaire: boolean };

/** Champs d'une modification qui touchent aux droits du membre. */
type Changements = {
  permissions?: unknown;
  roleId?: unknown;
  actif?: unknown;
};

/** Pourquoi `acteur` ne peut pas modifier `cible` ainsi, ou `null` s'il le peut. */
export const refusModification = (
  acteur: { id: number },
  cible: Membre,
  changements: Changements,
): string | null => {
  if (cible.proprietaire && cible.id !== acteur.id) {
    return "Le compte du propriétaire de la boutique ne se modifie pas depuis l'équipe.";
  }
  if (
    cible.id === acteur.id &&
    (changements.permissions !== undefined ||
      changements.roleId !== undefined ||
      changements.actif !== undefined)
  ) {
    return "Vous ne pouvez ni changer vos propres permissions ou votre rôle, ni suspendre votre compte : demandez-le à un autre membre qui gère l'équipe.";
  }
  return null;
};

/**
 * Pourquoi le rôle `nom` ne peut pas être supprimé (des membres le portent encore), ou `null` :
 * « … est encore celui de Awa Koné et Koffi Yao : … ».
 */
export const refusSuppressionRole = (
  nom: string,
  membres: readonly string[],
): string | null => {
  if (!membres.length) return null;
  const noms =
    membres.length === 1
      ? membres[0]
      : `${membres.slice(0, -1).join(', ')} et ${membres.at(-1)}`;
  return `Le rôle « ${nom} » est encore celui de ${noms} : donnez-${membres.length === 1 ? 'lui' : 'leur'} un autre rôle avant de le supprimer.`;
};

/** Pourquoi `acteur` ne peut pas supprimer `cible`, ou `null` s'il le peut. */
export const refusSuppression = (
  acteur: { id: number },
  cible: Membre,
): string | null => {
  if (cible.proprietaire) {
    return 'Le compte du propriétaire de la boutique ne peut pas être supprimé.';
  }
  if (cible.id === acteur.id) {
    return "Vous ne pouvez pas supprimer votre propre compte : demandez-le à un autre membre qui gère l'équipe.";
  }
  return null;
};

/** Pourquoi `acteur` ne peut pas réinitialiser le mot de passe de `cible`, ou `null` s'il le peut. */
export const refusReinitialisation = (
  acteur: { id: number },
  cible: Membre,
): string | null => {
  if (cible.proprietaire) {
    return "Le mot de passe du propriétaire de la boutique ne se réinitialise pas depuis l'équipe.";
  }
  if (cible.id === acteur.id) {
    return 'Changez votre propre mot de passe depuis le menu de votre compte : il demande le mot de passe actuel.';
  }
  return null;
};

/**
 * Pourquoi `acteur` ne peut pas faire passer les permissions d'un membre de `avant` à `apres`, ou
 * `null` s'il le peut : chaque permission ajoutée ou retirée doit être l'une des siennes.
 */
export const refusPermissions = (
  acteur: readonly Permission[],
  avant: readonly Permission[],
  apres: readonly Permission[],
): string | null => {
  const touchees = PERMISSIONS.filter(
    (p) => avant.includes(p) !== apres.includes(p) && !acteur.includes(p),
  );
  if (!touchees.length) return null;
  return `Vous ne pouvez accorder ou retirer que des permissions que vous avez vous-même ; ce n'est pas le cas de ${touchees
    .map((p) => `« ${libellePermission(p)} »`)
    .join(', ')}.`;
};

/** « Commandes (consulter, traiter), Avis (consulter) », ou « aucune » : pour le journal. */
export const listePermissions = (permissions: unknown) => {
  if (!Array.isArray(permissions)) return undefined;
  const accordees = normaliserPermissions(
    permissions.filter((p): p is string => typeof p === 'string'),
  );
  const parModule = MODULES.flatMap((m) => {
    const actions = accordees
      .filter((p) => moduleDe(p) === m)
      .map((p) => LIBELLES_ACTIONS[actionDe(p)]);
    return actions.length
      ? [`${LIBELLES_MODULES[m]} (${actions.join(', ')})`]
      : [];
  });
  return parModule.length ? parModule.join(', ') : 'aucune';
};

/** « Suspendu · Permissions : Commandes, Avis » : ce qu'une modification a changé, pour le journal. */
export const detailModificationMembre = (corps: unknown) => {
  if (!corps || typeof corps !== 'object') return undefined;
  const { nom, roleId, email, permissions, actif } = corps as Record<
    string,
    unknown
  >;
  const parties = [
    actif === false && 'Suspendu',
    actif === true && 'Réactivé',
    nom !== undefined && 'Nom',
    roleId !== undefined && 'Rôle',
    email !== undefined && 'E-mail',
    permissions !== undefined &&
      `Permissions : ${listePermissions(permissions)}`,
  ].filter(Boolean);
  return parties.length ? parties.join(' · ') : undefined;
};
