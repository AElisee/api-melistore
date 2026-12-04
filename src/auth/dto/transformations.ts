import { Transform } from 'class-transformer';

/** Retire les espaces autour d'une chaîne (les autres valeurs passent telles quelles). */
export const Nettoyer = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** Adresse e-mail sans espaces autour et en minuscules : une même adresse = un seul compte. */
export const NormaliserEmail = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );

/** Format des numéros de la boutique : 10 chiffres groupés par deux, « 07 00 00 00 00 ». */
export const MOTIF_TELEPHONE = /^\d{2}( \d{2}){4}$/;

/** « Le téléphone doit compter 10 chiffres, au format 07 00 00 00 00. » */
export const messageTelephone = (nom: string) =>
  `${nom} doit compter 10 chiffres, au format 07 00 00 00 00.`;

/**
 * Numéro au format « 07 00 00 00 00 » : espaces, points et tirets sont ignorés et l'indicatif
 * +225 (ou 00225) est retiré. Un numéro qui n'a pas 10 chiffres est rendu tel quel (sans espaces
 * autour), pour que la validation le refuse avec son message.
 */
export const formaterTelephone = (saisie: string) => {
  let chiffres = saisie.replace(/\D/g, '');
  if (/^(00)?225\d{10}$/.test(chiffres)) chiffres = chiffres.slice(-10);
  return /^\d{10}$/.test(chiffres)
    ? chiffres.replace(/(\d{2})(?=\d)/g, '$1 ')
    : saisie.trim();
};

/** Applique `formaterTelephone` ; une chaîne vide (ou d'espaces) devient `vide`. */
export const NormaliserTelephone = (vide: '' | null | undefined) =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    return value.trim() === '' ? vide : formaterTelephone(value);
  });
