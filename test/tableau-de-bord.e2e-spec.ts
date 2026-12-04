import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configurerApplication } from './../src/configurer-application.js';

// Travaille sur la vraie base, en lecture seule.
describe('Tableau de bord (e2e)', () => {
  let app: NestExpressApplication;
  let admin: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>({
      bodyParser: false,
    });
    configurerApplication(app);
    await app.init();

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
    await admin.post('/api/admin/auth/sign-out');
    await app.close();
  });

  it('est réservé aux administrateurs', async () => {
    await request(app.getHttpServer())
      .get('/api/admin/tableau-de-bord')
      .expect(401);
  });

  it('refuse une période inconnue', async () => {
    const reponse = await admin
      .get('/api/admin/tableau-de-bord')
      .query({ periode: '2s' })
      .expect(400);
    expect(JSON.stringify(reponse.body)).toContain('7j, 30j, 12m');
  });

  it('découpe la période en jours ou en mois', async () => {
    const jours = await admin
      .get('/api/admin/tableau-de-bord')
      .query({ periode: '7j' })
      .expect(200);
    expect(jours.body).toMatchObject({ periode: '7j', unite: 'jour' });
    expect(jours.body.serie).toHaveLength(7);

    const mois = await admin
      .get('/api/admin/tableau-de-bord')
      .query({ periode: '12m' })
      .expect(200);
    expect(mois.body.unite).toBe('mois');
    expect(mois.body.serie).toHaveLength(12);
    expect(mois.body.aTraiter).toEqual(
      expect.objectContaining({
        enAttente: expect.any(Number),
        avisARelire: expect.any(Number),
        stockEpuise: expect.any(Number),
      }),
    );
  });
});
