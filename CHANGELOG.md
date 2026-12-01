# SÉCU’APN — Journal des versions

## V1.3.9 — 1er décembre 2026
- Correction de normalisation des lignes renvoyées par le pilote Turso Serverless Compat : lecture via `ResultSet.columns` et accès `row[column]` (les accesseurs nommés peuvent être non énumérables).
- Compatibilité ajoutée pour lignes positionnelles, `toJSON()`, propriétés nommées classiques et noms de colonnes avec casse variable.
- Contrôle bootstrap admin : lecture également du champ `status` pour éviter de déclencher inutilement une réinitialisation à chaque démarrage.
- Tests unitaires Node intégrés pour les trois formes de lignes.
- Aucun changement destructif du schéma Turso.

## Versions précédentes
Voir les guides de recette et les changelogs inclus dans les versions précédentes.

## 1.4.0 — Logo SÉCU’APN autonome dans l’interface et en favicon
- Suppression du logo Université de Poitiers de la proposition utilisée dans l’application.
- Remplacement du bandeau par le logo SÉCU’APN complet, sans signature universitaire.
- Remplacement des icônes de navigateur, PWA et Apple Touch par des déclinaisons du pictogramme SÉCU’APN.
- Invalidation des caches du service worker pour forcer le chargement de la nouvelle identité.
