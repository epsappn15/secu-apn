import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { query, withTransaction, runMigrations, TursoSessionStore } from './db.js';

const app = express();
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const storageDir = process.env.FILE_STORAGE_DIR || path.join(root, 'data', 'documents');
fs.mkdirSync(storageDir, { recursive: true });
const maxBytes = Math.max(1, Number(process.env.MAX_UPLOAD_MB || 20)) * 1024 * 1024;
if (process.env.NODE_ENV === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error('SESSION_SECRET doit être configuré en production avec au moins 32 caractères aléatoires.');
}
const sessionSecret = process.env.SESSION_SECRET || 'local-development-only-change-this-secret';
const allowedActivities = new Set([
  'Randonnée', 'VTT', 'Escalade', 'Canoë-kayak', 'Course d’orientation',
  'Voile', 'Stand Up Paddle', 'Autres activités de pleine nature'
]);
const allowedResourceTypes = new Set([
  'Fiche pratique', 'Fiche réflexe', 'Protocole', 'Fiche technique',
  'Support pédagogique', 'Réglementation', 'Retour d’expérience'
]);

app.set('trust proxy', 1);
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'same-site' },
  contentSecurityPolicy: false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));
app.use(express.json({ limit: '1mb' }));
app.use(session({
  name: 'secuapn.sid',
  store: new TursoSessionStore(),
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

// Contrôle Origin sur les requêtes qui modifient l'état (défense CSRF complémentaire).
app.use((req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) || !req.get('origin')) return next();
  try {
    const expected = process.env.PUBLIC_BASE_URL
      ? new URL(process.env.PUBLIC_BASE_URL).origin
      : `${req.protocol}://${req.get('host')}`;
    if (new URL(req.get('origin')).origin !== expected) {
      return res.status(403).json({ error: 'Origine de requête non autorisée.' });
    }
    next();
  } catch {
    return res.status(403).json({ error: 'Origine de requête invalide.' });
  }
});

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: true, legacyHeaders: false });
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, storageDir),
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}.pdf`)
  }),
  limits: { fileSize: maxBytes, files: 1 },
  fileFilter: (_req, file, cb) => {
    const looksLikePdf = file.mimetype === 'application/pdf' || path.extname(file.originalname).toLowerCase() === '.pdf';
    cb(looksLikePdf ? null : new Error('Seuls les fichiers PDF sont acceptés.'), looksLikePdf);
  }
});

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const safeFilename = (name) => path.basename(String(name || 'document.pdf')).replace(/[\r\n"\\/]/g, '_').slice(0, 180) || 'document.pdf';
async function verifyPdfFile(file) {
  const handle = await fs.promises.open(file.path, 'r');
  try {
    const buffer = Buffer.alloc(5);
    const { bytesRead } = await handle.read(buffer, 0, 5, 0);
    return bytesRead === 5 && buffer.toString('ascii') === '%PDF-';
  } finally { await handle.close(); }
}
async function removeUpload(file) {
  if (file?.path) await fs.promises.unlink(file.path).catch(() => {});
}
async function currentUser(req) {
  if (!req.session.userId) return null;
  const { rows } = await query(
    'SELECT id,email,display_name,organization,role,status,created_at FROM users WHERE id=$1',
    [req.session.userId]
  );
  return rows[0] || null;
}
const requireAuth = asyncRoute(async (req, res, next) => {
  req.user = await currentUser(req);
  if (!req.user) return res.status(401).json({ error: 'Connexion requise.' });
  if (req.user.status !== 'approved') return res.status(403).json({ error: 'Compte en attente de validation ou suspendu.' });
  next();
});
const requireStaff = (req, res, next) => {
  if (!['admin', 'moderator'].includes(req.user?.role)) return res.status(403).json({ error: 'Droits de modération requis.' });
  next();
};
const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Droits administrateur requis.' });
  next();
};
async function audit(actor, action, type, id, detail = {}) {
  await query(
    'INSERT INTO audit_log(actor_id,action,entity_type,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
    [actor || null, action, type, String(id), JSON.stringify(detail)]
  );
}
async function notify(userId, title, body, docId = null) {
  await query('INSERT INTO notifications(user_id,title,body,document_id) VALUES($1,$2,$3,$4)', [userId, title, body, docId]);
}
async function notifyFollowers(documentId, ownerId, title, body) {
  const { rows } = await query('SELECT user_id FROM saved_documents WHERE document_id=$1 AND user_id<>$2', [documentId, ownerId]);
  for (const row of rows) await notify(row.user_id, title, body, documentId);
}
function documentFilePath(storedFilename) {
  return path.join(storageDir, path.basename(String(storedFilename || '')));
}

app.get('/api/health', asyncRoute(async (_req, res) => {
  await query('SELECT 1');
  res.json({ ok: true, service: 'secu-apn-api', database: 'connected', version: '1.4.2' });
}));

// 1. Comptes, inscription et validation par l'administration.
app.post('/api/auth/register', authLimiter, asyncRoute(async (req, res) => {
  const { email, password, displayName, organization } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(displayName || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !cleanName || String(password || '').length < 12) {
    return res.status(400).json({ error: 'Renseignez un nom, un e-mail valide et un mot de passe de 12 caractères minimum.' });
  }
  if (cleanName.length > 120 || String(organization || '').length > 160) {
    return res.status(400).json({ error: 'Le nom ou la structure dépasse la longueur autorisée.' });
  }
  const hash = await bcrypt.hash(password, 12);
  try {
    await query(
      'INSERT INTO users(email,password_hash,display_name,organization) VALUES($1,$2,$3,$4)',
      [cleanEmail, hash, cleanName, String(organization || '').trim()]
    );
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Cette adresse e-mail possède déjà un compte.' });
    throw error;
  }
  res.status(201).json({ message: 'Demande enregistrée. Un administrateur doit valider votre compte avant votre première connexion.' });
}));

function isValidBcryptHash(value) {
  return typeof value === 'string' && value.length === 60 && /^\$2[aby]\$\d{2}\$/.test(value);
}

async function findLoginUser(email) {
  // Même comparaison normalisée que le bootstrap Render. L'ordre favorise
  // un compte ayant déjà un hash utilisable et évite de choisir une ancienne
  // ligne en double (casse différente) sur les bases héritées.
  const { rows } = await query(
    `SELECT * FROM users WHERE lower(trim(email))=$1
     ORDER BY CASE WHEN password_hash IS NOT NULL AND trim(password_hash)<>'' THEN 0 ELSE 1 END,
              CASE WHEN role='admin' THEN 0 ELSE 1 END, id ASC LIMIT 1`,
    [email]
  );
  return rows[0] || null;
}

async function repairConfiguredAdminAtLogin(email, password) {
  const configuredEmail = String(process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  const configuredPassword = String(process.env.BOOTSTRAP_ADMIN_PASSWORD || '');
  const displayName = String(process.env.BOOTSTRAP_ADMIN_NAME || 'Nicolas Hayer').trim().slice(0, 120) || 'Nicolas Hayer';

  // La réparation à la connexion n'est permise que si l'utilisateur fournit
  // exactement le secret long défini par le propriétaire dans Render.
  if (!configuredEmail || email !== configuredEmail || !configuredPassword || password !== configuredPassword || password.length < 16) {
    return null;
  }

  const passwordHash = await bcrypt.hash(configuredPassword, 12);
  const { rows: matches } = await query(
    'SELECT id FROM users WHERE lower(trim(email))=$1 ORDER BY id ASC',
    [email]
  );

  if (matches.length) {
    // Les bases héritées peuvent contenir plusieurs lignes pour la même
    // adresse (ancienne contrainte sensible à la casse). On les répare toutes
    // sans supprimer de comptes ni leurs documents associés.
    await query(
      `UPDATE users SET password_hash=$1, role='admin', status='approved',
       approved_at=COALESCE(approved_at,CURRENT_TIMESTAMP), approved_by=NULL,
       display_name=CASE WHEN display_name IS NULL OR trim(display_name)='' THEN $2 ELSE display_name END
       WHERE lower(trim(email))=$3`,
      [passwordHash, displayName, email]
    );
  } else {
    await query(
      `INSERT INTO users(email,password_hash,display_name,role,status,approved_at,approved_by)
       VALUES($1,$2,$3,'admin','approved',CURRENT_TIMESTAMP,NULL)
       ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash,
       display_name=excluded.display_name,role='admin',status='approved',
       approved_at=CURRENT_TIMESTAMP,approved_by=NULL`,
      [email, passwordHash, displayName]
    );
  }

  const user = await findLoginUser(email);
  if (!isValidBcryptHash(user?.password_hash) || user?.role !== 'admin' || user?.status !== 'approved') {
    throw new Error('La récupération administrateur a été demandée mais sa vérification après écriture a échoué. Vérifiez la table users dans Turso et les variables BOOTSTRAP_ADMIN_* dans Render.');
  }
  console.log(`Authentification administrateur vérifiée depuis les variables Render (${matches.length || 1} ligne(s) concernée(s)).`);
  return user;
}

app.post('/api/auth/login', authLimiter, asyncRoute(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  let user = await findLoginUser(email);

  // Si les identifiants saisis correspondent exactement aux secrets bootstrap
  // du propriétaire dans Render, ce chemin corrige aussi les anciennes lignes
  // sans hash. Il couvre le cas où l'initialisation au démarrage a ciblé une
  // autre ligne portant la même adresse avec une casse différente.
  const bootstrapEmail = String(process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  const bootstrapPassword = String(process.env.BOOTSTRAP_ADMIN_PASSWORD || '');
  if (email === bootstrapEmail && password && password === bootstrapPassword && password.length >= 16) {
    user = await repairConfiguredAdminAtLogin(email, password);
  }

  if (!user) return res.status(401).json({ error: 'Identifiants incorrects.' });
  const storedPasswordHash = typeof user.password_hash === 'string' ? user.password_hash : '';
  if (!isValidBcryptHash(storedPasswordHash)) {
    console.warn(`Connexion refusée : hash bcrypt absent ou invalide pour le compte utilisateur id=${user.id}.`);
    return res.status(401).json({ error: 'Ce compte doit être réinitialisé par l’administrateur avant de pouvoir se connecter. Vérifiez les paramètres de création du compte administrateur dans Render.' });
  }
  let passwordMatches = false;
  try {
    passwordMatches = await bcrypt.compare(password, storedPasswordHash);
  } catch (error) {
    console.error('Échec de vérification du mot de passe : hash stocké invalide.', error?.message || error);
  }
  if (!passwordMatches) return res.status(401).json({ error: 'Identifiants incorrects.' });
  if (user.status === 'pending') return res.status(403).json({ error: 'Votre demande est enregistrée et attend la validation de l’équipe SÉCU’APN.' });
  if (user.status !== 'approved') return res.status(403).json({ error: 'Ce compte est suspendu ou refusé. Contactez l’administration.' });

  req.session.regenerate((error) => {
    if (error) return res.status(500).json({ error: 'Impossible d’ouvrir la session.' });
    req.session.userId = user.id;
    req.session.save((saveError) => {
      if (saveError) return res.status(500).json({ error: 'Impossible d’enregistrer la session.' });
      res.json({ user: { id: user.id, email: user.email, displayName: user.display_name, organization: user.organization, role: user.role, status: user.status } });
    });
  });
}));

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) return res.status(500).json({ error: 'Impossible de fermer la session.' });
    res.clearCookie('secuapn.sid', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' });
    res.json({ ok: true });
  });
});

app.get('/api/auth/me', asyncRoute(async (req, res) => {
  const user = await currentUser(req);
  if (!user) return res.json({ user: null });
  res.json({ user: {
    id: user.id, email: user.email, displayName: user.display_name,
    organization: user.organization, role: user.role, status: user.status, createdAt: user.created_at
  } });
}));

// 2. Bibliothèque : seule la dernière version validée est exposée publiquement.
app.get('/api/documents', asyncRoute(async (req, res) => {
  const activity = req.query.activity && req.query.activity !== 'Toutes' ? String(req.query.activity) : null;
  const search = String(req.query.q || '').trim().slice(0, 120) || null;
  const { rows } = await query(
    `SELECT d.id,d.title,d.summary,d.activity,d.resource_type,d.published_version AS current_version,
      d.published_at,d.updated_at,u.display_name AS author,
      (SELECT COUNT(*) FROM document_versions vx WHERE vx.document_id=d.id AND vx.status='published') AS version_count
     FROM documents d JOIN users u ON u.id=d.owner_id
     WHERE d.status='published' AND d.published_version>0
       AND ($1 IS NULL OR d.activity=$1)
       AND ($2 IS NULL OR (LOWER(d.title) LIKE '%'||LOWER($2)||'%' OR LOWER(d.summary) LIKE '%'||LOWER($2)||'%'))
     ORDER BY d.updated_at DESC LIMIT 200`,
    [activity, search]
  );
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  res.json({ documents: rows });
}));

app.get('/api/documents/:id', asyncRoute(async (req, res) => {
  const { rows } = await query(
    `SELECT d.id,d.title,d.summary,d.activity,d.resource_type,d.published_version AS current_version,d.published_at,
      v.original_filename,v.mime_type,v.file_size,u.display_name AS author
     FROM documents d JOIN document_versions v ON v.document_id=d.id AND v.version_number=d.published_version
     JOIN users u ON u.id=d.owner_id WHERE d.id=$1 AND d.status='published' AND d.published_version>0`,
    [req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Document introuvable.' });
  res.json({ document: rows[0] });
}));

app.get('/api/documents/:id/history', asyncRoute(async (req, res) => {
  const { rows: docs } = await query('SELECT id,owner_id,title,published_version,status FROM documents WHERE id=$1', [req.params.id]);
  const doc = docs[0];
  if (!doc || doc.published_version < 1) return res.status(404).json({ error: 'Document introuvable.' });
  const user = await currentUser(req);
  const canSeePending = user && (Number(user.id) === Number(doc.owner_id) || ['admin', 'moderator'].includes(user.role));
  const sql = canSeePending
    ? `SELECT id,version_number,original_filename,file_size,change_note,status,created_at,reviewed_at
       FROM document_versions WHERE document_id=$1 ORDER BY version_number DESC`
    : `SELECT id,version_number,original_filename,file_size,change_note,status,created_at,reviewed_at
       FROM document_versions WHERE document_id=$1 AND status='published' ORDER BY version_number DESC`;
  const { rows } = await query(sql, [req.params.id]);
  res.json({ versions: rows });
}));

app.get('/f/:id', asyncRoute(async (req, res) => {
  const { rows } = await query(
    `SELECT d.id,d.title,d.summary,d.activity,d.resource_type,d.published_version,
      d.published_at,u.display_name AS author FROM documents d JOIN users u ON u.id=d.owner_id
     WHERE d.id=$1 AND d.status='published' AND d.published_version>0`,
    [req.params.id]
  );
  const doc = rows[0];
  if (!doc) return res.status(404).send('Fiche SÉCU’APN introuvable ou non publiée.');
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  res.type('html').send(`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#173f39"><title>${esc(doc.title)} — SÉCU’APN</title><body style="font:16px system-ui;background:#f5f7f5;color:#1b302b;padding:24px;max-width:720px;margin:40px auto"><header style="background:#173f39;color:white;padding:24px;border-radius:16px"><b>SÉCU’APN</b><p>La sécurité se partage.</p></header><main style="background:white;padding:24px;border-radius:16px;margin-top:16px"><small>${esc(doc.activity)} · ${esc(doc.resource_type)} · Version ${esc(doc.published_version)}</small><h1>${esc(doc.title)}</h1><p>${esc(doc.summary)}</p><p>Ressource publiée le ${new Date(doc.published_at).toLocaleDateString('fr-FR')} · Auteur : ${esc(doc.author)}</p><a style="display:inline-block;background:#173f39;color:white;padding:12px 16px;border-radius:8px;text-decoration:none" href="/api/documents/${encodeURIComponent(doc.id)}/download?version=${doc.published_version}">Consulter / télécharger le PDF</a></main><p style="color:#64756c;font-size:12px">Vérifiez toujours la date de publication et les consignes officielles applicables à votre activité.</p></body></html>`);
}));

