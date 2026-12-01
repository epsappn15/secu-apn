# Recette fonctionnelle SÉCU’APN 1.3.1

## A. Mise en service de l'administrateur (compatible Render Free)

1. Déployer la version 1.3.5 sur Render et vérifier `GET /api/health`.
2. Dans Render, ouvrir le service `secu-apn` puis **Environment → Environment Variables**.
3. Ajouter `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME` et `BOOTSTRAP_ADMIN_PASSWORD` (16 caractères minimum). Ne pas les mettre dans GitHub.
4. Cliquer sur **Save, rebuild, and deploy**. Le serveur crée le premier compte admin si aucun administrateur n’existe et enregistre un marqueur dans Turso pour que l’opération ne se répète pas.
5. Se connecter à SÉCU’APN via **Mon espace** puis supprimer les trois variables `BOOTSTRAP_ADMIN_*` dans Render et enregistrer.
6. Vérifier que l'entrée **Administration** apparaît dans le menu.

## B. Tableau de bord

- Ouvrir **Administration → Vue d'ensemble**.
- Vérifier les compteurs d'inscriptions, comptes, modérateurs, fiches, versions et éléments à examiner.
- Utiliser les raccourcis vers les comptes en attente et la modération.
- Vérifier l'activité récente puis ouvrir le **Journal d'activité**.

## C. Comptes

1. Créer une inscription de test depuis une fenêtre privée.
2. Vérifier qu'elle apparaît dans **Comptes utilisateurs → En attente**.
3. La valider et tester la connexion de l'utilisateur.
4. Attribuer le rôle de modérateur à un compte de test validé.
5. Vérifier que ce compte ne voit que la file de modération, pas la gestion des comptes ni le journal.
6. Tester la suspension d'un compte de test.

## D. Modération documentaire

1. Avec un éducateur validé, déposer un PDF de test.
2. Se connecter avec le compte modérateur ou administrateur.
3. Consulter le document et tester les décisions publier, demander une correction et refuser.
4. Vérifier que les compteurs et le journal se mettent à jour.

## E. Conservation et sécurité

- Ne pas supprimer la base Turso ou le disque persistant Render.
- Ne pas publier les jetons ou mots de passe dans GitHub.
- Confirmer les sauvegardes Turso et le plan de restauration avant ouverture à grande échelle.
- La présence de l'espace administrateur ne remplace pas une revue de sécurité ni une recette métier complète.


## Vérifications spécifiques V1.3.5
- Démarrer avec une base Turso où `users.password_hash` existe déjà : aucune erreur de migration.
- Démarrer avec une base Turso où `users.password_hash` est absent : la colonne est ajoutée sans perte des autres colonnes.
- Avec un compte administrateur désigné dans les variables bootstrap et un hash absent, le hash est réparé.
- Une connexion avec le mot de passe défini dans Render ouvre une session et affiche l'onglet Administration.
- Un second redémarrage ne réinitialise pas le hash devenu valide.


## Vérifications spécifiques V1.3.5
- Confirmer dans Render que le démarrage mentionne la version API 1.3.5.
- Se connecter avec l’adresse et le mot de passe exactement identiques à `BOOTSTRAP_ADMIN_EMAIL` et `BOOTSTRAP_ADMIN_PASSWORD`.
- Vérifier le journal `Authentification administrateur vérifiée depuis les variables Render` si une récupération à la connexion est nécessaire.
- Vérifier l’accès à l’onglet Administration, puis retirer les variables `BOOTSTRAP_ADMIN_*` de Render.
