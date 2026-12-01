# Guide de mise en service de l’espace administrateur SÉCU’APN

## 1. Créer le premier compte administrateur

Cette opération ne se fait pas dans l’écran public d’inscription : les inscriptions publiques créent volontairement des comptes éducateurs en attente. Le premier compte administrateur doit être initialisé depuis le Shell du service Render.

1. Ouvrir https://dashboard.render.com/ et sélectionner le service `secu-apn`.
2. Dans le menu du service, ouvrir **Shell**.
3. Exécuter (en adaptant l’adresse e-mail et le nom) :

   ```bash
   npm run admin:create -- admin@exemple.fr "Nicolas Hayer"
   ```

4. Le script crée le compte ou transforme le compte existant de cette adresse en administrateur validé. Il génère un mot de passe fort, affiché une seule fois dans le Shell. Le copier immédiatement dans un gestionnaire de mots de passe.
5. Ouvrir https://secu-apn.onrender.com, aller dans **Mon espace** et se connecter avec cette adresse et ce mot de passe.
6. L’onglet **Administration** apparaît après connexion.

**Attention :** ne relancer cette commande que pour réinitialiser volontairement le mot de passe et les droits de cet administrateur. Elle change le mot de passe du compte si l’adresse existe déjà. Ne pas communiquer le mot de passe dans un message ou dans GitHub.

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
