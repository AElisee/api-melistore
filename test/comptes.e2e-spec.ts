import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource, Like } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { Utilisateur } from './../src/auth/entites/utilisateur.entity.js';
import { configurerApplication } from './../src/configurer-application.js';

type CompteClient = {
  id: number;
  civilite: string | null;
  prenom: string;
  nom: string;
  email: string;
  telephone: string | null;
};

// Travaille sur la vraie base : les deux clients « e2e-comptes-… » sont supprimés à la fin.
describe('Comptes clients (e2e)', () => {
  let app: NestExpressApplication;
  let admin: ReturnType<typeof request.agent>;
  const suffixe = Date.now().toString(36);
  const emailAwa = `e2e-comptes-awa-${suffixe}@exemple.test`;
  const emailYao = `e2e-comptes-yao-${suffixe}@exemple.test`;
  // Nom propre au test : la recherche ne trouve que ses deux clients.
  const nom = `Koné${suffixe}`;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>({
      bodyParser: false,
    });
    configurerApplication(app);
    await app.init();

    for (const [civilite, prenom, email, telephone] of [
      ['madame', 'Awa', emailAwa, '+225 07 11 22 33 44'],
      ['monsieur', 'Yao', emailYao, undefined],
    ]) {
      await request(app.getHttpServer())
        .post('/api/auth/sign-up')
        .send({
          civilite,
          prenom,
          nom,
          email,
          telephone,
          motDePasse: 'motdepasse-solide',
        })
        .expect(201);
    }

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
    await app
      .get(DataSource)
      .getRepository(Utilisateur)
      .delete({ email: Like(`e2e-comptes-%-${suffixe}@exemple.test`) });
    await admin.post('/api/admin/auth/sign-out');
    await app.close();
  });

  it('est réservée aux administrateurs', async () => {
    await request(app.getHttpServer()).get('/api/admin/comptes').expect(401);

    const client = request.agent(app.getHttpServer());
    await client
      .post('/api/auth/sign-in')
      .send({ email: emailAwa, motDePasse: 'motdepasse-solide' })
      .expect(200);
    await client.get('/api/admin/comptes').expect(401);
  });

  it('cherche sans tenir compte des accents ni de l’ordre prénom / nom', async () => {
    const reponse = await admin
      .get('/api/admin/comptes')
      .query({ recherche: `kone${suffixe}  awa`, tri: 'nom' })
      .expect(200);
    expect(reponse.body.total).toBe(1);
    const [compte] = reponse.body.elements as CompteClient[];
    expect(compte).toMatchObject({
      civilite: 'madame',
      prenom: 'Awa',
      email: emailAwa,
    });
    expect(compte).not.toHaveProperty('motDePasse');
  });

  it('trie par nom puis prénom et pagine', async () => {
    const reponse = await admin
      .get('/api/admin/comptes')
      .query({ recherche: nom, tri: 'nom', parPage: 1, page: 2 })
      .expect(200);
    expect(reponse.body).toMatchObject({ total: 2, page: 2, parPage: 1 });
    expect((reponse.body.elements as CompteClient[])[0].prenom).toBe('Yao');
  });

  it('cherche un téléphone écrit sans séparateurs', async () => {
    const reponse = await admin
      .get('/api/admin/comptes')
      .query({ recherche: '0711223344' })
      .expect(200);
    const emails = (reponse.body.elements as CompteClient[]).map(
      (c) => c.email,
    );
    expect(emails).toContain(emailAwa);
  });

  it('liste toutes les erreurs de paramètres', async () => {
    const reponse = await admin
      .get('/api/admin/comptes')
      .query({ tri: 'age', parPage: 500 })
      .expect(400);
    expect(reponse.body.message).toEqual(
      expect.arrayContaining([
        "Le tri doit être l'un de : recentes, nom, connexion, depense.",
        '100 comptes par page au plus.',
      ]),
    );
  });
});
