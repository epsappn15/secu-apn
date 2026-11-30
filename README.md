# SÉCU'APN — Render Edition v1.0

Architecture autonome : React/PWA + API Express/Node.js + PostgreSQL sur Render.

## Fonctionnalités présentes dans ce socle
- Application responsive et manifest PWA.
- API Node/Express et contrôle de santé `/api/health`.
- Inscription libre avec statut `pending`.
- Connexion par mot de passe hashé et session stockée en PostgreSQL.
- Rôles éducateur, modérateur, administrateur.
- Dépôt PDF (20 Mo par défaut) par les comptes validés.
- Modération : publier, demander une correction ou refuser.
- Bibliothèque publique limitée aux documents publiés.
- Téléchargement contrôlé des PDF publiés.
- Génération de QR Code vers une fiche publique dédiée (`/f/:id`).
- Notifications internes de décision de modération.
- Historique de versions prévu dans le schéma SQL.

## Déploiement Render depuis GitHub
1. Décompresser l'archive.
2. Créer un dépôt GitHub `secu-apn` (privé conseillé pendant la recette).
3. Importer le contenu du dossier à la racine du dépôt et pousser sur `main`.
4. Dans Render, choisir **New > Blueprint**, puis sélectionner le dépôt.
5. Render lit `render.yaml` et crée le service web, PostgreSQL et le disque persistant.
6. Renseigner `PUBLIC_BASE_URL` avec l'URL Render du service.
7. Après le premier déploiement, créer l'administrateur avec la commande Shell Render :
   `npm run admin:create -- admin@votre-domaine.fr "UnMotDePasseTresLongEtUnique" "Administrateur"`
8. Se connecter, puis approuver les comptes dans l'interface d'administration (l'écran d'administration des comptes est une prochaine itération ; à ce stade, la validation initiale peut se faire via une requête SQL d'administration).

## Première validation d'un compte éducateur
Dans Render > PostgreSQL > Connect, ouvrir psql et exécuter :
`UPDATE users SET status='approved', approved_at=now(), approved_by=(SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1) WHERE email='educateur@example.fr';`
À automatiser ensuite dans un écran d'administration des comptes.

## Limites à traiter avant ouverture publique
Ce dépôt est un socle fonctionnel de développement, pas une certification de sécurité ni un produit prêt à recevoir des documents opérationnels sans recette.
- Ajouter un jeton CSRF pour les actions authentifiées et durcir CORS/origines.
- Ajouter vérification e-mail (SMTP), récupération de mot de passe et politique de sessions.
- Implémenter l'écran d'administration des comptes.
- Implémenter le dépôt d'une nouvelle version d'un document existant, son contrôle et le basculement atomique de version.
- Ajouter analyse antivirus (ClamAV ou service adapté), détection réelle du type de fichier et nettoyage des métadonnées PDF.
- Ajouter pagination, index de recherche et tests automatisés.
- Ajouter alertes e-mail/push, préférences d'abonnement et notifications de retrait urgent.
- Mode hors connexion : seule l'interface est mise en cache ici. Le téléchargement sécurisé et l'accès offline des PDF doivent être conçus avec une politique d'expiration/révocation et une information explicite sur la date de synchronisation. Ne pas mettre en cache les documents privés ni les fichiers en attente.
- Les QR Codes pointent vers une fiche publique dédiée `/f/:id`.
- Disque persistant Render : un disque est lié à une instance et peut empêcher le déploiement sans interruption / la mise à l'échelle horizontale. Pour une disponibilité multi-instance, migrer les PDF vers un stockage objet S3-compatible, avec clés privées et URL signées.
- Configurer sauvegardes PostgreSQL, sauvegardes des documents et tester les restaurations.
- Faire une revue des permissions, tests d'intrusion, conformité RGPD, mentions légales, politique de confidentialité, conditions d'utilisation et droits d'auteur.
- Ajouter une validation éditoriale spécifique aux documents de secours et de sécurité avant publication.

## Important
- Ne jamais committer `.env`, mots de passe, secrets ou clés.
- Utiliser un mot de passe administrateur unique et fort.
- Le disque persistant et la base doivent être sauvegardés séparément.
- Les documents publiés ne remplacent pas les protocoles officiels ni les formations de secours.