app.get('/api/documents/:id/download', asyncRoute(async (req, res) => {
  const requestedVersion = req.query.version ? Number(req.query.version) : null;
  const { rows } = await query(
    `SELECT d.published_version,v.version_number,v.stored_filename,v.original_filename
     FROM documents d JOIN document_versions v ON v.document_id=d.id
     WHERE d.id=$1 AND d.status='published' AND d.published_version>0
       AND v.status='published' AND v.version_number=COALESCE($2,d.published_version)`,
    [req.params.id, Number.isInteger(requestedVersion) && requestedVersion > 0 ? requestedVersion : null]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Fichier indisponible.' });
  const filePath = documentFilePath(rows[0].stored_filename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Fichier absent du stockage persistant. Contactez l’administration.' });
  res.set({ 'Content-Type': 'application/pdf', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=0, must-revalidate' });
  res.download(filePath, safeFilename(rows[0].original_filename));
}));

// Dépôt initial d'une fiche.
app.post('/api/documents', requireAuth, upload.single('file'), asyncRoute(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Un PDF est obligatoire.' });
  if (!(await verifyPdfFile(req.file))) {
    await removeUpload(req.file);
    return res.status(415).json({ error: 'Le fichier transmis ne possède pas une signature PDF valide.' });
  }
  const title = String(req.body.title || '').trim();
  const summary = String(req.body.summary || '').trim();
  const activity = String(req.body.activity || '');
  const resourceType = String(req.body.resourceType || 'Fiche pratique');
  if (!title || !summary || title.length > 160 || summary.length > 3000 || !allowedActivities.has(activity) || !allowedResourceTypes.has(resourceType)) {
    await removeUpload(req.file);
    return res.status(400).json({ error: 'Informations incomplètes ou valeur d’activité/type invalide.' });
  }
  const id = crypto.randomUUID();
  try {
    await withTransaction(async (tx) => {
      await tx(
        `INSERT INTO documents(id,owner_id,title,summary,activity,resource_type,current_version,published_version)
         VALUES($1,$2,$3,$4,$5,$6,1,0)`,
        [id, req.user.id, title, summary, activity, resourceType]
      );
      await tx(
        `INSERT INTO document_versions(document_id,version_number,original_filename,stored_filename,mime_type,file_size,change_note,submitted_by)
         VALUES($1,1,$2,$3,'application/pdf',$4,$5,$6)`,
        [id, safeFilename(req.file.originalname), path.basename(req.file.path), req.file.size, 'Première version', req.user.id]
      );
    });
  } catch (error) {
    await removeUpload(req.file);
    throw error;
  }
  await audit(req.user.id, 'document_submitted', 'document', id, { version: 1 });
  res.status(201).json({ message: 'Document transmis à la modération.', id });
}));

// Dépôt d'une nouvelle version sans retirer la version publique pendant sa modération.
app.post('/api/documents/:id/versions', requireAuth, upload.single('file'), asyncRoute(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Un PDF est obligatoire.' });
  if (!(await verifyPdfFile(req.file))) {
    await removeUpload(req.file);
    return res.status(415).json({ error: 'Le fichier transmis ne possède pas une signature PDF valide.' });
  }
  const { rows } = await query('SELECT * FROM documents WHERE id=$1', [req.params.id]);
  const doc = rows[0];
  if (!doc) { await removeUpload(req.file); return res.status(404).json({ error: 'Document introuvable.' }); }
  if (Number(doc.owner_id) !== Number(req.user.id) && req.user.role !== 'admin') {
    await removeUpload(req.file);
    return res.status(403).json({ error: 'Seul le déposant ou un administrateur peut proposer une nouvelle version.' });
  }
  const changeNote = String(req.body.changeNote || '').trim().slice(0, 1000);
  if (!changeNote) { await removeUpload(req.file); return res.status(400).json({ error: 'Indiquez les changements apportés à cette version.' }); }
  const nextVersion = Number(doc.current_version || 0) + 1;
  try {
    await withTransaction(async (tx) => {
      await tx(
        `INSERT INTO document_versions(document_id,version_number,original_filename,stored_filename,mime_type,file_size,change_note,submitted_by)
         VALUES($1,$2,$3,$4,'application/pdf',$5,$6,$7)`,
        [doc.id, nextVersion, safeFilename(req.file.originalname), path.basename(req.file.path), req.file.size, changeNote, req.user.id]
      );
      await tx('UPDATE documents SET current_version=$1,updated_at=CURRENT_TIMESTAMP WHERE id=$2', [nextVersion, doc.id]);
    });
  } catch (error) {
    await removeUpload(req.file);
    throw error;
  }
  await audit(req.user.id, 'document_version_submitted', 'document', doc.id, { version: nextVersion });
  res.status(201).json({ message: `Version ${nextVersion} transmise à la modération. La version publique actuelle reste disponible.`, version: nextVersion });
}));



// Mise à jour des métadonnées d'une fiche publiée ou en cours : le PDF et ses
// versions ne changent pas. Le déposant ou un administrateur peut corriger
// le titre, le résumé/commentaire public, l'activité et le type de ressource.
app.put('/api/documents/:id', requireAuth, asyncRoute(async (req, res) => {
  const { rows: existingRows } = await query(
    'SELECT id,owner_id,title,status,published_version FROM documents WHERE id=$1',
    [req.params.id]
  );
  const existing = existingRows[0];
  if (!existing) return res.status(404).json({ error: 'Document introuvable.' });
  if (Number(existing.owner_id) !== Number(req.user.id) && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Seul le déposant ou un administrateur peut modifier cette fiche.' });
  }
  if (existing.status === 'archived') return res.status(409).json({ error: 'Cette fiche est supprimée de la bibliothèque et ne peut plus être modifiée.' });

  const title = String(req.body?.title || '').trim();
  const summary = String(req.body?.summary || '').trim();
  const activity = String(req.body?.activity || '');
  const resourceType = String(req.body?.resourceType || '');
  if (!title || !summary || title.length > 160 || summary.length > 3000 ||
      !allowedActivities.has(activity) || !allowedResourceTypes.has(resourceType)) {
    return res.status(400).json({ error: 'Vérifiez le titre, le résumé/commentaire, l’activité et le type de ressource.' });
  }

  await query(
    `UPDATE documents SET title=$1,summary=$2,activity=$3,resource_type=$4,updated_at=CURRENT_TIMESTAMP WHERE id=$5`,
    [title, summary, activity, resourceType, req.params.id]
  );
  await audit(req.user.id, 'document_metadata_updated', 'document', req.params.id, {
    title, activity, resourceType, published: Number(existing.published_version || 0) > 0
  });
  if (Number(existing.published_version || 0) > 0) {
    await notifyFollowers(req.params.id, Number(existing.owner_id), 'Fiche documentaire mise à jour', `Les informations de la fiche « ${title} » ont été mises à jour.`);
  }
  res.json({ ok: true, message: 'Les informations de la fiche ont été mises à jour.' });
}));

// Suppression définitive d'une fiche à la demande de son déposant ou d'un
// administrateur. Les événements et fichiers associés sont retirés ; une
// trace d'audit non sensible est conservée.
app.delete('/api/documents/:id', requireAuth, asyncRoute(async (req, res) => {
  const { rows: docs } = await query(
    'SELECT id,owner_id,title,published_version FROM documents WHERE id=$1',
    [req.params.id]
  );
  const doc = docs[0];
  if (!doc) return res.status(404).json({ error: 'Document introuvable.' });
  if (Number(doc.owner_id) !== Number(req.user.id) && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Seul le déposant ou un administrateur peut supprimer cette fiche.' });
  }
  const { rows: files } = await query(
    'SELECT stored_filename FROM document_versions WHERE document_id=$1', [doc.id]
  );
  await withTransaction(async (tx) => {
    await tx('DELETE FROM moderation_events WHERE document_id=$1', [doc.id]);
    await tx('DELETE FROM notifications WHERE document_id=$1', [doc.id]);
    await tx('DELETE FROM saved_documents WHERE document_id=$1', [doc.id]);
    await tx('DELETE FROM document_versions WHERE document_id=$1', [doc.id]);
    await tx('DELETE FROM documents WHERE id=$1', [doc.id]);
    await tx(
      'INSERT INTO audit_log(actor_id,action,entity_type,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
      [req.user.id, 'document_deleted', 'document', String(doc.id), JSON.stringify({ title: doc.title, hadPublishedVersion: Number(doc.published_version || 0) > 0 })]
    );
  });
  await Promise.all(files.map((item) => fs.promises.unlink(documentFilePath(item.stored_filename)).catch(() => {})));
  res.json({ ok: true, message: `La fiche « ${doc.title} » et ses fichiers ont été supprimés.` });
}));

// Suivi des fiches : les abonnés reçoivent une notification interne lorsqu'une nouvelle version est validée.
app.get('/api/me/followed', requireAuth, asyncRoute(async (req, res) => {
  const { rows } = await query(
    `SELECT d.id,d.title,d.summary,d.activity,d.resource_type,d.published_version AS current_version,d.published_at,
      u.display_name AS author
     FROM saved_documents s JOIN documents d ON d.id=s.document_id JOIN users u ON u.id=d.owner_id
     WHERE s.user_id=$1 AND d.status='published' AND d.published_version>0 ORDER BY s.created_at DESC`,
    [req.user.id]
  );
  res.json({ documents: rows });
}));
app.post('/api/documents/:id/follow', requireAuth, asyncRoute(async (req, res) => {
  const { rows } = await query('SELECT id FROM documents WHERE id=$1 AND status=\'published\' AND published_version>0', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Document publié introuvable.' });
  await query('INSERT INTO saved_documents(user_id,document_id) VALUES($1,$2) ON CONFLICT(user_id,document_id) DO NOTHING', [req.user.id, req.params.id]);
  res.json({ ok: true, following: true });
}));
app.delete('/api/documents/:id/follow', requireAuth, asyncRoute(async (req, res) => {
  await query('DELETE FROM saved_documents WHERE user_id=$1 AND document_id=$2', [req.user.id, req.params.id]);
  res.json({ ok: true, following: false });
}));

// Espace personnel : documents déposés et versions en cours.
app.get('/api/me/documents', requireAuth, asyncRoute(async (req, res) => {
  const { rows } = await query(
    `SELECT d.id,d.title,d.summary,d.activity,d.resource_type,d.status,d.current_version,d.published_version,
      d.updated_at,d.published_at,
      (SELECT v.status FROM document_versions v WHERE v.document_id=d.id ORDER BY v.version_number DESC LIMIT 1) AS latest_version_status,
      (SELECT v.change_note FROM document_versions v WHERE v.document_id=d.id ORDER BY v.version_number DESC LIMIT 1) AS latest_change_note
     FROM documents d WHERE d.owner_id=$1 ORDER BY d.updated_at DESC`,
    [req.user.id]
  );
  res.json({ documents: rows });
}));

// Tableau de bord administrateur : indicateurs de pilotage et activité récente.
app.get('/api/admin/overview', requireAuth, requireAdmin, asyncRoute(async (_req, res) => {
  const [users, documents, versions, moderation] = await Promise.all([
    query(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END) AS approved,
      SUM(CASE WHEN status='suspended' THEN 1 ELSE 0 END) AS suspended,
      SUM(CASE WHEN role='moderator' THEN 1 ELSE 0 END) AS moderators
      FROM users`),
    query(`SELECT COUNT(*) AS total,
      SUM(CASE WHEN status='published' AND published_version>0 THEN 1 ELSE 0 END) AS published,
      SUM(CASE WHEN status IN ('pending_review','changes_requested') THEN 1 ELSE 0 END) AS awaiting_review
      FROM documents`),
    query(`SELECT COUNT(*) AS total FROM document_versions`),
    query(`SELECT COUNT(*) AS pending FROM document_versions WHERE status='pending_review'`)
  ]);
  res.json({
    stats: {
      totalUsers: Number(users.rows[0]?.total || 0),
      pendingUsers: Number(users.rows[0]?.pending || 0),
      approvedUsers: Number(users.rows[0]?.approved || 0),
      suspendedUsers: Number(users.rows[0]?.suspended || 0),
      moderators: Number(users.rows[0]?.moderators || 0),
      totalDocuments: Number(documents.rows[0]?.total || 0),
      publishedDocuments: Number(documents.rows[0]?.published || 0),
      awaitingReview: Number(moderation.rows[0]?.pending || 0),
      totalVersions: Number(versions.rows[0]?.total || 0)
    }
  });
}));

app.get('/api/admin/documents', requireAuth, requireAdmin, asyncRoute(async (_req, res) => {
  const { rows } = await query(
    `SELECT d.id,d.owner_id,d.title,d.summary,d.activity,d.resource_type,d.status,
      d.current_version,d.published_version,d.created_at,d.updated_at,d.published_at,
      u.display_name AS author,u.email AS author_email,
      (SELECT COUNT(*) FROM document_versions v WHERE v.document_id=d.id) AS version_count,
      (SELECT v.status FROM document_versions v WHERE v.document_id=d.id ORDER BY v.version_number DESC LIMIT 1) AS latest_version_status
     FROM documents d JOIN users u ON u.id=d.owner_id
     ORDER BY CASE WHEN d.status='published' THEN 0 WHEN d.status='pending_review' THEN 1 ELSE 2 END,
       d.updated_at DESC LIMIT 500`
  );
  res.json({ documents: rows });
}));

app.get('/api/admin/audit', requireAuth, requireAdmin, asyncRoute(async (_req, res) => {
  const { rows } = await query(
    `SELECT a.id,a.action,a.entity_type,a.entity_id,a.detail,a.created_at,
      u.display_name AS actor_name,u.email AS actor_email
     FROM audit_log a LEFT JOIN users u ON u.id=a.actor_id
     ORDER BY a.created_at DESC,a.id DESC LIMIT 60`
  );
  res.json({ events: rows });
}));

// 1. Administration des comptes.
app.get('/api/admin/users', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const status = ['pending', 'approved', 'rejected', 'suspended'].includes(String(req.query.status)) ? String(req.query.status) : null;
  const { rows } = await query(
    `SELECT id,email,display_name,organization,role,status,created_at,approved_at
     FROM users WHERE ($1 IS NULL OR status=$1) ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END,created_at DESC LIMIT 500`,
    [status]
  );
  res.json({ users: rows });
}));
app.post('/api/admin/users/:id/status', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const status = String(req.body?.status || '');
  if (!['approved', 'rejected', 'suspended', 'pending'].includes(status)) return res.status(400).json({ error: 'Statut de compte invalide.' });
  if (Number(req.params.id) === Number(req.user.id) && status !== 'approved') return res.status(400).json({ error: 'Vous ne pouvez pas suspendre ou refuser votre propre compte.' });
  const { rows } = await query(
    `UPDATE users SET status=$1,approved_at=CASE WHEN $1='approved' THEN CURRENT_TIMESTAMP ELSE NULL END,
      approved_by=CASE WHEN $1='approved' THEN $2 ELSE NULL END WHERE id=$3 AND role<>'admin' RETURNING id,email,status`,
    [status, req.user.id, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Compte introuvable ou compte administrateur non modifiable depuis cet écran.' });
  await audit(req.user.id, `user_${status}`, 'user', req.params.id);
  if (status === 'approved') await notify(Number(req.params.id), 'Compte validé', 'Votre compte SÉCU’APN est validé. Vous pouvez désormais déposer des ressources.');
  if (status === 'rejected' || status === 'suspended') await notify(Number(req.params.id), 'Mise à jour de votre compte', `Le statut de votre compte est désormais : ${status}.`);
  res.json({ ok: true, user: rows[0] });
}));
app.post('/api/admin/users/:id/role', requireAuth, requireAdmin, asyncRoute(async (req, res) => {
  const role = String(req.body?.role || '');
  if (!['educator', 'moderator'].includes(role)) return res.status(400).json({ error: 'Rôle invalide. Le rôle administrateur ne peut pas être attribué depuis cette interface.' });
  const { rows } = await query('UPDATE users SET role=$1 WHERE id=$2 AND role<>\'admin\' RETURNING id,email,role', [role, req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Compte introuvable ou administrateur protégé.' });
  await audit(req.user.id, 'user_role_changed', 'user', req.params.id, { role });
  res.json({ ok: true, user: rows[0] });
}));

// 2. File de modération : toutes les versions en attente, pas seulement les nouveaux documents.
app.get('/api/admin/pending', requireAuth, requireStaff, asyncRoute(async (_req, res) => {
  const { rows } = await query(
    `SELECT d.id AS document_id,d.title,d.summary,d.activity,d.resource_type,d.status AS document_status,
      d.published_version,u.email,u.display_name,v.id AS version_id,v.version_number,v.original_filename,
      v.file_size,v.change_note,v.created_at
     FROM document_versions v JOIN documents d ON d.id=v.document_id JOIN users u ON u.id=d.owner_id
     WHERE v.status='pending_review' ORDER BY v.created_at ASC`
  );
  res.json({ documents: rows });
}));
app.get('/api/admin/versions/:versionId/preview', requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const { rows } = await query(
    `SELECT v.stored_filename,v.original_filename FROM document_versions v WHERE v.id=$1`,
    [req.params.versionId]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Version introuvable.' });
  const filePath = documentFilePath(rows[0].stored_filename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'PDF absent du stockage persistant.' });
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(safeFilename(rows[0].original_filename))}`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store'
  });
  res.sendFile(filePath);
}));

app.post('/api/admin/versions/:versionId/review', requireAuth, requireStaff, asyncRoute(async (req, res) => {
  const decision = String(req.body?.decision || '');
  const note = String(req.body?.note || '').trim().slice(0, 1500);
  if (!['published', 'rejected', 'changes_requested'].includes(decision)) return res.status(400).json({ error: 'Décision invalide.' });
  if (decision !== 'published' && !note) return res.status(400).json({ error: 'Ajoutez un commentaire pour expliquer le refus ou les corrections demandées.' });
  const review = await withTransaction(async (tx) => {
    const { rows } = await tx(
      `SELECT v.id AS version_id,v.version_number,v.status AS version_status,d.id AS document_id,
        d.owner_id,d.title,d.published_version,d.current_version,d.status AS document_status
       FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=$1`,
      [req.params.versionId]
    );
    const item = rows[0];
    if (!item || item.version_status !== 'pending_review') return { notFound: true };
    if (decision === 'published' && Number(item.version_number) < Number(item.current_version)) return { stale: true };
    await tx('UPDATE document_versions SET status=$1,reviewed_by=$2,reviewed_at=CURRENT_TIMESTAMP WHERE id=$3', [decision, req.user.id, item.version_id]);
    if (decision === 'published') {
      await tx(
        `UPDATE documents SET status='published',published_version=$1,
          published_at=COALESCE(published_at,CURRENT_TIMESTAMP),updated_at=CURRENT_TIMESTAMP WHERE id=$2`,
        [item.version_number, item.document_id]
      );
    } else if (Number(item.published_version || 0) < 1) {
      await tx('UPDATE documents SET status=$1,updated_at=CURRENT_TIMESTAMP WHERE id=$2', [decision, item.document_id]);
    } else {
      await tx('UPDATE documents SET updated_at=CURRENT_TIMESTAMP WHERE id=$1', [item.document_id]);
    }
    await tx(
      'INSERT INTO moderation_events(document_id,version_id,moderator_id,action,note) VALUES($1,$2,$3,$4,$5)',
      [item.document_id, item.version_id, req.user.id, decision, note || null]
    );
    return { ...item, decision, note };
  });
  if (review.notFound) return res.status(404).json({ error: 'Version en attente introuvable.' });
  if (review.stale) return res.status(409).json({ error: 'Une version plus récente est déjà déposée. Examinez la dernière version pour éviter de publier un document obsolète.' });
  const decisionText = decision === 'published' ? 'publiée' : decision === 'rejected' ? 'refusée' : 'à corriger';
  await notify(review.owner_id, 'Décision de modération', `La version ${review.version_number} de « ${review.title} » a été ${decisionText}. ${note}`, review.document_id);
  if (decision === 'published' && Number(review.published_version || 0) > 0) {
    await notifyFollowers(
      review.document_id, Number(review.owner_id), 'Nouvelle version disponible',
      `La version ${review.version_number} de « ${review.title} » vient d’être validée.`
    );
  } else if (decision === 'published') {
    await notifyFollowers(review.document_id, Number(review.owner_id), 'Nouvelle ressource publiée', `La fiche « ${review.title} » est disponible dans la bibliothèque.`);
  }
  await audit(req.user.id, 'document_version_reviewed', 'document', review.document_id, { version: review.version_number, decision });
  res.json({ ok: true });
}));

// Alertes internes et suivi de lecture.
app.get('/api/notifications', requireAuth, asyncRoute(async (req, res) => {
  const { rows } = await query('SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100', [req.user.id]);
  res.json({ notifications: rows });
}));
app.post('/api/notifications/:id/read', requireAuth, asyncRoute(async (req, res) => {
  await query('UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
  res.json({ ok: true });
}));
app.post('/api/notifications/read-all', requireAuth, asyncRoute(async (req, res) => {
  await query('UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE user_id=$1 AND read_at IS NULL', [req.user.id]);
  res.json({ ok: true });
}));

// Frontend PWA.
app.use('/assets', express.static(path.join(root, 'dist/assets'), { immutable: true, maxAge: '1y' }));
app.get('/sw.js', (_req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(root, 'public/sw.js'));
});
app.use(express.static(path.join(root, 'dist'), { index: false }));
app.get('*', (_req, res) => res.sendFile(path.join(root, 'dist/index.html')));

app.use((error, _req, res, _next) => {
  console.error(error);
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: `Le PDF dépasse la limite de ${process.env.MAX_UPLOAD_MB || 20} Mo.` });
  if (error.message === 'Seuls les fichiers PDF sont acceptés.') return res.status(415).json({ error: error.message });
  const status = Number(error.statusCode) >= 400 && Number(error.statusCode) < 600 ? Number(error.statusCode) : 500;
  res.status(status).json({ error: status === 500 ? 'Une erreur serveur est survenue. Consultez les journaux Render.' : (error.message || 'Requête invalide.') });
});

async function bootstrapInitialAdminFromEnvironment() {
  const email = String(process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  const displayName = String(process.env.BOOTSTRAP_ADMIN_NAME || 'Nicolas Hayer').trim();
  const password = String(process.env.BOOTSTRAP_ADMIN_PASSWORD || '');
  const provided = Boolean(email || password || process.env.BOOTSTRAP_ADMIN_NAME);

  // Sans variables bootstrap, fonctionnement normal.
  if (!provided) return;
  if (!email || !password) {
    throw new Error('Initialisation admin incomplète : renseignez BOOTSTRAP_ADMIN_EMAIL et BOOTSTRAP_ADMIN_PASSWORD dans Render.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL ne contient pas une adresse e-mail valide.');
  }
  if (password.length < 16) {
    throw new Error('BOOTSTRAP_ADMIN_PASSWORD doit comporter au moins 16 caractères.');
  }
  if (!displayName || displayName.length > 120) {
    throw new Error('BOOTSTRAP_ADMIN_NAME doit comporter entre 1 et 120 caractères.');
  }

  const markerKey = 'initial_admin_bootstrap_v1_completed';
  const { rows: markers } = await query('SELECT value FROM app_meta WHERE key=$1', [markerKey]);
  const { rows: targetRows } = await query(
    `SELECT id,email,role,status,password_hash FROM users WHERE lower(trim(email))=$1
     ORDER BY CASE WHEN password_hash IS NOT NULL AND trim(password_hash)<>'' THEN 0 ELSE 1 END,
              CASE WHEN role='admin' THEN 0 ELSE 1 END, id ASC`,
    [email]
  );
  const targetAlreadyReady = targetRows.length > 0 && targetRows.every((row) =>
    isValidBcryptHash(row.password_hash) && String(row.role || '').trim().toLowerCase() === 'admin' &&
    String(row.status || '').trim().toLowerCase() === 'approved'
  );

  // L'administrateur explicitement désigné dans Render est la référence de
  // récupération. Si son compte existe mais que hash, rôle OU statut sont
  // incohérents, on les répare. On ne modifie pas les autres comptes.
  // La normalisation des noms de colonnes dans db.js prend en charge les
  // schémas Turso hérités dont les identifiants étaient en majuscules.
  const { rows: existingAdmins } = await query("SELECT id,email,password_hash FROM users WHERE lower(trim(role))='admin' LIMIT 1");
  const shouldRepairTarget = Boolean(targetRows.length && !targetAlreadyReady);
  if (shouldRepairTarget) {
    const passwordHash = await bcrypt.hash(password, 12);
    const updateResult = await query(
      `UPDATE users SET password_hash=$1,display_name=$2,role='admin',status='approved',
       approved_at=COALESCE(approved_at,CURRENT_TIMESTAMP),approved_by=NULL
       WHERE lower(trim(email))=$3`,
      [passwordHash, displayName, email]
    );
    const { rows: verifiedRows } = await query(
      'SELECT id,email,password_hash,role,status FROM users WHERE lower(trim(email))=$1 ORDER BY id ASC',
      [email]
    );
    const verified = verifiedRows.length > 0 && verifiedRows.every((row) =>
      isValidBcryptHash(row.password_hash) && String(row.role || '').trim().toLowerCase() === 'admin' &&
      String(row.status || '').trim().toLowerCase() === 'approved'
    );
    if (!verified) {
      const diagnostics = verifiedRows.map((row) => ({
        id: row.id,
        hashType: typeof row.password_hash,
        hashLength: typeof row.password_hash === 'string' ? row.password_hash.length : null,
        role: String(row.role ?? ''),
        status: String(row.status ?? '')
      }));
      console.error(`Récupération administrateur non vérifiée pour ${email}. Lignes=${verifiedRows.length}, mises à jour=${updateResult.rowsAffected ?? updateResult.rowCount ?? 'inconnues'}. Diagnostic non sensible: ${JSON.stringify(diagnostics)}`);
      console.error('Le service reste disponible pour le diagnostic. Vérifiez la structure de la table users dans Turso et les variables BOOTSTRAP_ADMIN_* dans Render.');
      return;
    }
    await query(
      'INSERT INTO app_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP',
      [markerKey, `repaired:${email}`]
    );
    console.log(`Récupération administrateur effectuée et vérifiée pour ${email} (${verifiedRows.length} ligne(s) correspondante(s)).`);
    console.log('Après une connexion réussie, supprimez les variables BOOTSTRAP_ADMIN_* de Render.');
    return;
  }

  // Marqueur déjà présent : ne jamais réinitialiser un compte qui possède
  // un hash valide. Cela rend les redéploiements sans effet sur les mots de passe.
  if (markers.length) {
    console.log('Initialisation administrateur déjà effectuée ; aucun changement de compte.');
    return;
  }

  if (existingAdmins.length) {
    await query(
      'INSERT INTO app_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO NOTHING',
      [markerKey, 'skipped-existing-admin']
    );
    console.log(`Un administrateur existe déjà (${existingAdmins[0].email}). Aucun autre compte n’a été promu automatiquement.`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await withTransaction(async (tx) => {
    const { rows: markerCheck } = await tx('SELECT value FROM app_meta WHERE key=$1', [markerKey]);
    if (markerCheck.length) return;
    const { rows: adminCheck } = await tx("SELECT id FROM users WHERE role='admin' LIMIT 1");
    if (adminCheck.length) return;
    await tx(
      `INSERT INTO users(email,password_hash,display_name,role,status,approved_at,approved_by)
       VALUES($1,$2,$3,'admin','approved',CURRENT_TIMESTAMP,NULL)
       ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash,
       display_name=excluded.display_name,role='admin',status='approved',
       approved_at=CURRENT_TIMESTAMP,approved_by=NULL`,
      [email, passwordHash, displayName]
    );
    const { rows: adminRows } = await tx('SELECT id FROM users WHERE lower(email)=$1', [email]);
    if (adminRows[0]) {
      await tx(
        `INSERT INTO audit_log(actor_id,action,entity_type,entity_id,detail)
         VALUES($1,'admin_bootstrap_env','user',$1,$2)`,
        [adminRows[0].id, JSON.stringify({ email })]
      );
    }
    await tx(
      'INSERT INTO app_meta(key,value) VALUES($1,$2) ON CONFLICT(key) DO NOTHING',
      [markerKey, `created:${email}`]
    );
  });
  console.log(`Compte administrateur initialisé via variables Render : ${email}.`);
  console.log('Connectez-vous une première fois, puis supprimez BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_NAME et BOOTSTRAP_ADMIN_PASSWORD des variables Render.');
}

const port = process.env.PORT || 10000;
await runMigrations();
await bootstrapInitialAdminFromEnvironment();
app.listen(port, () => console.log(`SÉCU’APN API v1.4.2 démarrée sur ${port}; base Turso connectée.`));
