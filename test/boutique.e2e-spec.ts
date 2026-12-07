import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configurerApplication } from './../src/configurer-application.js';
import { Categorie } from './../src/boutique/entites/categorie.entity.js';
import { Collection } from './../src/boutique/entites/collection.entity.js';
import { Declinaison } from './../src/boutique/entites/declinaison.entity.js';
import { Produit } from './../src/boutique/entites/produit.entity.js';

/** PNG 1×1 transparent, valide. */
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

type CategorieAdmin = {
  id: string;
  nom: string;
  collectionId: string | null;
  nombreProduits: number;
};

type StructureAdmin = {
  collections: { id: string; nom: string; categories: CategorieAdmin[] }[];
  horsCollection: CategorieAdmin[];
};

// Travaille sur la vraie base : tout ce que le test crée (collection et catégories « E2E… ») est
// supprimé à la fin.
describe('Boutique (e2e)', () => {
  let app: NestExpressApplication;
  let admin: ReturnType<typeof request.agent>;
  let base: DataSource;
  const suffixe = Date.now().toString(36);
  const nomCollection = `E2E Mode ${suffixe}`;
  let collectionId = '';
  let categorieId = '';
  let produitId = '';
  let horsCollectionId = '';

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>({
      bodyParser: false,
    });
    configurerApplication(app);
    await app.init();
    base = app.get(DataSource);

    admin = request.agent(app.getHttpServer());
    await admin
      .post('/api/admin/auth/sign-in')
      .send({
        email: process.env.ADMIN_EMAIL,
        motDePasse: process.env.ADMIN_PASSWORD,
      })
      .expect(200);
  });

  afterAll(async () => {
    // Les photos et déclinaisons partent avec les produits (CASCADE).
    const categories = await base
      .getRepository(Categorie)
      .find({ where: { collectionId } });
    if (horsCollectionId) {
      await base.getRepository(Categorie).delete({ id: horsCollectionId });
    }
    for (const c of categories) {
      await base.getRepository(Produit).delete({ categorieId: c.id });
      await base.getRepository(Categorie).delete({ id: c.id });
    }
    if (collectionId) {
      await base.getRepository(Collection).delete({ id: collectionId });
    }
    await admin.post('/api/admin/auth/sign-out');
    await app.close();
  });

  const trouver = (structure: StructureAdmin) => {
    const collection = structure.collections.find((c) => c.id === collectionId);
    if (!collection) throw new Error('Collection de test introuvable');
    return collection;
  };

  it('réserve la gestion du catalogue aux administrateurs', async () => {
    await request(app.getHttpServer())
      .post('/api/admin/boutique/collections')
      .send({ nom: 'Pirate' })
      .expect(401);
  });

  it('crée une collection et ses catégories, avec des identifiants lisibles', async () => {
    const { body: apres } = await admin
      .post('/api/admin/boutique/collections')
      .send({ nom: `  ${nomCollection}  `, description: 'Robes et pantalons' })
      .expect(201);
    const creee = (apres as StructureAdmin).collections.find(
      (c) => c.nom === nomCollection,
    );
    expect(creee?.id).toBe(`e2e-mode-${suffixe}`);
    collectionId = creee!.id;

    const doublon = await admin
      .post('/api/admin/boutique/collections')
      .send({ nom: nomCollection.toUpperCase() })
      .expect(409);
    expect(doublon.body.message).toContain("s'appelle déjà");

    await admin
      .post('/api/admin/boutique/categories')
      .send({ collectionId, nom: 'Robes' })
      .expect(201);
    const { body } = await admin
      .post('/api/admin/boutique/categories')
      .send({ collectionId, nom: 'Pantalons' })
      .expect(201);
    const categories = trouver(body).categories;
    expect(categories.map((c) => c.nom)).toEqual(['Robes', 'Pantalons']);
    categorieId = categories[0].id;
    // « robes » peut déjà exister ailleurs : l'identifiant est unique dans toute la boutique.
    expect(categorieId).toMatch(/^robes(-\d+)?$/);
  });

  it('réordonne les catégories et refuse un ordre incomplet', async () => {
    const { body: avant } = await admin.get('/api/admin/boutique/structure');
    const ids = trouver(avant).categories.map((c) => c.id);

    const { body } = await admin
      .put('/api/admin/boutique/categories/ordre')
      .send({ collectionId, ids: [...ids].reverse() })
      .expect(200);
    expect(trouver(body).categories.map((c) => c.nom)).toEqual([
      'Pantalons',
      'Robes',
    ]);

    const incomplet = await admin
      .put('/api/admin/boutique/categories/ordre')
      .send({ collectionId, ids: [ids[0]] })
      .expect(400);
    expect(incomplet.body.message).toContain(
      'La catégorie « Pantalons » manque dans la liste.',
    );

    const sansCollection = await admin
      .put('/api/admin/boutique/categories/ordre')
      .send({ ids })
      .expect(400);
    expect(sansCollection.body.message).toContain(
      'Indiquez la collection des catégories à ranger (identifiant), ou null pour celles hors collection.',
    );
  });

  it("crée une catégorie hors collection, la range dans une collection puis l'en sort", async () => {
    const nom = `E2E Hors ${suffixe}`;
    const { body: creee } = await admin
      .post('/api/admin/boutique/categories')
      .send({ nom })
      .expect(201);
    const hors = (creee as StructureAdmin).horsCollection.find(
      (c) => c.nom === nom,
    );
    expect(hors?.collectionId).toBeNull();
    horsCollectionId = hors!.id;

    const doublon = await admin
      .post('/api/admin/boutique/categories')
      .send({ collectionId: null, nom: nom.toLowerCase() })
      .expect(409);
    expect(doublon.body.message).toBe(
      `Une catégorie hors collection s'appelle déjà « ${nom} » : choisissez un autre nom.`,
    );

    const { body: rangee } = await admin
      .patch(`/api/admin/boutique/categories/${horsCollectionId}`)
      .send({ collectionId })
      .expect(200);
    expect(trouver(rangee).categories.map((c) => c.nom)).toEqual([
      'Pantalons',
      'Robes',
      nom,
    ]);
    expect(
      (rangee as StructureAdmin).horsCollection.some(
        (c) => c.id === horsCollectionId,
      ),
    ).toBe(false);

    const { body: sortie } = await admin
      .patch(`/api/admin/boutique/categories/${horsCollectionId}`)
      .send({ collectionId: null })
      .expect(200);
    expect(trouver(sortie).categories).toHaveLength(2);
    const horsCollection = (sortie as StructureAdmin).horsCollection;
    expect(horsCollection.at(-1)?.id).toBe(horsCollectionId);

    // Même ordre renvoyé tel quel : accepté ; incomplet : refusé, en nommant la catégorie oubliée.
    const ids = horsCollection.map((c) => c.id);
    await admin
      .put('/api/admin/boutique/categories/ordre')
      .send({ collectionId: null, ids })
      .expect(200);
    const incomplet = await admin
      .put('/api/admin/boutique/categories/ordre')
      .send({ collectionId: null, ids: ids.slice(0, -1) })
      .expect(400);
    expect(incomplet.body.message[0]).toContain('catégories hors collection');
    expect(incomplet.body.message).toContain(
      `La catégorie « ${nom} » manque dans la liste.`,
    );

    const inconnue = await admin
      .post('/api/admin/boutique/categories')
      .send({ collectionId: 'inconnue-e2e', nom: 'Robe' })
      .expect(400);
    expect(inconnue.body.message).toEqual([
      "La collection « inconnue-e2e » n'existe pas ou a été supprimée : choisissez-en une autre, ou aucune.",
    ]);

    await admin
      .delete(`/api/admin/boutique/categories/${horsCollectionId}`)
      .expect(200);
    horsCollectionId = '';
  });

  it('refuse un produit incohérent en listant toutes les erreurs, en français', async () => {
    const { body } = await admin
      .post('/api/admin/boutique/produits')
      .send({
        categorieId,
        nom: '',
        prix: -5,
        declinaisons: [{ nom: '', stock: 1 }],
      })
      .expect(400);
    expect(body.message).toEqual(
      expect.arrayContaining([
        'Donnez un nom au produit.',
        'Le prix ne peut pas être négatif.',
        'Chaque déclinaison doit avoir un nom (ex. « T52 »).',
      ]),
    );

    const { body: regles } = await admin
      .post('/api/admin/boutique/produits')
      .send({
        categorieId: 'inconnue-e2e',
        nom: 'Robe',
        prix: 1000,
        prixBarre: 900,
      })
      .expect(400);
    expect(regles.message).toEqual([
      '« Robe » : le prix barré (900 FCFA) doit être supérieur au prix de vente (1 000 FCFA).',
      '« Robe » : indiquez la quantité en stock.',
      "La catégorie « inconnue-e2e » n'existe pas ou a été supprimée : choisissez-en une autre.",
    ]);
  });

  it('crée un produit à déclinaisons, exige une photo pour le modifier, puis refuse une version périmée', async () => {
    const { body: cree } = await admin
      .post('/api/admin/boutique/produits')
      .send({
        categorieId,
        nom: 'Robe Ivoire',
        prix: 85000,
        declinaisons: [
          { nom: 'S', stock: 2 },
          { nom: 'M', stock: 0 },
        ],
      })
      .expect(201);
    produitId = cree.id;
    expect(cree).toMatchObject({
      collection: { id: collectionId },
      stockTotal: 2,
      niveauStock: 'epuise',
      version: 1,
      masque: false,
    });

    const [s] = cree.declinaisons;
    const fiche = {
      version: 1,
      categorieId,
      nom: 'Robe Ivoire',
      prix: 85000,
      prixBarre: 99000,
      declinaisons: [
        { id: s.id, nom: 'S', stock: 5 },
        { nom: 'L', stock: 4 },
      ],
    };
    const sansPhoto = await admin
      .put(`/api/admin/boutique/produits/${produitId}`)
      .send(fiche)
      .expect(400);
    expect(sansPhoto.body.message).toEqual([
      "« Robe Ivoire » n'a aucune photo : ajoutez-en au moins une.",
    ]);

    await admin
      .post(`/api/admin/boutique/produits/${produitId}/photos`)
      .attach('image', PNG_1X1, 'robe.png')
      .expect(201);
    const { body: modifie } = await admin
      .put(`/api/admin/boutique/produits/${produitId}`)
      .send(fiche)
      .expect(200);
    expect(modifie.version).toBe(2);
    expect(modifie.declinaisons.map((d: { nom: string }) => d.nom)).toEqual([
      'S',
      'L',
    ]);
    expect(modifie.declinaisons[0].id).toBe(s.id);
    expect(modifie.niveauStock).toBe('ok');

    const conflit = await admin
      .put(`/api/admin/boutique/produits/${produitId}`)
      .send({ version: 1, categorieId, nom: 'Robe', prix: 1, stock: 1 })
      .expect(409);
    expect(conflit.body.message).toContain('modifié entre-temps');
  });

  it('ajoute une photo, la sert avec un cache long, puis la retire mais garde la dernière', async () => {
    const { body } = await admin
      .post(`/api/admin/boutique/produits/${produitId}/photos`)
      .attach('image', PNG_1X1, 'robe.png')
      .expect(201);
    expect(body.photos).toHaveLength(2);
    const [premiere, photo] = body.photos;

    const image = await request(app.getHttpServer())
      .get(`/api${photo.url}`)
      .expect(200);
    expect(image.headers['content-type']).toBe('image/png');
    expect(image.headers['cache-control']).toContain('immutable');

    const faux = await admin
      .post(`/api/admin/boutique/produits/${produitId}/photos`)
      .attach('image', Buffer.from('<svg></svg>'), 'robe.png')
      .expect(400);
    expect(faux.body.message).toBe(
      "Le fichier envoyé pour « Robe Ivoire » n'est pas une image JPEG, PNG ou WebP valide.",
    );

    const { body: reste } = await admin
      .delete(`/api/admin/boutique/produits/${produitId}/photos/${photo.id}`)
      .expect(200);
    expect(reste.photos).toHaveLength(1);

    const derniere = await admin
      .delete(`/api/admin/boutique/produits/${produitId}/photos/${premiere.id}`)
      .expect(409);
    expect(derniere.body.message).toBe(
      '« Robe Ivoire » doit garder au moins une photo : ajoutez-en une autre avant de retirer celle-ci.',
    );
  });

  it('montre le produit à la boutique, filtré par collection, sans le stock exact', async () => {
    const { body: structure } = await request(app.getHttpServer())
      .get('/api/boutique/structure')
      .expect(200);
    const publique = structure.collections.find(
      (c: { id: string }) => c.id === collectionId,
    );
    // Seule « Robes » a un produit : « Pantalons », vide, n'est pas montrée.
    expect(publique.categories.map((c: { nom: string }) => c.nom)).toEqual([
      'Robes',
    ]);

    const { body: page } = await request(app.getHttpServer())
      .get(`/api/boutique/produits?collection=${collectionId}&recherche=ivoire`)
      .expect(200);
    expect(page.total).toBe(1);

    // « Robes » est dans une collection : le filtre hors collection l'écarte.
    const { body: hors } = await request(app.getHttpServer())
      .get(
        '/api/boutique/produits?horsCollection=true&recherche=ivoire&parPage=48',
      )
      .expect(200);
    expect(hors.elements.map((p: { id: string }) => p.id)).not.toContain(
      produitId,
    );
    const { body: dansCollection } = await request(app.getHttpServer())
      .get(
        '/api/boutique/produits?horsCollection=false&recherche=ivoire&parPage=48',
      )
      .expect(200);
    expect(dansCollection.elements.map((p: { id: string }) => p.id)).toContain(
      produitId,
    );
    await request(app.getHttpServer())
      .get('/api/boutique/produits?horsCollection=peut-etre')
      .expect(400);

    const { body: fiche } = await request(app.getHttpServer())
      .get(`/api/boutique/produits/${produitId}`)
      .expect(200);
    expect(fiche.declinaisons[0]).toEqual({
      id: expect.any(String),
      nom: 'S',
      quantiteMax: 5,
    });
    expect(fiche).not.toHaveProperty('stock');
  });

  it('retire de la boutique un produit épuisé, et l’y remet quand le stock revient', async () => {
    const declinaisons = base.getRepository(Declinaison);
    const stocks = await declinaisons.find({ where: { produitId } });
    const visible = async () => {
      const { body: structure } = await request(app.getHttpServer())
        .get('/api/boutique/structure')
        .expect(200);
      const { body: page } = await request(app.getHttpServer())
        .get(
          `/api/boutique/produits?collection=${collectionId}&recherche=ivoire`,
        )
        .expect(200);
      return {
        collection: structure.collections.some(
          (c: { id: string }) => c.id === collectionId,
        ),
        total: page.total as number,
      };
    };

    // Une déclinaison épuisée sur deux : le produit reste en vente.
    await declinaisons.update({ id: stocks[0].id }, { stock: 0 });
    expect(await visible()).toEqual({ collection: true, total: 1 });

    // Toutes épuisées : ni dans les listes, ni sa fiche, ni sa collection (vide).
    await declinaisons.update({ produitId }, { stock: 0 });
    expect(await visible()).toEqual({ collection: false, total: 0 });
    const { body: introuvable } = await request(app.getHttpServer())
      .get(`/api/boutique/produits/${produitId}`)
      .expect(404);
    expect(introuvable.message).toContain('retiré de la boutique');
    // L'admin le voit toujours.
    await admin.get(`/api/admin/boutique/produits/${produitId}`).expect(200);

    for (const { id, stock } of stocks) {
      await declinaisons.update({ id }, { stock });
    }
    expect(await visible()).toEqual({ collection: true, total: 1 });
    await request(app.getHttpServer())
      .get(`/api/boutique/produits/${produitId}`)
      .expect(200);
  });

  it('cache un produit masqué et refuse de supprimer une catégorie ou une collection non vide', async () => {
    const { body: actuel } = await admin.get(
      `/api/admin/boutique/produits/${produitId}`,
    );
    const vide = await admin
      .patch(`/api/admin/boutique/produits/${produitId}`)
      .send({})
      .expect(400);
    expect(vide.body.message).toEqual([
      'Rien à changer : envoyez au moins « masque », « misEnAvant » ou « tendance ».',
    ]);
    expect(actuel.tendance).toBe(false);
    await admin
      .patch(`/api/admin/boutique/produits/${produitId}`)
      .send({ tendance: true })
      .expect(200);
    const tendance = await request(app.getHttpServer())
      .get('/api/boutique/produits?tendance=true&parPage=48')
      .expect(200);
    expect(tendance.body.elements.map((p: { id: string }) => p.id)).toContain(
      produitId,
    );

    const { body: masque } = await admin
      .patch(`/api/admin/boutique/produits/${produitId}`)
      .send({ masque: true })
      .expect(200);
    // Seul l'état change ; la version avance pour qu'une fiche ouverte avant ne l'écrase pas.
    expect(masque).toMatchObject({
      masque: true,
      misEnAvant: actuel.misEnAvant,
      tendance: true,
      prix: actuel.prix,
      stockTotal: actuel.stockTotal,
      version: actuel.version + 2,
    });
    await admin
      .put(`/api/admin/boutique/produits/${produitId}`)
      .send({
        version: actuel.version,
        categorieId,
        nom: actuel.nom,
        prix: actuel.prix,
      })
      .expect(409);
    await request(app.getHttpServer())
      .get(`/api/boutique/produits/${produitId}`)
      .expect(404);

    const categorie = await admin
      .delete(`/api/admin/boutique/categories/${categorieId}`)
      .expect(409);
    expect(categorie.body.message).toBe(
      "La catégorie « Robes » contient encore 1 produit dont 1 masqué : déplacez-les dans une autre catégorie ou supprimez-les d'abord.",
    );

    const collection = await admin
      .delete(`/api/admin/boutique/collections/${collectionId}`)
      .expect(409);
    expect(collection.body.message).toContain(
      'contient encore 2 catégories (Pantalons, Robes)',
    );
  });

  it('supprime le produit, puis la catégorie vide', async () => {
    await admin.delete(`/api/admin/boutique/produits/${produitId}`).expect(204);
    await admin.get(`/api/admin/boutique/produits/${produitId}`).expect(404);
    const { body } = await admin
      .delete(`/api/admin/boutique/categories/${categorieId}`)
      .expect(200);
    expect(trouver(body).categories.map((c) => c.nom)).toEqual(['Pantalons']);
  });
});
