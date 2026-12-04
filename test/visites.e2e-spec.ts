import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource, Not, In } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configurerApplication } from './../src/configurer-application.js';
import { cleJour } from './../src/tableau-de-bord/regles.js';
import { EmpreinteVisiteur } from './../src/visites/entites/empreinte-visiteur.entity.js';
import { VisitesJour } from './../src/visites/entites/visites-jour.entity.js';

// Travaille sur la vraie base : le compteur du jour et ses empreintes sont remis comme avant.
describe('Visites (e2e)', () => {
  let app: NestExpressApplication;
  let base: DataSource;
  let admin: ReturnType<typeof request.agent>;
  const jour = cleJour(new Date());
  // Navigateur propre au test : jamais vu aujourd'hui.
  const navigateur = `Mozilla/5.0 (e2e ${Date.now().toString(36)}) AppleWebKit/537.36 Chrome/130.0 Safari/537.36`;
  let visiteursAvant: number | null;
  let empreintesAvant: string[];

  const visiteurs = async () =>
    (await base.getRepository(VisitesJour).findOneBy({ jour }))?.visiteurs ?? 0;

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

    visiteursAvant =
      (await base.getRepository(VisitesJour).findOneBy({ jour }))?.visiteurs ??
      null;
    empreintesAvant = (
      await base.getRepository(EmpreinteVisiteur).findBy({ jour })
    ).map((e) => e.empreinte);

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
    await base.getRepository(EmpreinteVisiteur).delete({
      jour,
      ...(empreintesAvant.length && { empreinte: Not(In(empreintesAvant)) }),
    });
    if (visiteursAvant === null) {
      await base.getRepository(VisitesJour).delete({ jour });
    } else {
      await base
        .getRepository(VisitesJour)
        .update({ jour }, { visiteurs: visiteursAvant });
    }
    await admin.post('/api/admin/auth/sign-out');
    await app.close();
  });

  it('compte un visiteur une seule fois par jour', async () => {
    const avant = await visiteurs();
    await request(app.getHttpServer())
      .post('/api/visites')
      .set('User-Agent', navigateur)
      .expect(204);
    expect(await visiteurs()).toBe(avant + 1);

    await request(app.getHttpServer())
      .post('/api/visites')
      .set('User-Agent', navigateur)
      .expect(204);
    expect(await visiteurs()).toBe(avant + 1);
  });

  it('ne compte ni les robots ni l’admin connecté', async () => {
    const avant = await visiteurs();
    await request(app.getHttpServer())
      .post('/api/visites')
      .set('User-Agent', 'Mozilla/5.0 (compatible; Googlebot/2.1)')
      .expect(204);
    await admin
      .post('/api/visites')
      .set('User-Agent', `${navigateur} admin`)
      .expect(204);
    expect(await visiteurs()).toBe(avant);
  });

  it('apparaît dans le graphique du tableau de bord', async () => {
    const reponse = await admin
      .get('/api/admin/tableau-de-bord')
      .query({ periode: '7j' })
      .expect(200);
    expect(reponse.body.serie.at(-1)).toMatchObject({
      cle: jour,
      visiteurs: await visiteurs(),
    });
  });

  it('alimente la page « Visites » de l’admin, fermée sans session admin', async () => {
    await request(app.getHttpServer()).get('/api/admin/visites').expect(401);
    await admin.get('/api/admin/visites').query({ periode: '1an' }).expect(400);

    const reponse = await admin
      .get('/api/admin/visites')
      .query({ periode: '7j' })
      .expect(200);
    const aujourdhui = await visiteurs();
    expect(reponse.body).toMatchObject({
      periode: '7j',
      unite: 'jour',
      aujourdhui,
    });
    expect(reponse.body.depuis <= jour).toBe(true);
    expect(reponse.body.serie).toHaveLength(7);
    expect(reponse.body.serie.at(-1)).toEqual({
      cle: jour,
      visiteurs: aujourdhui,
    });
    expect(reponse.body.meilleurJour.visiteurs).toBeGreaterThanOrEqual(
      aujourdhui,
    );
  });
});
