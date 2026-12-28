# CSSE-SADA — Outil de travail scolaire

Plateforme interne du Complexe Scolaire Scientifique d'Excellence Sada Tamimou Wane (Mbour, Sénégal).

## Rôles

- **Administration** : comptes, demandes d'élèves, annonces, galerie du site public, moyens de contact, corbeille, paramètres de l'école.
- **Professeur** : publie exercices, vidéos et annonces ; consulte et traite les rendus ; messagerie du personnel.
- **Élève** : consulte les exercices de sa classe, rend ses travaux, regarde les vidéos, lit les annonces.

## Messagerie du personnel

Discussion en direct réservée aux professeurs et à l'administration :

- salon général + messages privés entre membres du personnel ;
- présence en ligne, indicateur « écrit… », compteur de non-lus ;
- envoi de fichiers (PDF, images, Word, MP4) ;
- messages vocaux (micro de l'appareil) ;
- historique gardé localement sur l'appareil, par compte.

## Stack

- Vite 7 + React 18 + TypeScript
- Supabase (auth, base de données, storage privé, realtime)
- React Router 7, Tailwind CSS 3

## Installation

```bash
bun install        # ou npm install
cp .env.example .env   # renseigner VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY
bun run dev        # http://localhost:3000
```

## Base de données

Les fichiers SQL de `supabase/migrations/` créent et sécurisent les tables, politiques RLS, fonctions et le compartiment de stockage privé `school-files`. Ils sont à exécuter dans l'ordre dans l'éditeur SQL du projet Supabase.

## Comptes

Les comptes sont créés uniquement par l'administration (identifiant et mot de passe automatiques). Le nom complet se modifie dans Paramètres > Compte.
