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

`npx prisma generate` est une étape à part. `prisma migrate dev` applique les migrations, mais ne régénère pas le client. `npx prisma db seed` charge trois chantiers fictifs au Québec, les prix de départ de la soumission, et crée le compte couvreur si `ROOFER_PASSWORD` est défini.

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
| `npm test` | Calcul de soumission, lecture Solar, parité français / anglais |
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

## Langue

Réglages propose Français et English. Le français est le choix par défaut. Le bouton enregistre un cookie `tc-locale`, valable un an, sur le chemin `/roofer`. La page de connexion reprend ce choix. Chaque chaîne visible passe par `lib/i18n`. Une clé absente lève une erreur : l'anglais ne retombe pas sur le français.

## Soumission automatique

Depuis un chantier, « Générer la soumission » ouvre deux cartes.

- **Soumission automatique.** L'adresse du chantier est géocodée si elle n'a pas encore de latitude. `buildingInsights:findClosest` (qualité minimale `LOW`) fournit les versants : superficie, pente, azimut. Une image satellite statique s'affiche quand la clé existe. Elle est demandée par le serveur (`/roofer/api/satellite`) : la clé ne va pas au navigateur.
- **Secours.** Sans clé, sans toit reconnu, ou si l'API échoue, on saisit la superficie vue du dessus (pi² ou m²), la pente (x/12) et le nombre de versants. Si l'adresse a une position, le contour peut être tracé sur les tuiles Esri World Imagery. L'aire du polygone est la superficie au sol.
- **Roofer Compagnon.** Une page « Bientôt disponible ». `ROOFER_COMPAGNON_URL` peut ajouter un lien http(s). Ce dépôt ne mesure rien en réalité augmentée.

Quelques questions suivent : revêtement, couches à arracher, étages, pente confirmée, cheminées, puits de lumière, évents, larmier, ventilation de faîte, conteneur, permis. Les lignes restent modifiables. L'envoi par le journal (courriel fictif) et le statut « envoyée » sont inchangés.

### Calcul

Les prix et les rendements se règlent dans Réglages. Le jeu de départ est étiqueté « valeurs par défaut — à ajuster ». Ce ne sont pas des prix du marché.

- Facteur de pente = √(1 + (x/12)²). Superficie réelle = superficie au sol × facteur. Si Solar a déjà une superficie de versant et que la pente confirmée ne change pas, cette superficie est gardée.
- Carrés = superficie réelle / 100 pi². La perte (10 % simple, 15 % moyenne, 20 % complexe, selon versants, pente et percements) s'applique aux matériaux, pas à la main-d'œuvre.
- Heures = carrés × heures/carré × multiplicateur de pente × multiplicateur d'étages, plus le même produit pour chaque couche arrachée. Jours = heures / (équipe × heures par jour), arrondis à la demi-journée supérieure.
- Marge = sous-total × pourcentage. Hors taxes = sous-total + marge. TPS = 5 % du hors taxes. TVQ = 9,975 % du hors taxes, sans empiler la TPS.

Les avant-toits, le faîte et le périmètre sont estimés en traitant l'empreinte comme un carré de côté √(superficie au sol) : deux versants pour un pignon, quatre pour un toit en croupe.

## Déploiement

Le service tourne sur Railway, avec Railpack (`railway.json`). Au démarrage, `npm start` crée les dossiers, lance `prisma migrate deploy`, synchronise le compte couvreur, puis `next start`.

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
| `GOOGLE_MAPS_API_KEY` | facultatif. Solar API, Geocoding API et Maps Static API, facturation Google Cloud activée |
| `ROOFER_COMPAGNON_URL` | facultatif, lien http(s) vers Roofer Compagnon |

5. Onglet **Settings**, section **Networking**, cliquer **Generate Domain**.
6. Redéployer le service une fois le volume et les variables en place (bouton **Deploy** / **Redeploy**), pour que SQLite et les photos soient créés sur `/data` et non sur le disque éphémère.
7. Ouvrir `https://<domaine>.up.railway.app/roofer`.

`basePath` est déjà `/roofer`. Next.js s'attend à recevoir ce préfixe : une adresse qui le retire répond 404.

`bricodev.com` est un site statique sur GitHub Pages. Il ne peut pas transmettre `/roofer` vers Railway. L'application se consulte à son URL Railway, sous `/roofer`. Le chemin `bricodev.com/roofer` sera traité dans le dépôt `bricodev-site`, au choix du propriétaire : une page de redirection, ou Cloudflare. Ce dépôt-ci ne configure pas ce lien.
