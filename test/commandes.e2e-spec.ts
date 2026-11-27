import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource, In, Like } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { Utilisateur } from './../src/auth/entites/utilisateur.entity.js';
import { Categorie } from './../src/boutique/entites/categorie.entity.js';
import { Declinaison } from './../src/boutique/entites/declinaison.entity.js';
import { Produit } from './../src/boutique/entites/produit.entity.js';
import { Commande } from './../src/commandes/entites/commande.entity.js';
import { configurerApplication } from './../src/configurer-application.js';
import { Parametres } from './../src/parametres/entites/parametres.entity.js';

// Travaille sur la vraie base : la catégorie, les produits, les deux comptes « e2e-commandes-… » et
// leurs commandes sont supprimés à la fin, et les réglages de livraison remis comme avant.
describe('Commandes (e2e)', () => {
  let app: NestExpressApplication;
  let base: DataSource;
  let admin: ReturnType<typeof request.agent>;
  let awa: ReturnType<typeof request.agent>;
  let yao: ReturnType<typeof request.agent>;
  let livraisonOrigine: Pick<
    Parametres,
    'zonesLivraison' | 'retraitActif' | 'adresseRetrait'
  >;
  const suffixe = Date.now().toString(36);
  const categorieId = `e2e-commandes-${suffixe}`;
  const collier = `e2e-collier-${suffixe}`;
  const bague = `e2e-bague-${suffixe}`;
  const t52 = `t52${suffixe}`.slice(0, 16);

  const stockCollier = async () =>
    (await base.getRepository(Produit).findOneByOrFail({ id: collier })).stock;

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

    const parametres = await base
      .getRepository(Parametres)
      .findOneByOrFail({ id: 1 });
    livraisonOrigine = {
      zonesLivraison: parametres.zonesLivraison,
      retraitActif: parametres.retraitActif,
      adresseRetrait: parametres.adresseRetrait,
    };
    await base.getRepository(Parametres).update(
      { id: 1 },
      {
        zonesLivraison: [
          { destination: 'Cocody', frais: 2000 },
          { destination: 'Bouaké', frais: 5000 },
        ],
        retraitActif: true,
        adresseRetrait: 'Riviera 2, rue des Jardins',
      },
    );

    await base.getRepository(Categorie).insert({
      id: categorieId,
      collectionId: null,
      nom: `E2E Commandes ${suffixe}`,
      description: '',
      position: 999,
    });
    const produit = {
      categorieId,
      description: '',
      seuilStockFaible: 1,
      masque: false,
      misEnAvant: false,
      tendance: false,
      prixBarre: null,
    };
    await base.getRepository(Produit).insert([
      {
        ...produit,
        id: collier,
        nom: 'Collier E2E',
        recherche: 'colliere2e',
        prix: 30_000,
        stock: 5,
      },
      {
        ...produit,
        id: bague,
        nom: 'Bague E2E',
        recherche: 'baguee2e',
        prix: 45_000,
        stock: 0,
      },
    ]);
    await base
      .getRepository(Declinaison)
      .insert({ id: t52, produitId: bague, nom: 'T52', stock: 1, position: 0 });

    const inscrire = async (prenom: string, telephone?: string) => {
      const agent = request.agent(app.getHttpServer());
      await agent
        .post('/api/auth/sign-up')
        .send({
          civilite: 'madame',
          prenom,
          nom: `Koné${suffixe}`,
          email: `e2e-commandes-${prenom.toLowerCase()}-${suffixe}@exemple.test`,
          telephone,
          motDePasse: 'motdepasse-solide',
        })
        .expect(201);
      return agent;
    };
    awa = await inscrire('Awa');
    yao = await inscrire('Yao', '+225 01 02 03 04 05');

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
    const utilisateurs = await base.getRepository(Utilisateur).findBy({
      email: Like(`e2e-commandes-%-${suffixe}@exemple.test`),
    });
    const ids = utilisateurs.map((u) => u.id);
    if (ids.length) {
      await base.getRepository(Commande).delete({ utilisateurId: In(ids) });
      await base.getRepository(Utilisateur).delete({ id: In(ids) });
    }
    await base.getRepository(Produit).delete({ categorieId });
    await base.getRepository(Categorie).delete({ id: categorieId });
    await base.getRepository(Parametres).update({ id: 1 }, livraisonOrigine);
    await admin.post('/api/admin/auth/sign-out');
    await app.close();
  });

  const commande = {
    lignes: [
      { produitId: collier, quantite: 2 },
      { produitId: bague, declinaisonId: t52, quantite: 1 },
    ],
    mode: 'livraison',
    destination: 'Cocody',
    adresse: 'Angré 7e tranche, près de la pharmacie',
    telephone: '+225 07 11 22 33 44',
    modePaiement: 'especes',
    totalAttendu: 2 * 30_000 + 45_000 + 2000,
    note: '  Paquet cadeau  ',
  };
  let idCommande: string;
  let reference: string;

  it('exige un compte client', async () => {
    await request(app.getHttpServer())
      .post('/api/commandes')
      .send(commande)
      .expect(401);
    await admin.post('/api/commandes').send(commande).expect(401);
  });

  it('refuse un total qui a changé sans toucher au stock', async () => {
    const { body } = await awa
      .post('/api/commandes')
      .send({ ...commande, totalAttendu: 100 })
      .expect(409);
    expect(body.message).toMatch(/^Le total de votre commande est maintenant de /);
    expect(await stockCollier()).toBe(5);
  });

  it('liste chaque écart du panier et de la remise', async () => {
    const { body } = await awa
      .post('/api/commandes')
      .send({
        ...commande,
        lignes: [
          { produitId: collier, quantite: 6 },
          { produitId: bague, quantite: 1 },
        ],
        destination: 'Paris',
      })
      .expect(400);
    expect(body.message).toEqual([
      'La boutique ne livre pas à « Paris » : choisissez parmi Cocody, Bouaké.',
    ]);

    const { body: lignes } = await awa
      .post('/api/commandes')
      .send({
        ...commande,
        lignes: [
          { produitId: collier, quantite: 6 },
          { produitId: bague, quantite: 1 },
        ],
      })
      .expect(400);
    expect(lignes.message).toEqual([
      'Il ne reste que 5 « Collier E2E » : 6 demandés.',
      'Choisissez un modèle de « Bague E2E » (T52).',
    ]);
  });

  it('passe la commande : prix figés, stock retiré, téléphone gardé dans le compte', async () => {
    const { body } = await awa.post('/api/commandes').send(commande).expect(201);
    idCommande = body.id;
    reference = body.reference;
    expect(body).toMatchObject({
      statut: 'en_attente',
      sousTotal: 105_000,
      fraisLivraison: 2000,
      total: 107_000,
      destination: 'Cocody',
      note: 'Paquet cadeau',
      annulable: true,
      contact: { prenom: 'Awa', telephone: '+225 07 11 22 33 44' },
    });
    expect(body.lignes[1]).toEqual({
      produitId: bague,
      declinaisonId: t52,
      nom: 'Bague E2E',
      declinaison: 'T52',
      prixUnitaire: 45_000,
      quantite: 1,
    });
    expect(await stockCollier()).toBe(3);
    const { body: profil } = await awa.get('/api/me').expect(200);
    expect(profil.telephone).toBe('+225 07 11 22 33 44');
  });

  it('ne montre une commande qu’à son client', async () => {
    const { body: liste } = await awa.get('/api/me/commandes').expect(200);
    expect(liste.map((c: { id: string }) => c.id)).toEqual([idCommande]);
    await awa.get(`/api/me/commandes/${idCommande}`).expect(200);

    await yao.get(`/api/me/commandes/${idCommande}`).expect(404);
    await yao.post(`/api/me/commandes/${idCommande}/annuler`).send({}).expect(404);
    await awa.get('/api/me/commandes/pas-un-uuid').expect(404);
    expect((await yao.get('/api/me/commandes').expect(200)).body).toEqual([]);
  });

  it('retrouve la commande dans l’admin par sa référence, avec les compteurs par statut', async () => {
    const { body } = await admin
      .get('/api/admin/commandes')
      .query({ recherche: reference.toLowerCase() })
      .expect(200);
    expect(body.total).toBe(1);
    expect(body.elements[0].id).toBe(idCommande);
    expect(body.parStatut.en_attente).toBe(1);

    await awa.get('/api/admin/commandes').expect(401);
  });

  it('annulée par le client, rend le stock une seule fois', async () => {
    const { body } = await awa
      .post(`/api/me/commandes/${idCommande}/annuler`)
      .send({ motif: 'Erreur de taille' })
      .expect(200);
    expect(body).toMatchObject({
      statut: 'annulee',
      annuleePar: 'client',
      motifAnnulation: 'Erreur de taille',
      annulable: false,
    });
    expect(await stockCollier()).toBe(5);

    const { body: refus } = await awa
      .post(`/api/me/commandes/${idCommande}/annuler`)
      .send({})
      .expect(409);
    expect(refus.message).toBe(
      `La commande ${reference} a été annulée : elle ne peut pas être annulée.`,
    );
    expect(await stockCollier()).toBe(5);
  });

  it('suit le cycle de la boutique ; les espèces sont encaissées à la remise', async () => {
    const { body: creee } = await yao
      .post('/api/commandes')
      .send({
        lignes: [{ produitId: collier, quantite: 1 }],
        mode: 'retrait',
        telephone: '+225 01 02 03 04 05',
        modePaiement: 'especes',
        totalAttendu: 30_000,
      })
      .expect(201);
    const id = creee.id as string;
    expect(creee).toMatchObject({
      mode: 'retrait',
      destination: null,
      adresse: 'Riviera 2, rue des Jardins',
    });

    await admin.post(`/api/admin/commandes/${id}/accepter`).expect(200);
    const { body: tropTard } = await yao
      .post(`/api/me/commandes/${id}/annuler`)
      .send({})
      .expect(409);
    expect(tropTard.message).toBe(
      `La commande ${creee.reference} est déjà en préparation : contactez la boutique pour l'annuler.`,
    );
    await admin.post(`/api/admin/commandes/${id}/remise`).expect(409);
    await admin.post(`/api/admin/commandes/${id}/prete`).expect(200);
    const { body: remise } = await admin
      .post(`/api/admin/commandes/${id}/remise`)
      .expect(200);
    expect(remise).toMatchObject({ statut: 'livree', payee: true });
    await admin.post(`/api/admin/commandes/${id}/encaisser`).expect(409);
    await admin
      .post(`/api/admin/commandes/${id}/annuler`)
      .send({ motif: 'Trop tard' })
      .expect(409);
    expect(await stockCollier()).toBe(4);
  });

  it('exige un motif pour une annulation par la boutique', async () => {
    const { body: creee } = await yao
      .post('/api/commandes')
      .send({
        lignes: [{ produitId: collier, quantite: 1 }],
        mode: 'retrait',
        telephone: '+225 01 02 03 04 05',
        modePaiement: 'mobile_money',
        totalAttendu: 30_000,
      })
      .expect(201);
    const { body: refus } = await admin
      .post(`/api/admin/commandes/${creee.id}/annuler`)
      .send({ motif: '' })
      .expect(400);
    expect(refus.message).toEqual([
      "Le motif de l'annulation doit faire au moins 5 caractères.",
    ]);
    const { body } = await admin
      .post(`/api/admin/commandes/${creee.id}/annuler`)
      .send({ motif: 'Pièce abîmée' })
      .expect(200);
    expect(body).toMatchObject({ statut: 'annulee', annuleePar: 'boutique' });
    expect(await stockCollier()).toBe(4);
  });

  it('compte comme clients ceux qui ont une commande non annulée', async () => {
    const { body } = await admin
      .get('/api/admin/comptes')
      .query({ recherche: `kone${suffixe}`, clients: true, tri: 'depense' })
      .expect(200);
    expect(body.elements).toHaveLength(1);
    expect(body.elements[0]).toMatchObject({
      prenom: 'Yao',
      nombreCommandes: 1,
      montantDepense: 30_000,
    });
  });
});
