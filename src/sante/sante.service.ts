import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';

export type EtatSante = {
  statut: 'ok';
  base: { nom: string; version: string };
};

@Injectable()
export class SanteService {
  constructor(private readonly dataSource: DataSource) {}

  async verifier(): Promise<EtatSante> {
    try {
      const [ligne] = await this.dataSource.query<
        { nom: string; version: string }[]
      >('SELECT DATABASE() AS nom, VERSION() AS version');
      return { statut: 'ok', base: { nom: ligne.nom, version: ligne.version } };
    } catch (erreur) {
      const cause = erreur instanceof Error ? erreur.message : String(erreur);
      throw new ServiceUnavailableException(
        `La base de données ne répond pas : ${cause}`,
      );
    }
  }
}
