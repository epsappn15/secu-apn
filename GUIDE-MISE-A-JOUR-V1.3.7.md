# Mise à jour SÉCU’APN V1.3.7

## Nouveauté

Le bouton **Administration** est désormais séparé du menu hamburger. Il reste visible sur ordinateur et sur mobile, même lorsque le menu principal est replié. Le rôle et les autorisations sont toujours contrôlés côté serveur.

## Déploiement

1. Décompresser cette archive.
2. Remplacer les fichiers du projet local avec le contenu du dossier `secu-apn-v137` en conservant le dossier `.git` de votre dépôt local.
3. Dans GitHub Desktop, faire `Commit to main`, puis `Push origin`.
4. Vérifier dans Render que le nouveau commit est bien déployé et que le service est `Live`.

## Rafraîchir l’application

Après le déploiement, ouvrir le site dans le navigateur et faire un rechargement forcé. Sur mobile, fermer complètement la PWA puis la rouvrir avec une connexion internet. La version du cache Service Worker a été incrémentée en `1.3.7` pour renouveler les ressources.

Aucun changement du schéma Turso n'est requis. Conserver les variables d'environnement Render et la base Turso existante.
