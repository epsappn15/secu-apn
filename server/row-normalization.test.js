import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRows } from './row-normalization.js';

test('normalise les Row Turso avec accesseurs nommés non énumérables', () => {
  const row = {};
  const values = {
    id: 7,
    email: 'nicolas.hayer@univ-poitiers.fr',
    password_hash: '$2b$12$' + 'x'.repeat(53),
    role: 'ADMIN',
    status: 'APPROVED',
  };
  for (const [key, value] of Object.entries(values)) {
    Object.defineProperty(row, key, { enumerable: false, configurable: true, get: () => value });
  }
  const result = normalizeRows([row], Object.keys(values));
  assert.equal(result[0].id, 7);
  assert.equal(result[0].email, values.email);
  assert.equal(result[0].password_hash, values.password_hash);
  assert.equal(result[0].role, 'admin');
  assert.equal(result[0].status, 'approved');
});

test('normalise les lignes positionnelles à partir de ResultSet.columns', () => {
  const result = normalizeRows([[12, 'person@example.fr', 'moderator', 'approved']], ['id', 'email', 'role', 'status']);
  assert.deepEqual(result[0], { id: 12, email: 'person@example.fr', role: 'moderator', status: 'approved' });
});

test('conserve les objets simples et convertit un hash BLOB UTF-8', () => {
  const hash = '$2b$12$' + 'y'.repeat(53);
  const row = { PASSWORD_HASH: new TextEncoder().encode(hash), ROLE: 'ADMIN', STATUS: 'APPROVED' };
  const result = normalizeRows([row]);
  assert.equal(result[0].password_hash, hash);
  assert.equal(result[0].role, 'admin');
  assert.equal(result[0].status, 'approved');
});
