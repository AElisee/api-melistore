import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource, In } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { Utilisateur } from './../src/auth/entites/utilisateur.entity.js';
import { configurerApplication } from './../src/configurer-application.js';

// Nécessite la base MariaDB décrite dans .env (tables créées par synchronize).
describe('Coordonnées du client (e2e)', () => {
  let app: NestExpressApplication;
  let navigateur: ReturnType<typeof request.agent>;
  const marque = Date.now();
  const emailAwa = `e2e-profil-awa-${marque}@exemple.test`;
  const emailAutre = `e2e-profil-autre-${marque}@exemple.test`;
  const nouvelEmail = `e2e-profil-nouveau-${marque}@exemple.test`;
  const motDePasse = 'motdepasse-solide';

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>({
      bodyParser: false,
    });
    configurerApplication(app);
    await app.init();

    await request(app.getHttpServer())
      .post('/api/auth/sign-up')
      .send({
        civilite: 'monsieur',
        prenom: 'Yao',
        nom: 'Autre',
        email: emailAutre,
        motDePasse,
      })
      .expect(201);

    navigateur = request.agent(app.getHttpServer());
    await navigateur
      .post('/api/auth/sign-up')
      .send({
        civilite: 'madame',
        prenom: 'Awa',
        nom: 'Koné',
        email: emailAwa,
        telephone: '07 00 00 00 00',
        motDePasse,
      })
      .expect(201);
  });

  afterAll(async () => {
    // Les sessions des clients de test sont supprimées en cascade.
    await app
      .get(DataSource)
      .getRepository(Utilisateur)
      .delete({ email: In([emailAwa, emailAutre, nouvelEmail]) });
    await app.close();
  });

  it('exige une session client', async () => {
    await request(app.getHttpServer())
      .patch('/api/me')
      .send({ prenom: 'Intrus' })
      .expect(401);
  });

  it('modifie seulement les champs envoyés, et retire le téléphone vide', async () => {
    const reponse = await navigateur
      .patch('/api/me')
      .send({ civilite: 'monsieur', prenom: ' Aya ', telephone: '' })
      .expect(200);
    expect(reponse.body).toMatchObject({
      civilite: 'monsieur',
      prenom: 'Aya',
      nom: 'Koné',
      email: emailAwa,
      telephone: null,
    });
  });

  it('refuse des champs vides ou invalides en listant toutes les erreurs', async () => {
    const reponse = await navigateur
      .patch('/api/me')
      .send({ civilite: null, prenom: '  ', email: 'pas-un-email' })
      .expect(400);
    expect(reponse.body.message).toEqual(
      expect.arrayContaining([
        "La civilité doit être l'une de : madame, monsieur.",
        'Le prénom est obligatoire.',
        "L'adresse e-mail n'est pas valide.",
      ]),
    );
  });

  it("exige le bon mot de passe pour changer d'adresse e-mail", async () => {
    const sans = await navigateur
      .patch('/api/me')
      .send({ email: nouvelEmail })
      .expect(400);
    expect(sans.body.message).toEqual([
      "Saisissez votre mot de passe actuel pour changer d'adresse e-mail.",
    ]);

    const faux = await navigateur
      .patch('/api/me')
      .send({ email: nouvelEmail, motDePasseActuel: 'pas-le-bon' })
      .expect(403);
    expect(faux.body.message).toBe(
      "Le mot de passe actuel est incorrect : l'adresse e-mail n'a pas été changée.",
    );
  });

  it("n'exige pas de mot de passe quand l'adresse ne change pas", async () => {
    await navigateur
      .patch('/api/me')
      .send({ email: emailAwa.toUpperCase(), nom: 'Koné-Traoré' })
      .expect(200)
      .expect((r) => expect(r.body.nom).toBe('Koné-Traoré'));
  });

  it("refuse l'adresse d'un autre compte", async () => {
    const reponse = await navigateur
      .patch('/api/me')
      .send({ email: emailAutre, motDePasseActuel: motDePasse })
      .expect(409);
    expect(reponse.body.message).toBe(
      `Un autre compte client utilise déjà l'adresse ${emailAutre}.`,
    );
  });

  it("change l'adresse de connexion avec le mot de passe", async () => {
    await navigateur
      .patch('/api/me')
      .send({ email: nouvelEmail, motDePasseActuel: motDePasse })
      .expect(200)
      .expect((r) => expect(r.body.email).toBe(nouvelEmail));

    await request(app.getHttpServer())
      .post('/api/auth/sign-in')
      .send({ email: emailAwa, motDePasse })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/auth/sign-in')
      .send({ email: nouvelEmail, motDePasse })
      .expect(200);
  });
});
