# Guide de mise en service de l’espace administrateur SÉCU’APN — V1.3.6

## 1. Créer le premier compte administrateur sans Shell Render

Les services web gratuits Render ne proposent pas de Shell. Le premier compte peut être créé à l’aide de variables d’environnement.

1. Ouvrir https://dashboard.render.com/ et sélectionner le service `secu-apn`.
2. Ouvrir **Environment** puis **Environment Variables**.
3. Ajouter les variables suivantes :
   - `BOOTSTRAP_ADMIN_EMAIL` : adresse e-mail d’administration ;
   - `BOOTSTRAP_ADMIN_NAME` : nom affiché (ex. `Nicolas Hayer`) ;
   - `BOOTSTRAP_ADMIN_PASSWORD` : mot de passe unique d’au moins 16 caractères. Utiliser un gestionnaire de mots de passe.
4. Choisir **Save, rebuild, and deploy**. À son démarrage, l’application exécute la migration puis crée le compte d’administration dans Turso. Si le compte explicitement ciblé existe sans hash bcrypt valide, il est réparé et promu administrateur, même si un ancien marqueur ou un autre compte administrateur existe. Un compte ciblé avec un hash valide n’est pas réinitialisé.
5. Après le déploiement réussi, se connecter sur https://secu-apn.onrender.com avec l’adresse et le mot de passe saisis.
6. Après avoir vérifié l’accès à l’onglet **Administration**, revenir dans les variables Render et supprimer les trois variables `BOOTSTRAP_ADMIN_*`, puis enregistrer. Le marqueur stocké dans Turso rend cette suppression sûre : le compte administrateur reste actif.

Le mot de passe n’est jamais écrit dans les logs, ni dans le code. Ne pas le transmettre par message.

> Si le compte explicitement désigné existe sans hash bcrypt valide, la V1.3.5 le répare et le promeut administrateur. Un compte disposant déjà d’un hash bcrypt valide n’est pas réinitialisé.

## 2. Vue d’ensemble

La page d’accueil de l’administration présente les inscriptions en attente, les documents à examiner, le nombre de comptes validés, le nombre de modérateurs, les fiches publiées et les versions documentaires. Les raccourcis ouvrent directement les files à traiter.

## 3. Gestion des comptes

Dans **Comptes utilisateurs**, filtrer les demandes en attente, comptes validés, refusés ou suspendus. Un administrateur peut valider, refuser ou suspendre un compte éducateur et attribuer le rôle modérateur. Un compte administrateur est protégé dans cette liste.

## 4. Modération des documents

Dans **Modération**, consulter le PDF puis choisir : publier, demander une correction ou refuser. Un commentaire est obligatoire pour les deux dernières décisions. Les modérateurs et administrateurs peuvent effectuer ces opérations.

## 5. Journal d’activité

Le **Journal d’activité** conserve les opérations d’administration et de modération enregistrées par l’application. Il est réservé aux administrateurs.

## 6. Différence entre administrateur et modérateur

- Administrateur : tableau de bord, gestion des comptes, modération et journal d’activité.
- Modérateur : file de modération des documents uniquement.
- Éducateur : contribution documentaire après validation de son compte.


## Réparation d'un compte existant sans hash (V1.3.5)

Si une tentative précédente de création admin a laissé un compte sans hash, conserver/renseigner dans Render les variables `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME` et `BOOTSTRAP_ADMIN_PASSWORD` avec l'adresse exacte du compte administrateur à réparer. La migration ajoute `password_hash` si elle manque. Au démarrage, le bootstrap répare le compte désigné si son hash est absent ou invalide, même si un autre administrateur existe déjà. Un compte disposant déjà d'un hash valide n'est pas réinitialisé.

Après une connexion réussie, supprimer les trois variables `BOOTSTRAP_ADMIN_*` dans Render. Ne jamais communiquer le mot de passe.


## Mise à jour V1.3.5
La migration du schéma est idempotente : si `password_hash` ou `published_version` existe déjà, elle ne tente pas de le recréer et ne supprime aucune donnée. Conserver les variables Turso et le bootstrap administrateur pendant le déploiement.


## Récupération de compte administrateur — V1.3.5

Si l'écran de connexion indique que le compte doit être réinitialisé, renseigner dans Render les trois variables `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME` et `BOOTSTRAP_ADMIN_PASSWORD`. L'adresse doit correspondre exactement à celle utilisée sur l'écran de connexion (la casse est ignorée). Le mot de passe doit comporter au moins 16 caractères.

Au démarrage, si le compte correspondant existe sans hash bcrypt valide, l'application répare ce compte, lui attribue le rôle administrateur et le valide. Cette récupération fonctionne même si un ancien marqueur de bootstrap existe ou qu'un autre compte administrateur est déjà présent. Un compte ciblé qui possède déjà un hash bcrypt valide n'est pas réinitialisé.

Conserver ces variables jusqu'à une première connexion réussie et la vérification de l'onglet Administration. Ensuite, supprimer les trois variables de Render. Ne jamais communiquer le mot de passe et ne jamais supprimer ni recréer la base Turso pour cette opération.


## Connexion initiale administrateur (V1.3.5)

Conserver `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME` et `BOOTSTRAP_ADMIN_PASSWORD` dans les variables privées Render jusqu’à la première connexion réussie. La réparation de connexion ne s’exécute que si l’adresse et le mot de passe saisis correspondent exactement aux deux variables secrètes configurées. Après connexion, vérifier l’onglet Administration, puis supprimer les trois variables bootstrap.

## Récupération renforcée du compte administrateur — V1.3.5

- Le formulaire de connexion et le bootstrap Render recherchent l’adresse avec la même normalisation (`lower(trim(email))`).
- Si l’adresse et le mot de passe saisis correspondent exactement aux variables privées `BOOTSTRAP_ADMIN_EMAIL` et `BOOTSTRAP_ADMIN_PASSWORD`, la connexion répare les lignes héritées correspondantes, les valide ensuite par relecture et n’autorise la session qu’après vérification du hash bcrypt, du rôle administrateur et du statut approuvé.
- Conserver les variables bootstrap jusqu’à la première connexion réussie. Ne jamais transmettre le mot de passe ou les jetons.


## V1.3.6 — Onglet Administration permanent

L’onglet « Administration » est désormais toujours visible. Un visiteur non connecté est invité à rejoindre « Mon espace » pour se connecter. Un éducateur connecté sans rôle d’administration ou de modération voit un message indiquant que les outils sont réservés. Les administrateurs voient le tableau de bord complet ; les modérateurs voient la file de modération. Les API restent protégées côté serveur : la visibilité du lien ne confère aucun privilège.

Les variables `BOOTSTRAP_ADMIN_*` servent uniquement à initialiser ou récupérer le premier compte administrateur. Elles ne constituent pas le mode d’accès quotidien : après vérification d’une connexion réussie, elles peuvent être retirées de Render.
