# SÉCU’APN — version 1.3.0

Plateforme collaborative de ressources documentaires et pédagogiques pour la sécurité des activités de pleine nature.

## Architecture en production

- **GitHub** : dépôt du code (`epsappn15/secu-apn`) et déclencheur des mises à jour.
- **Render** : interface React/Vite, API Express/Node.js et disque persistant pour les PDF.
- **Turso** : base SQL distante libSQL/SQLite pour les comptes, fiches, versions, alertes et sessions.
- **PWA** : application installable sur ordinateur, tablette et smartphone.

## Fonctions livrées en version 1.3.0

### 1. Comptes et validation
- Inscription libre d’éducateurs avec compte initialement en attente.
- Connexion avec mot de passe haché et session conservée dans Turso.
- Tableau d’administration des comptes : validation, refus, suspension et attribution du rôle modérateur.
- Notifications internes lors d’une décision de validation ou de suspension.
- Création du premier administrateur par commande Render Shell.

### 2. Bibliothèque et modération documentaire
- Dépôt PDF par un compte validé, limite par défaut de 20 Mo.
- Contrôle de la signature `%PDF-` du fichier reçu (en complément du type MIME annoncé).
- File de modération pour les premières publications et les nouvelles versions.
- Publication, demande de correction ou refus avec commentaire de modération.
- QR Code public, téléchargement contrôlé et historique des versions validées.
- Une version déjà publiée reste disponible pendant qu’une version suivante est examinée.

### 3. Suivi, alertes et hors connexion
- Possibilité de suivre une fiche depuis la bibliothèque.
- Alerte interne lorsqu’une nouvelle version suivie est validée.
- Centre de notifications avec marquage individuel ou global comme lu.
- Enregistrement explicite de PDF pour consultation hors connexion sur l’appareil.
- Cache hors connexion limité à 30 PDF par appareil ; il dépend du quota de stockage du navigateur.
- La liste publique de la bibliothèque est mise en cache après une consultation en ligne.

## Variables d’environnement Render

| Variable | Requis | Utilisation |
|---|---:|---|
| `TURSO_DATABASE_URL` | Oui | URL libSQL de la base Turso (`libsql://…`) |
| `TURSO_AUTH_TOKEN` | Oui | Jeton d’accès privé Turso |
| `SESSION_SECRET` | Oui | Secret aléatoire de session (Render peut le générer) |
| `FILE_STORAGE_DIR` | Oui | Dossier de PDF sur le disque persistant |
| `MAX_UPLOAD_MB` | Non | Limite de téléversement, 20 par défaut |
| `PUBLIC_BASE_URL` | Recommandé | URL publique, par ex. `https://secu-apn.onrender.com` |

Ne jamais déposer les secrets dans GitHub ou les transmettre dans une conversation.

## Déploiement

Render utilise `render.yaml`. Pour le service web :

- Build : `npm install && npm run build`
- Start : `npm start`
- Health check : `/api/health`
- Dossier des fichiers : `/var/data/documents`

Les migrations de schéma compatibles avec les bases existantes s’exécutent au démarrage. La migration tente d’ajouter `published_version` et ignore uniquement l’erreur SQLite précise « duplicate column name » si cette colonne existe déjà ; elle reprend ensuite la version actuelle des fiches déjà publiées. Cette opération est répétable et conserve les données existantes.

## Premier administrateur et accès à l’espace administrateur

L’onglet **Administration** est réservé aux comptes dont le rôle est `admin` ou `moderator`. Il apparaît dans la navigation après connexion. Pour initialiser le premier administrateur (ou promouvoir un compte existant à partir de son adresse e-mail) :

1. Ouvrir le service `secu-apn` dans le tableau de bord Render.
2. Ouvrir le **Shell** du service (pas l’onglet Logs).
3. Exécuter une seule fois la commande suivante en remplaçant l’adresse et le nom :

```bash
npm run admin:create -- admin@exemple.fr "Nicolas Hayer"
```

Le script crée ou met à jour ce compte avec le rôle `admin`, génère un mot de passe aléatoire robuste et l’affiche une seule fois dans le Shell. **Le copier immédiatement dans un gestionnaire de mots de passe.** La commande modifie le mot de passe du compte si l’adresse existe déjà. Ne pas relancer la commande après l’initialisation, sauf pour réinitialiser volontairement ce compte administrateur.

