# CSSE-SADA · Édition MySQL / MariaDB

Version complète de la plateforme **CSSE-SADA Tamimou Wane** adaptée nativement pour **MySQL / MariaDB** (`mysql2/promise`) avec requêtes préparées `?`, transactions `InnoDB`, stockage de fichiers en `LONGBLOB` / `LONGTEXT`, et serveur API Express.

## Prérequis
- Node.js 20+
- MySQL 8.0+ ou MariaDB 10.6+

## Installation & Démarrage
1. Copier `.env.example` vers `.env` et renseigner les paramètres MySQL (`MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`) :
   ```bash
   cp .env.example .env
   ```
2. Installer les dépendances et lancer le serveur (la base et les tables `database/schema.sql` sont créées automatiquement au premier démarrage) :
   ```bash
   npm install
   npm run dev
   ```
3. Ouvrir `http://localhost:3000`.
   - Compte administrateur initial : `admin` / `admin921`.
   - Mot de passe initial par défaut des élèves : `csse2026`.
