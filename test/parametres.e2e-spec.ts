import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { configurerApplication } from './../src/configurer-application.js';
import { ImageBoutique } from './../src/parametres/entites/image-boutique.entity.js';
import { Parametres } from './../src/parametres/entites/parametres.entity.js';

/** PNG 1×1 transparent, valide. */
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

// Travaille sur la vraie base : les paramètres et l'image « hero-decor » d'origine sont restaurés à la fin.
describe('Paramètres (e2e)', () => {
  let app: NestExpressApplication;
  let admin: ReturnType<typeof request.agent>;
  let parametresOrigine: Parametres;
  let decorOrigine: ImageBoutique | null;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>({
      bodyParser: false,
    });
    configurerApplication(app);
    await app.init();

    const base = app.get(DataSource);
    parametresOrigine = await base
      .getRepository(Parametres)
      .findOneByOrFail({ id: 1 });
    decorOrigine = await base
      .getRepository(ImageBoutique)
      .createQueryBuilder('i')
      .addSelect('i.donnees')
      .where('i.emplacement = :e', { e: 'hero-decor' })
      .getOne();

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
    const base = app.get(DataSource);
    const { version: _v, misAJourLe: _m, ...valeurs } = parametresOrigine;
    await base.getRepository(Parametres).update({ id: 1 }, valeurs);
    const images = base.getRepository(ImageBoutique);
    if (decorOrigine) await images.save(decorOrigine);
    else await images.delete({ emplacement: 'hero-decor' });
    await admin.post('/api/admin/auth/sign-out');
    await app.close();
  });

  it('expose le nom, le menu et le hero sans session', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/api/parametres')
      .expect(200);
    expect(body.nomBoutique).toEqual(expect.any(String));
    expect(body.menu.map((e: { page: string }) => e.page).sort()).toEqual([
      'a-propos',
      'accueil',
      'boutique',
      'contact',
      'tendance',
    ]);
    expect(body.menu[0]).toHaveProperty('chemin');
    expect(body.hero.titre).toEqual(expect.any(String));
    // Trois cases fixes, `null` pour un emplacement vide.
    expect(body.photosBoutique).toHaveLength(3);
  });

  it('réserve la modification aux administrateurs', async () => {
    await request(app.getHttpServer())
      .patch('/api/admin/parametres')
      .send({ version: 1, nomBoutique: 'Pirate' })
      .expect(401);
  });

  it('modifie les paramètres puis refuse un enregistrement sur une version périmée', async () => {
    const { body: avant } = await admin.get('/api/parametres');

    const { body: apres } = await admin
      .patch('/api/admin/parametres')
      .send({
        version: avant.version,
        nomBoutique: '  Maison Test  ',
        heroTexte: '',
        menu: [...avant.menu]
          .reverse()
          .map((e: { page: string; libelle: string }) => ({
            page: e.page,
            libelle: e.libelle,
            visible: e.page !== 'tendance',
          })),
      })
      .expect(200);
    expect(apres.nomBoutique).toBe('Maison Test');
    expect(apres.hero.texte).toBeNull();
    expect(apres.version).toBe(avant.version + 1);
    expect(apres.menu.at(-1).page).toBe(avant.menu[0].page);
    expect(
      apres.menu.find((e: { page: string }) => e.page === 'tendance').visible,
    ).toBe(false);

    const conflit = await admin
      .patch('/api/admin/parametres')
      .send({ version: avant.version, nomBoutique: 'Autre nom' })
      .expect(409);
    expect(conflit.body.message).toContain('modifiés entre-temps');
  });

  it('enregistre la localisation, le contact et les horaires', async () => {
    const { body: avant } = await admin.get('/api/parametres');
    const horaires = [
      'lundi',
      'mardi',
      'mercredi',
      'jeudi',
      'vendredi',
      'samedi',
      'dimanche',
    ].map((jour) => ({
      jour,
      ouvert: jour !== 'dimanche',
      ouverture: '08:30',
      fermeture: '18:00',
    }));

    const { body } = await admin
      .patch('/api/admin/parametres')
      .send({
        version: avant.version,
        adresseBoutique: ' Rue des Jardins, Cocody ',
        villeBoutique: 'Abidjan',
        paysBoutique: '',
        lienCarte: 'https://maps.app.goo.gl/exemple',
        telephoneContact: '+225 07 00 00 00 00',
        telephoneFixeContact: '+225 27 22 00 00 00',
        emailContact: 'contact@exemple.ci',
        reseauxSociaux: {
          instagram: 'https://instagram.com/exemple',
          facebook: '',
        },
        horaires,
      })
      .expect(200);
    expect(body.localisation).toEqual({
      adresse: 'Rue des Jardins, Cocody',
      ville: 'Abidjan',
      pays: null,
      indications: avant.localisation.indications,
      lienCarte: 'https://maps.app.goo.gl/exemple',
    });
    expect(body.contact.telephoneFixe).toBe('27 22 00 00 00');
    expect(body.contact.reseaux).toEqual([
      { reseau: 'instagram', url: 'https://instagram.com/exemple' },
    ]);
    expect(body.horaires).toEqual(horaires);

    const refus = await admin
      .patch('/api/admin/parametres')
      .send({
        version: body.version,
        lienCarte: 'maps.google.com',
        emailContact: 'pas-un-email',
        reseauxSociaux: { tiktok: 'javascript:alert(1)' },
        horaires: horaires.map((h) =>
          h.jour === 'lundi' ? { ...h, ouverture: '19:00' } : h,
        ),
      })
      .expect(400);
    expect(refus.body.message).toEqual(
      expect.arrayContaining([
        'Le lien de la carte doit être une adresse web complète, commençant par https://.',
        "L'e-mail de contact n'est pas valide.",
        'Le lien TikTok doit être une adresse web complète, commençant par https://.',
      ]),
    );

    const horairesFaux = await admin
      .patch('/api/admin/parametres')
      .send({
        version: body.version,
        horaires: horaires.map((h) =>
          h.jour === 'lundi' ? { ...h, ouverture: '19:00' } : h,
        ),
      })
      .expect(400);
    expect(horairesFaux.body.message).toEqual([
      "Lundi : la fermeture (18:00) doit venir après l'ouverture (19:00).",
    ]);
  });

  it('refuse un menu incomplet et un titre effacé, en nommant chaque problème', async () => {
    const { body: actuels } = await admin.get('/api/parametres');
    const { body } = await admin
      .patch('/api/admin/parametres')
      .send({
        version: actuels.version,
        heroTitre: null,
        menu: [
          { page: 'accueil', libelle: 'Accueil', visible: true },
          { page: 'accueil', libelle: 'Encore', visible: true },
          { page: 'boutique', libelle: 'Boutique', visible: true },
          { page: 'contact', libelle: 'Contact', visible: true },
          { page: 'a-propos', libelle: '', visible: true },
        ],
      })
      .expect(400);
    expect(body.message).toEqual(
      expect.arrayContaining([
        'Le titre du hero doit être une chaîne de caractères.',
        'Chaque entrée du menu doit avoir un libellé.',
      ]),
    );

    const doublon = await admin
      .patch('/api/admin/parametres')
      .send({
        version: actuels.version,
        menu: [
          { page: 'accueil', libelle: 'Accueil', visible: true },
          { page: 'accueil', libelle: 'Encore', visible: true },
          { page: 'boutique', libelle: 'Boutique', visible: true },
          { page: 'contact', libelle: 'Contact', visible: true },
          { page: 'a-propos', libelle: 'À propos', visible: true },
        ],
      })
      .expect(400);
    expect(doublon.body.message).toEqual([
      'La page « accueil » figure plusieurs fois dans le menu.',
      'La page « tendance » manque dans le menu.',
    ]);
  });

  it('enregistre, sert puis retire une image', async () => {
    const { body } = await admin
      .put('/api/admin/parametres/images/hero-decor')
      .attach('image', PNG_1X1, 'decor.png')
      .field('texteAlternatif', '')
      .expect(200);
    expect(body.hero.imageDecor).toMatchObject({ largeur: 1, hauteur: 1 });

    const image = await request(app.getHttpServer())
      .get(`/api${body.hero.imageDecor.url}`)
      .expect(200);
    expect(image.headers['content-type']).toBe('image/png');
    expect(image.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(image.headers['cache-control']).toContain('immutable');

    const { body: decrit } = await admin
      .patch('/api/admin/parametres/images/hero-decor')
      .send({ texteAlternatif: '  Brins de gypsophile  ' })
      .expect(200);
    expect(decrit.hero.imageDecor.texteAlternatif).toBe('Brins de gypsophile');

    await admin.delete('/api/admin/parametres/images/hero-decor').expect(204);
    await admin
      .patch('/api/admin/parametres/images/hero-decor')
      .send({ texteAlternatif: 'x' })
      .expect(404);
    await request(app.getHttpServer())
      .get('/api/parametres/images/hero-decor')
      .expect(404);
  });

  it('refuse un fichier qui n’est pas une image et un emplacement inconnu', async () => {
    const faux = await admin
      .put('/api/admin/parametres/images/logo')
      .attach('image', Buffer.from('<svg></svg>'), 'logo.png')
      .expect(400);
    expect(faux.body.message).toBe(
      "Le fichier envoyé pour le logo n'est pas une image JPEG, PNG ou WebP valide.",
    );

    const inconnu = await admin
      .put('/api/admin/parametres/images/banniere')
      .attach('image', PNG_1X1, 'x.png')
      .expect(400);
    expect(inconnu.body.message).toContain("« banniere » n'existe pas");
  });
});
