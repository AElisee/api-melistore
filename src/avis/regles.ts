import { MAX_AVIS_ACCUEIL, type StatutAvis } from './constantes.js';

/** « Awa », « Koné » donne « Awa K. » ; sans nom, le prénom seul. */
export const nomAuteur = (prenom: string, nom: string) => {
  const initiale = nom.trim().charAt(0).toUpperCase();
  const premier = prenom.trim().split(/\s+/)[0] ?? '';
  return initiale ? `${premier} ${initiale}.` : premier;
};

/** Raison pour laquelle le client ne peut pas (encore) donner son avis, `null` s'il le peut. */
export const refusAvis = (statutCommande: string, dejaDonne: boolean) => {
  if (dejaDonne) return 'Vous avez déjà donné votre avis sur cette commande.';
  if (statutCommande === 'annulee') {
    return "Cette commande a été annulée : vous ne pouvez pas donner d'avis dessus.";
  }
  if (statutCommande !== 'livree') {
    return 'Vous pourrez donner votre avis une fois la commande remise.';
  }
  return null;
};

type EtatModeration = { statut: StatutAvis; surAccueil: boolean };

/**
 * Applique une décision de l'admin. Un avis qui n'est plus publié quitte l'accueil ; un avis non
 * publié ne peut pas y entrer, et l'accueil en montre {@link MAX_AVIS_ACCUEIL} au plus.
 * Renvoie le nouvel état, ou le message du refus (409).
 */
export const moderer = (
  avant: EtatModeration,
  changements: Partial<EtatModeration>,
  autresSurAccueil: number,
): EtatModeration | string => {
  const statut = changements.statut ?? avant.statut;
  const demande = changements.surAccueil ?? avant.surAccueil;
  if (changements.surAccueil === true && statut !== 'publie') {
    return "Publiez cet avis avant de l'afficher sur l'accueil.";
  }
  const surAccueil = statut === 'publie' && demande;
  if (surAccueil && !avant.surAccueil && autresSurAccueil >= MAX_AVIS_ACCUEIL) {
    return `L'accueil affiche déjà ${MAX_AVIS_ACCUEIL} avis : retirez-en un avant d'en ajouter un autre.`;
  }
  return { statut, surAccueil };
};

/** Notes possibles, de la meilleure à la moins bonne. */
export const NOTES = [5, 4, 3, 2, 1] as const;

/**
 * Synthèse des notes à partir du nombre d'avis par note : moyenne à un chiffre après la virgule
 * (`null` sans avis) et nombre d'avis pour chaque note, de 1 à 5 (0 pour une note absente).
 */
export const syntheseNotes = (
  lignes: { note: number; nombre: number }[],
): {
  nombre: number;
  moyenne: number | null;
  parNote: Record<string, number>;
} => {
  const parNote = Object.fromEntries(
    NOTES.map((n) => [
      String(n),
      lignes.filter((l) => l.note === n).reduce((s, l) => s + l.nombre, 0),
    ]),
  );
  const nombre = NOTES.reduce((s, n) => s + parNote[String(n)], 0);
  const somme = NOTES.reduce((s, n) => s + n * parNote[String(n)], 0);
  return {
    nombre,
    moyenne: nombre > 0 ? Math.round((somme / nombre) * 10) / 10 : null,
    parNote,
  };
};
