import { BadRequestException, type ValidationError } from '@nestjs/common';

/** Messages par défaut de class-validator qui ne viennent pas d'un décorateur, traduits en français. */
const MESSAGES_PAR_CONTRAINTE: Record<string, (chemin: string) => string> = {
  whitelistValidation: (chemin) => `Le champ « ${chemin} » n'est pas accepté.`,
};

const lister = (erreurs: ValidationError[], parent = ''): string[] =>
  erreurs.flatMap((erreur) => {
    const chemin = parent ? `${parent}.${erreur.property}` : erreur.property;
    const messages = Object.entries(erreur.constraints ?? {}).map(
      ([contrainte, message]) =>
        MESSAGES_PAR_CONTRAINTE[contrainte]?.(chemin) ?? message,
    );
    return [...messages, ...lister(erreur.children ?? [], chemin)];
  });

/**
 * Réponse 400 qui liste toutes les erreurs de validation, en français, chacune une fois (plusieurs
 * contraintes d'un champ peuvent partager le même message).
 */
export const erreursValidation = (erreurs: ValidationError[]) =>
  new BadRequestException([...new Set(lister(erreurs))]);
