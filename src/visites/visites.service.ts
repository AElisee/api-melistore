import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { DataSource, LessThan, MoreThanOrEqual, Repository } from 'typeorm';
import { DUREES, type Periode } from '../tableau-de-bord/constantes.js';
import { cleJour, debutLecture } from '../tableau-de-bord/regles.js';
import type { VisitesDto } from './dto/visites.dto.js';
import { EmpreinteVisiteur } from './entites/empreinte-visiteur.entity.js';
import { SelVisites } from './entites/sel-visites.entity.js';
import { VisitesJour } from './entites/visites-jour.entity.js';
import { empreinte, statistiquesVisites } from './regles.js';

@Injectable()
export class VisitesService {
  /** Sel du jour gardé en mémoire : une seule lecture en base par jour et par instance. */
  private sel: { jour: string; valeur: Promise<string> } | undefined;

  constructor(
    private readonly base: DataSource,
    @InjectRepository(EmpreinteVisiteur)
    private readonly empreintes: Repository<EmpreinteVisiteur>,
    @InjectRepository(SelVisites)
    private readonly sels: Repository<SelVisites>,
    @InjectRepository(VisitesJour)
    private readonly parJour: Repository<VisitesJour>,
  ) {}

  /** Chiffres de la page « Visites » de l'admin (lecture seule). */
  async lire(periode: Periode): Promise<VisitesDto> {
    const maintenant = new Date();
    const [jours, [premier]] = await Promise.all([
      this.parJour.find({
        where: {
          jour: MoreThanOrEqual(cleJour(debutLecture(periode, maintenant))),
        },
      }),
      this.parJour.find({ order: { jour: 'ASC' }, take: 1 }),
    ]);
    const depuis = premier?.jour ?? null;
    return {
      periode,
      unite: DUREES[periode].unite,
      depuis,
      ...statistiquesVisites(periode, maintenant, jours, depuis),
    };
  }

  /** Compte le visiteur s'il n'a pas encore été vu aujourd'hui (jour de la boutique). */
  async compter(ip: string, navigateur: string) {
    const jour = cleJour(new Date());
    const valeur = empreinte(await this.selDuJour(jour), ip, navigateur);

    // La clé primaire (jour, empreinte) garantit l'unicité, même pour deux requêtes simultanées :
    // le compteur n'avance que si l'empreinte vient d'être ajoutée.
    await this.base.transaction(async (manager) => {
      const ajout: { affectedRows: number } = await manager.query(
        'INSERT IGNORE INTO empreintes_visiteurs (jour, empreinte) VALUES (?, ?)',
        [jour, valeur],
      );
      if (ajout.affectedRows === 0) return;
      await manager.query(
        'INSERT INTO visites_par_jour (jour, visiteurs) VALUES (?, 1) ' +
          'ON DUPLICATE KEY UPDATE visiteurs = visiteurs + 1',
        [jour],
      );
    });
  }

  private selDuJour(jour: string) {
    if (this.sel?.jour !== jour) {
      const valeur = this.ouvrirJour(jour);
      this.sel = { jour, valeur };
      // Base injoignable : l'appel suivant réessaie au lieu de garder l'échec en mémoire.
      valeur.catch(() => {
        if (this.sel?.valeur === valeur) this.sel = undefined;
      });
    }
    return this.sel.valeur;
  }

  /**
   * Premier passage du jour sur cette instance : crée le sel s'il n'existe pas encore (une autre
   * instance a pu le faire), puis efface les sels et empreintes des jours passés.
   */
  private async ouvrirJour(jour: string) {
    await this.base.query(
      'INSERT IGNORE INTO sels_visites (jour, sel) VALUES (?, ?)',
      [jour, randomBytes(32).toString('hex')],
    );
    const { sel } = await this.sels.findOneByOrFail({ jour });
    await this.sels.delete({ jour: LessThan(jour) });
    await this.empreintes.delete({ jour: LessThan(jour) });
    return sel;
  }
}
