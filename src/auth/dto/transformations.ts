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
