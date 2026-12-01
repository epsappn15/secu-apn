# Recette fonctionnelle SÉCU’APN 1.2.2

Ce guide sert à vérifier les trois parcours après la mise à jour Render.

## Préparation

- Le service Render doit afficher un déploiement réussi.
- `GET https://secu-apn.onrender.com/api/health` doit répondre `ok: true` et `database: connected`.
- Le compte administrateur doit être créé via `npm run admin:create` dans le Shell Render si ce n'est pas déjà fait.

## 1 — Comptes et validation

1. Ouvrir une fenêtre privée et demander une inscription avec une adresse de test.
2. Tenter de se connecter avant validation : l'application doit indiquer que la demande attend l'administration.
3. Se connecter avec le compte administrateur.
4. Ouvrir **Administration → Comptes utilisateurs → En attente**.
5. Valider le compte de test.
6. Se déconnecter, puis vérifier que le compte de test peut se connecter.
7. Vérifier également l'attribution et le retrait du rôle modérateur.

## 2 — Bibliothèque, dépôt et modération

1. Avec le compte test validé, déposer un PDF de test (pas de document opérationnel sensible).
2. Vérifier que la fiche n'apparaît pas dans la bibliothèque publique avant modération.
3. Avec un administrateur ou modérateur, ouvrir **Administration → Documents à modérer**.
4. Publier la fiche et vérifier son apparition dans la bibliothèque.
5. Télécharger le PDF, générer le QR Code et ouvrir le lien public.
6. Depuis le compte auteur, proposer une nouvelle version avec une note de changement.
7. Vérifier que l'ancienne version reste publique pendant la modération de la nouvelle.
8. Valider la nouvelle version, puis vérifier l'historique et le PDF de chaque version publiée.

## 3 — Suivi, alertes et hors connexion

1. Avec un autre compte validé, cliquer sur **Suivre** sur une fiche publiée.
2. Publier une nouvelle version depuis le compte auteur.
3. Valider cette version côté modération.
4. Vérifier qu'une alerte apparaît dans **Alertes** pour le compte qui suit la fiche.
5. Depuis un appareil/navigateur en ligne, cliquer sur **Enregistrer hors ligne** sur un PDF.
6. Attendre le message de confirmation, couper la connexion réseau et ouvrir le lien PDF de la version enregistrée.
7. Répéter ce test sur les navigateurs mobiles ciblés (Safari iOS, Chrome Android) avant généralisation.

## Précautions

- Utiliser des adresses et PDF de test pendant la recette.
- Ne pas envoyer de secrets Turso dans les tickets ou captures d'écran.
- L'alerte livrée en 1.2.0 est une notification interne à l'application, pas un e-mail ni une notification push native.
- La conservation hors connexion dépend du navigateur et du quota de stockage de l'appareil. Le cache conserve au maximum 30 PDF par appareil.
- Cette recette ne remplace pas une revue de sécurité, un contrôle antivirus ni une validation RGPD.


## Correctif V1.2.2 — migration Turso
Le démarrage est désormais compatible avec les deux situations : ancienne base sans `published_version` (la colonne est ajoutée) et base dans laquelle la colonne existe déjà (l’erreur SQLite de doublon précise est ignorée). Ne supprimez pas la base Turso et ne réinitialisez pas son contenu pour appliquer cette mise à jour.
