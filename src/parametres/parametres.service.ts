import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  type OnApplicationBootstrap,
  PayloadTooLargeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { readFile } from 'node:fs/promises';
import { Repository } from 'typeorm';
import { erreursZones } from '../commandes/regles.js';
import { analyserImage } from './analyser-image.js';
import {
  CHEMINS_PAGES,
  type EmplacementImage,
  LIBELLES_EMPLACEMENTS,
  PAGES,
  TAILLE_MAX_IMAGE,
} from './constantes.js';
import type { ModifierParametresDto } from './dto/modifier-parametres.dto.js';
import type {
  ImagePubliqueDto,
  ParametresPublicsDto,
} from './dto/parametres-publics.dto.js';
import { ImageBoutique } from './entites/image-boutique.entity.js';
import { Parametres } from './entites/parametres.entity.js';

const ID_PARAMETRES = 1;

/** Valeurs de départ, reprises de la charte (`docs/style-bijoux.md`). */
const PARAMETRES_PAR_DEFAUT: Omit<Parametres, 'version' | 'misAJourLe'> = {
  id: ID_PARAMETRES,
  nomBoutique: 'Melistore',
  menu: [
    { page: 'accueil', libelle: 'Accueil', visible: true },
    { page: 'boutique', libelle: 'Boutique', visible: true },
    { page: 'tendance', libelle: 'Tendance', visible: true },
    { page: 'a-propos', libelle: 'À propos', visible: true },
    { page: 'contact', libelle: 'Contact', visible: true },
  ],
  heroSurtitre: 'Bijoux faits main',
  heroTitre: 'Des bijoux faits main, pour *durer*.',
  heroTexte:
    'Des pièces dessinées et façonnées à la main, pensées pour se porter tous les jours et se transmettre.',
  heroBoutonLibelle: 'Découvrir la collection',
  heroBoutonPage: 'boutique',
  zonesLivraison: [],
  retraitActif: true,
  adresseRetrait: null,
};

/**
 * Images d'illustration livrées avec l'API (`assets/images-par-defaut/`), posées à la première
 * installation : l'admin les remplace ou les retire comme n'importe quelle image.
 */
const IMAGES_PAR_DEFAUT: {
  emplacement: EmplacementImage;
  fichier: string;
  texteAlternatif: string;
}[] = [
  {
    emplacement: 'hero-fond',
    fichier: 'hero-fond.jpg',
    texteAlternatif:
      'Collier doré à pendentif émeraude posé sur un satin champagne',
  },
  { emplacement: 'hero-decor', fichier: 'hero-decor.png', texteAlternatif: '' },
];

const DOSSIER_IMAGES_PAR_DEFAUT = new URL(
  '../../assets/images-par-defaut/',
  import.meta.url,
);

export type FichierRecu = { buffer: Buffer; size: number };

