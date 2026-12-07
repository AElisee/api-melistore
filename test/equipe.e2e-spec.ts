import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource, Like } from 'typeorm';
import { AppModule } from './../src/app.module.js';
import { Administrateur } from './../src/auth/entites/administrateur.entity.js';
import { Role } from './../src/auth/entites/role.entity.js';
import { configurerApplication } from './../src/configurer-application.js';

type Membre = {
  id: number;
  nom: string;
  role: { id: number; nom: string } | null;
  email: string;
  proprietaire: boolean;
  actif: boolean;
  permissions: string[];
};

type RoleEquipe = {
  id: number;
  nom: string;
  permissions: string[];
  nombreMembres: number;
};

type Evenement = {
  action: string;
  resultat: string;
  acteur: { type: string; id: number | null; nom: string | null };
  cible: { type: string; id: string | null; libelle: string | null } | null;
  detail: string | null;
};

// Travaille sur la vraie base : le membre « e2e-equipe-… » et les rôles « Rôle E2E … » sont supprimés à la fin, et les entrées du
// journal écrites pendant les tests le sont par `journal-global-setup.ts`.
describe('Équipe et journal (e2e)', () => {
  let app: NestExpressApplication;
  let proprietaire: ReturnType<typeof request.agent>;
  const suffixe = Date.now().toString(36);
  const email = `e2e-equipe-${suffixe}@exemple.test`;
  const nom = `Membre E2E ${suffixe}`;
  let membre: Membre;
  let role: RoleEquipe;
  let autreRole: RoleEquipe;
  // Session du membre, gardée d'un test à l'autre : la connexion admin est limitée à 5 par minute.
  let session: ReturnType<typeof request.agent>;

  const connecter = async (motDePasse: string, statut = 200) => {
    const agent = request.agent(app.getHttpServer());
    await agent
      .post('/api/admin/auth/sign-in')
      .send({ email, motDePasse })
      .expect(statut);
    return agent;
  };

  const journal = async (requete: Record<string, string>) => {
    const { body } = await proprietaire
      .get('/api/admin/journal')
      .query({ recherche: suffixe, parPage: 100, ...requete })
      .expect(200);
    return (body as { elements: Evenement[] }).elements;
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>({
      bodyParser: false,
    });
    configurerApplication(app);
    await app.init();

    proprietaire = request.agent(app.getHttpServer());
    await proprietaire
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
      .getRepository(Administrateur)
      .delete({ email: Like(`e2e-equipe-%@exemple.test`) });
    await app
      .get(DataSource)
      .getRepository(Role)
      .delete({ nom: Like(`Rôle E2E ${suffixe}%`) });
    await proprietaire.post('/api/admin/auth/sign-out');
    await app.close();
  });

  it('donne toutes les permissions au propriétaire', async () => {
    const { body } = await proprietaire.get('/api/admin/me').expect(200);
    expect(body).toMatchObject({ proprietaire: true });
    expect(body.permissions).toEqual(
      expect.arrayContaining([
        'commandes.annuler',
        'equipe.supprimer',
        'journal.consulter',
      ]),
    );
  });

  it('crée des rôles, chacun avec un nom unique et un modèle de permissions', async () => {
    const { body } = await proprietaire
      .post('/api/admin/equipe/roles')
      .send({ nom: `  Rôle E2E ${suffixe} `, permissions: ['avis.moderer'] })
      .expect(201);
    role = body as RoleEquipe;
    expect(role).toMatchObject({
      nom: `Rôle E2E ${suffixe}`,
      permissions: ['avis.consulter', 'avis.moderer'],
      nombreMembres: 0,
    });
    ({ body: autreRole } = await proprietaire
      .post('/api/admin/equipe/roles')
      .send({ nom: `Rôle E2E ${suffixe} bis`, permissions: [] })
      .expect(201));

    const { body: conflit } = await proprietaire
      .post('/api/admin/equipe/roles')
      .send({ nom: `Rôle E2E ${suffixe}`, permissions: [] })
      .expect(409);
    expect(conflit.message).toContain(`« Rôle E2E ${suffixe} »`);
    const { body: invalide } = await proprietaire
      .post('/api/admin/equipe/roles')
      .send({ nom: ' ', permissions: ['tout'] })
      .expect(400);
    expect(invalide.message).toEqual(
      expect.arrayContaining(['Le nom du rôle est obligatoire.']),
    );

    const { body: renomme } = await proprietaire
      .patch(`/api/admin/equipe/roles/${autreRole.id}`)
      .send({ nom: `Rôle E2E ${suffixe} ter` })
      .expect(200);
    expect(renomme).toMatchObject({ nom: `Rôle E2E ${suffixe} ter` });
    await proprietaire
      .patch(`/api/admin/equipe/roles/${autreRole.id}`)
      .send({ nom: role.nom })
      .expect(409);
    await proprietaire.patch('/api/admin/equipe/roles/0').send({}).expect(404);
  });

  it('ajoute un membre, et refuse une seconde fois la même adresse', async () => {
    const { body } = await proprietaire
      .post('/api/admin/equipe')
      .send({
        nom,
        roleId: role.id,
        email: `  ${email.toUpperCase()} `,
        motDePasse: 'premier-mot-de-passe',
        permissions: ['avis.moderer', 'avis.moderer'],
      })
      .expect(201);
    membre = body as Membre;
    expect(membre).toMatchObject({
      nom,
      role: { id: role.id, nom: role.nom },
      email,
      proprietaire: false,
      actif: true,
      // La consultation du module est ajoutée d'office.
      permissions: ['avis.consulter', 'avis.moderer'],
    });

    const { body: conflit } = await proprietaire
      .post('/api/admin/equipe')
      .send({
        nom,
        roleId: role.id,
        email,
        motDePasse: 'autre-mot-de-passe',
        permissions: [],
      })
      .expect(409);
    expect(conflit.message).toContain(email);

    const { body: roleInconnu } = await proprietaire
      .post('/api/admin/equipe')
      .send({
        nom,
        roleId: 999_999_999,
        email: `e2e-equipe-${suffixe}-autre@exemple.test`,
        motDePasse: 'autre-mot-de-passe',
        permissions: [],
      })
      .expect(404);
    expect(roleInconnu.message).toContain('rôle');

    const { body: invalide } = await proprietaire
      .post('/api/admin/equipe')
      .send({
        nom: '',
        email: 'x',
        motDePasse: 'court',
        permissions: ['tout'],
      })
      .expect(400);
    expect(invalide.message).toEqual(
      expect.arrayContaining([
        'Le nom du membre est obligatoire.',
        'Choisissez le rôle du membre.',
        "L'adresse e-mail n'est pas valide.",
        'Le mot de passe doit contenir au moins 8 caractères.',
      ]),
    );
  });

  it('n’ouvre au membre que les modules et les actions permis, dès sa requête suivante', async () => {
    session = await connecter('premier-mot-de-passe');
    const agent = session;
    await agent.get('/api/admin/avis').expect(200);
    // Modérer, oui ; supprimer, non (l'avis inconnu n'est même pas cherché).
    const { body: suppression } = await agent
      .delete('/api/admin/avis/0')
      .expect(403);
    expect(suppression.message).toContain('« Avis : supprimer »');
    const { body } = await agent.get('/api/admin/commandes').expect(403);
    expect(body.message).toContain('« Commandes : consulter »');
    await agent.get('/api/admin/equipe').expect(403);
    await agent.get('/api/admin/journal').expect(403);

    await proprietaire
      .patch(`/api/admin/equipe/${membre.id}`)
      .send({
        permissions: [
          'commandes.consulter',
          'equipe.consulter',
          'equipe.modifier',
        ],
      })
      .expect(200);
    await agent.get('/api/admin/commandes').expect(200);
    await agent.post('/api/admin/commandes/0/annuler').expect(403);
    await agent.get('/api/admin/avis').expect(403);
    await agent.get('/api/admin/equipe').expect(200);
    await agent
      .post('/api/admin/equipe')
      .send({
        nom,
        roleId: role.id,
        email,
        motDePasse: 'autre-mot-de-passe',
        permissions: [],
      })
      .expect(403);
    await agent.get('/api/admin/equipe/roles').expect(200);
    await agent
      .post('/api/admin/equipe/roles')
      .send({ nom: `Rôle E2E ${suffixe} pirate`, permissions: [] })
      .expect(403);

    // Il gère l'équipe, mais ni le propriétaire ni ses propres droits.
    const { body: proprio } = await proprietaire
      .get('/api/admin/me')
      .expect(200);
    await agent
      .patch(`/api/admin/equipe/${proprio.id}`)
      .send({ nom: 'Pirate' })
      .expect(403);
    await agent
      .patch(`/api/admin/equipe/${membre.id}`)
      .send({ permissions: ['journal.consulter'] })
      .expect(403);
    await agent
      .patch(`/api/admin/equipe/${membre.id}`)
      .send({ roleId: autreRole.id })
      .expect(403);
    await agent.delete(`/api/admin/equipe/${proprio.id}`).expect(403);
    await agent
      .patch(`/api/admin/equipe/${membre.id}`)
      .send({ nom: `${nom} (renommé)` })
      .expect(200);
  });

  it('change le rôle d’un membre sans toucher à ses permissions, et garde un rôle porté', async () => {
    const { body } = await proprietaire
      .patch(`/api/admin/equipe/${membre.id}`)
      .send({ roleId: autreRole.id })
      .expect(200);
    expect(body).toMatchObject({
      role: { id: autreRole.id, nom: `Rôle E2E ${suffixe} ter` },
      permissions: [
        'commandes.consulter',
        'equipe.consulter',
        'equipe.modifier',
      ],
    });

    const { body: roles } = await proprietaire
      .get('/api/admin/equipe/roles')
      .expect(200);
    expect(
      (roles as RoleEquipe[]).find((r) => r.id === autreRole.id),
    ).toMatchObject({ nombreMembres: 1 });

    const { body: refus } = await proprietaire
      .delete(`/api/admin/equipe/roles/${autreRole.id}`)
      .expect(409);
    expect(refus.message).toContain(`${nom} (renommé)`);
  });

  it('suspend un membre : ses sessions ferment et il ne peut plus se connecter', async () => {
    await proprietaire
      .patch(`/api/admin/equipe/${membre.id}`)
      .send({ actif: false })
      .expect(200);
    await session.get('/api/admin/me').expect(401);
    const refus = await request(app.getHttpServer())
      .post('/api/admin/auth/sign-in')
      .send({ email, motDePasse: 'premier-mot-de-passe' })
      .expect(401);
    expect(refus.body.message).toContain('suspendu');

    await proprietaire
      .patch(`/api/admin/equipe/${membre.id}`)
      .send({ actif: true })
      .expect(200);
  });

  it('réinitialise le mot de passe d’un membre, qui le change ensuite lui-même', async () => {
    await proprietaire
      .post(`/api/admin/equipe/${membre.id}/mot-de-passe`)
      .send({ motDePasse: 'deuxieme-mot-de-passe' })
      .expect(204);
    await connecter('premier-mot-de-passe', 401);
    const agent = await connecter('deuxieme-mot-de-passe');

    await agent
      .put('/api/admin/me/password')
      .send({ motDePasseActuel: 'faux', nouveauMotDePasse: 'troisieme-mdp' })
      .expect(403);
    await agent
      .put('/api/admin/me/password')
      .send({
        motDePasseActuel: 'deuxieme-mot-de-passe',
        nouveauMotDePasse: 'troisieme-mdp',
      })
      .expect(204);
    // La session qui a changé le mot de passe reste ouverte.
    await agent.get('/api/admin/me').expect(200);
  });

  it('inscrit chaque action au journal, avec son auteur', async () => {
    const equipe = await journal({ categorie: 'equipe' });
    const actions = equipe.map((e) => e.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'membre.ajoute',
        'membre.modifie',
        'membre.mot-de-passe',
      ]),
    );
    const suspension = equipe.find((e) => e.detail === 'Suspendu');
    expect(suspension).toMatchObject({
      acteur: { type: 'admin' },
      cible: { type: 'membre', id: String(membre.id) },
    });

    const refus = await journal({ resultat: 'echec' });
    expect(refus[0]).toMatchObject({
      action: 'connexion.refusee',
      acteur: { type: 'anonyme', nom: email },
    });

    const parLui = await journal({ membre: String(membre.id) });
    expect(parLui.map((e) => e.action)).toEqual(
      expect.arrayContaining(['connexion.reussie', 'mot-de-passe.modifie']),
    );

    await proprietaire
      .get('/api/admin/journal')
      .query({ du: '2026-12-04', au: '2026-12-03', categorie: 'rien' })
      .expect(400);
  });

  it('supprime un membre, mais jamais le propriétaire ni soi-même', async () => {
    const { body: proprio } = await proprietaire
      .get('/api/admin/me')
      .expect(200);
    await proprietaire.delete(`/api/admin/equipe/${proprio.id}`).expect(403);
    await proprietaire.delete(`/api/admin/equipe/${membre.id}`).expect(204);
    await proprietaire.delete(`/api/admin/equipe/${membre.id}`).expect(404);

    const [suppression] = await journal({ categorie: 'equipe' });
    expect(suppression).toMatchObject({
      action: 'membre.supprime',
      cible: { libelle: `${nom} (renommé)` },
    });
  });

  it('supprime un rôle que plus personne ne porte', async () => {
    await proprietaire
      .delete(`/api/admin/equipe/roles/${autreRole.id}`)
      .expect(204);
    await proprietaire
      .delete(`/api/admin/equipe/roles/${autreRole.id}`)
      .expect(404);
    const actions = (await journal({ categorie: 'equipe' })).map(
      (e) => e.action,
    );
    expect(actions).toEqual(
      expect.arrayContaining(['role.ajoute', 'role.modifie', 'role.supprime']),
    );
  });
});
