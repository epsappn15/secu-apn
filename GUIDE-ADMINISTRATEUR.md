# Guide de mise en service de l’espace administrateur SÉCU’APN — V1.3.3

## 1. Créer le premier compte administrateur sans Shell Render

Les services web gratuits Render ne proposent pas de Shell. Le premier compte peut être créé à l’aide de variables d’environnement.

1. Ouvrir https://dashboard.render.com/ et sélectionner le service `secu-apn`.
2. Ouvrir **Environment** puis **Environment Variables**.
3. Ajouter les variables suivantes :
   - `BOOTSTRAP_ADMIN_EMAIL` : adresse e-mail d’administration ;
   - `BOOTSTRAP_ADMIN_NAME` : nom affiché (ex. `Nicolas Hayer`) ;
   - `BOOTSTRAP_ADMIN_PASSWORD` : mot de passe unique d’au moins 16 caractères. Utiliser un gestionnaire de mots de passe.
4. Choisir **Save, rebuild, and deploy**. À son démarrage, l’application exécute la migration puis crée le compte d’administration dans Turso. Si cette base possède déjà un administrateur ou si l’initialisation a déjà été faite, le mécanisme ne modifie aucun compte.
5. Après le déploiement réussi, se connecter sur https://secu-apn.onrender.com avec l’adresse et le mot de passe saisis.
6. Après avoir vérifié l’accès à l’onglet **Administration**, revenir dans les variables Render et supprimer les trois variables `BOOTSTRAP_ADMIN_*`, puis enregistrer. Le marqueur stocké dans Turso rend cette suppression sûre : le compte administrateur reste actif.

Le mot de passe n’est jamais écrit dans les logs, ni dans le code. Ne pas le transmettre par message.

> Si un compte administrateur existe déjà, le mécanisme de bootstrap est ignoré. Pour réinitialiser un compte administrateur existant, utiliser une procédure de récupération distincte et contrôlée ; ne pas activer un deuxième bootstrap.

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


## Réparation d'un compte existant sans hash (V1.3.3)

Si une tentative précédente de création admin a laissé un compte sans hash, conserver/renseigner dans Render les variables `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME` et `BOOTSTRAP_ADMIN_PASSWORD` avec l'adresse exacte du compte administrateur à réparer. La migration ajoute `password_hash` si elle manque. Au démarrage, le bootstrap répare le compte désigné uniquement si son hash est absent/invalide et qu'aucun autre administrateur distinct n'est présent. Un compte disposant déjà d'un hash valide n'est pas réinitialisé.

Après une connexion réussie, supprimer les trois variables `BOOTSTRAP_ADMIN_*` dans Render. Ne jamais communiquer le mot de passe.


## Mise à jour V1.3.3
La migration du schéma est idempotente : si `password_hash` ou `published_version` existe déjà, elle ne tente pas de le recréer et ne supprime aucune donnée. Conserver les variables Turso et le bootstrap administrateur pendant le déploiement.