@Injectable()
export class ParametresService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(Parametres)
    private readonly parametres: Repository<Parametres>,
    @InjectRepository(ImageBoutique)
    private readonly images: Repository<ImageBoutique>,
  ) {}

  /**
   * Première installation : crée les paramètres avec les valeurs de départ et pose les images
   * par défaut. Ensuite, plus rien n'est touché (une image retirée par l'admin ne revient pas).
   */
  async onApplicationBootstrap() {
    if (await this.parametres.existsBy({ id: ID_PARAMETRES })) return;
    await this.parametres.insert(PARAMETRES_PAR_DEFAUT);

    for (const { emplacement, fichier, texteAlternatif } of IMAGES_PAR_DEFAUT) {
      if (await this.images.existsBy({ emplacement })) continue;
      const donnees = await readFile(
        new URL(fichier, DOSSIER_IMAGES_PAR_DEFAUT),
      );
      await this.enregistrerImage(
        emplacement,
        { buffer: donnees, size: donnees.length },
        texteAlternatif,
      );
    }
  }

  async lire(): Promise<ParametresPublicsDto> {
    const [p, images] = await Promise.all([
      this.parametres.findOneByOrFail({ id: ID_PARAMETRES }),
      this.images.find(),
    ]);
    const image = (emplacement: EmplacementImage): ImagePubliqueDto | null => {
      const trouvee = images.find((i) => i.emplacement === emplacement);
      return trouvee
        ? {
            url: `/parametres/images/${emplacement}?v=${trouvee.misAJourLe.getTime()}`,
            largeur: trouvee.largeur,
            hauteur: trouvee.hauteur,
            texteAlternatif: trouvee.texteAlternatif,
          }
        : null;
    };

    return {
      nomBoutique: p.nomBoutique,
      logo: image('logo'),
      menu: p.menu.map((e) => ({ ...e, chemin: CHEMINS_PAGES[e.page] })),
      hero: {
        surtitre: p.heroSurtitre,
        titre: p.heroTitre,
        texte: p.heroTexte,
        bouton: p.heroBoutonLibelle
          ? {
              libelle: p.heroBoutonLibelle,
              page: p.heroBoutonPage,
              chemin: CHEMINS_PAGES[p.heroBoutonPage],
            }
          : null,
        boutonPage: p.heroBoutonPage,
        imageFond: image('hero-fond'),
        imageDecor: image('hero-decor'),
      },
      livraison: {
        zones: p.zonesLivraison ?? [],
        retrait: { actif: p.retraitActif, adresse: p.adresseRetrait },
      },
      version: p.version,
      misAJourLe: p.misAJourLe,
    };
  }

  async modifier({
    version,
    ...changements
  }: ModifierParametresDto): Promise<ParametresPublicsDto> {
    if (changements.menu) this.verifierMenu(changements.menu);
    if (changements.zonesLivraison) {
      const erreurs = erreursZones(changements.zonesLivraison);
      if (erreurs.length > 0) throw new BadRequestException(erreurs);
    }

    if (Object.keys(changements).length > 0) {
      // La version est incrémentée par TypeORM ; 0 ligne touchée = version périmée.
      const resultat = await this.parametres.update(
        { id: ID_PARAMETRES, version },
        changements,
      );
      if (resultat.affected === 0) {
        const actuelle = await this.parametres.findOneByOrFail({
          id: ID_PARAMETRES,
        });
        throw new ConflictException(
          `Les paramètres ont été modifiés entre-temps (version ${actuelle.version}, vous avez modifié la version ${version}) : rechargez la page pour voir les changements, puis enregistrez à nouveau.`,
        );
      }
    }
    return this.lire();
  }

  /** Chaque page doit figurer une seule fois dans le menu. */
  private verifierMenu(menu: { page: string }[]) {
    const pages = menu.map((e) => e.page);
    const doublons = [
      ...new Set(pages.filter((p, i) => pages.indexOf(p) !== i)),
    ];
    const manquantes = PAGES.filter((p) => !pages.includes(p));
    const erreurs = [
      ...doublons.map(
        (p) => `La page « ${p} » figure plusieurs fois dans le menu.`,
      ),
      ...manquantes.map((p) => `La page « ${p} » manque dans le menu.`),
    ];
    if (erreurs.length > 0) throw new BadRequestException(erreurs);
  }

  async lireImage(emplacement: EmplacementImage): Promise<ImageBoutique> {
    const image = await this.images
      .createQueryBuilder('image')
      .addSelect('image.donnees')
      .where('image.emplacement = :emplacement', { emplacement })
      .getOne();
    if (!image) {
      throw new NotFoundException(
        `Aucune image n'est définie pour ${LIBELLES_EMPLACEMENTS[emplacement]}.`,
      );
    }
    return image;
  }

  async enregistrerImage(
    emplacement: EmplacementImage,
    fichier: FichierRecu | undefined,
    texteAlternatif = '',
  ): Promise<ParametresPublicsDto> {
    if (!fichier) {
      throw new BadRequestException(
        `Aucun fichier reçu pour ${LIBELLES_EMPLACEMENTS[emplacement]} : envoyez-le dans le champ « image ».`,
      );
    }
    if (fichier.size > TAILLE_MAX_IMAGE) {
      throw new PayloadTooLargeException(
        `L'image pour ${LIBELLES_EMPLACEMENTS[emplacement]} pèse ${(fichier.size / 1024 / 1024).toFixed(1)} Mo : 5 Mo maximum.`,
      );
    }
    const analyse = analyserImage(fichier.buffer);
    if (!analyse) {
      throw new BadRequestException(
        `Le fichier envoyé pour ${LIBELLES_EMPLACEMENTS[emplacement]} n'est pas une image JPEG, PNG ou WebP valide.`,
      );
    }

    await this.images.save({
      emplacement,
      typeMime: analyse.typeMime,
      donnees: fichier.buffer,
      taille: fichier.size,
      largeur: analyse.largeur,
      hauteur: analyse.hauteur,
      texteAlternatif,
    });
    return this.lire();
  }

  async modifierTexteAlternatif(
    emplacement: EmplacementImage,
    texteAlternatif: string,
  ): Promise<ParametresPublicsDto> {
    const resultat = await this.images.update(
      { emplacement },
      { texteAlternatif },
    );
    if (resultat.affected === 0) {
      throw new NotFoundException(
        `Aucune image n'est définie pour ${LIBELLES_EMPLACEMENTS[emplacement]} : envoyez d'abord une image.`,
      );
    }
    return this.lire();
  }

  async supprimerImage(emplacement: EmplacementImage): Promise<void> {
    const resultat = await this.images.delete({ emplacement });
    if (resultat.affected === 0) {
      throw new NotFoundException(
        `Aucune image n'est définie pour ${LIBELLES_EMPLACEMENTS[emplacement]}.`,
      );
    }
  }
}
