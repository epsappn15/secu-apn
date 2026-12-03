# Guide de gestion des documents — SÉCU’APN V1.4.1

## Modifier une fiche publiée

- Le déposant ouvre **Mon espace** puis **Mes contributions**.
- Il choisit **Modifier les informations**.
- Il peut corriger le titre, la catégorie/activité, le type de ressource et le résumé/commentaire public.
- Les métadonnées sont mises à jour immédiatement. La modification est inscrite dans le journal d’activité pour les administrateurs.
- Pour remplacer le PDF, utiliser **Proposer une nouvelle version** : le fichier passe obligatoirement en modération et le PDF public actuel reste disponible jusque-là.

Un administrateur peut effectuer les mêmes changements pour toutes les fiches depuis **Administration > Catalogue publié**.

## Supprimer une fiche

- Le déposant peut supprimer ses propres fiches depuis **Mon espace**.
- Un administrateur peut supprimer toute fiche depuis **Administration > Catalogue publié**.
- Une confirmation explicite est demandée.
- La suppression est définitive : la fiche, tous ses PDF et versions, les événements de modération, les suivis et les alertes qui lui sont liés sont supprimés. Une trace d’audit indiquant l’identifiant et le titre de la fiche supprimée reste dans le journal.
- Les PDF enregistrés hors connexion sur l’appareil sont également retirés du cache lorsque le service worker est actif.

## Permissions

Les contrôles sont appliqués par l’API : le déposant ne peut modifier/supprimer que ses propres fiches ; l’administrateur peut gérer toutes les fiches. Les modérateurs ne disposent pas du catalogue de gestion global. Le rôle affiché dans l’interface ne remplace jamais le contrôle serveur.
