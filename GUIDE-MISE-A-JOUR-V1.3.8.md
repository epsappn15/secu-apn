# Mise à jour SÉCU’APN 1.3.8

## Correctif apporté

La version 1.3.7 pouvait lire les champs de la table `users` avec leur casse historique. La couche d'accès Turso copiait les propriétés sans normaliser les noms ; des champs comme `PASSWORD_HASH`, `ROLE` ou `STATUS` pouvaient donc être présents dans la réponse sans être accessibles via `row.password_hash`, `row.role` ou `row.status`. La récupération du compte administrateur était alors considérée comme non vérifiée.

La version 1.3.8 normalise les noms de colonnes renvoyés par Turso en minuscules et normalise les valeurs `role` et `status`. Les hashes stockés comme BLOB UTF-8 sont convertis en chaîne avant validation. La récupération ciblée contrôle maintenant l'état complet du compte (hash, rôle et statut) ; si une incohérence persiste, elle écrit un diagnostic sans secret dans les logs mais ne fait plus arrêter le serveur.

## Déploiement

1. Décompresser l'archive complète.
2. Remplacer les fichiers du projet local avec le contenu de l'archive, sans supprimer le dossier `.git`.
3. Dans GitHub Desktop, faire `Commit to main`, puis `Push origin`.
4. Laisser Render redéployer depuis `main`.
5. Conserver temporairement les variables `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME` et `BOOTSTRAP_ADMIN_PASSWORD` jusqu'à confirmation d'une connexion administrateur réussie.

Ne pas supprimer/recréer la base Turso et ne pas supprimer les tables ou les documents.

## Contrôles attendus dans Render

Le démarrage normal doit se terminer par une ligne `SÉCU’APN API v1.3.8 démarrée ...; base Turso connectée.`. La récupération réussie journalise `Récupération administrateur effectuée et vérifiée ...`. Si elle ne peut pas être vérifiée, le serveur reste démarré et écrit un diagnostic non sensible comprenant l'identifiant interne, le type/la longueur du hash et les valeurs rôle/statut, jamais le hash ni le mot de passe.

## Vérifications faites avant livraison

- Vérification syntaxique Node.js (`node --check`) sur les fichiers serveur.
- Test local de normalisation sur un exemple de ligne Turso dont les noms de colonnes sont en majuscules.
- Intégrité de l'archive ZIP.
- Le build Vite n'a pas été exécuté ici : l'installation des dépendances npm n'a pas terminé dans l'environnement de préparation. Render doit confirmer le build complet.
