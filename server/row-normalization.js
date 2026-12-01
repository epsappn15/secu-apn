export function normalizeRows(rows = [], columns = []) {
  // Les Row de la couche compat Turso exposent parfois leurs colonnes via des
  // accesseurs nommés non énumérables. Object.entries(row) peut alors renvoyer
  // un objet vide alors que row.password_hash est accessible. On s'appuie
  // d'abord sur ResultSet.columns et la lecture row[column], puis sur les
  // représentations JSON/array et enfin sur les propriétés énumérables.
  // Les hashes stockés en BLOB UTF-8 sont convertis en chaîne avant bcrypt.
  return rows.map((row) => {
    const normalized = {};
    let jsonRow = null;
    try {
      if (row && typeof row.toJSON === 'function') jsonRow = row.toJSON();
    } catch { /* certains Row n'exposent pas de conversion JSON */ }

    const columnNames = Array.isArray(columns) && columns.length
      ? columns.map((column) => String(column))
      : [...new Set([
          ...Object.keys(jsonRow || {}),
          ...Object.getOwnPropertyNames(row || {}).filter((key) => !/^\d+$/.test(key)),
        ])];

    const readValue = (column, index) => {
      const candidates = [column, column.toLowerCase(), column.toUpperCase()];
      for (const candidate of candidates) {
        try {
          if (row != null && row[candidate] !== undefined) return row[candidate];
        } catch { /* passe au prochain accès */ }
        try {
          if (jsonRow != null && jsonRow[candidate] !== undefined) return jsonRow[candidate];
        } catch { /* passe au prochain accès */ }
      }
      try {
        if (row && typeof row.get === 'function') {
          const value = row.get(column);
          if (value !== undefined) return value;
        }
      } catch { /* passe à l'accès positionnel */ }
      if (Array.isArray(row) && row[index] !== undefined) return row[index];
      if (Array.isArray(jsonRow) && jsonRow[index] !== undefined) return jsonRow[index];
      return undefined;
    };

    columnNames.forEach((column, index) => {
      const normalizedKey = String(column).toLowerCase();
      let value = readValue(String(column), index);
      if (value === undefined) return;
      if (normalizedKey === 'password_hash' && value instanceof Uint8Array) {
        value = Buffer.from(value).toString('utf8');
      }
      if (normalizedKey === 'role' || normalizedKey === 'status') {
        value = value == null ? value : String(value).trim().toLowerCase();
      }
      normalized[normalizedKey] = value;
    });

    // Compatibilité avec un résultat classique (objet simple) ou avec des
    // colonnes supplémentaires non renseignées dans ResultSet.columns.
    for (const source of [jsonRow, row]) {
      if (!source || Array.isArray(source)) continue;
      for (const [key, rawValue] of Object.entries(source)) {
        const normalizedKey = String(key).toLowerCase();
        if (Object.prototype.hasOwnProperty.call(normalized, normalizedKey)) continue;
        let value = rawValue;
        if (normalizedKey === 'password_hash' && value instanceof Uint8Array) {
          value = Buffer.from(value).toString('utf8');
        }
        if (normalizedKey === 'role' || normalizedKey === 'status') {
          value = value == null ? value : String(value).trim().toLowerCase();
        }
        normalized[normalizedKey] = value;
      }
    }
    return normalized;
  });
}

