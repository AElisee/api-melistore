import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { Utilisateur } from './../src/auth/entites/utilisateur.entity.js';
import { configurerApplication } from './../src/configurer-application.js';

// Nécessite la base MariaDB décrite dans .env (tables créées par synchronize).
describe('API (e2e)', () => {
  let app: NestExpressApplication;
  const emailClient = `e2e-${Date.now()}@exemple.test`;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>({
      bodyParser: false,
    });
    configurerApplication(app);
    await app.init();
  });

  afterAll(async () => {
    // Les sessions du client de test sont supprimées en cascade.
    await app.get(DataSource).getRepository(Utilisateur).delete({
      email: emailClient,
    });
    await app.close();
  });

  it('GET /api/sante répond avec la base connectée', async () => {
    const reponse = await request(app.getHttpServer())
      .get('/api/sante')
      .expect(200);
    expect(reponse.body.statut).toBe('ok');
    expect(reponse.body.base.nom).toBe(process.env.DB_NAME);
  });

  describe('client', () => {
    it('refuse une inscription invalide en listant toutes les erreurs', async () => {
      const reponse = await request(app.getHttpServer())
        .post('/api/auth/sign-up')
        .send({ email: 'pas-un-email', motDePasse: 'court', role: 'admin' })
        .expect(400);
      expect(reponse.body.message).toEqual(
        expect.arrayContaining([
          "Le champ « role » n'est pas accepté.",
          "La civilité est obligatoire et doit être l'une de : madame, monsieur.",
          'Le prénom est obligatoire.',
          'Le nom est obligatoire.',
          "L'adresse e-mail n'est pas valide.",
          'Le mot de passe doit contenir au moins 8 caractères.',
        ]),
      );
    });

    it('parcourt inscription, profil, déconnexion et reconnexion', async () => {
      const navigateur = request.agent(app.getHttpServer());

      const inscription = await navigateur
        .post('/api/auth/sign-up')
        .send({
          civilite: 'madame',
          prenom: ' Awa ',
          nom: 'Koné',
          email: emailClient.toUpperCase(),
          motDePasse: 'motdepasse-solide',
        })
        .expect(201);
      expect(inscription.body).toMatchObject({
        civilite: 'madame',
        prenom: 'Awa',
        email: emailClient,
      });
      expect(inscription.body).not.toHaveProperty('motDePasse');
      const cookie = String(inscription.headers['set-cookie']);
      expect(cookie).toMatch(/melistore_session=.+HttpOnly/);
      expect(cookie).toMatch(/SameSite=Lax/);

      await navigateur
        .get('/api/me')
        .expect(200)
        .expect((r) => expect(r.body.email).toBe(emailClient));

      // Le cookie client n'ouvre pas l'espace admin.
      await navigateur.get('/api/admin/me').expect(401);

      await navigateur.post('/api/auth/sign-out').expect(204);
      await navigateur.get('/api/me').expect(401);

      await navigateur
        .post('/api/auth/sign-in')
        .send({ email: emailClient, motDePasse: 'motdepasse-solide' })
        .expect(200);
      await navigateur.get('/api/me').expect(200);
    });

    it('refuse une civilité inconnue', async () => {
      const reponse = await request(app.getHttpServer())
        .post('/api/auth/sign-up')
        .send({
          civilite: 'docteur',
          prenom: 'Awa',
          nom: 'Koné',
          email: emailClient,
          motDePasse: 'motdepasse-solide',
        })
        .expect(400);
      expect(reponse.body.message).toEqual([
        "La civilité est obligatoire et doit être l'une de : madame, monsieur.",
      ]);
    });

    it('refuse une deuxième inscription avec la même adresse', async () => {
      const reponse = await request(app.getHttpServer())
        .post('/api/auth/sign-up')
        .send({
          civilite: 'madame',
          prenom: 'Awa',
          nom: 'Koné',
          email: emailClient,
          motDePasse: 'motdepasse-solide',
        })
        .expect(409);
      expect(reponse.body.message).toBe(
        `Un compte client existe déjà avec l'adresse ${emailClient}.`,
      );
    });

    it('refuse un mauvais mot de passe sans dire lequel des deux champs est faux', async () => {
      const reponse = await request(app.getHttpServer())
        .post('/api/auth/sign-in')
        .send({ email: emailClient, motDePasse: 'mauvais-mot-de-passe' })
        .expect(401);
      expect(reponse.body.message).toBe('E-mail ou mot de passe incorrect.');
    });
  });

  describe('admin', () => {
    it("connecte l'administrateur créé au démarrage", async () => {
      const navigateur = request.agent(app.getHttpServer());
      await navigateur.get('/api/admin/me').expect(401);

      await navigateur
        .post('/api/admin/auth/sign-in')
        .send({
          email: process.env.ADMIN_EMAIL,
          motDePasse: process.env.ADMIN_PASSWORD,
        })
        .expect(200);

      await navigateur
        .get('/api/admin/me')
        .expect(200)
        .expect((r) =>
          expect(r.body.email).toBe(process.env.ADMIN_EMAIL?.toLowerCase()),
        );
      // Le cookie admin n'ouvre pas l'espace client.
      await navigateur.get('/api/me').expect(401);

      await navigateur.post('/api/admin/auth/sign-out').expect(204);
      await navigateur.get('/api/admin/me').expect(401);
    });
  });
});
