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

Le démarrage ne supprime pas les autres comptes. Le patron crée les contremaîtres et les employés dans Équipe. Leur mot de passe est haché dans la base de cette installation. Un compte désactivé ne peut plus se connecter.

## Une entreprise par déploiement

`bricodev.com/roofer` est le tableau de bord d'une seule entreprise. La base SQLite de son volume `/data` contient ses utilisateurs, ses chantiers, ses pointages, sa boîte courriel et sa clé OpenAI. Rien de cela n'est partagé avec une autre entreprise.

Une deuxième entreprise s'ajoute par un second service Railway : son propre volume `/data`, son propre `DATABASE_URL`, et ses propres `SESSION_SECRET`, `ROOFER_PASSWORD` et `EMAIL_ENCRYPTION_KEY`. Ne pas copier ces secrets. Ne pas faire pointer deux services vers le même fichier.

Dans le Réglages de ce nouveau tableau de bord, coller la clé OpenAI de cette entreprise et connecter sa boîte. Les employés se créent dans Équipe. Il n'existe pas de variable `OPENAI_API_KEY` : une clé d'environnement serait la même pour chaque copie du service qui la recevrait.

Une table d'entreprises dans la même base demanderait un filtre `companyId` sur chaque lecture. Une requête oubliée mélangerait les chantiers, les mots de passe et les clés. Un déploiement par entreprise évite ce mélange : la base ne peut contenir qu'une société.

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

## Assistant vocal

Un bouton micro est présent dans le tableau de bord. Il ouvre une session GPT-Live (`gpt-live-1.1` par défaut, voix `brise`) en WebRTC. La clé OpenAI ne quitte pas le serveur.

Réglages, section Assistant IA :

- Coller la clé de l'entreprise. Elle est chiffrée avec `AI_KEY_ENCRYPTION_KEY`, ou `EMAIL_ENCRYPTION_KEY` si la première est absente. L'écran ne montre que `sk-…` et les quatre derniers caractères.
- Tester la connexion, remplacer ou supprimer la clé.
- Sans clé enregistrée dans Réglages, l'assistant ne démarre pas. Il n'y a pas de clé OpenAI dans l'environnement.
- Choisir le modèle vocal (`gpt-live-1.1` ou `gpt-live-1`), la voix, et le modèle qui appelle les outils (`gpt-5.6-terra` par défaut, celui de l'exemple WebRTC officiel).
- L'audio est traité par OpenAI, hors du Canada. Aucun son n'est stocké. Les transcriptions ne sont écrites que si l'option est cochée. Elle est décochée par défaut.

L'assistant peut aussi ouvrir les pages, remplir un champ nommé et appuyer sur un bouton, pour la personne connectée seulement. Puncher, noter le travail et chercher un chantier partent tout de suite. Envoyer une soumission, créer un compte, désactiver un compte, exporter la paie ou supprimer quelque chose attend le bouton Confirmer. La clé reste celle enregistrée dans Réglages de cette installation.

Le navigateur envoie l'offre SDP à `POST /roofer/api/assistant/session`. Le serveur l'échange contre une réponse sur `POST https://api.openai.com/v1/live/sessions`, avec la clé dans l'en-tête `Authorization` seulement. Ce n'est pas le jeton éphémère de l'API Realtime (`/v1/realtime/client_secrets`), qui vise un autre modèle. Les outils (recherche, total, préparation d'une soumission, ajustement, envoi) passent par des routes authentifiées. Rien n'est enregistré ni envoyé avant une confirmation dite ou un bouton à l'écran.

