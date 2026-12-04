import {
  ConflictException,
  type ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { firstValueFrom, of, throwError } from 'rxjs';
import type { DataSource } from 'typeorm';
import { Journaliser } from './journaliser.js';
import { JournalInterceptor } from './journal.interceptor.js';
import type { JournalService } from './journal.service.js';

class Routes {
  @Journaliser<{ id: string; reference: string }>('commande.prete', {
    cible: ({ reponse }) => ({
      type: 'commande',
      id: reponse?.id,
      libelle: reponse?.reference,
    }),
  })
  preparer() {}

  @Journaliser('connexion.reussie', {
    acteur: ({ corps }) => ({ type: 'anonyme', nom: corps.email }),
    detail: () => 'Espace admin',
    refus: true,
  })
  connexion() {}

  @Journaliser('produit.supprime', {
    avant: () => Promise.resolve('Bague Rétro'),
    cible: ({ avant }) => ({ type: 'produit', libelle: avant }),
  })
  supprimer() {}

  lire() {}
}

const contexte = (route: keyof Routes, req: object): ExecutionContext =>
  ({
    getHandler: () => Routes.prototype[route],
    switchToHttp: () => ({ getRequest: () => req }),
  }) as unknown as ExecutionContext;

const requete = {
  params: {},
  body: { email: 'x@exemple.ci' },
  ip: '41.202.219.12',
  headers: { 'user-agent': 'Mozilla/5.0' },
  compte: {
    espace: 'admin',
    sessionId: 1,
    administrateur: { id: 7, nom: 'Awa Koné', email: 'awa@exemple.ci' },
  },
};

describe('JournalInterceptor', () => {
  let enregistrer: ReturnType<typeof vi.fn>;
  let intercepteur: JournalInterceptor;

  beforeEach(() => {
    enregistrer = vi.fn().mockResolvedValue(undefined);
    intercepteur = new JournalInterceptor(
      new Reflector(),
      { enregistrer } as unknown as JournalService,
      {} as DataSource,
    );
  });

  it('inscrit une action réussie avec le membre, la cible, l’IP et le navigateur', async () => {
    const reponse = { id: 'c1', reference: 'CMD-031226-004' };
    const resultat = await firstValueFrom(
      intercepteur.intercept(contexte('preparer', requete), {
        handle: () => of(reponse),
      }),
    );
    expect(resultat).toBe(reponse);
    expect(enregistrer).toHaveBeenCalledWith({
      action: 'commande.prete',
      resultat: 'succes',
      acteur: { type: 'admin', id: 7, nom: 'Awa Koné' },
      cible: { type: 'commande', id: 'c1', libelle: 'CMD-031226-004' },
      detail: undefined,
      ip: '41.202.219.12',
      navigateur: 'Mozilla/5.0',
    });
  });

  it('ignore une route sans @Journaliser', async () => {
    await firstValueFrom(
      intercepteur.intercept(contexte('lire', requete), {
        handle: () => of(1),
      }),
    );
    expect(enregistrer).not.toHaveBeenCalled();
  });

  it('inscrit une connexion refusée (401) puis relance l’erreur', async () => {
    const refus = new UnauthorizedException(
      'E-mail ou mot de passe incorrect.',
    );
    await expect(
      firstValueFrom(
        intercepteur.intercept(contexte('connexion', requete), {
          handle: () => throwError(() => refus),
        }),
      ),
    ).rejects.toBe(refus);
    expect(enregistrer).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'connexion.refusee',
        resultat: 'echec',
        acteur: { type: 'anonyme', nom: 'x@exemple.ci' },
        detail: 'Espace admin · E-mail ou mot de passe incorrect.',
      }),
    );
  });

  it('n’inscrit pas une action refusée par une autre erreur', async () => {
    await expect(
      firstValueFrom(
        intercepteur.intercept(contexte('preparer', requete), {
          handle: () => throwError(() => new ConflictException('Déjà fait')),
        }),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(enregistrer).not.toHaveBeenCalled();
  });

  it('nomme la cible avec la lecture faite avant l’action', async () => {
    await firstValueFrom(
      intercepteur.intercept(contexte('supprimer', requete), {
        handle: () => of(undefined),
      }),
    );
    expect(enregistrer).toHaveBeenCalledWith(
      expect.objectContaining({
        cible: { type: 'produit', libelle: 'Bague Rétro' },
      }),
    );
  });

  it('répond quand même si le journal ne peut pas être écrit', async () => {
    enregistrer.mockRejectedValue(new Error('Base injoignable'));
    vi.spyOn(intercepteur['logger'], 'error').mockImplementation(() => {});
    await expect(
      firstValueFrom(
        intercepteur.intercept(contexte('preparer', requete), {
          handle: () => of({ id: 'c1', reference: 'CMD-031226-004' }),
        }),
      ),
    ).resolves.toEqual({ id: 'c1', reference: 'CMD-031226-004' });
  });
});
