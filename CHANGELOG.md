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


## 1.4.1 — Gestion des documents publiés
- Ajout de l’édition des métadonnées d’une fiche : titre, catégorie/activité, type de ressource et résumé/commentaires publics.
- Ajout d’un catalogue administratif donnant accès à toutes les fiches et à leurs actions de gestion.
- Ajout de la suppression définitive des fiches par leur déposant ou un administrateur, avec suppression des versions PDF, historiques de modération, suivis et alertes associés.
- Conservation d’une trace d’audit après suppression, sans conserver le contenu du document supprimé.
- Une nouvelle version PDF continue de passer par le circuit de modération existant ; le PDF publié n’est jamais remplacé directement par un dépôt en attente.
- Nettoyage des PDF hors connexion de l’appareil lors de la suppression de la fiche.
- Aucun changement de schéma Turso.


## 1.4.2 — Suppression de la mention du bandeau
- Suppression du texte « La communauté des éducateurs APN » dans le bandeau d’accueil.
- Conservation du titre « La sécurité se partage. » et du texte de présentation.
- Incrémentation des caches PWA et des URL des ressources pour appliquer la mise à jour sans conserver l’ancien bandeau.
