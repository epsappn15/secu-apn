import { createClient } from '@tursodatabase/serverless/compat';
import session from 'express-session';

const databaseUrl = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN || undefined;
if (!databaseUrl || !authToken) {
  throw new Error('TURSO_DATABASE_URL et TURSO_AUTH_TOKEN doivent être configurés avant de démarrer SÉCU’APN.');
}

export const turso = createClient({ url: databaseUrl, authToken });

function adaptSql(sql) {
  return String(sql)
    .replace(/\$(\d+)/g, '?$1')
    .replace(/::text\b/gi, '')
    .replace(/\bILIKE\b/gi, 'LIKE')
    .replace(/\bnow\(\)/gi, 'CURRENT_TIMESTAMP')
    .replace(/\s+FOR UPDATE\b/gi, '');
}

function normalizeRows(rows = []) {
  // SQLite/Turso peut restituer le nom historique d'une colonne avec sa casse
  // d'origine (par ex. PASSWORD_HASH). Toute l'API utilise des clés SQL en
  // minuscules : on normalise donc systématiquement les noms de propriétés.
  // Les hashes stockés en BLOB UTF-8 sont convertis en chaîne avant bcrypt.
  return rows.map((row) => {
    const normalized = {};
    for (const [key, rawValue] of Object.entries(row || {})) {
      const normalizedKey = String(key).toLowerCase();
      let value = rawValue;
      if (normalizedKey === 'password_hash' && rawValue instanceof Uint8Array) {
        value = Buffer.from(rawValue).toString('utf8');
      }
      if (normalizedKey === 'role' || normalizedKey === 'status') {
        value = value == null ? value : String(value).trim().toLowerCase();
      }
      normalized[normalizedKey] = value;
    }
    return normalized;
  });
}

async function run(executor, sql, params = []) {
  try {
    const result = await executor.execute({ sql: adaptSql(sql), args: params });
    return {
      rows: normalizeRows(result.rows),
      rowCount: result.rowsAffected,
      rowsAffected: result.rowsAffected,
      lastInsertRowid: result.lastInsertRowid,
    };
  } catch (error) {
    if (error?.code === 'SQLITE_CONSTRAINT_UNIQUE' || /UNIQUE constraint failed/i.test(error?.message || '')) {
      const mapped = new Error(error.message || 'Contrainte unique violée.');
      mapped.code = '23505';
      throw mapped;
    }
    throw error;
  }
}

export async function query(sql, params = []) {
  return run(turso, sql, params);
}

export async function withTransaction(callback) {
  const transaction = await turso.transaction('write');
  const txQuery = (sql, params = []) => run(transaction, sql, params);
  try {
    const result = await callback(txQuery);
    await transaction.commit();
    return result;
  } catch (error) {
    try { await transaction.rollback(); } catch { /* conserve l'erreur initiale */ }
    throw error;
  }
}

async function getTableColumns(tableName) {
  // Les noms de tables sont des constantes internes, jamais des valeurs utilisateur.
  const { rows } = await query(`PRAGMA table_info(${tableName})`);
  const columns = new Map();
  for (const row of rows) {
    // La couche compat Turso peut présenter les clés de colonnes avec une
    // casse différente selon sa version. On recherche explicitement la clé name.
    const entry = Object.entries(row || {}).find(([key]) => key.toLowerCase() === 'name');
    const actualName = entry ? String(entry[1] ?? '') : '';
    if (actualName) columns.set(actualName.toLowerCase(), actualName);
  }
  return columns;
}

