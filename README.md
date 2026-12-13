# Tiesknov – site complet

## Lancer en local
    npm install
    ADMIN_EMAIL=toi@mail.com ADMIN_PASSWORD=unmotdepasse npm start
Site : http://localhost:3000 — Espace fondateurs : http://localhost:3000/admin

## Mettre en ligne (https automatique)
1. Mets ce dossier sur GitHub.
2. Sur Render, Railway ou Fly.io : nouveau "Web Service" relié au dépôt.
   Build : `npm install` — Start : `npm start`.
3. Variables d'environnement : ADMIN_EMAIL, ADMIN_PASSWORD, NODE_ENV=production,
   et DATA_DIR = chemin d'un disque persistant (sinon les articles, promos et comptes
   sont perdus à chaque redémarrage).
4. Ajoute ton nom de domaine dans les réglages de l'hébergeur.

## Espace fondateurs (/admin)
Site (nom, bandeau), articles, événements, promos, bannir des clients, ajouter ou retirer des fondateurs.
Le paiement n'est pas branché (à relier à Stripe ou Shopify).

## Déploiement en un clic sur Render
Le fichier render.yaml configure tout (https, disque persistant, variables). Sur render.com : New > Blueprint, choisis ton dépôt GitHub, renseigne ADMIN_EMAIL et ADMIN_PASSWORD, puis Apply. L'offre avec disque est payante.
