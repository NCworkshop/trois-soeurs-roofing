# Toitures Compagnons

Tableau de bord de toiture, en français. Un seul compte couvreur suit les clients, les chantiers et les soumissions.

L'application répond sous le préfixe `/roofer` (`basePath` dans `next.config.ts`). En production, on l'ouvre à l'adresse Railway du service, par exemple `https://<domaine>.up.railway.app/roofer`.

## Prérequis

- Node.js 20 ou plus récent (vérifié avec Node.js 22)
- npm

## Installation

```bash
npm install
cp .env.example .env
```

Ajouter `ROOFER_PASSWORD` dans `.env` (ce fichier n'est pas versionné). Puis :

```bash
npx prisma generate
npx prisma migrate dev
npx prisma db seed
npm run dev
```

Ouvrir http://localhost:3000/roofer/login.

La racine http://localhost:3000/ ne sert pas l'application. Le préfixe `/roofer` est obligatoire. Les liens internes passent par `next/link`, qui ajoute ce préfixe. Pour une URL construite à la main (`fetch`, ou une balise qui n'est pas `next/link`), utiliser `withBasePath` dans `lib/base-path.ts`.

`npx prisma generate` est une étape à part. `prisma migrate dev` applique les migrations, mais ne régénère pas le client. `npx prisma db seed` charge trois chantiers fictifs au Québec et crée le compte couvreur si `ROOFER_PASSWORD` est défini.

## Compte couvreur

Il n'y a pas d'inscription publique. La page de connexion demande un nom d'utilisateur et un mot de passe.

`ROOFER_USERNAME` vaut `admin` si elle est absente. `ROOFER_PASSWORD` est lu au démarrage (`npm start`) et pendant `npx prisma db seed`, puis haché avec bcrypt. Si le mot de passe de l'environnement ne correspond plus au hachage enregistré, le hachage est remplacé. Le mot de passe ne va ni dans le dépôt, ni dans ce README, ni dans `.env.example`.

`SESSION_SECRET` signe le cookie `httpOnly`, limité au chemin `/roofer`. En production, le démarrage s'arrête si `ROOFER_PASSWORD` est absent.

## Scripts

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` | `prisma generate`, puis compilation de production |
| `npm run start` | Migrations, compte couvreur, puis serveur de production |
| `npm run lint` | ESLint |
| `npm run db:generate` | Régénère le client Prisma |
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:seed` | `prisma db seed` |
| `npm run db:create-roofer` | Relit l'environnement et crée ou met à jour le compte |

## Base de données

SQLite pour la v1. Le fichier est `DATABASE_URL` (`file:./dev.db` en local, `file:/data/dev.db` sur le volume Railway). Il n'est pas versionné. Les migrations dans `prisma/migrations/` le sont. La configuration Prisma est dans `prisma7.config.ts`.

Les photos vont dans `UPLOAD_DIR` (`./uploads` en local, `/data/uploads` sur Railway) et sont servies par une route authentifiée.

SQLite n'a ni énumération ni tableau natifs.

- Les types de chantier, les statuts et les priorités sont des `enum` Prisma, stockés en `TEXT`. La migration n'ajoute pas de contrainte `CHECK`. Le client Prisma refuse une valeur inconnue ; un SQL brut pourrait encore l'écrire.
- Les photos sont des lignes `JobPhoto`, une URL par ligne, liées au chantier.

Une adresse appartient à un client. Un chantier pointe vers cette adresse et vers le même client. Le jeu de données vérifie que les deux correspondent.

## Déploiement

Le service tourne sur Railway, avec Nixpacks (`railway.json`). Au démarrage, `npm start` crée les dossiers, lance `prisma migrate deploy`, synchronise le compte couvreur, puis `next start`.

1. Ouvrir [railway.com](https://railway.com) et cliquer **New Project**.
2. Choisir **GitHub Repository**, puis le dépôt `trois-soeurs-roofing`.
3. Ouvrir le service créé. Onglet **Settings**, section **Volumes**, cliquer **Add Volume**. Chemin de montage : `/data`.
4. Onglet **Variables**. Ajouter :

| Variable | Valeur |
| --- | --- |
| `DATABASE_URL` | `file:/data/dev.db` |
| `UPLOAD_DIR` | `/data/uploads` |
| `SESSION_SECRET` | une longue chaîne aléatoire |
| `ROOFER_USERNAME` | `admin` |
| `ROOFER_PASSWORD` | le mot de passe choisi pour le compte (jamais dans le dépôt) |
| `ROOFER_NAME` | facultatif, nom affiché dans la barre |

5. Onglet **Settings**, section **Networking**, cliquer **Generate Domain**.
6. Redéployer le service une fois le volume et les variables en place (bouton **Deploy** / **Redeploy**), pour que SQLite et les photos soient créés sur `/data` et non sur le disque éphémère.
7. Ouvrir `https://<domaine>.up.railway.app/roofer`.

`basePath` est déjà `/roofer`. Next.js s'attend à recevoir ce préfixe : une adresse qui le retire répond 404.

`bricodev.com` est un site statique sur GitHub Pages. Il ne peut pas transmettre `/roofer` vers Railway. L'application se consulte à son URL Railway, sous `/roofer`. Le chemin `bricodev.com/roofer` sera traité dans le dépôt `bricodev-site`, au choix du propriétaire : une page de redirection, ou Cloudflare. Ce dépôt-ci ne configure pas ce lien.
