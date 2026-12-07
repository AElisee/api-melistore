/**
 * Journal d'activité, sans base de données (testé dans `regles.spec.ts`) : connexions et actions qui
 * modifient les données (ajout, modification, suppression, changement de statut…). Les lectures et
 * les visites ne sont pas journalisées.
 */

export const CATEGORIES = [
  'connexion',
  'commande',
  'boutique',
  'avis',
  'parametres',
  'equipe',
] as const;
export type Categorie = (typeof CATEGORIES)[number];

/** Auteur d'une entrée : `anonyme` = personne non connectée (connexion refusée). */
export const ACTEURS = ['admin', 'client', 'anonyme'] as const;
export type TypeActeur = (typeof ACTEURS)[number];

export const RESULTATS = ['succes', 'echec'] as const;
export type Resultat = (typeof RESULTATS)[number];

/** Élément touché par l'action ; le front s'en sert pour ouvrir sa page. */
export const TYPES_CIBLE = [
  'compte',
  'membre',
  'role',
  'commande',
  'collection',
  'categorie',
  'produit',
  'avis',
  'parametres',
] as const;
export type TypeCible = (typeof TYPES_CIBLE)[number];

/**
 * Catalogue des actions. Les codes sont stockés en base : n'en retirer aucun ; seuls les libellés
 * (relus à chaque lecture) peuvent changer.
 */
export const ACTIONS = {
  'connexion.reussie': { categorie: 'connexion', libelle: 'Connexion' },
  'connexion.refusee': { categorie: 'connexion', libelle: 'Connexion refusée' },
  deconnexion: { categorie: 'connexion', libelle: 'Déconnexion' },
  'compte.cree': { categorie: 'connexion', libelle: 'Inscription' },
  'compte.modifie': {
    categorie: 'connexion',
    libelle: 'Coordonnées modifiées',
  },
  'mot-de-passe.modifie': {
    categorie: 'connexion',
    libelle: 'Mot de passe changé',
  },

  'commande.creee': { categorie: 'commande', libelle: 'Commande passée' },
  'commande.annulee': { categorie: 'commande', libelle: 'Commande annulée' },
  'commande.frais': {
    categorie: 'commande',
    libelle: 'Frais de livraison fixés',
  },
  'commande.prete': {
    categorie: 'commande',
    libelle: 'Commande expédiée ou prête au retrait',
  },
  'commande.remise': {
    categorie: 'commande',
    libelle: 'Commande livrée ou retirée',
  },
  'commande.encaissee': { categorie: 'commande', libelle: 'Paiement encaissé' },

  'collection.ajoutee': {
    categorie: 'boutique',
    libelle: 'Collection ajoutée',
  },
  'collection.modifiee': {
    categorie: 'boutique',
    libelle: 'Collection modifiée',
  },
  'collection.supprimee': {
    categorie: 'boutique',
    libelle: 'Collection supprimée',
  },
  'collections.ordonnees': {
    categorie: 'boutique',
    libelle: 'Collections réordonnées',
  },
  'categorie.ajoutee': { categorie: 'boutique', libelle: 'Catégorie ajoutée' },
  'categorie.modifiee': {
    categorie: 'boutique',
    libelle: 'Catégorie modifiée',
  },
  'categorie.supprimee': {
    categorie: 'boutique',
    libelle: 'Catégorie supprimée',
  },
  'categories.ordonnees': {
    categorie: 'boutique',
    libelle: 'Catégories réordonnées',
  },
  'produit.ajoute': { categorie: 'boutique', libelle: 'Produit ajouté' },
  'produit.modifie': { categorie: 'boutique', libelle: 'Produit modifié' },
  'produit.etat': {
    categorie: 'boutique',
    libelle: 'Mise en vitrine du produit changée',
  },
  'produit.supprime': { categorie: 'boutique', libelle: 'Produit supprimé' },
  'produit.photo.ajoutee': { categorie: 'boutique', libelle: 'Photo ajoutée' },
  'produit.photo.retiree': { categorie: 'boutique', libelle: 'Photo retirée' },
  'produit.photos.ordonnees': {
    categorie: 'boutique',
    libelle: 'Photos réordonnées',
  },

  'avis.donne': { categorie: 'avis', libelle: 'Avis envoyé' },
  'avis.modere': { categorie: 'avis', libelle: 'Avis modéré' },
  'avis.supprime': { categorie: 'avis', libelle: 'Avis supprimé' },

  'parametres.modifies': {
    categorie: 'parametres',
    libelle: 'Paramètres modifiés',
  },
  'parametres.image.enregistree': {
    categorie: 'parametres',
    libelle: 'Image importée',
  },
  'parametres.image.decrite': {
    categorie: 'parametres',
    libelle: "Description d'image modifiée",
  },
  'parametres.image.retiree': {
    categorie: 'parametres',
    libelle: 'Image retirée',
  },

  'membre.ajoute': { categorie: 'equipe', libelle: 'Membre ajouté' },
  'membre.modifie': { categorie: 'equipe', libelle: 'Membre modifié' },
  'membre.mot-de-passe': {
    categorie: 'equipe',
    libelle: 'Mot de passe réinitialisé',
  },
  'membre.supprime': { categorie: 'equipe', libelle: 'Membre supprimé' },
  'role.ajoute': { categorie: 'equipe', libelle: 'Rôle ajouté' },
  'role.modifie': { categorie: 'equipe', libelle: 'Rôle modifié' },
  'role.supprime': { categorie: 'equipe', libelle: 'Rôle supprimé' },
} as const satisfies Record<string, { categorie: Categorie; libelle: string }>;

