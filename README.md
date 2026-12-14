# Trois Sœurs Compagnons

Tableau de bord de toiture, en français. Cette version met en place l'application Next.js et la base SQLite : clients, adresses, chantiers et soumissions. L'authentification, le menu et les formulaires viendront ensuite.

L'application est servie sous https://bricodev.com/roofer.

## Prérequis

- Node.js 20 ou plus récent (vérifié avec Node.js 22)
- npm

## Installation

```bash
npm install
cp .env.example .env
npx prisma generate
npx prisma migrate dev
npx prisma db seed
npm run dev
```

Ouvrir http://localhost:3000/roofer.

La racine http://localhost:3000/ ne sert pas l'application. Le préfixe `/roofer` est obligatoire : `basePath` est défini dans `next.config.ts`. Les liens internes passent par `next/link`, qui ajoute ce préfixe. Pour une URL construite à la main (`fetch`, ou une balise qui n'est pas `next/link`), utiliser `withBasePath` dans `lib/base-path.ts`.

`npx prisma generate` est une étape à part. `prisma migrate dev` applique les migrations, mais ne régénère pas le client. `npx prisma db seed` charge trois chantiers fictifs au Québec et remplace ces données s'il est relancé.

## Compte couvreur

Il n'y a pas d'inscription publique. La page de connexion demande un nom d'utilisateur et un mot de passe.

`ROOFER_USERNAME` vaut `admin` si elle est absente. `ROOFER_PASSWORD` est lu au démarrage et pendant `npx prisma db seed`, puis haché avec bcrypt. Si le mot de passe de l'environnement ne correspond plus au hachage enregistré, le hachage est remplacé. Le mot de passe ne va ni dans le dépôt, ni dans ce README, ni dans `.env.example`.

`SESSION_SECRET` signe le cookie `httpOnly`, limité au chemin `/roofer`. En production, le démarrage s'arrête si `ROOFER_PASSWORD` est absent. Les variables à poser sur Railway sont dans Déploiement.

La page de connexion est http://localhost:3000/roofer/login. Le reste de l'application redirige vers cette page tant que la session est absente.

Le fichier `dev.db` est créé à la racine du dépôt. Il n'est pas versionné, pas plus que `.env`. Le modèle est `.env.example`.

## Scripts

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` | Compilation de production |
| `npm run start` | Serveur de production |
| `npm run lint` | ESLint |
| `npm run db:generate` | Régénère le client Prisma |
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:seed` | `prisma db seed` |

## Base de données

SQLite pour la v1. Les migrations dans `prisma/migrations/` sont versionnées. La configuration Prisma est dans `prisma7.config.ts` : c'est le nom lu par Prisma 7.10, et `prisma db seed` y est branché.

SQLite n'a ni énumération ni tableau natifs.

- Les types de chantier, les statuts et les priorités sont des `enum` Prisma, stockés en `TEXT`. La migration n'ajoute pas de contrainte `CHECK`. Le client Prisma refuse une valeur inconnue ; un SQL brut pourrait encore l'écrire.
- Les photos sont des lignes `JobPhoto`, une URL par ligne, liées au chantier. Ce n'est pas une colonne JSON.

Une adresse appartient à un client. Un chantier pointe vers cette adresse (`addressId`) et vers le même client (`clientId`). Le jeu de données vérifie que les deux correspondent. SQLite ne peut pas imposer cette règle d'une table à l'autre.

La page d'accueil ne lit pas la base. Il faut tout de même un `.env` avant une commande Prisma, parce que `prisma7.config.ts` exige `DATABASE_URL`.

## Déploiement

1. Importer ce dépôt dans Vercel avec le preset Next.js.
2. `basePath` est déjà fixé à `/roofer` dans `next.config.ts`.
3. Le projet qui sert déjà `bricodev.com` doit réécrire `/roofer` vers l'URL Vercel de ce déploiement, en conservant le préfixe. Exemple, à placer dans ce projet :

```json
{ "source": "/roofer", "destination": "https://<deploiement>.vercel.app/roofer" }
```

```json
{ "source": "/roofer/:path*", "destination": "https://<deploiement>.vercel.app/roofer/:path*" }
```

La réécriture se fait du côté du projet bricodev.com. Ce dépôt ne règle pas le domaine. Next.js s'attend à recevoir le chemin `/roofer` : une réécriture qui retire le préfixe renvoie une 404.

La page actuelle n'a pas besoin de `DATABASE_URL` sur Vercel. Un fichier SQLite ne se conserve pas sur les fonctions Vercel. Le choix d'une base distante attendra qu'une route lise les données.
