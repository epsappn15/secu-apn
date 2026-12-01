# Recette fonctionnelle SÉCU’APN 1.3.0

## A. Mise en service de l'administrateur

1. Déployer la version 1.3.0 sur Render et vérifier `GET /api/health`.
2. Dans le Shell du service Render, exécuter une seule fois :
   ```bash
   npm run admin:create -- admin@exemple.fr "Nicolas Hayer"
   ```
3. Copier immédiatement le mot de passe généré dans un gestionnaire de mots de passe.
4. Se connecter à SÉCU’APN via **Mon espace**.
5. Vérifier que l'entrée **Administration** apparaît dans le menu.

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
