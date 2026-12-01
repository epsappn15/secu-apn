import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { query } from '../db.js';

// Usage: npm run admin:create -- admin@exemple.fr "Nicolas Hayer"
// A password is generated automatically and displayed once. To provide one yourself,
// set ADMIN_PASSWORD in the Render Shell environment before running this command.
const [rawEmail, displayName = 'Administrateur SÉCU’APN'] = process.argv.slice(2);
const email = String(rawEmail || '').trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Usage: npm run admin:create -- admin@exemple.fr "Nom de l’administrateur"');
  process.exit(1);
}

const generatedPassword = !process.env.ADMIN_PASSWORD;
const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(24).toString('base64url');
if (password.length < 14) {
  console.error('ADMIN_PASSWORD doit comporter au moins 14 caractères.');
  process.exit(1);
}
if (!String(displayName).trim() || String(displayName).length > 120) {
  console.error('Le nom affiché doit contenir entre 1 et 120 caractères.');
  process.exit(1);
}

const hash = await bcrypt.hash(password, 12);
await query(
  `INSERT INTO users(email,password_hash,display_name,role,status,approved_at,approved_by)
   VALUES($1,$2,$3,'admin','approved',CURRENT_TIMESTAMP,NULL)
   ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash,
   display_name=excluded.display_name,role='admin',status='approved',
   approved_at=CURRENT_TIMESTAMP,approved_by=NULL`,
  [email, hash, String(displayName).trim()]
);
const { rows } = await query('SELECT id FROM users WHERE email=$1', [email]);
if (rows[0]) {
  await query(
    `INSERT INTO audit_log(actor_id,action,entity_type,entity_id,detail)
     VALUES($1,'admin_bootstrap','user',$1,$2)`,
    [rows[0].id, JSON.stringify({ email })]
  );
}

console.log('');
console.log('Compte administrateur SÉCU’APN créé / actualisé.');
console.log(`Identifiant : ${email}`);
if (generatedPassword) {
  console.log(`Mot de passe généré (à enregistrer immédiatement) : ${password}`);
  console.log('Ce mot de passe ne sera plus affiché. Conservez-le dans un gestionnaire de mots de passe.');
} else {
  console.log('Mot de passe : celui fourni dans ADMIN_PASSWORD.');
}
console.log('Ouvre https://secu-apn.onrender.com puis Mon espace pour te connecter.');
console.log('');
