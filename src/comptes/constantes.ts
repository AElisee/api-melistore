/** Ordres de la liste des comptes utilisateurs ; `depense` sert à la liste des clients. */
export const TRIS_COMPTES = [
  'recentes',
  'nom',
  'connexion',
  'depense',
] as const;
export type TriComptes = (typeof TRIS_COMPTES)[number];