Pour obtenir une clé : [platform.openai.com/api-keys](https://platform.openai.com/api-keys), créer une clé secrète du projet de cette entreprise, puis la coller dans Réglages. Elle reste dans la base de cette installation.

## Courriel

Réglages, section Courriel, relie la boîte du couvreur. Une seule boîte est active. Les jetons et le mot de passe d'application sont chiffrés (AES-256-GCM) avec `EMAIL_ENCRYPTION_KEY`. Ils ne sont pas journalisés.

Trois connexions :

- Gmail, OAuth 2.0, accès hors ligne, portées `gmail.readonly` et `gmail.send`.
- Outlook / Microsoft 365, plateforme d'identité Microsoft, portées `Mail.Read`, `Mail.Send`, `offline_access` et `User.Read`, via Microsoft Graph. Le locataire est `MS_OAUTH_TENANT`, ou `common` s'il est absent.
- IMAP / SMTP, avec hôte, port, utilisateur et mot de passe d'application.

La relève se fait avec le bouton « Relever le courriel », et toute seule si la dernière relève date de plus de quinze minutes, à l'ouverture d'un chantier, d'un client ou des réglages. Un message est rattaché au client dont l'adresse est l'expéditeur ou un destinataire, puis au chantier le plus récent de ce client. Le fil s'affiche sur la fiche du client et sur ses chantiers.

Si une boîte est connectée, l'envoi d'une soumission part de cette boîte. Un PDF est joint quand `pdfUrl` est une adresse http(s) lisible. Sinon, le journal actuel reste en place et le chantier affiche : « Aucun courriel n'est connecté. La soumission est marquée envoyée, mais le message n'a pas été transmis. »

Les jetons d'accès sont renouvelés automatiquement.

### Google Cloud

Les portées Gmail sont restreintes. En production, Google demande une vérification de l'application. En mode test, jusqu'à 100 utilisateurs inscrits comme testeurs peuvent se connecter.

1. Ouvrir [Google Cloud Console](https://console.cloud.google.com/), choisir ou créer un projet, et activer la facturation si elle ne l'est pas déjà.
2. API et services, Bibliothèque. Activer **Gmail API**.
3. API et services, Écran de consentement OAuth. Type externe, ajouter l'adresse du couvreur comme utilisateur test tant que l'application n'est pas vérifiée.
4. API et services, Identifiants, Créer un identifiant, ID client OAuth, type Application Web.
5. URI de redirection autorisés :

   - `https://toitures-compagnons-web-production.up.railway.app/roofer/api/courriel/google/callback`
   - `https://bricodev.com/roofer/api/courriel/google/callback`
   - `http://localhost:3000/roofer/api/courriel/google/callback` pour le développement

6. Copier l'ID client et le secret dans `GOOGLE_OAUTH_CLIENT_ID` et `GOOGLE_OAUTH_CLIENT_SECRET`.

### Microsoft Entra (Azure)

1. Ouvrir le [portail Azure](https://portal.azure.com/), Microsoft Entra ID, Inscriptions d'applications, Nouvelle inscription.
2. Types de comptes : comptes de n'importe quel annuaire organisationnel et comptes Microsoft personnels, si `MS_OAUTH_TENANT` vaut `common`.
3. URI de redirection, plateforme Web :

   - `https://toitures-compagnons-web-production.up.railway.app/roofer/api/courriel/microsoft/callback`
   - `https://bricodev.com/roofer/api/courriel/microsoft/callback`
   - `http://localhost:3000/roofer/api/courriel/microsoft/callback` pour le développement

4. Certificats et secrets, Nouveau secret client. Le copier tout de suite.
5. Autorisations d'API, Microsoft Graph, autorisations déléguées : `Mail.Read`, `Mail.Send`, `User.Read`, `offline_access`.
6. Copier l'ID d'application dans `MS_OAUTH_CLIENT_ID`, le secret dans `MS_OAUTH_CLIENT_SECRET`, et le locataire dans `MS_OAUTH_TENANT` (`common` par défaut).

### Clé de chiffrement

`EMAIL_ENCRYPTION_KEY` est une clé de 32 octets, en base64 (`openssl rand -base64 32`) ou en hexadécimal sur 64 caractères. Sans elle, aucune boîte ne peut être enregistrée. La changer rend les jetons déjà enregistrés illisibles : il faut reconnecter la boîte.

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
| `GOOGLE_OAUTH_CLIENT_ID` | ID client OAuth Web pour Gmail |
| `GOOGLE_OAUTH_CLIENT_SECRET` | secret du client OAuth Google (jamais dans le dépôt) |
| `MS_OAUTH_CLIENT_ID` | ID d'application Entra pour Outlook |
| `MS_OAUTH_CLIENT_SECRET` | secret client Entra (jamais dans le dépôt) |
| `MS_OAUTH_TENANT` | facultatif, `common` par défaut |
| `EMAIL_ENCRYPTION_KEY` | 32 octets en base64 ou 64 caractères hexadécimaux. Sert aussi à chiffrer la clé OpenAI si `AI_KEY_ENCRYPTION_KEY` est absente |
| `AI_KEY_ENCRYPTION_KEY` | facultatif. Même format. Prioritaire pour la clé OpenAI. Propre à cette entreprise |

5. Onglet **Settings**, section **Networking**, cliquer **Generate Domain**.
6. Redéployer le service une fois le volume et les variables en place (bouton **Deploy** / **Redeploy**), pour que SQLite et les photos soient créés sur `/data` et non sur le disque éphémère.
7. Ouvrir `https://<domaine>.up.railway.app/roofer`.

`basePath` est déjà `/roofer`. Next.js s'attend à recevoir ce préfixe : une adresse qui le retire répond 404.

`bricodev.com` est un site statique sur GitHub Pages. Il ne peut pas transmettre `/roofer` vers Railway. L'application se consulte à son URL Railway, sous `/roofer`. Le chemin `bricodev.com/roofer` sera traité dans le dépôt `bricodev-site`, au choix du propriétaire : une page de redirection, ou Cloudflare. Ce dépôt-ci ne configure pas ce lien.