Si un mot de passe choisi est nécessaire, définir `ADMIN_PASSWORD` dans l’environnement du Shell avec une valeur d’au moins 14 caractères avant d’exécuter la commande. Ne jamais placer le mot de passe dans le dépôt GitHub.

4. Ouvrir l’application, choisir **Mon espace**, puis se connecter avec l’adresse et le mot de passe affiché.
5. L’onglet **Administration** devient visible dans la barre de navigation.

### Fonctions de l’espace administrateur

- **Vue d’ensemble** : nombre de comptes, demandes en attente, modérateurs, fiches publiées, versions et éléments à examiner.
- **Comptes utilisateurs** : validation, refus, suspension et attribution du rôle modérateur. Les comptes administrateurs sont protégés contre la modification depuis cette liste.
- **Modération** : consultation des PDF en attente, publication, demande de correction ou refus avec commentaire. Accessible aussi au rôle modérateur.
- **Journal d’activité** : historique des actions administratives et de modération. Réservé à l’administrateur.

Le rôle `moderator` ne donne pas accès à la gestion des comptes, au tableau de bord global ni au journal administratif.

## Parcours d’exploitation

1. Un éducateur crée un compte.
2. Un administrateur valide le compte dans **Administration → Comptes utilisateurs**.
3. L’éducateur se connecte et dépose un PDF.
4. Un administrateur ou modérateur examine la version dans **Administration → Documents à modérer**.
5. Après publication, la fiche apparaît dans la bibliothèque et dispose d’un QR Code.
6. L’auteur peut soumettre une nouvelle version ; l’ancienne reste publique pendant l’examen.
7. Les utilisateurs peuvent suivre la fiche et reçoivent une alerte interne lorsqu’une version suivante est publiée.

## Points de vigilance avant ouverture publique à grande échelle

Cette version apporte les workflows principaux, mais ne constitue pas une certification de sécurité ou de conformité. Avant un usage généralisé, prévoir :

- revue de sécurité indépendante, tests automatisés et tests de charge ;
- vérification des sauvegardes Turso et du disque Render, avec test de restauration ;
- antivirus / analyse approfondie des PDF et politique de conservation ;
- validation e-mail, récupération de mot de passe et notifications e-mail/push (les alertes livrées ici sont internes à l’application) ;
- politique RGPD, mentions légales, droits d’auteur et processus de retrait de documents ;
- stratégie de stockage objet pour les PDF en cas de montée en charge multi-instance ;
- tests réels de consultation hors connexion sur les navigateurs et appareils ciblés.

Le stockage hors connexion dépend des capacités du navigateur et des réglages de l’appareil. Les PDF téléchargés localement peuvent rester disponibles après une mise à jour ou une suppression de compte ; prévoir une politique de purge si nécessaire.

## Santé de l’API

`GET /api/health` vérifie la connexion à Turso.


## Identité visuelle — Université de Poitiers (v1.2.1)

- Logo institutionnel fourni intégré sans recoloration ni déformation (`public/logos/universite-poitiers.png`).
- Couleurs de référence du guide d'identité : rouge `#A2122A` (RVB 162, 18, 42) et taupe `#9B8977` (RVB 155, 137, 119).
- Interface, navigation, boutons, bandeau d'accueil, notifications et pied de page harmonisés avec cette palette.
- Signature de bas de page : **Nicolas Hayer - 2026**.
- Icônes PWA recolorées dans la palette institutionnelle ; logo officiel conservé comme fichier autonome.

Le logo est utilisé tel que fourni, en conservant ses proportions et son espace de respiration. Pour les règles d'utilisation de l'identité, se reporter au guide officiel de l'Université de Poitiers.


## Version 1.3.0 — Espace administrateur

- Ajout d’un tableau de bord d’administration avec indicateurs de comptes, modération, fiches publiées et versions.
- Ajout d’un journal d’activité réservé aux administrateurs.
- Navigation administrateur séparant Vue d’ensemble, Comptes utilisateurs, Modération et Journal d’activité.
- Script de création du premier administrateur simplifié : le mot de passe est généré aléatoirement et affiché une seule fois. Le script peut également promouvoir un compte existant par adresse e-mail.
- Les modérateurs disposent uniquement de la file de modération ; ils ne peuvent pas accéder à la gestion des comptes ou au journal.
