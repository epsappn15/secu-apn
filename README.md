# SÉCU’APN — Render + Turso — version 1.1.1

Application web progressive pour la bibliothèque collaborative de sécurité des activités de pleine nature.

## Architecture retenue

- **GitHub** : dépôt du code source (`epsappn15/secu-apn`).
- **Render** : hébergement de l’application React/Vite + API Express, déploiement automatique à chaque mise à jour de `main`.
- **Turso** : base de données SQL (libSQL/SQLite) distante.
- **Disque persistant Render** : stockage des fichiers PDF déposés. Le disque ne contient pas la base de données.

## Correctif 1.1.1

- Ajout de la dépendance `lucide-react` utilisée par l’interface, absente de la version 1.1.0 et à l’origine de l’échec Vite `Rollup failed to resolve import`.

## Fonctions présentes dans ce socle

- Interface responsive et PWA installable.
- API Node/Express et contrôle de santé `/api/health`.
- Inscription avec compte en attente de validation.
- Connexion avec mot de passe hashé et sessions conservées dans Turso.
- Rôles éducateur, modérateur et administrateur.
- Dépôt PDF (20 Mo par défaut) par les comptes validés.
- Modération : publier, demander une correction ou refuser.
- Bibliothèque publique limitée aux documents publiés.
- Téléchargement contrôlé des PDF publiés.
- QR Code vers une fiche publique dédiée (`/f/:id`).
- Notifications internes après modération.
- Historique de versions prévu dans le schéma (interface complète de dépôt de nouvelle version à terminer).

## 1. Créer la base Turso

1. Ouvrir https://turso.tech/app et se connecter / créer un compte.
2. Créer une base de données `secu-apn` dans une région européenne disponible (par exemple Frankfurt ou Ireland selon les choix proposés dans le compte).
3. Ouvrir la base et récupérer son **Database URL**.
4. Créer un **Database Auth Token** et le copier immédiatement dans un gestionnaire de mots de passe.
5. Conserver ces deux valeurs privées. Ne jamais les déposer dans GitHub ni les envoyer dans une conversation.

La première connexion de l’application crée automatiquement les tables et index nécessaires.

## 2. Déployer sur Render

1. Ouvrir https://dashboard.render.com/.
2. Choisir **New → Blueprint**.
3. Connecter GitHub, puis sélectionner `epsappn15/secu-apn` et la branche `main`.
4. Render lit `render.yaml`. Vérifier le service `secu-apn`, la région `Frankfurt`, le plan `0.5c-512mb` et le disque persistant de 10 Go.
5. Avant de confirmer, ajouter les variables demandées :
   - `TURSO_DATABASE_URL` : URL de la base Turso.
   - `TURSO_AUTH_TOKEN` : token d’accès à la base Turso.
6. `SESSION_SECRET` est généré automatiquement par Render.
7. Vérifier le coût affiché par Render puis appliquer le Blueprint.

Le dépôt est configuré pour redéployer automatiquement le service après chaque commit sur `main`.

## 3. Créer le compte administrateur

Après le premier déploiement réussi :

1. Dans Render, ouvrir le service `secu-apn`, puis son **Shell**.
2. Exécuter :

   `npm run admin:create -- admin@votre-domaine.fr "UnMotDePasseTresLongEtUnique" "Administrateur SÉCU’APN"`

3. Conserver ce mot de passe dans un gestionnaire de mots de passe.

Les comptes éducateurs nouvellement inscrits sont en attente. L’approbation se fait via l’API d’administration ; un écran complet de validation des comptes reste à terminer.

## Variables d’environnement

| Variable | Rôle |
|---|---|
| `TURSO_DATABASE_URL` | URL distante de la base Turso |
| `TURSO_AUTH_TOKEN` | Secret d’accès Turso |
| `SESSION_SECRET` | Signature des sessions (généré par Render) |
| `FILE_STORAGE_DIR` | Dossier des PDF sur le disque persistant Render |
| `MAX_UPLOAD_MB` | Taille maximale d’un PDF |

## Limites avant ouverture au public

Ce dépôt est un socle de développement, pas une certification de sécurité ni un produit prêt à recevoir des documents opérationnels sans recette.

- Ajouter protection CSRF et durcissement des sessions.
- Ajouter validation e-mail, récupération de mot de passe et politique de conservation.
- Finaliser l’interface d’administration des comptes.
- Finaliser le dépôt de nouvelles versions documentaires.
- Vérifier le type réel des PDF et ajouter un antivirus.
- Ajouter tests automatisés, sauvegardes et procédure de restauration.
- Ajouter alertes e-mail/push et accès hors connexion des PDF avec stratégie de révocation.
- Faire une revue RGPD, sécurité, mentions légales et droits d’auteur.

Le disque persistant Render est lié à une instance et limite la mise à l’échelle horizontale. Pour une exploitation multi-instance, migrer les PDF vers un stockage objet S3 compatible.

## Sécurité

- Ne jamais committer `.env`, mots de passe, tokens ou secrets.
- Ne jamais transmettre le token Turso dans une conversation.
- Utiliser un mot de passe administrateur unique et long.
- Prévoir des sauvegardes et tester régulièrement leur restauration.
- Les documents publiés ne remplacent pas les consignes officielles ni les formations de secours.
