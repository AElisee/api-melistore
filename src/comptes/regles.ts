/**
 * Règles de la liste des comptes utilisateurs, sans base de données (testées dans `regles.spec.ts`).
 */

/** Échappe les jokers de LIKE pour chercher le texte tel quel. */
export const echapperLike = (texte: string) => texte.replace(/[\\%_]/g, '\\$&');

export type MotifsRecherche = {
  /** Motif LIKE pour le nom, le prénom et l'e-mail (la collation ignore accents et majuscules). */
  texte: string;
  /** Motif LIKE pour le téléphone sans séparateurs, ou `null` si la recherche n'est pas un numéro. */
  telephone: string | null;
};

/**
 * Motifs de recherche : « awa  koné » cherche « awa koné » dans « prénom nom » ou « nom prénom » ;
 * « 07 00 » cherche aussi « 0700 » dans le téléphone. `null` pour une recherche vide.
 */
export const motifsRecherche = (recherche: string): MotifsRecherche | null => {
  const texte = recherche.trim().replace(/\s+/g, ' ');
  if (!texte) return null;
  const chiffres = texte.replace(/[\s.+-]/g, '');
  return {
    texte: `%${echapperLike(texte)}%`,
    telephone: /^\d{2,}$/.test(chiffres) ? `%${chiffres}%` : null,
  };
};
