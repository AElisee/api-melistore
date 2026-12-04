/** Fuseau de la boutique : il fixe le jour inscrit dans les références de commande. */
export const FUSEAU_BOUTIQUE = 'Africa/Abidjan';

/**
 * Cycle de vie d'une commande :
 * en_attente → prete (expédiée ou prête au retrait) → livree ;
 * en_attente → annulee, par le client ou par la boutique (motif obligatoire).
 * Toute annulation rend le stock.
 */
export const STATUTS = ['en_attente', 'prete', 'livree', 'annulee'] as const;
export type Statut = (typeof STATUTS)[number];

/** La boutique peut annuler tant que le colis n'est pas parti (ou la commande pas mise de côté). */
export const ANNULABLES_BOUTIQUE: readonly Statut[] = ['en_attente'];

/** Le client aussi, tant que la commande est en attente. */
export const ANNULABLES_CLIENT: readonly Statut[] = ['en_attente'];

export const MODES_REMISE = ['livraison', 'retrait'] as const;
export type ModeRemise = (typeof MODES_REMISE)[number];

export const MODES_PAIEMENT = ['mobile_money', 'especes'] as const;
export type ModePaiement = (typeof MODES_PAIEMENT)[number];

export const ANNULEE_PAR = ['client', 'boutique'] as const;
export type AnnuleePar = (typeof ANNULEE_PAR)[number];

/**
 * Commandes en attente par compte : une commande retient le stock tant qu'elle n'est pas traitée,
 * un compte ne peut donc pas bloquer tout un rayon avec des commandes jamais honorées.
 */
export const MAX_COMMANDES_EN_ATTENTE = 3;

/** Articles différents au plus par commande. */
export const MAX_LIGNES = 20;

export const PAIEMENTS = ['payees', 'a-encaisser'] as const;
export type FiltrePaiement = (typeof PAIEMENTS)[number];

export const TRIS_COMMANDES = [
  'recentes',
  'anciennes',
  'total-desc',
  'nom',
] as const;
export type TriCommandes = (typeof TRIS_COMMANDES)[number];
