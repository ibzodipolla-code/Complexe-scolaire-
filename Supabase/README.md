# CSSE-SADA · Édition Supabase

Version complète de la plateforme **CSSE-SADA Tamimou Wane** adaptée nativement pour **Supabase** (`@supabase/supabase-js`) avec :
- Tables PostgreSQL & politique **Row Level Security (RLS)** complète ;
- Fonctions **RPC `SECURITY DEFINER`** (`csse_login`, `csse_create_account`, `csse_archive_to_trash`, etc.) ;
- **Supabase Realtime** pour la messagerie du personnel et la boîte mail pédagogique ;
- **Supabase Storage** (bucket `school-files`) et table `school_media` pour les pièces jointes.

## Installation & Démarrage
1. Créer un projet sur [Supabase](https://supabase.com), puis ouvrir **SQL Editor** et exécuter le contenu complet de `database/schema.sql`.
2. Copier `.env.example` vers `.env` et renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.
3. Lancer l'application :
   ```bash
   npm install
   npm run dev
   ```
   - Compte administrateur initial : `admin` / `admin921`.
   - Mot de passe initial par défaut des élèves : `csse2026`.
