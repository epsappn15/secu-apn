## V1.3.6 — Onglet Administration permanent

- L’onglet « Administration » est visible en permanence dans la navigation, que l’utilisateur soit connecté ou non.
- Un visiteur non connecté voit une invitation à ouvrir son espace de connexion.
- Un éducateur connecté voit une explication indiquant que les fonctions de gestion sont réservées aux administrateurs et modérateurs.
- Les administrateurs et modérateurs conservent leurs espaces dédiés.
- Les chargements d’API d’administration sont déclenchés uniquement pour les rôles autorisés côté interface ; les protections serveur `requireAuth`, `requireStaff` et `requireAdmin` restent inchangées.
- Cette modification n’ajoute aucune table et ne modifie pas les données Turso.

# Journal des modifications

## V1.3.4 — Migration Turso idempotente
- Corrige le démarrage lorsque `users.password_hash` existe déjà dans Turso.
- Vérifie les colonnes via `PRAGMA table_info` et traite uniquement l'erreur précise de colonne dupliquée comme un état déjà migré.
- Applique la même protection à `documents.published_version`.
- Ne supprime aucune table ni aucun enregistrement.
- Conserve le bootstrap administrateur sans accès au Shell Render.

# Historique des versions

## 1.2.0 — Parcours métier complets

- Administration des comptes éducateurs : validation, refus, suspension et attribution du rôle modérateur.
- Espace personnel avec état des contributions et statut de la dernière version.
- Dépôt d'une nouvelle version PDF avec commentaire de changement.
- Maintien de la version précédemment publiée tant que la nouvelle version est en modération.
- File de modération centrée sur les versions ; commentaire requis pour un refus ou une demande de correction.
- Historique des versions publiées et téléchargements par version.
- Suivi d'une fiche par utilisateur et alertes internes après validation d'une nouvelle version.
- Centre d'alertes avec marquage individuel ou global comme lu.
- Enregistrement explicite des PDF pour la consultation hors connexion ; liste publique mise en cache après consultation en ligne.
- Migration Turso additive pour introduire `published_version` dans une base existante.
- Vérification de signature PDF, limitation des tailles, contrôle Origin sur les requêtes de modification.
- Icônes PNG PWA 192/512 et métadonnées d'installation améliorées.


## 1.2.1 — Identité visuelle Université de Poitiers
- Intégration du logo fourni dans l'en-tête, sans altération de ses couleurs ou proportions.
- Harmonisation des couleurs d'interface autour du rouge et du taupe institutionnels.
- Ajout de la signature « Nicolas Hayer - 2026 » au pied de page.
- Mise à jour des couleurs du navigateur, du manifeste PWA, des icônes et des caches du service worker.


## 1.2.2 — Correctif migration Turso
- Correction du démarrage sur les bases Turso où `published_version` existe déjà.
- Migration idempotente : seule l’erreur SQLite de colonne déjà existante est ignorée ; les autres erreurs restent bloquantes.
- Conservation du schéma, des comptes, des documents, des versions et des paramètres de déploiement existants.


## 1.3.0 — Espace administrateur
- Tableau de bord synthétique des opérations : inscriptions en attente, documents à examiner, comptes, modérateurs, fiches et versions.
- Journal d’activité consultable par l’administrateur.
- Parcours de navigation différencié entre administrateur et modérateur.
- Initialisation du premier administrateur simplifiée par le script Render Shell ; génération d’un mot de passe robuste affiché une fois.


## 1.3.1 — Initialisation administrateur compatible Render Free
- Remplacement de la dépendance au Shell Render pour la création du premier admin par un bootstrap sécurisé via variables d’environnement.
- Ajout d’une table `app_meta` et d’un marqueur de bootstrap durable dans Turso.
- Le mot de passe n’est pas journalisé et le bootstrap ne s’exécute qu’une seule fois.

## 1.3.1 — Initialisation administrateur compatible Render Free
- Création du premier administrateur par variables d’environnement Render, sans Shell.
- Marqueur de bootstrap durable enregistré dans Turso, pour une initialisation strictement unique.
- Aucun mot de passe n’est écrit dans les logs ; les variables temporaires sont à supprimer après la première connexion.
- Mise à jour du numéro de version API et des caches PWA.


## 1.3.2 — Correctif connexion administrateur / Turso
- Ajout idempotent de `users.password_hash` pour les bases préexistantes.
- Réparation sécurisée du hash du compte admin explicitement configuré dans Render lorsque le champ manque.
- Garde-fou de connexion : un hash absent ne provoque plus un HTTP 500.
- Incrément du cache PWA afin d'éviter de servir l'ancienne interface.


## V1.3.4 — Récupération explicite du compte administrateur
- Le bootstrap répare le compte exact défini dans les variables privées Render lorsqu'il existe sans hash bcrypt valide.
- La récupération ne dépend plus de l'absence d'un marqueur de bootstrap ou d'un autre compte administrateur.
- Un compte disposant déjà d'un hash bcrypt valide n'est jamais modifié par cette procédure.


## V1.3.5 — Connexion et récupération administrateur robustes
- Normalisation homogène des e-mails entre le bootstrap et la connexion.
- Réparation sécurisée des lignes héritées en double pour la même adresse, sans suppression de données.
- Vérification après écriture et récupération au moment de la connexion uniquement avec les identifiants secrets définis dans Render.
- Incrément des caches PWA.


## V1.3.7 — Administration réellement toujours visible

- Le lien Administration est désormais un bouton distinct de la navigation repliable.
- Il reste visible sur ordinateur et sur mobile, même lorsque le menu hamburger est fermé.
- Le menu principal conserve Bibliothèque, Déposer, Mon espace et Alertes.
- Les contenus administratifs restent soumis aux rôles et protections serveur déjà en place.
- Version du cache PWA incrémentée afin de forcer le renouvellement des ressources sur les appareils installés.
- Aucun changement de schéma Turso ni suppression de données.

## 1.3.8 — Normalisation des champs Turso et récupération administrateur
- Normalisation des noms de propriétés retournées par Turso en minuscules.
- Conversion défensive des hashes `password_hash` stockés en BLOB UTF-8.
- Vérification normalisée des rôles et statuts administrateur.
- Récupération ciblée si le hash, le rôle ou le statut du compte désigné sont incohérents.
- Le démarrage n'est plus interrompu par une vérification d'administration en échec ; un diagnostic non sensible est consigné.