export type Action = keyof typeof ACTIONS;

/** Libellé d'une action enregistrée ; un code inconnu (catalogue plus ancien) s'affiche tel quel. */
export const libelleAction = (code: string) =>
  (ACTIONS as Record<string, { libelle: string }>)[code]?.libelle ?? code;

/**
 * Entrées plus anciennes supprimées : un an d'historique suffit pour retrouver une action ou une
 * connexion suspecte, sans garder indéfiniment adresses IP et navigateurs.
 */
export const CONSERVATION_JOURS = 365;

/** Texte nettoyé et tronqué à la taille de sa colonne ; `null` s'il est vide ou n'est pas un texte. */
export const tronquer = (texte: unknown, max: number) => {
  if (typeof texte !== 'string') return null;
  const propre = texte.trim().replace(/\s+/g, ' ');
  if (!propre) return null;
  return propre.length > max ? `${propre.slice(0, max - 1)}…` : propre;
};

/** Erreurs d'une période demandée (`du` et `au` compris, l'un ou l'autre facultatif). */
export const erreursPeriode = (du?: string, au?: string) =>
  du && au && du > au
    ? [`La date de début (${du}) est après la date de fin (${au}).`]
    : [];

/** Sections des paramètres et leurs champs, pour dire ce qu'une modification a touché. */
const SECTIONS_PARAMETRES: [string, string[]][] = [
  ['Général', ['nomBoutique', 'menu']],
  [
    "Page d'accueil",
    [
      'heroSurtitre',
      'heroTitre',
      'heroTexte',
      'heroBoutonLibelle',
      'heroBoutonPage',
    ],
  ],
  [
    'Livraison et retrait',
    ['livraisonActive', 'retraitActif', 'adresseRetrait'],
  ],
  [
    'Localisation',
    [
      'adresseBoutique',
      'villeBoutique',
      'paysBoutique',
      'indicationsBoutique',
      'lienCarte',
    ],
  ],
  [
    'Contact et réseaux',
    [
      'telephoneContact',
      'telephoneFixeContact',
      'whatsappContact',
      'emailContact',
      'reseauxSociaux',
    ],
  ],
  ['Horaires', ['horaires']],
];

/** « Général, Horaires » : sections des paramètres présentes dans le corps d'une modification. */
export const sectionsParametres = (corps: unknown) => {
  if (!corps || typeof corps !== 'object') return undefined;
  const champs = Object.keys(corps);
  const sections = SECTIONS_PARAMETRES.filter(([, liste]) =>
    liste.some((c) => champs.includes(c)),
  ).map(([nom]) => nom);
  return sections.length ? sections.join(', ') : undefined;
};

/** « Masqué · Ajouté à Tendance » : changements demandés sur l'état d'un produit. */
export const detailEtatProduit = (corps: unknown) => {
  if (!corps || typeof corps !== 'object') return undefined;
  const { masque, misEnAvant, tendance } = corps as Record<string, unknown>;
  const parties = [
    masque === true && 'Masqué',
    masque === false && 'Affiché',
    misEnAvant === true && "Mis en avant sur l'accueil",
    misEnAvant === false && "Retiré de l'accueil",
    tendance === true && 'Ajouté à Tendance',
    tendance === false && 'Retiré de Tendance',
  ].filter(Boolean);
  return parties.length ? parties.join(' · ') : undefined;
};

/** « Publié · Sur l'accueil » : décision de modération demandée. */
export const detailModeration = (corps: unknown) => {
  if (!corps || typeof corps !== 'object') return undefined;
  const { statut, surAccueil } = corps as Record<string, unknown>;
  const statuts: Record<string, string> = {
    publie: 'Publié',
    masque: 'Masqué',
    en_attente: 'Remis à relire',
  };
  const parties = [
    typeof statut === 'string' && statuts[statut],
    surAccueil === true && "Mis sur l'accueil",
    surAccueil === false && "Retiré de l'accueil",
  ].filter(Boolean);
  return parties.length ? parties.join(' · ') : undefined;
};
