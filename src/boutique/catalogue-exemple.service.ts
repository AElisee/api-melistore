import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { readFile } from 'node:fs/promises';
import { Repository } from 'typeorm';
import { CatalogueService } from './catalogue.service.js';
import { Categorie } from './entites/categorie.entity.js';
import { Installation } from './entites/installation.entity.js';
import { Produit } from './entites/produit.entity.js';
import { ProduitsService } from './produits.service.js';

const DONNEES = 'catalogue-exemple';

const DOSSIER_PHOTOS = new URL(
  '../../assets/catalogue-exemple/',
  import.meta.url,
);

const TAILLES_BAGUE = ['T50', 'T52', 'T54', 'T56'];

/**
 * Catalogue de départ, repris de la sélection de l'accueil : quatre catégories hors collection
 * (mêmes identifiants que les liens de l'accueil) et dix produits mis en avant. Les collections
 * (« Rétro », « Mariage »…) sont laissées à l'admin.
 */
const CATEGORIES = [
  {
    nom: 'Bagues',
    description:
      'Or 18 carats et pierres sélectionnées une à une. Taille ajustable à la demande en atelier.',
  },
  {
    nom: 'Colliers',
    description:
      'Chaînes fines et pendentifs, livrés dans leur écrin, prêts à offrir.',
  },
  {
    nom: "Boucles d'oreilles",
    description: 'Puces et pendants légers, à porter du matin au soir.',
  },
  {
    nom: 'Bracelets',
    description: 'Joncs et chaînes en or, finis et polis à la main.',
  },
];

const PRODUITS: {
  nom: string;
  categorie: string;
  prix: number;
  prixBarre?: number;
  photo: string;
  stock: number;
  tailles?: boolean;
}[] = [
  {
    nom: 'Solitaire Émeraude',
    categorie: 'bagues',
    prix: 450000,
    photo: 'bagues.jpg',
    stock: 0,
    tailles: true,
  },
  {
    nom: 'Pendentif Goutte',
    categorie: 'colliers',
    prix: 320000,
    prixBarre: 380000,
    photo: 'colliers.jpg',
    stock: 6,
  },
  {
    nom: 'Pendants Cascade',
    categorie: 'boucles-d-oreilles',
    prix: 375000,
    photo: 'boucles.jpg',
    stock: 4,
  },
  {
    nom: 'Jonc Serti',
    categorie: 'bracelets',
    prix: 650000,
    prixBarre: 750000,
    photo: 'bracelets.jpg',
    stock: 2,
  },
  {
    nom: 'Pendants Saison',
    categorie: 'boucles-d-oreilles',
    prix: 350000,
    photo: 'tendance.jpg',
    stock: 8,
  },
  {
    nom: 'Anneau Héritage',
    categorie: 'bagues',
    prix: 185000,
    photo: 'maison.jpg',
    stock: 0,
    tailles: true,
  },
  {
    nom: 'Chaîne Filigrane',
    categorie: 'colliers',
    prix: 145000,
    prixBarre: 175000,
    photo: 'colliers.jpg',
    stock: 12,
  },
  {
    nom: 'Puces Éclat',
    categorie: 'boucles-d-oreilles',
    prix: 95000,
    prixBarre: 120000,
    photo: 'boucles.jpg',
    stock: 15,
  },
  {
    nom: 'Bracelet Rivière',
    categorie: 'bracelets',
    prix: 495000,
    photo: 'bracelets.jpg',
    stock: 3,
  },
  {
    nom: 'Bague Promesse',
    categorie: 'bagues',
    prix: 245000,
    photo: 'bagues.jpg',
    stock: 0,
    tailles: true,
  },
];

@Injectable()
export class CatalogueExempleService implements OnApplicationBootstrap {
  private readonly journal = new Logger(CatalogueExempleService.name);

  constructor(
    private readonly catalogue: CatalogueService,
    private readonly produits: ProduitsService,
    @InjectRepository(Installation)
    private readonly installations: Repository<Installation>,
    @InjectRepository(Categorie)
    private readonly categories: Repository<Categorie>,
    @InjectRepository(Produit)
    private readonly tableProduits: Repository<Produit>,
  ) {}

  /**
   * Première installation seulement : un catalogue déjà rempli n'est jamais touché, et un
   * catalogue vidé par l'admin n'est jamais recréé (la trace reste dans `installations`).
   */
  async onApplicationBootstrap() {
    if (await this.installations.existsBy({ donnees: DONNEES })) return;
    const dejaRempli =
      (await this.categories.count()) > 0 ||
      (await this.tableProduits.count()) > 0;
    if (!dejaRempli) await this.poser();
    await this.installations.insert({ donnees: DONNEES });
  }

  private async poser() {
    let structure = await this.catalogue.listerAdmin();
    for (const categorie of CATEGORIES) {
      structure = await this.catalogue.creerCategorie(categorie);
    }
    const ids = new Set(structure.horsCollection.map((cat) => cat.id));

    for (const p of PRODUITS) {
      if (!ids.has(p.categorie)) continue;
      const produit = await this.produits.creer({
        categorieId: p.categorie,
        nom: p.nom,
        prix: p.prix,
        prixBarre: p.prixBarre ?? null,
        stock: p.tailles ? undefined : p.stock,
        misEnAvant: true,
        declinaisons: p.tailles
          ? TAILLES_BAGUE.map((nom, i) => ({ nom, stock: i === 3 ? 0 : 2 }))
          : [],
      });
      const photo = await readFile(new URL(p.photo, DOSSIER_PHOTOS));
      await this.produits.ajouterPhoto(produit.id, {
        buffer: photo,
        size: photo.length,
      });
    }
    this.journal.log(
      `Catalogue d'exemple posé : ${CATEGORIES.length} catégories, ${PRODUITS.length} produits.`,
    );
  }
}
