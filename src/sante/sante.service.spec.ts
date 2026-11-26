import { ServiceUnavailableException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { SanteService } from './sante.service.js';

describe('SanteService', () => {
  it('renvoie le nom et la version de la base quand elle répond', async () => {
    const dataSource = {
      query: vi
        .fn()
        .mockResolvedValue([{ nom: 'melistore', version: '10.4.32-MariaDB' }]),
    } as unknown as DataSource;

    await expect(new SanteService(dataSource).verifier()).resolves.toEqual({
      statut: 'ok',
      base: { nom: 'melistore', version: '10.4.32-MariaDB' },
    });
  });

  it('renvoie un 503 qui nomme la cause quand la base ne répond pas', async () => {
    const dataSource = {
      query: vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED')),
    } as unknown as DataSource;

    const verification = new SanteService(dataSource).verifier();
    await expect(verification).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(verification).rejects.toThrow(
      'La base de données ne répond pas : connect ECONNREFUSED',
    );
  });
});
