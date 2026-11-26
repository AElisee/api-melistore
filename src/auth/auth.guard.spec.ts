import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { AuthGuard } from './auth.guard.js';
import type { CompteConnecte } from './compte-connecte.js';
import type { AccesRoute } from './constantes.js';
import type { SessionsService } from './sessions.service.js';

const preparer = (
  acces: AccesRoute | undefined,
  cookies: Record<string, string>,
  compte: CompteConnecte | null = null,
) => {
  const req: { cookies: Record<string, string>; compte?: CompteConnecte } = {
    cookies,
  };
  const reflector = {
    getAllAndOverride: vi.fn().mockReturnValue(acces),
  } as unknown as Reflector;
  const valider = vi.fn().mockResolvedValue(compte);
  const sessions = { valider } as unknown as SessionsService;
  const contexte = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { garde: new AuthGuard(reflector, sessions), contexte, req, valider };
};

const compteClient = {
  espace: 'client',
  sessionId: 1,
  client: { id: 7 },
} as CompteConnecte;

describe('AuthGuard', () => {
  it('laisse passer une route @Public() sans cookie', async () => {
    const { garde, contexte, valider } = preparer('public', {});
    await expect(garde.canActivate(contexte)).resolves.toBe(true);
    expect(valider).not.toHaveBeenCalled();
  });

  it('exige une session admin sur une route sans décorateur', async () => {
    const { garde, contexte } = preparer(undefined, {
      melistore_session: 'jeton-client',
    });
    await expect(garde.canActivate(contexte)).rejects.toThrow(
      "Cette ressource est réservée aux administrateurs : connectez-vous à l'espace admin.",
    );
  });

  it('refuse une route client sans cookie de la boutique', async () => {
    const { garde, contexte } = preparer('client', {
      melistore_admin_session: 'jeton-admin',
    });
    await expect(garde.canActivate(contexte)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('refuse une session inconnue ou expirée', async () => {
    const { garde, contexte, valider } = preparer(
      'client',
      { melistore_session: 'jeton-perime' },
      null,
    );
    await expect(garde.canActivate(contexte)).rejects.toThrow(
      'Votre session a expiré ou a été fermée : reconnectez-vous.',
    );
    expect(valider).toHaveBeenCalledWith('jeton-perime', 'client');
  });

  it('rattache le compte à la requête quand la session est valide', async () => {
    const { garde, contexte, req } = preparer(
      'client',
      { melistore_session: 'jeton-valide' },
      compteClient,
    );
    await expect(garde.canActivate(contexte)).resolves.toBe(true);
    expect(req.compte).toBe(compteClient);
  });
});
