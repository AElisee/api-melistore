import { randomBytes } from 'node:crypto';
import { type NiveauStock, QUANTITE_MAX_PAR_LIGNE } from './constantes.js';

/**
 * Règles du catalogue, sans base de données (testées dans `regles.spec.ts`).
 * Le front vérifie les mêmes règles dans ses formulaires ; l'API les revérifie.
 */

/** « Boucles d'oreilles » → « boucles-d-oreilles ». */
export const slugifier = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Nom ramené à une forme comparable pour la recherche : sans accents, minuscules, sans espaces. */
export const normaliserRecherche = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, '');

/** Échappe les jokers de LIKE pour chercher le texte tel quel. */
export const echapperLike = (texte: string) => texte.replace(/[\\%_]/g, '\\$&');

/** Segments de route qui suivent `/collections` ou `/categories` : jamais pris comme identifiant. */
const IDENTIFIANTS_RESERVES = new Set(['ordre']);

/**
 * Identifiant d'une nouvelle collection ou catégorie : slug du nom, suffixé -2, -3… s'il est pris.
 * Il sert dans l'URL de la boutique (`?categorie=bagues`) et ne change plus ensuite.
 */
export const nouvelIdentifiantLisible = (
  nom: string,
  pris: Iterable<string>,
  parDefaut: string,
) => {
  const ids = new Set([...pris, ...IDENTIFIANTS_RESERVES]);
  const base = slugifier(nom).slice(0, 70) || parDefaut;
  if (!ids.has(base)) return base;
  let n = 2;
  while (ids.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
};

/** Produit : slug du nom + 6 caractères aléatoires (l'identifiant n'apprend rien sur le catalogue). */
export const nouvelIdProduit = (nom: string) =>
  `${slugifier(nom).slice(0, 90) || 'produit'}-${randomBytes(3).toString('hex')}`;

export const nouvelIdDeclinaison = () => randomBytes(4).toString('hex');

export const niveauStock = (stock: number, seuil: number): NiveauStock =>
  stock <= 0 ? 'epuise' : stock <= seuil ? 'faible' : 'ok';

/** Niveau le plus critique du produit : une seule déclinaison épuisée suffit à alerter. */
export const niveauProduit = (
  stock: number,
  declinaisons: { stock: number }[],
  seuil: number,
): NiveauStock => {
  const niveaux = declinaisons.length
    ? declinaisons.map((d) => niveauStock(d.stock, seuil))
    : [niveauStock(stock, seuil)];
  if (niveaux.includes('epuise')) return 'epuise';
  return niveaux.includes('faible') ? 'faible' : 'ok';
};

/** Quantité commandable annoncée à la boutique (le stock exact reste privé). */
export const quantitePublique = (stock: number) =>
  Math.max(0, Math.min(stock, QUANTITE_MAX_PAR_LIGNE));

export const formatPrix = (prix: number) =>
  `${new Intl.NumberFormat('fr-FR').format(prix).replace(/\s/g, ' ')} FCFA`;

/** Cohérence prix / stock d'un produit (les bornes de chaque champ sont vérifiées par le DTO). */
export const erreursProduit = ({
  nom,
  prix,
  prixBarre,
  stock,
  declinaisons,
}: {
  nom: string;
  prix: number;
  prixBarre?: number | null;
  stock?: number;
  declinaisons: unknown[];
}) => {
  const erreurs: string[] = [];
  if (prixBarre != null && prixBarre <= prix) {
    erreurs.push(
      `« ${nom} » : le prix barré (${formatPrix(prixBarre)}) doit être supérieur au prix de vente (${formatPrix(prix)}).`,
    );
  }
  if (!declinaisons.length && stock === undefined) {
    erreurs.push(`« ${nom} » : indiquez la quantité en stock.`);
  }
  if (declinaisons.length && stock) {
    erreurs.push(
      `« ${nom} » a des déclinaisons : il n'a pas de stock propre, indiquez le stock de chaque déclinaison.`,
    );
  }
  return erreurs;
};

/**
 * Écarts entre les déclinaisons envoyées et celles du produit (un message par écart, avec le nom).
 * Une déclinaison existante garde son identifiant (les commandes y renverront) ; sans identifiant,
 * elle est créée.
 */
export const erreursDeclinaisons = (
  envoyees: { id?: string; nom: string }[],
  idsExistants: Iterable<string>,
) => {
  const existants = new Set(idsExistants);
  const erreurs: string[] = [];
  const noms = new Map<string, string>();
  const ids = new Set<string>();
  for (const { id, nom } of envoyees) {
    if (id !== undefined && !existants.has(id)) {
      erreurs.push(
        `La déclinaison « ${nom} » n'appartient pas à ce produit ou a été supprimée : rechargez la fiche.`,
      );
    } else if (id !== undefined && ids.has(id)) {
      erreurs.push(`La déclinaison « ${nom} » est envoyée deux fois.`);
    }
    if (id !== undefined) ids.add(id);
    const cle = normaliserRecherche(nom);
    const jumelle = noms.get(cle);
    if (jumelle !== undefined) {
      erreurs.push(
        `Deux déclinaisons portent le même nom : « ${jumelle} » et « ${nom} ».`,
      );
    } else noms.set(cle, nom);
  }
  return erreurs;
};

/**
 * Nouvel ordre envoyé par l'admin : il doit contenir chaque élément existant une seule fois.
 * `quoi` nomme les éléments dans les messages (« la catégorie », « la photo »…).
 */
export const erreursOrdre = (
  ids: string[],
  existants: { id: string; nom: string }[],
  quoi: string,
) => {
  const noms = new Map(existants.map(({ id, nom }) => [id, nom]));
  const libelle = (id: string) => `« ${noms.get(id) ?? id} »`;
  const vus = new Set<string>();
  const erreurs: string[] = [];
  for (const id of ids) {
    if (!noms.has(id)) {
      erreurs.push(`${quoi} ${libelle(id)} n'existe pas ou a été supprimée.`);
    } else if (vus.has(id)) {
      erreurs.push(`${quoi} ${libelle(id)} apparaît plusieurs fois.`);
    }
    vus.add(id);
  }
  for (const { id } of existants) {
    if (!vus.has(id))
      erreurs.push(`${quoi} ${libelle(id)} manque dans la liste.`);
  }
  return erreurs;
};
