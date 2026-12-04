import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource, In, Like } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { Utilisateur } from './../src/auth/entites/utilisateur.entity.js';
import { Commande } from './../src/commandes/entites/commande.entity.js';
import { configurerApplication } from './../src/configurer-application.js';

// Travaille sur la vraie base : les deux comptes « e2e-avis-… », leurs commandes (écrites directement,
// sans passer par le catalogue) et leurs avis sont supprimés à la fin.
describe('Avis (e2e)', () => {
  let app: NestExpressApplication;
  let base: DataSource;
  let admin: ReturnType<typeof request.agent>;
  let awa: ReturnType<typeof request.agent>;
  let yao: ReturnType<typeof request.agent>;
  const suffixe = Date.now().toString(36);
  // Pas de clé étrangère des lignes vers les produits : un identifiant inventé suffit.
  const produit = `e2e-avis-collier-${suffixe}`;
  let livree: string;
  let enCours: string;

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

    const inscrire = async (prenom: string) => {
      const agent = request.agent(app.getHttpServer());
      const { body } = await agent
        .post('/api/auth/sign-up')
        .send({
          civilite: 'madame',
          prenom,
          nom: `koné${suffixe}`,
          email: `e2e-avis-${prenom.toLowerCase()}-${suffixe}@exemple.test`,
          motDePasse: 'motdepasse-solide',
        })
        .expect(201);
      return { agent, id: (body as { id: number }).id };
    };
    const a = await inscrire('Awa');
    awa = a.agent;
    yao = (await inscrire('Yao')).agent;

    const commandes = base.getRepository(Commande);
    const commande = (numero: number, statut: Commande['statut']) =>
      commandes.create({
        reference: `E2E-AVIS-${suffixe}-${numero}`.slice(0, 20),
        utilisateurId: a.id,
        statut,
        lignes: [
          {
            produitId: produit,
            declinaisonId: null,
            nom: 'Collier E2E',
            declinaison: null,
            prixUnitaire: 10_000,
            quantite: 1,
          },
        ],
        sousTotal: 10_000,
        fraisLivraison: 2000,
        total: 12_000,
        mode: 'livraison',
        destination: 'Cocody',
        adresse: 'Angré',
        modePaiement: 'especes',
        civilite: 'madame',
        prenom: 'Awa',
        nom: `koné${suffixe}`,
        email: `e2e-avis-awa-${suffixe}@exemple.test`,
        telephone: '+225 07 00 00 00 00',
      });
    livree = (await commandes.save(commande(1, 'livree'))).id;
    enCours = (await commandes.save(commande(2, 'prete'))).id;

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
    const ids = (
      await base.getRepository(Utilisateur).findBy({
        email: Like(`e2e-avis-%-${suffixe}@exemple.test`),
      })
    ).map((u) => u.id);
    if (ids.length) {
      // Les avis partent avec leurs commandes (CASCADE).
      await base.getRepository(Commande).delete({ utilisateurId: In(ids) });
      await base.getRepository(Utilisateur).delete({ id: In(ids) });
    }
    await admin.post('/api/admin/auth/sign-out');
    await app.close();
  });

  let idAvis: number;

  it('n’accepte un avis que sur sa propre commande livrée', async () => {
    const { body: etat } = await awa
      .get(`/api/me/commandes/${enCours}/avis`)
      .expect(200);
    expect(etat).toEqual({
      avis: null,
      possible: false,
      raison: 'Vous pourrez donner votre avis une fois la commande remise.',
    });
    await awa
      .post(`/api/me/commandes/${enCours}/avis`)
      .send({ note: 5, commentaire: 'Très beau collier, merci !' })
      .expect(409);
    await yao
      .post(`/api/me/commandes/${livree}/avis`)
      .send({ note: 5, commentaire: 'Très beau collier, merci !' })
      .expect(404);
    await admin
      .post(`/api/me/commandes/${livree}/avis`)
      .send({ note: 5, commentaire: 'Très beau collier, merci !' })
      .expect(401);

    const refus = await awa
      .post(`/api/me/commandes/${livree}/avis`)
      .send({ note: 6, commentaire: 'Court' })
      .expect(400);
    expect(refus.body.message).toEqual([
      'La note va de 1 à 5 étoiles.',
      'Le commentaire doit contenir au moins 10 caractères.',
    ]);
  });

  it('enregistre l’avis en attente, une seule fois', async () => {
    const { body } = await awa
      .post(`/api/me/commandes/${livree}/avis`)
      .send({ note: 4, commentaire: '  Très beau collier, merci !  ' })
      .expect(201);
    expect(body).toMatchObject({
      avis: {
        note: 4,
        commentaire: 'Très beau collier, merci !',
        statut: 'en_attente',
      },
      possible: false,
    });
    await awa
      .post(`/api/me/commandes/${livree}/avis`)
      .send({ note: 5, commentaire: 'Encore un avis, pour voir.' })
      .expect(409);

    const { body: publics } = await request(app.getHttpServer())
      .get('/api/avis')
      .expect(200);
    expect(
      publics.avis.some((a: { commentaire: string }) =>
        a.commentaire.startsWith('Très beau collier'),
      ),
    ).toBe(false);
  });

  it('laisse l’admin publier l’avis et le mettre sur l’accueil', async () => {
    const { body: page } = await admin
      .get('/api/admin/avis?statut=en_attente&parPage=100')
      .expect(200);
    const avis = page.elements.find(
      (a: { commande: { id: string } }) => a.commande.id === livree,
    );
    expect(avis).toMatchObject({
      auteur: 'Awa K.',
      lieu: 'Cocody',
      statut: 'en_attente',
      surAccueil: false,
    });
    expect(page.parStatut.en_attente).toBeGreaterThanOrEqual(1);
    expect(Object.keys(page.notes.parNote)).toEqual(['1', '2', '3', '4', '5']);
    idAvis = avis.id;

    const refus = await admin
      .patch(`/api/admin/avis/${idAvis}`)
      .send({ surAccueil: true })
      .expect(409);
    expect(refus.body.message).toContain('Publiez cet avis');

    const { body: publie } = await admin
      .patch(`/api/admin/avis/${idAvis}`)
      .send({ statut: 'publie', surAccueil: true })
      .expect(200);
    expect(publie).toMatchObject({ statut: 'publie', surAccueil: true });
    expect(publie.modereLe).toEqual(expect.any(String));

    const { body: publics } = await request(app.getHttpServer())
      .get('/api/avis')
      .expect(200);
    expect(publics.avis.map((a: { id: number }) => a.id)).toContain(idAvis);
    expect(publics.nombre).toBeGreaterThanOrEqual(1);
    expect(publics.avis[0]).not.toHaveProperty('utilisateur');

    const { body: etat } = await awa
      .get(`/api/me/commandes/${livree}/avis`)
      .expect(200);
    expect(etat.avis.statut).toBe('publie');

    const { body: duProduit } = await request(app.getHttpServer())
      .get(`/api/avis/produits/${produit}`)
      .expect(200);
    expect(duProduit).toMatchObject({ nombre: 1, moyenne: publie.note });
    expect(duProduit.avis.map((a: { id: number }) => a.id)).toEqual([idAvis]);
    expect(duProduit.avis[0]).not.toHaveProperty('utilisateur');
  });

  it('retire de l’accueil un avis masqué, puis le supprime', async () => {
    const { body } = await admin
      .patch(`/api/admin/avis/${idAvis}`)
      .send({ statut: 'masque' })
      .expect(200);
    expect(body).toMatchObject({ statut: 'masque', surAccueil: false });
    const { body: duProduit } = await request(app.getHttpServer())
      .get(`/api/avis/produits/${produit}`)
      .expect(200);
    expect(duProduit).toEqual({ avis: [], nombre: 0, moyenne: null });

    await request(app.getHttpServer())
      .patch(`/api/admin/avis/${idAvis}`)
      .send({ statut: 'publie' })
      .expect(401);
    await admin.patch('/api/admin/avis/abc').send({}).expect(404);

    await admin.delete(`/api/admin/avis/${idAvis}`).expect(204);
    await admin.delete(`/api/admin/avis/${idAvis}`).expect(404);
  });
});
