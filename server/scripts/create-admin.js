import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
const [email, password, displayName = 'Administrateur SÉCU’APN'] = process.argv.slice(2);
if (!email || !password || password.length < 14) {
  console.error('Usage: npm run admin:create -- admin@exemple.fr "MotDePasseLongEtUnique" "Nom"');
  console.error('Mot de passe administrateur : 14 caractères minimum.');
  process.exit(1);
}
const hash = await bcrypt.hash(password, 12);
await pool.query(
  `INSERT INTO users(email,password_hash,display_name,role,status,approved_at)
   VALUES($1,$2,$3,'admin','approved',now())
   ON CONFLICT(email) DO UPDATE SET password_hash=EXCLUDED.password_hash,
   display_name=EXCLUDED.display_name,role='admin',status='approved',approved_at=now()`,
  [email.toLowerCase(), hash, displayName]
);
console.log(`Administrateur configuré : ${email}`);
await pool.end();
