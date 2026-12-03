# SÉCU’APN — version 1.3.6

Plateforme collaborative de ressources documentaires et pédagogiques pour la sécurité des activités de pleine nature.

## Architecture en production

- **GitHub** : dépôt du code (`epsappn15/secu-apn`) et déclencheur des mises à jour.
- **Render** : interface React/Vite, API Express/Node.js et disque persistant pour les PDF.
- **Turso** : base SQL distante libSQL/SQLite pour les comptes, fiches, versions, alertes et sessions.
- **PWA** : application installable sur ordinateur, tablette et smartphone.

## V1.3.6 — Onglet Administration permanent

L’onglet « Administration » reste visible dans la navigation pour tous les visiteurs. Les visiteurs non connectés sont invités à se connecter ; les éducateurs sans rôle de gestion voient un message d’accès réservé. Les fonctions de gestion restent protégées par les contrôles de rôle du serveur. Aucun changement de schéma ni de données Turso n’est requis.

## Correctif V1.3.4
- La migration des colonnes `users.password_hash` et `documents.published_version` est tolérante aux colonnes déjà présentes, ce qui évite l’arrêt du serveur sur les bases Turso déjà migrées.
- Aucun compte, document ou fichier existant n’est supprimé.

## Fonctions livrées en version 1.3.4

### 1. Comptes et validation
- Inscription libre d’éducateurs avec compte initialement en attente.
- Connexion avec mot de passe haché et session conservée dans Turso.
- Tableau d’administration des comptes : validation, refus, suspension et attribution du rôle modérateur.
- Notifications internes lors d’une décision de validation ou de suspension.
- Création du premier administrateur par variables d’environnement Render, sans Shell (compatible avec un service Render gratuit).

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

## Premier administrateur et accès à l’espace administrateur (sans Shell Render)

Les services web Render gratuits ne disposent pas de Shell. Le premier administrateur peut toutefois être créé de manière sécurisée au démarrage, à l’aide de variables d’environnement saisies dans le tableau de bord Render.

1. Ouvrir https://dashboard.render.com/ et sélectionner le service `secu-apn`.
2. Ouvrir **Environment** puis **Environment Variables** et ajouter :
   - `BOOTSTRAP_ADMIN_EMAIL` : l’adresse e-mail qui servira à se connecter ;
   - `BOOTSTRAP_ADMIN_NAME` : le nom affiché (par exemple `Nicolas Hayer`) ;
   - `BOOTSTRAP_ADMIN_PASSWORD` : un mot de passe unique d’au moins 16 caractères. Choisir une longue phrase secrète ou un mot de passe aléatoire généré par un gestionnaire de mots de passe.
3. Choisir **Save, rebuild, and deploy**. Au démarrage, l’application crée le compte s’il n’existe pas et qu’aucun administrateur n’est déjà installé. Si le compte indiqué existe mais n’a pas de hash bcrypt valide, il est réparé et promu administrateur, même si un ancien marqueur de bootstrap ou un autre compte administrateur existe. Un compte qui possède déjà un hash bcrypt valide n’est pas réinitialisé.
4. Une fois le déploiement terminé, ouvrir https://secu-apn.onrender.com, choisir **Mon espace** et se connecter avec l’adresse et le mot de passe choisis.
5. Après la première connexion réussie, revenir dans **Environment** et supprimer les trois variables `BOOTSTRAP_ADMIN_*`, puis enregistrer. Le marqueur dans Turso empêche une nouvelle initialisation.

**Sécurité :** ne jamais communiquer le mot de passe dans une conversation, ne pas l’ajouter au dépôt GitHub et ne pas le placer dans le README. Les variables Render sont conçues pour conserver les secrets hors du code source. Le script `npm run admin:create` reste disponible pour les environnements où un Shell est accessible, mais il n’est pas nécessaire sur Render Free.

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


## Identité visuelle SÉCU’APN (v1.4.0)

- Le bandeau utilise le logo autonome SÉCU’APN (`public/logos/secu-apn-logo.png`), sans le logotype de l’Université de Poitiers.
- Les icônes de navigateur et PWA (`public/icons/`) sont dérivées du pictogramme SÉCU’APN.
- La palette rouge et taupe précédemment retenue est conservée dans l’interface.
- Le service worker utilise le cache `v1.4.0` pour forcer le renouvellement des ressources graphiques.
- La signature de pied de page reste **Nicolas Hayer - 2026**.

## Version 1.3.0 — Espace administrateur

- Ajout d’un tableau de bord d’administration avec indicateurs de comptes, modération, fiches publiées et versions.
- Ajout d’un journal d’activité réservé aux administrateurs.
- Navigation administrateur séparant Vue d’ensemble, Comptes utilisateurs, Modération et Journal d’activité.
- Script de création du premier administrateur simplifié : le mot de passe est généré aléatoirement et affiché une seule fois. Le script peut également promouvoir un compte existant par adresse e-mail.
- Les modérateurs disposent uniquement de la file de modération ; ils ne peuvent pas accéder à la gestion des comptes ou au journal.


## Version 1.3.1 — Initialisation administrateur sans Shell

