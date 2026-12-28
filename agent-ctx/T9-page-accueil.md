# T9 — Agent Site web : page d'accueil « La Bible du Savoir »

## Mission
Créer la page d'accueil unique (`/`) qui présente le livre et permet de le télécharger en PDF et EPUB.

## Travail réalisé (2026-11-22)

### Fichiers modifiés
1. **`src/app/page.tsx`** — réécrit entièrement (composant serveur, aucune route ajoutée).
2. **`src/app/layout.tsx`** — métadonnées françaises (titre « La Bible du Savoir »), `lang="fr"`, police éditoriale **Fraunces** (variable `--font-fraunces`) ajoutée aux Geist existants.
3. **`src/app/globals.css`** — mapping `--font-display: var(--font-fraunces)` dans `@theme inline` (utilitaire Tailwind `font-display`), `scroll-behavior: smooth`, couleur de sélection ambre.
4. **`public/downloads/README.md`** — créé ; précise que le PDF/EPUB y seront déposés par le chef.

### Structure de la page (une seule route `/`)
- Skip-link a11y « Aller au contenu principal ».
- En-tête sticky : marque + promesse + ancre « Télécharger » (cibles ≥ 44 px).
- Héros : badge, H1, sous-titre officiel, 3 paragraphes (public, règle d'or, trois niveaux de lecture), boutons PDF (primaire ambre, `download`) + EPUB (outline, `download`), maquette de couverture en CSS pur (`aria-hidden`).
- « Le chemin en sept parties » : I–III en rangées éditoriales avec numéros romains + séparateurs ; IV–VII en deux colonnes bordées (mises en page variées).
- « Ce que contient le livre » : bandeau de 4 chiffres (33 chapitres, ≈ 200 pages, 400+ exercices corrigés, Index des notions) + « Anatomie d'un chapitre » en 6 items à icônes.
- « Comment utiliser ce livre » : 3 cartes de niveaux de lecture + 4 conseils de travail (liste à filets ambre).
- Section téléchargement finale : 2 cartes PDF/EPUB avec explication d'une ligne chacun + mention « libre et gratuit » (vert forêt discret `text-green-800`).
- Pied de page collant : wrapper `min-h-screen flex flex-col`, `main` en `flex-1`, `footer` en `mt-auto` (fond `stone-950`).

### Palette (sans indigo/bleu)
- Base : `stone` (blanc `#fff`, `stone-50/100`, texte `stone-900/600`).
- Accent principal : `amber-700/800` (boutons, numéros romains, filets, surtitre).
- Accent secondaire : `green-800` discret (mention « gratuit »).
- Pied de page : `stone-950` + `amber-50`.

### Liens de téléchargement (EXACTS, relatifs)
- PDF : `href="/downloads/la-bible-du-savoir.pdf"` + attribut `download` (2 endroits).
- EPUB : `href="/downloads/la-bible-du-savoir.epub"` + attribut `download` (2 endroits).
- Les fichiers seront générés par le chef : `/home/z/my-project/public/downloads/`.

### Points d'attention pour les agents suivants
- Le chef déposera `la-bible-du-savoir.pdf` et `la-bible-du-savoir.epub` dans `public/downloads/` — ne rien renommer.
- Typographie : apostrophes typographiques `’` utilisées dans le JSX (évite `react/no-unescaped-entities`) ; guillemets français `« »`.
- `Badge`, `Button` (asChild + `<a>`), `Separator` (shadcn/ui) ; icônes Lucide ; pas de `framer-motion`.
- Police Fraunces via `next/font/google` (chargée correctement, vérifiée dans le HTML rendu).

## Vérifications
- `bun run lint` : **0 erreur, 0 avertissement**.
- `dev.log` : `GET / 200` (compile + rendu OK, aucune erreur).
- cURL de `/` : HTTP 200, `lang="fr"`, 7 « Partie I→VII » présents, liens PDF/EPUB + `download` présents, Fraunces chargée.