async function ensureColumn(tableName, columnName, definition) {
  const columns = await getTableColumns(tableName);
  if (columns.has(columnName.toLowerCase())) return false;

  try {
    await query(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
    console.log(`Migration Turso : colonne ${tableName}.${columnName} ajoutée.`);
    return true;
  } catch (error) {
    // Défense contre le cas observé en production : certaines réponses PRAGMA
    // ne remontent pas les noms attendus ; une colonne déjà présente déclenche
    // alors SQLITE_ERROR. Cette erreur précise est considérée comme succès.
    const message = String(error?.message || '');
    const duplicatePrefix = 'duplicate column name:';
    const duplicateName = message.toLowerCase().split(duplicatePrefix)[1]
      ?.trim().replace(/^[\"']|[\"']$/g, '');
    if (duplicateName === columnName.toLowerCase()) {
      console.log(`Migration Turso : colonne ${tableName}.${columnName} déjà présente, aucune modification nécessaire.`);
      return false;
    }
    throw error;
  }
}

export async function runMigrations() {
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const here = path.dirname(fileURLToPath(import.meta.url));
  const sql = await fs.readFile(path.join(here, 'migrations/001_initial.sql'), 'utf8');
  const statements = sql.split(';').map((part) => part.trim()).filter(Boolean);
  for (const statement of statements) await query(statement);

  // Compatibilité ascendante : l'ajout est idempotent, y compris si PRAGMA
  // ne reflète pas correctement la structure sur une ancienne version Turso.
  await ensureColumn('users', 'password_hash', 'TEXT');
  const userColumns = await getTableColumns('users');

  // Si une ancienne version stockait déjà un hash sous un autre nom, le reprendre
  // uniquement lorsqu'il s'agit clairement d'un hash bcrypt ; ne jamais convertir
  // ni recopier un mot de passe en clair.
  const legacyHashColumn = ['passwordhash', 'hashed_password', 'password_digest', 'pass_hash', 'password']
    .map((name) => userColumns.get(name))
    .find(Boolean);
  if (legacyHashColumn) {
    const quotedColumn = `\"${legacyHashColumn}\"`;
    await query(
      `UPDATE users SET password_hash=${quotedColumn}
       WHERE (password_hash IS NULL OR password_hash='')
         AND substr(${quotedColumn},1,4) IN ('$2a$','$2b$','$2y$')`
    );
  }

  // Même protection pour la version publiée des documents.
  await ensureColumn('documents', 'published_version', 'INTEGER NOT NULL DEFAULT 0');
  await query(`UPDATE documents SET published_version=current_version
               WHERE status='published' AND published_version=0`);
  await query(`CREATE INDEX IF NOT EXISTS document_versions_status_idx
               ON document_versions(status, created_at DESC)`);
  await query(`CREATE INDEX IF NOT EXISTS saved_documents_document_idx
               ON saved_documents(document_id)`);
  console.log('Schéma Turso vérifié (migration v1.3.3 incluse).');
}

export class TursoSessionStore extends session.Store {
  async get(sid, callback) {
    try {
      const { rows } = await query('SELECT sess, expires_at FROM user_sessions WHERE sid=$1', [sid]);
      if (!rows[0]) return callback(null, null);
      if (Number(rows[0].expires_at) <= Date.now()) {
        await query('DELETE FROM user_sessions WHERE sid=$1', [sid]);
        return callback(null, null);
      }
      callback(null, JSON.parse(rows[0].sess));
    } catch (error) { callback(error); }
  }

  async set(sid, sess, callback = () => {}) {
    try {
      const cookieExpiry = sess?.cookie?.expires ? new Date(sess.cookie.expires).getTime() : null;
      const expiresAt = Number.isFinite(cookieExpiry) ? cookieExpiry : Date.now() + 7 * 24 * 60 * 60 * 1000;
      await query(
        `INSERT INTO user_sessions(sid,sess,expires_at) VALUES($1,$2,$3)
         ON CONFLICT(sid) DO UPDATE SET sess=excluded.sess,expires_at=excluded.expires_at`,
        [sid, JSON.stringify(sess), expiresAt]
      );
      await query('DELETE FROM user_sessions WHERE expires_at <= $1', [Date.now()]);
      callback(null);
    } catch (error) { callback(error); }
  }

  async destroy(sid, callback = () => {}) {
    try { await query('DELETE FROM user_sessions WHERE sid=$1', [sid]); callback(null); }
    catch (error) { callback(error); }
  }

  async touch(sid, sess, callback = () => {}) {
    try {
      const cookieExpiry = sess?.cookie?.expires ? new Date(sess.cookie.expires).getTime() : null;
      const expiresAt = Number.isFinite(cookieExpiry) ? cookieExpiry : Date.now() + 7 * 24 * 60 * 60 * 1000;
      await query('UPDATE user_sessions SET expires_at=$1 WHERE sid=$2', [expiresAt, sid]);
      callback(null);
    } catch (error) { callback(error); }
  }
}
