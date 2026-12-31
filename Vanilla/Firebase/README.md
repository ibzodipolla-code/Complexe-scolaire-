# CSSE-SADA TAMIMOU WANE — Édition Vanilla (HTML / CSS / JavaScript + Firebase)

Version **100 % autonome** en HTML, CSS et JavaScript natif (ES Modules), sans Node.js, sans `npm`, et sans outil de compilation.

## Prérequis

- Un simple serveur HTTP statique (ex. `python3 -m http.server 8080`, Apache, Nginx, Firebase Hosting, Netlify ou Vercel).
- Accès Internet pour charger les modules officiels du SDK Firebase (`gstatic.com/firebasejs/11.4.0/...`) et se connecter à Cloud Firestore / Firebase Storage.

## Configuration Firebase

Les paramètres de connexion à Firebase sont regroupés dans un seul fichier :

- `src/lib/firebase-config.js`

Vous pouvez y adapter directement `apiKey`, `authDomain`, `projectId`, `storageBucket` et `firestoreDatabaseId`.

## Démarrage rapide en local

Depuis le dossier `Firebase` :

```bash
python3 -m http.server 8080
```

Ouvrez ensuite `http://localhost:8080` dans votre navigateur.

## Structure du projet

- `index.html` — Point d’entrée unique
- `src/main.js` — Routeur et gestion de session
- `src/lib/firebase-config.js` — Configuration Firebase dédiée
- `src/lib/firebase.js` — Initialisation Firestore & Storage (SDK Firebase 11.4.0)
- `src/lib/*.js` — Authentification, gestion scolaire, messagerie, boîte mail, paramètres, PDF, détecteur IA
- `src/components/*.js` — Composants d’interface réutilisables
- `src/views/*.js` — Pages publiques et espaces Élève, Professeur et Administration
- `src/styles/*.css` — Feuilles de style complètes
- `logos/` — Avatars par défaut par rôle (`admin`, `teacher`, `student`)
