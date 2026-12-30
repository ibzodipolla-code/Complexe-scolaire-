# CSSE-SADA · Édition PostgreSQL

Version complète de la plateforme **CSSE-SADA Tamimou Wane** adaptée nativement pour **PostgreSQL** (`pg`) avec requêtes SQL paramétrées, transactions ACID, stockage de fichiers en `BYTEA` / `TEXT`, et serveur API Express.

## Prérequis
- Node.js 20+
- PostgreSQL 14+ (local ou cloud : Supabase Postgres, Neon, Cloud SQL, Render…)

## Installation & Démarrage
1. Copier `.env.example` vers `.env` et renseigner `DATABASE_URL` :
   ```bash
   cp .env.example .env
   ```
2. Installer les dépendances et lancer le serveur (le schéma `database/schema.sql` est initialisé automatiquement au démarrage) :
   ```bash
   npm install
   npm run dev
   ```
3. Ouvrir `http://localhost:3000`.
   - Compte administrateur initial : `admin` / `admin921`.
   - Mot de passe initial par défaut des élèves : `csse2026`.
