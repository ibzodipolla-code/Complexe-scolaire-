# CSSE-SADA · Édition 100 % Locale (Hors ligne)

Version autonome complète de la plateforme **CSSE-SADA Tamimou Wane** fonctionnant **entièrement en local** sans aucune base de données externe ni connexion Internet.

## Fonctionnement
- **Serveur API** : Express (`server/index.ts`)
- **Base de données locale** : Fichier JSON persistant avec écriture atomique (`data/csse_sada_db.json`)
- **Stockage des fichiers** : Dossier local (`data/uploads/`)
- **Compte administrateur initial** : identifiant `admin`, mot de passe `admin921`
- **Classes initiales créées automatiquement** : `Seconde S`, `Première S1`, `Première S2`, `Terminale S1`, `Terminale S2`

## Démarrage rapide
```bash
npm install
npm run dev
```
Ouvrez ensuite `http://localhost:3000`.

### Mode production
```bash
npm install
npm run build
npm start
```
