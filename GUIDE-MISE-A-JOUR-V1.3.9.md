# Mise à jour SÉCU’APN V1.3.9

## Pourquoi cette version ?
Les journaux Render V1.3.8 indiquaient qu'une ligne utilisateur était relue, mais que `password_hash`, `role` et `status` étaient interprétés comme absents. La couche compat Turso fournit les noms de colonnes séparément dans `ResultSet.columns`; certains accesseurs de ligne ne sont pas énumérables. `Object.entries(row)` ne suffisait donc pas.

## Correctif
Le module `server/row-normalization.js` transforme désormais les lignes en utilisant les noms de colonnes du résultat et l'accès `row[column]`. Il prend aussi en charge les lignes positionnelles, `toJSON()`, les objets simples et les différences de casse.

Le bootstrap administrateur sélectionne explicitement `status` avant de décider si le compte est déjà initialisé.

## Déploiement
1. Remplacer les fichiers du dépôt local par le contenu de cette archive.
2. Conserver le dossier `.git`.
3. Faire Commit to main, puis Push origin.
4. Laisser Render construire et redémarrer le service.
5. Vérifier les logs : `SÉCU’APN API v1.3.9 démarrée`.
6. Tenter la connexion avec l'adresse configurée dans `BOOTSTRAP_ADMIN_EMAIL` et le mot de passe présent dans `BOOTSTRAP_ADMIN_PASSWORD`.

Ne pas supprimer les variables `BOOTSTRAP_ADMIN_*` avant la première connexion réussie. Après la connexion et la vérification de l'accès administrateur, supprimer ces trois variables dans Render pour éviter de conserver le secret d'initialisation.

## Données
Cette version ne supprime aucune table ni aucun enregistrement Turso. Elle ne modifie pas les fichiers PDF stockés. Aucun redémarrage de base ni réinitialisation manuelle n'est requis.

## Tests
Exécuter `npm run test:rows` pour tester la normalisation des lignes Turso simulées. La compilation de production reste effectuée par Render avec `npm install && npm run build`.
