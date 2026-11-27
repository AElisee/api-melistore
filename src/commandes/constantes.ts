/**
 * Cycle de vie d'une commande :
 * en_attente → en_preparation → prete (expédiée ou prête au retrait) → livree ;
 * en_attente → annulee par le client, tant que la préparation n'a pas commencé ;
 * en_attente / en_preparation → annulee par la boutique (motif obligatoire).
 * Toute annulation rend le stock.
 */
export const STATUTS = [
  'en_attente',
  'en_preparation',
  'prete',
  'livree',
  'annulee',
] as const;
export type Statut = (typeof STATUTS)[number];

/** La boutique peut annuler tant que le colis n'est pas parti (ou la commande pas mise de côté). */
export const ANNULABLES_BOUTIQUE: readonly Statut[] = [
  'en_attente',
  'en_preparation',
];

/** Le client, seulement avant que la préparation commence. */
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
