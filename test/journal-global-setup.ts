import mysql from 'mysql2/promise';

const ouvrir = () =>
  mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });

/**
 * Les e2e travaillent sur la vraie base et chaque action y écrit une entrée de journal : on retient
 * la dernière entrée avant les tests et on retire toutes les suivantes après. Une action faite sur
 * l'admin local pendant les tests disparaît donc aussi du journal.
 */
export default async function () {
  process.loadEnvFile('.env');
  const connexion = await ouvrir();
  let dernier = 0;
  try {
    const [lignes] = await connexion.query<mysql.RowDataPacket[]>(
      'SELECT COALESCE(MAX(id), 0) AS dernier FROM journal',
    );
    dernier = Number(lignes[0].dernier);
  } catch {
    // Table pas encore créée : les tests la créent, toutes ses entrées viendront d'eux.
  } finally {
    await connexion.end();
  }

  return async () => {
    const nettoyage = await ouvrir();
    try {
      await nettoyage.query('DELETE FROM journal WHERE id > ?', [dernier]);
    } finally {
      await nettoyage.end();
    }
  };
}
