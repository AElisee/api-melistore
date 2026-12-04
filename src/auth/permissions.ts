/**
 * Permissions des membres de l'équipe, par module et par action (« commandes.annuler »). Le
 * propriétaire (le compte `ADMIN_EMAIL` créé au démarrage) les a toutes, toujours ; les autres membres
 * n'ont que celles qu'on leur accorde. Les codes sont stockés en base : n'en retirer aucun (un code
 * retiré se traduit dans `ANCIENS_CODES`).
 *
 * Dans un module, toute action suppose de pouvoir consulter : accorder « Commandes : annuler »
 * accorde aussi « Commandes : consulter » (`normaliserPermissions`).
 */
export const PERMISSIONS = [
  'tableau-de-bord.consulter',
  'commandes.consulter',
  'commandes.traiter',
  'commandes.annuler',
  'categories.consulter',
  'categories.ajouter',
  'categories.modifier',
  'categories.supprimer',
  'produits.consulter',
  'produits.ajouter',
  'produits.modifier',
  'produits.supprimer',
  'avis.consulter',
  'avis.moderer',
  'avis.supprimer',
  'clients.consulter',
  'visites.consulter',
  'parametres.modifier',
  'equipe.consulter',
  'equipe.ajouter',
  'equipe.modifier',
  'equipe.supprimer',
  'journal.consulter',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

type ModuleDe<P> = P extends `${infer M}.${string}` ? M : never;
type ActionDe<P> = P extends `${string}.${infer A}` ? A : never;
export type ModulePermission = ModuleDe<Permission>;
export type ActionPermission = ActionDe<Permission>;

/** Nom de chaque module, dans l'ordre du menu de l'admin. */
export const LIBELLES_MODULES: Record<ModulePermission, string> = {
  'tableau-de-bord': 'Tableau de bord',
  commandes: 'Commandes',
  categories: 'Collections et catégories',
  produits: 'Produits',
  avis: 'Avis',
  clients: 'Clients et utilisateurs',
  visites: 'Visites',
  parametres: 'Paramètres',
  equipe: 'Équipe',
  journal: "Journal d'activité",
};

export const LIBELLES_ACTIONS: Record<ActionPermission, string> = {
  consulter: 'consulter',
  traiter: 'traiter',
  annuler: 'annuler',
  ajouter: 'ajouter',
  modifier: 'modifier',
  supprimer: 'supprimer',
  moderer: 'modérer',
};

export const MODULES = Object.keys(LIBELLES_MODULES) as ModulePermission[];

export const moduleDe = (p: Permission) =>
  p.slice(0, p.indexOf('.')) as ModulePermission;

export const actionDe = (p: Permission) =>
  p.slice(p.indexOf('.') + 1) as ActionPermission;

/** « Commandes : annuler » : dans les messages d'erreur. */
export const libellePermission = (p: Permission) =>
  `${LIBELLES_MODULES[moduleDe(p)]} : ${LIBELLES_ACTIONS[actionDe(p)]}`;

const duModule = (...modules: ModulePermission[]) =>
  PERMISSIONS.filter((p) => modules.includes(moduleDe(p)));

/**
 * Codes d'avant les actions (une permission par partie de l'admin), encore stockés pour les membres
 * qu'on n'a pas modifiés depuis : chacun vaut toutes les actions des modules qu'il ouvrait.
 */
const ANCIENS_CODES: Record<string, readonly Permission[]> = {
  commandes: duModule('commandes'),
  boutique: duModule('categories', 'produits'),
  avis: duModule('avis'),
  clients: duModule('clients'),
  statistiques: duModule('tableau-de-bord', 'visites'),
  parametres: duModule('parametres'),
  equipe: duModule('equipe'),
  journal: duModule('journal'),
};

const estPermission = (code: string): code is Permission =>
  (PERMISSIONS as readonly string[]).includes(code);

/**
 * Permissions sans doublon, dans l'ordre de `PERMISSIONS`, avec la consultation de chaque module où
 * une autre action est accordée. Les anciens codes sont traduits, les inconnus écartés.
 */
export const normaliserPermissions = (codes: readonly string[]) => {
  const accordees = new Set<Permission>();
  for (const code of codes) {
    if (estPermission(code)) accordees.add(code);
    else ANCIENS_CODES[code]?.forEach((p) => accordees.add(p));
  }
  // Les consultations ajoutées sont parcourues aussi : elles ne s'ajoutent qu'à elles-mêmes.
  for (const p of accordees) {
    const consulter = `${moduleDe(p)}.consulter`;
    if (estPermission(consulter)) accordees.add(consulter);
  }
  return PERMISSIONS.filter((p) => accordees.has(p));
};

export const CLE_PERMISSION = 'melistore:permission';

/** Permissions réelles d'un compte admin : toutes pour le propriétaire, sinon celles accordées. */
export const permissionsEffectives = (admin: {
  proprietaire: boolean;
  permissions: readonly string[] | null;
}): Permission[] =>
  admin.proprietaire
    ? [...PERMISSIONS]
    : normaliserPermissions(admin.permissions ?? []);

/**
 * Message du refus (403) d'une route dont le compte n'a aucune des permissions demandées
 * (une seule le plus souvent).
 */
export const messagePermissionManquante = (
  permissions: readonly Permission[],
) =>
  `Votre compte n'a pas la permission ${permissions
    .map((p) => `« ${libellePermission(p)} »`)
    .join(' ni ')} : demandez-la à la personne qui gère l'équipe.`;
