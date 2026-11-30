import bcrypt from 'bcryptjs';
import { query } from '../db.js';

const [email, password, displayName = 'Administrateur SÉCU’APN'] = process.argv.slice(2);
if (!email || !password || password.length < 14) {
  console.error('Usage: npm run admin:create -- admin@exemple.fr "MotDePasseLongEtUnique" "Nom"');
  console.error('Mot de passe administrateur : 14 caractères minimum.');
  process.exit(1);
}

const hash = await bcrypt.hash(password, 12);
await query(
  `INSERT INTO users(email,password_hash,display_name,role,status,approved_at)
   VALUES($1,$2,$3,'admin','approved',CURRENT_TIMESTAMP)
   ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash,
   display_name=excluded.display_name,role='admin',status='approved',approved_at=CURRENT_TIMESTAMP`,
  [email.toLowerCase(), hash, displayName]
);
console.log(`Administrateur configuré : ${email}`);
