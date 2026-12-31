# Plateforme CSSE-SADA — Complexe Scolaire Scientifique d’Excellence Sada Tamimou Wane

Application web officielle du **Complexe Scolaire Scientifique d’Excellence Sada Tamimou Wane** (Mbour, Sénégal). Mis à jour avec les éditions structurées Node.js et Vanilla (avec zips intégrés).

Le dépôt est structuré pour vous permettre **d’utiliser directement l’édition adaptée à votre infrastructure** tout en conservant l’application principale active à la racine (`src/` + `public/`).

---

## Architecture du dépôt (5 éditions autonomes prêtes à l’emploi)

Chaque dossier ci-dessous contient **l’application complète et autonome** (code source, configuration, schéma SQL ou règles de sécurité, dépendances et guide d’installation dédié) :

| Dossier | Base de données / Mode | Idéal pour | Guide d’installation |
| --- | --- | --- | --- |
| **[`Firebase/`](./Firebase/)** | **Cloud Firestore & Firebase Storage** | Déploiement cloud sans serveur à administrer | [`Firebase/README.md`](./Firebase/README.md) |
| **[`PostgreSQL/`](./PostgreSQL/)** | **PostgreSQL 15+ / Cloud SQL** (+ API Express) | Serveur dédié ou cloud SQL managé | [`PostgreSQL/README.md`](./PostgreSQL/README.md) |
| **[`MySQL/`](./MySQL/)** | **MySQL 8+ / MariaDB 10.6+** (+ API Express) | Hébergement classique VPS / cPanel / LAMP | [`MySQL/README.md`](./MySQL/README.md) |
| **[`Supabase/`](./Supabase/)** | **Supabase** (PostgreSQL + RLS + Realtime + Storage) | PostgreSQL managé sans serveur backend séparé | [`Supabase/README.md`](./Supabase/README.md) |
| **[`local/`](./local/)** | **Base locale JSON + stockage disque** (`data/`) | Installation **100 % hors-ligne** en un clic (`npm install && npm run dev`) | [`local/README.md`](./local/README.md) |

---

## Démarrage rapide par dossier

### 1. Exécution 100 % locale sans base externe (`local/`)

```bash
cd local
npm install
npm run dev
```

Aucune base de données externe n’est requise : les données et fichiers téléversés sont enregistrés localement dans `local/data/`.

### 2. Firebase (`Firebase/`)

```bash
cd Firebase
npm install
# Renseigner Firebase/firebase-applet-config.json et déployer firestore.rules
npm run dev
```

### 3. PostgreSQL (`PostgreSQL/`)

```bash
cd PostgreSQL
npm install
psql -U postgres -d csse_sada -f database/schema.sql
cp .env.example .env   # Configurer DATABASE_URL et AUTH_SECRET
npm run dev
```

### 4. MySQL / MariaDB (`MySQL/`)

```bash
cd MySQL
npm install
mysql -u root -p csse_sada < database/schema.sql
cp .env.example .env   # Configurer DATABASE_URL (ou DB_HOST/DB_USER/DB_PASSWORD/DB_NAME) et AUTH_SECRET
npm run dev
```

### 5. Supabase (`Supabase/`)

```bash
cd Supabase
npm install
# Exécuter Supabase/database/schema.sql dans le SQL Editor de votre projet Supabase
cp .env.example .env   # Configurer VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY
npm run dev
```

---

## Fonctionnalités communes aux 5 éditions

- **Site public** (`/`, `/galerie`, `/contact`, `/connexion`) : présentation du lycée, niveaux scientifiques (`Seconde S` à `Terminale S2`), galerie photos, formulaire de contact et portail de connexion.
- **Administration** (`admin`) : vue générale, messagerie interne du personnel, boîte mail établissement, gestion complète des comptes élèves (`ETU-XXXX`) et professeurs (`ENS-XXXX`), classes, matières, demandes d’inscription, annonces, galerie, contact, corbeille et paramètres.
- **Professeur** (`teacher`) : vue générale, messagerie, boîte mail, **Cours** et **Exercices** en libre accès, **Exercices à rendre** avec date limite, correction des **Rendus** (note `/20` + détection IA), **Évaluations** (strictement invisibles aux élèves), listes PDF d’élèves, vidéos et annonces.
- **Élève** (`student`) : vue d’ensemble, **Cours**, **Exercices**, **Exercices à rendre**, **Mes rendus**, boîte mail avec professeurs/administration, vidéos, annonces et paramètres (changement de mot de passe autorisé, identifiant non modifiable).

---

## Compte administrateur initial

| Champ | Valeur par défaut |
| --- | --- |
| **Identifiant** | `admin` |
| **Mot de passe par défaut** | `admin921` *(à modifier dès la première connexion dans **Paramètres → Sécurité**)* |

- **Élèves créés par l’administration :** identifiant séquentiel `ETU-0001`, `ETU-0002`, etc., et mot de passe initial `csse2026`.
- **Professeurs créés par l’administration :** identifiant séquentiel `ENS-0001`, `ENS-0002`, etc., avec mot de passe défini à la création.

---

## Application principale à la racine (`/`)

L’application active à la racine du dépôt utilise l’intégration native Firebase et fonctionne directement avec :

```bash
npm install
npm run typecheck
npm run lint
npm run build
npm run dev
```
