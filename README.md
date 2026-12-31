# Plateforme CSSE-SADA — Complexe Scolaire Scientifique d’Excellence Sada Tamimou Wane

Application web officielle du **Complexe Scolaire Scientifique d’Excellence Sada Tamimou Wane** (Mbour, Sénégal), développée en **Node.js (React + TypeScript + Vite)** avec **Firebase** (Cloud Firestore & Firebase Storage).

## Architecture

- **Frontend / Runtime** : React 18, TypeScript, Vite, Tailwind CSS (`src/`, `public/`, `index.html`)
- **Base de données & stockage** : Firebase Cloud Firestore et Firebase Storage (`firebase-applet-config.json`, `firestore.rules`, `firebase-blueprint.json`)

## Fonctionnalités

- **Site public** (`/`, `/galerie`, `/contact`, `/connexion`) : présentation du lycée, niveaux scientifiques (`Seconde S` à `Terminale S2`), galerie photos, formulaire de contact et portail de connexion.
- **Administration** (`admin`) : vue générale, messagerie interne du personnel, boîte mail établissement, gestion complète des comptes élèves (`ETU-XXXX`) et professeurs (`ENS-XXXX`), classes, matières, demandes d’inscription, annonces, galerie, contact, corbeille et paramètres.
- **Professeur** (`teacher`) : vue générale, messagerie, boîte mail, **Cours** et **Exercices** en libre accès, **Exercices à rendre** avec date limite, correction des **Rendus** (note `/20` + détection IA), **Évaluations** (strictement invisibles aux élèves), listes PDF d’élèves, vidéos et annonces.
- **Élève** (`student`) : vue d’ensemble, **Cours**, **Exercices**, **Exercices à rendre**, **Mes rendus**, boîte mail avec professeurs/administration, vidéos, annonces et paramètres.

## Compte administrateur initial

| Champ | Valeur par défaut |
| --- | --- |
| **Identifiant** | `admin` |
| **Mot de passe par défaut** | `admin921` *(à modifier dès la première connexion dans **Paramètres → Sécurité**)* |

- **Élèves créés par l’administration :** identifiant séquentiel `ETU-0001`, `ETU-0002`, etc., et mot de passe initial `csse2026`.
- **Professeurs créés par l’administration :** identifiant séquentiel `ENS-0001`, `ENS-0002`, etc., avec mot de passe défini à la création.

## Commandes

```bash
npm install
npm run typecheck
npm run lint
npm run build
npm run dev
```
