# Plateforme CSSE-SADA — Guide Technique & Installation

Application web officielle du **Complexe Scolaire Scientifique d’Excellence Sada Tamimou Wane** (Mbour, Sénégal).  
Ce document est destiné au **technicien informatique de l’établissement** pour installer, configurer, sécuriser et maintenir la plateforme et sa base de données sans erreur.

---

## Sommaire

1. [Présentation et espaces de la plateforme](#1-présentation-et-espaces-de-la-plateforme)
2. [Prérequis et dépendances](#2-prérequis-et-dépendances)
3. [Démarrage rapide (installation locale)](#3-démarrage-rapide-installation-locale)
4. [Compte par défaut (administrateur unique)](#4-compte-par-défaut-administrateur-unique)
5. [Variables et fichiers de configuration](#5-variables-et-fichiers-de-configuration)
6. [Bases de données compatibles et procédures d’installation](#6-bases-de-données-compatibles-et-procédures-dinstallation)
   - [Option A — Firebase Firestore & Storage (Native, recommandée)](#option-a--firebase-firestore--storage-native-recommandée)
   - [Option B — Émulateur Firebase local (tests hors-ligne)](#option-b--émulateur-firebase-local-tests-hors-ligne)
   - [Option C — PostgreSQL / Cloud SQL (via API backend)](#option-c--postgresql--cloud-sql-via-api-backend)
   - [Option D — Supabase (PostgreSQL + Auth + Storage)](#option-d--supabase-postgresql--auth--storage)
   - [Option E — MySQL / MariaDB (via API backend)](#option-e--mysql--mariadb-via-api-backend)
   - [Option F — Auto-hébergement NoSQL (PocketBase / Appwrite / MongoDB)](#option-f--auto-hébergement-nosql-pocketbase--appwrite--mongodb)
7. [Schéma complet des 22 collections / tables](#7-schéma-complet-des-22-collections--tables)
8. [Stockage des fichiers et pièces jointes](#8-stockage-des-fichiers-et-pièces-jointes)
9. [Déploiement en production](#9-déploiement-en-production)
10. [Sécurité et bonnes pratiques](#10-sécurité-et-bonnes-pratiques)
11. [Vérifications et dépannage rapide](#11-vérifications-et-dépannage-rapide)

---

## 1. Présentation et espaces de la plateforme

- **Site public** (`/`, `/galerie`, `/contact`, `/connexion`) : présentation du lycée, niveaux scientifiques (`Seconde S` à `Terminale S2`), galerie photos, formulaire de contact et portail de connexion.
- **Administration** (`admin`) : vue générale, messagerie interne, comptes (élèves/professeurs), classes, matières, demandes d’inscription, annonces, galerie, contact, corbeille, paramètres.
- **Professeur** (`teacher`) : vue générale, messagerie, **Cours** (libre accès, sans expiration), **Exercices** (libre accès, sans expiration), **Exercices à rendre** (avec date limite), **Rendus** (correction, note sur 20 et détection IA), **Évaluations** (réservées aux professeurs, invisibles aux élèves), élèves, vidéos, annonces, paramètres.
- **Élève** (`student`) : vue d’ensemble, **Cours**, **Exercices**, **Exercices à rendre**, **Mes rendus**, vidéos, annonces, paramètres (changement de mot de passe autorisé, identifiant non modifiable).

---

## 2. Prérequis et dépendances

### Logiciels requis sur le poste / serveur

| Outil | Version minimale | Utilité |
| --- | --- | --- |
| **Node.js** | `20.19+` ou `22.12+` (LTS recommandé) | Requis par **Vite 7** |
| **npm** | `10+` (inclus avec Node.js) | Installation des paquets et scripts |
| **Git** *(optionnel)* | `2.x` | Récupération et mises à jour du code |
| **Firebase CLI** *(Option A/B)* | Dernière version (`npm i -g firebase-tools`) | Déploiement des règles `firestore.rules` |
| **Java JDK 17+** *(Option B uniquement)* | `17+` | Exécution de l’émulateur Firestore local |

### Dépendances de l’application (`package.json`)

**Exécution (`dependencies`) :**
- `react` (`^18.3.1`) et `react-dom` (`^18.3.1`) — interface web
- `react-router-dom` (`^7.18.8`) — navigation entre pages publiques et espace connecté
- `firebase` (`^13.5.1`) — SDK Firebase Firestore & Storage
- `lucide-react` (`^0.446.0`) — icônes vectorielles
- `@firebase/eslint-plugin-security-rules` (`^0.0.2`) — vérification de sécurité des règles Firestore

**Développement (`devDependencies`) :**
- `vite` (`^7.3.7`) & `@vitejs/plugin-react` (`^5.1.1`) — serveur local et compilation
- `typescript` (`^5.5.3`) — typage statique
- `tailwindcss` (`^3.4.1`), `postcss` (`^8.4.35`), `autoprefixer` (`^10.4.18`) — styles CSS
- `eslint` (`^9.9.1`), `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals` — qualité du code
- `@types/react`, `@types/react-dom` — types TypeScript pour React

---

## 3. Démarrage rapide (installation locale)

```bash
# 1. Se placer dans le dossier du projet
cd /chemin/vers/le/projet

# 2. Vérifier la version de Node.js (doit être >= 20.19 ou >= 22.12)
node -v

# 3. Installer toutes les dépendances
npm install

# 4. Vérifier que la configuration Firebase est présente (voir section 5)
# Fichier requis : firebase-applet-config.json à la racine du projet

# 5. Lancer les vérifications techniques
npm run typecheck   # Vérification TypeScript (aucune erreur attendue)
npm run lint        # Vérification ESLint + règles Firestore (0 erreur attendue)
npm run build       # Compilation de production dans dist/
# (Optionnel avec Bun) : bun test src/lib/security.test.ts src/lib/aiDetector.test.ts firestore.rules.test.ts

# 6. Démarrer le serveur de développement
npm run dev         # Accessible sur http://localhost:3000
```

> **Note :** Pour tester le rendu de production compilé en local, utilisez `npm run preview` après `npm run build`.

---

## 4. Compte par défaut (administrateur unique)

La plateforme fonctionne avec **un seul compte par défaut** (aucun compte élève ou professeur précréé par l’amorçage).  
**Il n’y a aucun système d’e-mail interne** : la connexion se fait **uniquement par identifiant et mot de passe** vérifiés en base de données (`auth_credentials` + `profiles`). Le champ `email` encore présent dans `profiles` (ex. `admin@csse-sada.sn`, `etu-0001@csse-sada.sn`) est **uniquement une valeur technique de remplissage** conservée pour la compatibilité du schéma — aucun e-mail n’est envoyé ni requis pour se connecter.

| Champ | Valeur par défaut |
| --- | --- |
| **Identifiant** | `admin` |
| **Mot de passe par défaut** | `admin921` *(à changer impérativement dès la première connexion)* |
| **Rôle** | `admin` (Direction / Administration) |
| **Stockage du mot de passe** | Condensat **SHA-256 itéré (1 501 tours) avec sel** dans `auth_credentials/admin` (`INITIAL_ADMIN_SALT` / `INITIAL_ADMIN_HASH` dans `src/lib/auth.ts`) |

### Comment définir ou réinitialiser le mot de passe du compte `admin`

Avant le premier déploiement (ou pour le changer immédiatement après installation), le technicien peut modifier le mot de passe depuis **Paramètres → Sécurité** une fois connecté, **ou** générer un nouveau sel + hash compatible avec `src/lib/auth.ts` :

```bash
node -e "
const crypto = require('crypto');
const password = process.argv[1];
if (!password || password.length < 8) {
  console.error('Fournissez un mot de passe d\'au moins 8 caractères.');
  process.exit(1);
}
const salt = crypto.randomBytes(16).toString('hex');
const base = Buffer.from(salt + ':' + password, 'utf8');
let digest = crypto.createHash('sha256').update(base).digest();
for (let i = 0; i < 1500; i++) {
  digest = crypto.createHash('sha256').update(Buffer.concat([digest, base])).digest();
}
console.log('INITIAL_ADMIN_SALT =', JSON.stringify(salt));
console.log('INITIAL_ADMIN_HASH =', JSON.stringify(digest.toString('hex')));
" "RemplacerParUnMotDePasseFort!"
```

1. **Avant la toute première connexion `admin` (base vide) :** remplacez les deux constantes `INITIAL_ADMIN_SALT` et `INITIAL_ADMIN_HASH` en haut de `src/lib/auth.ts` (lignes 27-28), puis recompilez (`npm run build`). À la première connexion avec l’identifiant `admin`, l’application crée automatiquement :
   - `auth_credentials/admin`
   - `profiles/admin`
   - `school_meta/bootstrapped` (verrou d’initialisation unique)
   - Les **5 classes par défaut** : `Seconde S`, `Première S1`, `Première S2`, `Terminale S1`, `Terminale S2`
   - `app_settings/1` (limites globales : `max_note_length: 500`, `max_announcement_length: 2000`)
2. **Après initialisation (si mot de passe `admin` oublié) :** dans la console Firebase → **Firestore Database** → collection `auth_credentials` → document `admin`, mettez à jour manuellement les champs `password_salt` et `password_hash` (et `updated_at` avec l’heure actuelle), ou connectez-vous et utilisez **Paramètres → Sécurité → Modifier mon mot de passe**.

### Création des autres comptes (professeurs et élèves)

- L’administrateur crée chaque compte depuis **Comptes → Ajouter**.
- **Élèves :** identifiant unique généré automatiquement par ordre (`ETU-0001`, `ETU-0002`, …), mot de passe initial commun **`csse2026`** (en minuscules). L’élève peut modifier son mot de passe depuis **Paramètres → Sécurité** (jamais son identifiant). L’administrateur **peut consulter** le mot de passe actuel de l’élève (y compris après modification) mais **ne peut pas le modifier**.
- **Professeurs :** identifiant unique généré par ordre (`ENS-0001`, `ENS-0002`, …) avec un mot de passe unique modifiable depuis **Paramètres → Sécurité** ou réinitialisable par l’administrateur.
- **Export PDF par classe :** l’administrateur (**Classes**) et le professeur (**Élèves**) peuvent télécharger la fiche PDF d’une classe (nom de la classe en haut, tableau à 2 colonnes : **Nom complet** et **Identifiant**).

---

## 5. Variables et fichiers de configuration

### Configuration actuelle (Option A — Firebase)

L’application **n’exige aucune variable `.env` privée** pour démarrer : la configuration client Firebase est chargée directement depuis **`firebase-applet-config.json`** (importé dans `src/lib/firebase.ts`).

Structure exacte attendue pour `firebase-applet-config.json` à la racine du projet :

```json
{
  "projectId": "votre-projet-firebase",
  "appId": "1:000000000000:web:xxxxxxxxxxxx",
  "apiKey": "VOTRE_CLE_WEB_FIREBASE_PUBLIQUE",
  "authDomain": "votre-projet-firebase.firebaseapp.com",
  "firestoreDatabaseId": "(default)",
  "storageBucket": "votre-projet-firebase.firebasestorage.app",
  "messagingSenderId": "000000000000",
  "measurementId": "",
  "oAuthClientId": "",
  "recaptchaSiteKey": ""
}
```

> **Point critique :** le champ `firestoreDatabaseId` est passé explicitement à `getFirestore(app, firebaseConfig.firestoreDatabaseId)` dans `src/lib/firebase.ts`.
> - Si vous créez la base standard dans la console Firebase, mettez **`"(default)"`**.
> - Si vous utilisez une base Firestore nommée (ex. `csse-sada-db`), mettez **son identifiant exact** (visible dans Firebase Console → Firestore Database). Une erreur sur ce champ provoque des erreurs réseau ou `NOT_FOUND`.
> - Avant de déployer pour votre établissement, remplacez les valeurs de `firebase-applet-config.json` par celles de **votre propre projet Firebase**.

> **Sécurité :** ne placez **jamais** de clé de compte de service (`serviceAccountKey.json`), mot de passe SQL, secret JWT ou clé privée dans `firebase-applet-config.json`, `.env` préfixé `VITE_`, ou dans le code frontend.

### Fichier `.env.example`

Le fichier `.env.example` fourni rappelle qu’aucun secret privé ne doit y être stocké.  
Si vous migrez vers une base SQL avec API backend (Options C, D, E ci-dessous), créez un fichier `.env` **strictement côté serveur backend** (jamais dans le dossier `dist/` public) contenant les variables indiquées dans la section correspondante.

---

## 6. Bases de données compatibles et procédures d’installation

Le code actuel est écrit **nativement pour Firebase Firestore**. Voici un comparatif honnête pour choisir la solution adaptée à l’établissement :

| Base de données | Prête sans modifier le code ? | Idéal pour | Coût de départ |
| --- | --- | --- | --- |
| **Firebase Firestore + Storage** | **Oui (Native)** | Déploiement immédiat, zéro serveur à administrer | Gratuit (plan Spark) |
| **Émulateur Firebase local** | **Oui (Tests)** | Développement / démonstration hors-ligne | Gratuit |
| **PostgreSQL / Cloud SQL** | Non *(adapter `src/lib/*` + API)* | Serveur de l’école ou cloud SQL géré | Variable / gratuit en local |
| **Supabase (PostgreSQL)** | Non *(adapter `src/lib/*`)* | SQL géré avec Storage et dashboard intégrés | Gratuit (plan Free) |
| **MySQL / MariaDB** | Non *(adapter `src/lib/*` + API)* | Hébergement web classique (VPS / cPanel) | Inclus sur la plupart des VPS |
| **PocketBase / Appwrite / MongoDB** | Non *(adapter `src/lib/*`)* | Auto-hébergement simple sur serveur local | Gratuit (open source) |

---

### Option A — Firebase Firestore & Storage (Native, recommandée)

Aucune modification de code n’est nécessaire.

#### Étape 1 : Créer le projet Firebase
1. Allez sur [console.firebase.google.com](https://console.firebase.google.com/).
2. Cliquez sur **Ajouter un projet**, nommez-le (ex. `csse-sada-mbour`).
3. Dans **Paramètres du projet → Vos applications → Web (`</>`)**, enregistrez l’application et copiez les clés dans `firebase-applet-config.json`.

#### Étape 2 : Activer Cloud Firestore
1. Menu **Build → Firestore Database → Créer une base de données**.
2. Choisissez la région la plus proche de l’Afrique de l’Ouest (ex. `eur3` Europe West ou `europe-west1`).
3. Sélectionnez **Démarrer en mode production** (les règles sécurisées de `firestore.rules` seront déployées à l’étape 4).
4. Notez l’ID de la base (`(default)` ou le nom choisi) et reportez-le **à l’identique** dans `firebase-applet-config.json` → `firestoreDatabaseId`.

#### Étape 3 : Activer Firebase Storage *(recommandé pour les PDF > 550 Ko et vidéos)*
1. Menu **Build → Storage → Commencer**.
2. Choisissez la même région que Firestore et reportez `storageBucket` dans `firebase-applet-config.json`.
3. *Note :* sans Firebase Storage (ou sur plan Spark si Storage n’est pas activé), les images (compressées en WebP) et documents PDF/DOCX **≤ 550 Ko** fonctionnent quand même via la collection Firestore `school_media`. Pour les fichiers plus volumineux, les professeurs peuvent coller un lien URL externe (Google Drive, OneDrive, etc.).

#### Étape 4 : Déployer les règles Firestore (`firestore.rules`)
Installez Firebase CLI puis déployez les règles du dépôt :

```bash
npm install -g firebase-tools
firebase login
firebase use votre-projet-firebase
```

Créez (s’il n’existe pas encore) un fichier `firebase.json` minimal à la racine :

```json
{
  "firestore": {
    "database": "(default)",
    "rules": "firestore.rules"
  }
}
```
*(Remplacez `"(default)"` par l’identifiant exact de votre base si vous utilisez une base nommée.)*

Puis déployez :

```bash
firebase deploy --only firestore:rules
```

#### Étape 5 : Vérifier le document de test de connexion et initialiser `admin`
1. Lancez `npm run dev` (ou ouvrez l’URL de production).
2. Allez sur `/connexion` et connectez-vous avec `admin` + le mot de passe configuré en section 4.
3. Les 5 classes par défaut, `app_settings/1`, `profiles/admin`, `auth_credentials/admin` et `school_meta/bootstrapped` sont créés automatiquement.
4. Si une requête dans la console navigateur affiche un message demandant un **index composite Firestore**, cliquez directement sur le lien fourni par Firebase dans le message d’erreur pour créer l’index en un clic.

---

### Option B — Émulateur Firebase local (tests hors-ligne)

Idéal pour former l’équipe ou tester une mise à jour sans toucher aux vraies données de l’école.

```bash
# 1. Installer Firebase CLI (Java JDK 17+ requis)
npm install -g firebase-tools
java -version

# 2. Initialiser / démarrer les émulateurs avec les règles du projet
firebase emulators:start --only firestore --project demo-csse-sada
```

Dans `src/lib/firebase.ts` (uniquement en mode dev local, ne jamais laisser actif en production), ajoutez temporairement après `const db = getFirestore(...)` :

```ts
import { connectFirestoreEmulator } from 'firebase/firestore';
if (import.meta.env.DEV) {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
```

L’interface de contrôle des données locales est accessible sur `http://127.0.0.1:4000`.

---

### Option C — PostgreSQL / Cloud SQL (via API backend)

> **Important :** Un navigateur web ne doit **jamais** se connecter directement à PostgreSQL. Il faut placer une API backend sécurisée (Node.js + Express/Fastify) entre React et la base SQL.

#### Architecture à mettre en place
```
Navigateur (React / Vite dist/)
        │  HTTPS + JWT / Cookie HttpOnly
        ▼
API Backend (Node.js + Express + pg ou Drizzle/Prisma)
        │  Connexion privée SSL (DATABASE_URL)
        ▼
PostgreSQL 15+ (ou Google Cloud SQL)  +  Stockage fichiers (Disque / S3 / GCS)
```

#### Étapes d’installation sans erreur
1. **Installer PostgreSQL 15+** (ou créer une instance Cloud SQL PostgreSQL) et créer la base :
   ```sql
   CREATE DATABASE csse_sada ENCODING 'UTF8';
   CREATE USER csse_app WITH PASSWORD 'MOT_DE_PASSE_FORT';
   GRANT ALL PRIVILEGES ON DATABASE csse_sada TO csse_app;
   ```
2. **Variables `.env` côté serveur backend uniquement :**
   ```env
   DATABASE_URL=postgresql://csse_app:MOT_DE_PASSE_FORT@127.0.0.1:5432/csse_sada?sslmode=require
   PORT=4000
   JWT_SECRET=chaine_aleatoire_longue_64_caracteres
   CORS_ORIGIN=https://plateforme.csse-sada.sn
   UPLOAD_DIR=/var/data/csse-uploads
   ```
   *(Côté frontend Vite : une seule variable publique `VITE_API_URL=https://api.csse-sada.sn`.)*
3. **Créer les tables SQL** correspondant aux 22 collections listées en [section 7](#7-schéma-complet-des-22-collections--tables), en utilisant `UUID`/`TEXT PRIMARY KEY`, `TIMESTAMPTZ` pour les dates (`created_at`, `updated_at`), `JSONB` pour `trash.payload`, et `FOREIGN KEY` sur `class_id`, `teacher_id`, `student_id`, `exercise_id`.
4. **Adapter les 5 fichiers frontend** : remplacer les appels `firebase/firestore` et `firebase/storage` dans :
   - `src/lib/firebase.ts` (client HTTP `fetch` avec en-tête d’auth)
   - `src/lib/auth.ts` (routes `/api/auth/login`, `/api/auth/logout`, `/api/accounts`)
   - `src/lib/school.ts` (routes CRUD classes, matières, cours, exercices, évaluations, rendus, vidéos, annonces, galerie, contact, corbeille)
   - `src/lib/chat.ts` (route `/api/messages` + WebSocket ou polling)
   - `src/lib/storage.ts` (upload multipart `/api/files`)
5. **Amorce initiale (seed)** : exécuter un script unique créant **uniquement** le compte `admin` (avec mot de passe hashé via `argon2` ou `bcrypt` côté serveur), les 5 classes (`seconde-s` à `terminale-s2`) et `app_settings` id `1`.

---

### Option D — Supabase (PostgreSQL + Auth + Storage)

Si l’école préfère PostgreSQL managé sans écrire toute l’API backend :

1. Créez un projet sur [supabase.com](https://supabase.com/) (région `eu-west-1` ou proche).
2. Installez le client uniquement après décision de migration :
   ```bash
   npm install @supabase/supabase-js
   ```
3. Variables publiques frontend (`.env`, uniquement la clé `anon` — **jamais** `service_role` dans le frontend !) :
   ```env
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=VOTRE_CLE_ANON_PUBLIQUE
   ```
4. Créez les 22 tables SQL équivalentes (voir [section 7](#7-schéma-complet-des-22-collections--tables)) dans **SQL Editor** et activez **RLS (Row Level Security)** sur **chaque** table :
   - `evaluations` : lecture/écriture strictement réservées aux `teacher` et `admin` (jamais `student`).
   - `submissions` : un élève ne voit et ne modifie que ses propres rendus non notés (`status = 'submitted'`).
   - `auth_credentials` (si conservée) : interdite en lecture publique ; mieux : utiliser directement Supabase Auth ou une Edge Function.
   - `contact_requests` : `INSERT` public, `SELECT`/`DELETE` réservés à `admin`.
5. Créez les buckets **Storage** : `courses`, `practice_exercises`, `exercises`, `submissions`, `evaluations`, `videos`, `staff`.
6. Adaptez les 5 fichiers `src/lib/{firebase,auth,school,chat,storage}.ts` vers le client Supabase.

---

### Option E — MySQL / MariaDB (via API backend)

Recommandé uniquement si l’établissement dispose déjà d’un serveur LAMP/cPanel avec MySQL 8+ ou MariaDB 10.6+.

1. Créer la base en `utf8mb4` (indispensable pour les accents français et emojis) :
   ```sql
   CREATE DATABASE csse_sada CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'csse_app'@'%' IDENTIFIED BY 'MOT_DE_PASSE_FORT';
   GRANT ALL PRIVILEGES ON csse_sada.* TO 'csse_app'@'%';
   FLUSH PRIVILEGES;
   ```
2. Variables `.env` côté serveur backend :
   ```env
   DATABASE_URL=mysql://csse_app:MOT_DE_PASSE_FORT@127.0.0.1:3306/csse_sada
   PORT=4000
   JWT_SECRET=chaine_aleatoire_longue_64_caracteres
   CORS_ORIGIN=https://plateforme.csse-sada.sn
   UPLOAD_DIR=/var/data/csse-uploads
   ```
3. Utiliser `VARCHAR(128)` pour les IDs, `DATETIME(3)` pour les dates, `JSON` pour `trash.payload`, `TINYINT(1)` pour les booléens (`can_add_reinforcement`, `active`, `email_announcements`, `email_grades`), et un moteur **InnoDB**.
4. Mettre en place la même API backend et adaptation des 5 fichiers `src/lib/*` que pour l’Option C.

---

### Option F — Auto-hébergement NoSQL (PocketBase / Appwrite / MongoDB)

- **PocketBase** *(très léger, 1 seul binaire + SQLite intégré, idéal sur un mini-PC serveur local au lycée)* : lancer `./pocketbase serve --http=0.0.0.0:8090`, créer les 22 collections dans l’interface d’admin, configurer les règles d’accès par rôle, puis adapter `src/lib/*.ts` avec le SDK `pocketbase`.
- **Appwrite** *(Docker)* : déployer via `docker compose`, créer une base NoSQL + buckets de fichiers, adapter `src/lib/*.ts` avec le SDK `appwrite`.
- **MongoDB** *(Atlas ou auto-hébergé)* : même architecture backend obligatoire que PostgreSQL/MySQL (React → API Node.js/Express + `mongoose`/driver officiel → `MONGODB_URI` côté serveur uniquement).

---

## 7. Schéma complet des 22 collections / tables

Ces collections sont définies dans `firebase-blueprint.json` et protégées par `firestore.rules` (les champs exacts et limites de taille doivent être respectés à l’identique) :

| Collection / Table | Rôle | Champs obligatoires |
| --- | --- | --- |
| `profiles` | Comptes utilisateurs (`admin`, `teacher`, `student`) | `id`, `full_name`, `email`, `role`, `created_at` *(+ `identifiant`, `class_id`, `track`, `can_add_reinforcement`, `avatar`, `subject`, `updated_at`)* |
| `auth_credentials` | Mots de passe salés et hashés par identifiant | `id`, `identifiant`, `role`, `password_salt`, `password_hash`, `updated_at` |
| `school_meta` | Verrou d’initialisation unique (`bootstrapped`) | `admin_uid`, `created_at` |
| `classes` | Classes scientifiques (5 créées au départ) | `name`, `level` *(+ `created_at`)* |
| `subjects` | Matières enseignées | `name`, `created_at` |
| `teacher_class_assignments` | Association professeur ↔ classe | `teacher_id`, `class_id`, `created_at` |
| `courses` | Cours en libre accès (sans date limite) | `class_id`, `teacher_id`, `title`, `created_at` *(+ `subject`, `description`, `attachment_url`, `attachment_name`)* |
| `practice_exercises` | Exercices en libre accès (sans date limite) | `class_id`, `teacher_id`, `title`, `created_at` *(+ `subject`, `description`, `attachment_url`, `attachment_name`)* |
| `exercises` | Exercices à rendre (avec date limite) | `class_id`, `teacher_id`, `title`, `instruction`, `due_at`, `created_at` *(+ `attachment_url`)* |
| `submissions` | Rendus des élèves (notes 0–20, feedback) | `exercise_id`, `student_id`, `status` (`submitted`\|`graded`), `created_at` *(+ `note`, `attachment_url`, `grade`, `feedback`, `updated_at`)* |
| `evaluations` | **Réservées aux professeurs** (jamais affichées aux élèves) | `class_id`, `teacher_id`, `eval_type` (`devoir`\|`controle`\|`composition`\|`examen`), `title`, `created_at` |
| `videos` | Séances vidéo pédagogiques | `teacher_id`, `title`, `url`, `created_at` *(+ `class_id`, `description`)* |
| `announcements` | Annonces école / professeurs | `author_id`, `title`, `body`, `created_at` |
| `student_requests` | Propositions de comptes élèves en attente | `proposed_by`, `full_name`, `class_id`, `track` (`ecole`\|`renforcement`), `status`, `created_at` |
| `user_settings` | Préférences d’affichage par utilisateur | `user_id`, `theme` (`light`\|`dark`), `accent` (`green`\|`blue`\|`slate`), `font_scale` (80–130) |
| `app_settings` | Limites globales (`id = '1'`) | `max_note_length` (100–5000), `max_announcement_length` (200–10000) |
| `gallery_items` | Photos de la galerie publique | `title`, `image_url`, `position`, `active` |
| `contact_channels` | Coordonnées publiques du lycée | `kind`, `label`, `value`, `position` |
| `contact_requests` | Messages envoyés depuis la page Contact | `name`, `email`, `message`, `created_at` *(+ `phone`)* |
| `trash` | Corbeille (archives avant suppression définitive) | `table_name`, `row_id`, `payload`, `deleted_at` *(+ `deleted_by`)* |
| `staff_messages` | Messagerie interne personnel (admin + professeurs) | `from`, `name`, `to`, `kind` (`text`\|`file`\|`voice`), `at` |
| `school_media` | Pièces jointes légères encodées (images WebP, PDF/DOCX ≤ 550 Ko) | `data_url`, `mime_type`, `file_name`, `category`, `owner_id`, `created_at` |

*(Un document technique `test/connection` est aussi lu au démarrage par `src/lib/firebase.ts` pour détecter une mauvaise configuration réseau/Firebase.)*

---

## 8. Stockage des fichiers et pièces jointes

- **Images** (`exercises`, `submissions`, `courses`, `practice_exercises`, `evaluations`) : compressées automatiquement en **WebP** dans le navigateur et stockées dans `school_media` (limite `data_url <= 800 000` caractères).
- **Documents PDF / DOC / DOCX ≤ 550 Ko** : enregistrés directement dans `school_media`.
- **Documents > 550 Ko, vidéos et vocaux** : envoyés vers **Firebase Storage** (limite 50 Mo). Si Firebase Storage n’est pas activé, les utilisateurs peuvent renseigner un **lien URL externe** (Google Drive, etc.).
- **Avatars** : 16 logos prêts par rôle dans `public/logos/{admin,student,teacher}/01..16.webp`, remplaçables par une image personnelle compressée en WebP (`<= 24 000` caractères).

---

## 9. Déploiement en production

1. Vérifier et compiler :
   ```bash
   npm run typecheck
   npm run lint
   npm run build
   ```
2. Déployer le contenu du dossier **`dist/`** sur un hébergeur statique HTTPS :
   - **Firebase Hosting** (`firebase deploy --only hosting`) — penser à configurer le rewrite SPA `"source": "**", "destination": "/index.html"` dans `firebase.json`.
   - **Vercel / Netlify / Cloudflare Pages** — commande de build `npm run build`, dossier de sortie `dist`, redirection SPA vers `index.html` pour `/connexion`, `/galerie`, `/contact`.
   - **Nginx (VPS Linux)** — inclure `try_files $uri $uri/ /index.html;` dans le bloc `location /`.
3. Redéployer `firestore.rules` à chaque modification de règle (`firebase deploy --only firestore:rules`).

---

## 10. Sécurité et bonnes pratiques

- **Compte `admin` :** changez impérativement le mot de passe initial dès la mise en production et ne le partagez qu’avec la direction.
- **Règles `firestore.rules` :** le fichier fourni valide strictement les schémas, longueurs de champs, identifiants (`isValidId`) et empêche l’écrasement de `admin` et `bootstrapped`. **Recommandation importante avant large ouverture publique :** faire relire et durcir `firestore.rules` par un administrateur sécurité. L’authentification actuelle repose sur des identifiants/hashes gérés en base applicative (`auth_credentials`) plutôt que sur des jetons Firebase Auth natifs ; pour un contrôle d’accès strictement imposé côté serveur Google par utilisateur connecté (`request.auth.uid`), migrer la vérification de connexion vers Firebase Auth ou une API backend dédiée (Options C/D/E).
- **Sauvegardes :** activer les exports/sauvegardes automatiques (Firestore Export vers Cloud Storage ou `pg_dump` / `mysqldump` quotidien pour une base SQL).
- **Fichiers publics à conserver absolument dans `public/` :** `1797890138954.jpg`, `1797890145116.png`, `logos/`, `robots.txt`.

---

## 11. Vérifications et dépannage rapide

| Symptôme | Cause probable | Solution |
| --- | --- | --- |
| `Please check your Firebase configuration.` / `client is offline` | `firebase-applet-config.json` invalide ou `firestoreDatabaseId` incorrect | Vérifier `projectId`, `apiKey` et que `firestoreDatabaseId` correspond exactement à la base (`"(default)"` ou ID nommé) |
| `Missing or insufficient permissions` | Règles `firestore.rules` non déployées ou non à jour | Lancer `firebase deploy --only firestore:rules` |
| Erreur d’index manquant dans la console | Requête composite sur une base Firestore neuve | Cliquer sur le lien de création d’index fourni dans le message d’erreur Firebase |
| Échec d’upload PDF > 550 Ko | Firebase Storage non activé ou règles Storage absentes | Activer Firebase Storage dans la console, compresser le PDF, ou coller un lien URL externe |
| `Connexion impossible` sur `admin` | Première connexion hors-ligne ou règles bloquant `auth_credentials` | Vérifier l’accès réseau, le déploiement de `firestore.rules`, puis réessayer |
| `npm run dev` échoue au démarrage | Version de Node.js trop ancienne | Installer Node.js `20.19+` ou `22.12+` puis relancer `npm install` |
| Page blanche / 404 sur `/connexion` en production | Redirection SPA absente sur l’hébergeur | Configurer la réécriture de toutes les routes vers `/index.html` |
