/** Ordres de la liste des comptes utilisateurs. */
export const TRIS_COMPTES = ['recentes', 'nom', 'connexion'] as const;
export type TriComptes = (typeof TRIS_COMPTES)[number];