- Ajout d’un mécanisme de création du premier administrateur à partir de variables Render (`BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_PASSWORD`).
- Initialisation exécutée une seule fois et protégée par un marqueur conservé dans Turso ; aucun mot de passe n’est écrit dans les journaux.
- Compatible avec les services Render Free qui ne proposent pas d’accès Shell.


## Version 1.3.4 — Réparation du mot de passe administrateur

- Migration additive qui ajoute `users.password_hash` si une base Turso préexistante ne contient pas cette colonne.
- Reprise d'un hash bcrypt existant depuis quelques noms de colonne historiques connus ; aucun mot de passe en clair n'est copié.
- Le bootstrap Render répare le hash manquant du compte explicitement désigné si celui-ci est administrateur (ou si aucun autre administrateur n'existe).
- La connexion ne provoque plus d'erreur HTTP 500 lorsqu'un hash est absent : elle répond avec un message explicite.
- Aucun compte, document ou fichier PDF n'est supprimé. Les déploiements ultérieurs ne réinitialisent pas un hash déjà valide.


## Récupération administrateur V1.3.4

Pour réparer le compte qui affiche « Ce compte doit être réinitialisé », renseigner dans Render les variables `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME` et `BOOTSTRAP_ADMIN_PASSWORD`. `BOOTSTRAP_ADMIN_EMAIL` doit être exactement l'adresse utilisée pour se connecter (la casse est ignorée), et le mot de passe doit comporter au moins 16 caractères. Au démarrage, si le compte existe avec un hash absent ou invalide, il est réparé et promu administrateur. Cette récupération fonctionne même si un marqueur de bootstrap existe déjà. Conserver les variables jusqu'à une connexion réussie et la vérification de l'onglet Administration, puis les supprimer. Ne jamais communiquer le mot de passe.


## Version 1.3.5 — Réparation et vérification de la connexion administrateur

- La recherche de compte utilise la même normalisation d’e-mail au démarrage et à la connexion (`lower(trim(email))`).
- Les bases héritées contenant plusieurs lignes pour une même adresse normalisée sont gérées sans supprimer les comptes ni leurs documents.
- La récupération à la connexion n’est déclenchée que si l’adresse et le mot de passe fournis correspondent exactement aux variables privées BOOTSTRAP_ADMIN_* configurées par le propriétaire dans Render.
- Après écriture, le serveur relit et vérifie le hash bcrypt, le rôle admin et le statut approuvé avant d’autoriser la connexion.
- Aucun secret n’est écrit dans les journaux.


## V1.3.7 — Accès Administration visible en permanence

Le bouton « Administration » est maintenant indépendant du menu hamburger : il reste visible en permanence sur ordinateur et mobile. Son affichage ne confère aucun privilège ; les actions administratives restent soumises à une session authentifiée et aux rôles `admin` / `moderator` côté interface et côté API. La version du cache PWA est renouvelée pour éviter de conserver l'ancienne navigation après mise à jour.

## Version 1.3.8
Cette version normalise les noms de colonnes retournés par Turso (y compris les schémas historiques en majuscules), ce qui fiabilise la lecture de `password_hash`, `role` et `status`. La récupération administrateur ciblée par variables Render est plus robuste et ne bloque plus le démarrage du service en cas d'incohérence : elle émet un diagnostic non sensible. Aucun document ni compte non ciblé n'est supprimé.

## Version 1.3.8 — Correctif Turso / connexion administrateur
La couche de données normalise maintenant les noms de colonnes issus des schémas SQLite/Turso historiques, y compris les colonnes renvoyées en majuscules. Le bootstrap du compte explicitement défini dans Render contrôle hash, rôle et statut après mise à jour. Si une anomalie résiduelle subsiste, le service reste en ligne et produit un diagnostic non sensible dans les logs. Aucune table ni donnée documentaire n'est supprimée. Voir `GUIDE-MISE-A-JOUR-V1.3.8.md`.


## Version 1.3.9

Cette version corrige la lecture des résultats Turso Compat utilisée par l’authentification et l’espace administrateur. Voir `GUIDE-MISE-A-JOUR-V1.3.9.md`.


## Version 1.4.1 — Gestion des documents publiés

Les déposants peuvent modifier les métadonnées de leurs fiches (titre, activité/catégorie, type de ressource et résumé/commentaire public) depuis « Mon espace ». Les administrateurs disposent en plus de l’onglet « Catalogue publié » dans l’espace Administration pour rechercher et gérer l’ensemble des fiches. Le déposant ou un administrateur peut supprimer définitivement une fiche ; la suppression retire les fichiers PDF et les versions associées, les événements de modération, suivis et alertes. Une trace d’audit de la suppression reste conservée. Le remplacement du PDF continue de passer par le dépôt d’une nouvelle version et sa modération : la version publique actuelle reste disponible tant que la nouvelle version n’est pas approuvée.


## Version 1.4.2 — Ajustement du bandeau d’accueil
La mention « La communauté des éducateurs APN » a été retirée du bandeau d’accueil. Le logo SÉCU’APN, les couleurs de l’application et les fonctions documentaires sont conservés. Les caches PWA sont renouvelés à cette version.
