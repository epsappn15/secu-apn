# SÉCU’APN — Journal des versions

## V1.3.9 — 1er décembre 2026
- Correction de normalisation des lignes renvoyées par le pilote Turso Serverless Compat : lecture via `ResultSet.columns` et accès `row[column]` (les accesseurs nommés peuvent être non énumérables).
- Compatibilité ajoutée pour lignes positionnelles, `toJSON()`, propriétés nommées classiques et noms de colonnes avec casse variable.
- Contrôle bootstrap admin : lecture également du champ `status` pour éviter de déclencher inutilement une réinitialisation à chaque démarrage.
- Tests unitaires Node intégrés pour les trois formes de lignes.
- Aucun changement destructif du schéma Turso.

## Versions précédentes
Voir les guides de recette et les changelogs inclus dans les versions précédentes.
