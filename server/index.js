import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, query } from './db.js';

const app = express();
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const storageDir = process.env.FILE_STORAGE_DIR || path.join(root, 'data', 'documents');
fs.mkdirSync(storageDir, { recursive: true });
const maxBytes = Number(process.env.MAX_UPLOAD_MB || 20) * 1024 * 1024;
const PgSession = connectPgSimple(session);
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' }, contentSecurityPolicy: false }));
app.use(express.json({ limit: '1mb' }));
app.use(session({
  store: new PgSession({ pool, tableName: 'user_sessions', createTableIfMissing: true }),
  secret: process.env.SESSION_SECRET || 'development-only-change-me',
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 7*24*60*60*1000 }
}));
const authLimiter = rateLimit({ windowMs: 15*60*1000, limit: 12, standardHeaders: true, legacyHeaders: false });
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req,_file,cb) => cb(null, storageDir),
    filename: (_req,file,cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`)
  }),
  limits: { fileSize: maxBytes, files: 1 },
  fileFilter: (_req,file,cb) => {
    const allowed = new Set(['application/pdf']);
    cb(allowed.has(file.mimetype) ? null : new Error('Seuls les fichiers PDF sont acceptés.'), allowed.has(file.mimetype));
  }
});

const asyncRoute = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
async function currentUser(req) {
  if (!req.session.userId) return null;
  const { rows } = await query('SELECT id,email,display_name,organization,role,status FROM users WHERE id=$1',[req.session.userId]);
  return rows[0] || null;
}
const requireAuth = asyncRoute(async (req,res,next) => {
  req.user = await currentUser(req);
  if (!req.user) return res.status(401).json({error:'Connexion requise.'});
  if (req.user.status !== 'approved') return res.status(403).json({error:'Compte en attente de validation ou suspendu.'});
  next();
});
const requireStaff = (req,res,next) => {
  if (!['admin','moderator'].includes(req.user?.role)) return res.status(403).json({error:'Droits de modération requis.'});
  next();
};
const requireAdmin = (req,res,next) => {
  if (req.user?.role !== 'admin') return res.status(403).json({error:'Droits administrateur requis.'});
  next();
};
async function audit(actor, action, type, id, detail={}) {
  await query('INSERT INTO audit_log(actor_id,action,entity_type,entity_id,detail) VALUES($1,$2,$3,$4,$5)',
    [actor || null, action, type, String(id), JSON.stringify(detail)]);
}
async function notify(userId,title,body,docId=null) {
  await query('INSERT INTO notifications(user_id,title,body,document_id) VALUES($1,$2,$3,$4)',[userId,title,body,docId]);
}

app.get('/api/health', asyncRoute(async (_req,res) => {
  await query('SELECT 1');
  res.json({ok:true,service:'secu-apn-api',database:'connected'});
}));
app.post('/api/auth/register', authLimiter, asyncRoute(async (req,res) => {
  const { email, password, displayName, organization } = req.body || {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '') || !displayName || String(password || '').length < 12)
    return res.status(400).json({error:'Renseignez un nom, un e-mail valide et un mot de passe de 12 caractères minimum.'});
  const hash = await bcrypt.hash(password,12);
  try {
    await query('INSERT INTO users(email,password_hash,display_name,organization) VALUES($1,$2,$3,$4)',
      [email.toLowerCase(),hash,String(displayName).slice(0,120),String(organization||'').slice(0,160)]);
  } catch(e) {
    if (e.code === '23505') return res.status(409).json({error:'Cette adresse e-mail possède déjà un compte.'});
    throw e;
  }
  res.status(201).json({message:'Inscription enregistrée. Votre compte doit être validé par l’équipe SÉCU’APN avant de pouvoir contribuer.'});
}));
app.post('/api/auth/login', authLimiter, asyncRoute(async (req,res) => {
  const { email,password } = req.body || {};
  const { rows } = await query('SELECT * FROM users WHERE email=$1',[String(email||'').toLowerCase()]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password||'',u.password_hash))) return res.status(401).json({error:'Identifiants incorrects.'});
  if (u.status !== 'approved') return res.status(403).json({error:'Votre compte n’est pas encore validé ou est suspendu.'});
  req.session.regenerate(err => {
    if (err) return res.status(500).json({error:'Impossible d’ouvrir la session.'});
    req.session.userId = u.id;
    res.json({user:{id:u.id,email:u.email,displayName:u.display_name,role:u.role}});
  });
}));
app.post('/api/auth/logout', (req,res) => req.session.destroy(() => { res.clearCookie('connect.sid'); res.json({ok:true}); }));
app.get('/api/auth/me', asyncRoute(async (req,res) => {
  const u = await currentUser(req);
  if (!u) return res.json({user:null});
  res.json({user:{id:u.id,email:u.email,displayName:u.display_name,role:u.role,status:u.status}});
}));

app.get('/api/documents', asyncRoute(async (req,res) => {
  const { rows } = await query(
    `SELECT d.id,d.title,d.summary,d.activity,d.resource_type,d.current_version,d.published_at,d.updated_at,
      u.display_name AS author
     FROM documents d JOIN users u ON u.id=d.owner_id
     WHERE d.status='published' AND ($1::text IS NULL OR d.activity=$1)
       AND ($2::text IS NULL OR (d.title ILIKE '%'||$2||'%' OR d.summary ILIKE '%'||$2||'%'))
     ORDER BY d.updated_at DESC LIMIT 200`,
    [req.query.activity && req.query.activity!=='Toutes' ? req.query.activity : null, req.query.q || null]);
  res.json({documents:rows});
}));
app.post('/api/documents', requireAuth, upload.single('file'), asyncRoute(async (req,res) => {
  if (!req.file) return res.status(400).json({error:'Un PDF est obligatoire.'});
  const {title,summary,activity,resourceType} = req.body;
  if (!title || !summary || !activity || String(title).length>160 || String(summary).length>3000) {
    fs.unlinkSync(req.file.path); return res.status(400).json({error:'Informations documentaires incomplètes ou trop longues.'});
  }
  const id = crypto.randomUUID();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`INSERT INTO documents(id,owner_id,title,summary,activity,resource_type)
      VALUES($1,$2,$3,$4,$5,$6)`,[id,req.user.id,title,summary,activity,resourceType||'Fiche pratique']);
    await client.query(`INSERT INTO document_versions(document_id,version_number,original_filename,stored_filename,mime_type,file_size,submitted_by)
      VALUES($1,1,$2,$3,'application/pdf',$4,$5)`,
      [id,path.basename(req.file.originalname),path.basename(req.file.path),req.file.size,req.user.id]);
    await client.query('COMMIT');
  } catch(e) {
    await client.query('ROLLBACK'); fs.unlinkSync(req.file.path); throw e;
  } finally { client.release(); }
  await audit(req.user.id,'document_submitted','document',id);
  res.status(201).json({message:'Document transmis à la modération.',id});
}));
app.get('/api/documents/:id', asyncRoute(async (req,res) => {
  const {rows} = await query(
    `SELECT d.id,d.title,d.summary,d.activity,d.resource_type,d.current_version,d.published_at,
      v.original_filename,v.mime_type,v.file_size,u.display_name AS author
     FROM documents d JOIN document_versions v ON v.document_id=d.id AND v.version_number=d.current_version
     JOIN users u ON u.id=d.owner_id WHERE d.id=$1 AND d.status='published'`,[req.params.id]);
  if (!rows[0]) return res.status(404).json({error:'Document introuvable.'});
  res.json({document:rows[0]});
}));
app.get('/f/:id', asyncRoute(async (req,res) => {
  const {rows} = await query(
    `SELECT d.id,d.title,d.summary,d.activity,d.resource_type,d.current_version,d.published_at,
      u.display_name AS author FROM documents d JOIN users u ON u.id=d.owner_id
     WHERE d.id=$1 AND d.status='published'`,[req.params.id]);
  const d=rows[0];
  if (!d) return res.status(404).send('Fiche SÉCU’APN introuvable ou non publiée.');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  res.type('html').send(`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#173f39"><title>${esc(d.title)} — SÉCU’APN</title><body style="font:16px system-ui;background:#f5f7f5;color:#1b302b;padding:24px;max-width:720px;margin:40px auto"><header style="background:#173f39;color:white;padding:24px;border-radius:16px"><b>SÉCU’APN</b><p>La sécurité se partage.</p></header><main style="background:white;padding:24px;border-radius:16px;margin-top:16px"><small>${esc(d.activity)} · ${esc(d.resource_type)} · Version ${esc(d.current_version)}</small><h1>${esc(d.title)}</h1><p>${esc(d.summary)}</p><p>Ressource publiée le ${new Date(d.published_at).toLocaleDateString('fr-FR')} · Auteur : ${esc(d.author)}</p><a style="display:inline-block;background:#173f39;color:white;padding:12px 16px;border-radius:8px;text-decoration:none" href="/api/documents/${encodeURIComponent(d.id)}/download">Consulter / télécharger le PDF</a></main><p style="color:#64756c;font-size:12px">Vérifiez toujours la date de publication et les consignes officielles applicables à votre activité.</p></body></html>`);
}));
app.get('/api/documents/:id/download', asyncRoute(async (req,res) => {
  const {rows} = await query(
    `SELECT v.stored_filename,v.original_filename FROM documents d
     JOIN document_versions v ON v.document_id=d.id AND v.version_number=d.current_version
     WHERE d.id=$1 AND d.status='published'`,[req.params.id]);
  if (!rows[0]) return res.status(404).json({error:'Fichier indisponible.'});
  const filePath = path.join(storageDir, path.basename(rows[0].stored_filename));
  if (!fs.existsSync(filePath)) return res.status(404).json({error:'Fichier non présent dans le stockage.'});
  res.download(filePath, rows[0].original_filename);
}));

app.get('/api/admin/pending', requireAuth, requireStaff, asyncRoute(async (_req,res) => {
  const {rows} = await query(
    `SELECT d.id,d.title,d.summary,d.activity,d.resource_type,d.created_at,u.email,u.display_name,
      v.id AS version_id,v.original_filename,v.file_size
     FROM documents d JOIN users u ON u.id=d.owner_id
     JOIN document_versions v ON v.document_id=d.id AND v.version_number=d.current_version
     WHERE d.status='pending_review' ORDER BY d.created_at ASC`);
  res.json({documents:rows});
}));
app.get('/api/admin/users', requireAuth, requireAdmin, asyncRoute(async (_req,res) => {
  const {rows} = await query('SELECT id,email,display_name,organization,role,status,created_at FROM users ORDER BY created_at DESC LIMIT 500');
  res.json({users:rows});
}));
app.post('/api/admin/users/:id/approve', requireAuth, requireAdmin, asyncRoute(async (req,res) => {
  const {rows} = await query(`UPDATE users SET status='approved',approved_at=now(),approved_by=$1 WHERE id=$2 RETURNING id,email`,
    [req.user.id,req.params.id]);
  if (!rows[0]) return res.status(404).json({error:'Compte introuvable.'});
  await audit(req.user.id,'user_approved','user',req.params.id);
  res.json({ok:true});
}));
app.post('/api/admin/documents/:id/review', requireAuth, requireStaff, asyncRoute(async (req,res) => {
  const {decision,note} = req.body || {};
  if (!['published','rejected','changes_requested'].includes(decision)) return res.status(400).json({error:'Décision invalide.'});
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query('SELECT * FROM documents WHERE id=$1 FOR UPDATE',[req.params.id]);
    const doc = found.rows[0];
    if (!doc || doc.status!=='pending_review') { await client.query('ROLLBACK'); return res.status(404).json({error:'Dépôt en attente introuvable.'}); }
    const version = await client.query('SELECT id FROM document_versions WHERE document_id=$1 AND version_number=$2',[doc.id,doc.current_version]);
    await client.query(`UPDATE documents SET status=$1,updated_at=now(),published_at=CASE WHEN $1='published' THEN now() ELSE published_at END WHERE id=$2`,[decision,doc.id]);
    await client.query(`UPDATE document_versions SET status=$1,reviewed_by=$2,reviewed_at=now() WHERE id=$3`,
      [decision,req.user.id,version.rows[0].id]);
    await client.query('INSERT INTO moderation_events(document_id,version_id,moderator_id,action,note) VALUES($1,$2,$3,$4,$5)',
      [doc.id,version.rows[0].id,req.user.id,decision,note||null]);
    await client.query('COMMIT');
    await notify(doc.owner_id,'Décision de modération',`Votre document « ${doc.title} » : ${decision}. ${note||''}`,doc.id);
  } catch(e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  await audit(req.user.id,'document_reviewed','document',req.params.id,{decision});
  res.json({ok:true});
}));
app.get('/api/notifications', requireAuth, asyncRoute(async (req,res) => {
  const {rows} = await query('SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100',[req.user.id]);
  res.json({notifications:rows});
}));
app.post('/api/notifications/:id/read', requireAuth, asyncRoute(async (req,res) => {
  await query('UPDATE notifications SET read_at=now() WHERE id=$1 AND user_id=$2',[req.params.id,req.user.id]);
  res.json({ok:true});
}));

app.use('/assets', express.static(path.join(root,'dist/assets'), {immutable:true,maxAge:'1y'}));
app.use(express.static(path.join(root,'dist'), {index:false}));
app.get('*', (_req,res) => res.sendFile(path.join(root,'dist/index.html')));
app.use((err,req,res,_next) => {
  console.error(err);
  const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  res.status(status).json({error: err.message || 'Erreur serveur.'});
});

const port = process.env.PORT || 10000;
app.listen(port, async () => {
  try {
    const sql = fs.readFileSync(path.join(here,'migrations/001_initial.sql'),'utf8');
    await query(sql);
    console.log(`SÉCU'APN API démarrée sur ${port}; migrations vérifiées.`);
  } catch (e) { console.error('Échec migration PostgreSQL au démarrage',e); process.exit(1); }
});
