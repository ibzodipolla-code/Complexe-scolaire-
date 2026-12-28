import {
  BookOpen,
  Compass,
  Download,
  Feather,
  FileText,
  Footprints,
  Hourglass,
  Layers,
  ListChecks,
  PenLine,
  Quote,
  RefreshCw,
  ScrollText,
  ShoppingBasket,
  TabletSmartphone,
  Target,
  TriangleAlert,
  CheckCircle2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

const PDF_HREF = "/downloads/la-bible-du-savoir.pdf";
const EPUB_HREF = "/downloads/la-bible-du-savoir.epub";

const PARTS = [
  {
    numeral: "I",
    title: "Compter : nos tout premiers pas",
    description:
      "Nommer, écrire et ordonner les nombres, puis rassembler et retirer : la caisse du marché perd son mystère.",
  },
  {
    numeral: "II",
    title: "Les nombres grandissent",
    description:
      "Les paquets de dix et les colonnes rendent le calcul posé fiable ; les tables comptent plus vite ; la division partage en parts justes.",
  },
  {
    numeral: "III",
    title: "Le monde des nombres s’élargit",
    description:
      "Millions et milliards, fractions, nombres décimaux, pourcentages, températures sous zéro : les remises et les hivers entrent dans les calculs.",
  },
  {
    numeral: "IV",
    title: "Des lettres et des formes",
    description:
      "Une inconnue accepte de se laisser trouver, les formules décrivent vos trajets, et points, lignes et angles dessinent l’espace.",
  },
  {
    numeral: "V",
    title: "Mesurer l’espace",
    description:
      "Longueurs et unités, périmètres et aires, le cercle et son nombre π, Pythagore, puis les volumes : le papier peint ne se devine plus.",
  },
  {
    numeral: "VI",
    title: "Les outils pour comprendre le monde",
    description:
      "Moyennes et graphiques parlent aux yeux, le hasard accepte une mesure, les machines à nombres transforment, le « si… alors » affermit le raisonnement.",
  },
  {
    numeral: "VII",
    title: "Les grandes connaissances",
    description:
      "Atomes et énergie, cellules et ADN, planètes et étoiles, machines qui calculent : vos outils serviront des questions bien plus grandes qu’eux.",
  },
];

const STATS = [
  { value: "33", label: "chapitres, dans un ordre qui ne saute jamais" },
  { value: "≈ 200", label: "pages, soit environ 90 000 mots" },
  { value: "400+", label: "exercices corrigés, avec le raisonnement en entier" },
  { value: "Index", label: "des notions, pour retrouver chaque outil au besoin" },
];

const CHAPTER_FORMAT = [
  {
    icon: Target,
    title: "Une ligne d’objectif",
    description:
      "Elle annonce, dès l’ouverture, ce que vous saurez faire à la fin du chapitre.",
  },
  {
    icon: BookOpen,
    title: "La leçon",
    description:
      "Chaque exemple vient avant la règle qui le résume : d’abord le marché, la cuisine, le bus ; ensuite le principe.",
  },
  {
    icon: ShoppingBasket,
    title: "Des exemples du quotidien",
    description:
      "Un ticket de caisse, une recette, un départ de bus, un souvenir : rien d’abstrait avant que ce soit devenu familier.",
  },
  {
    icon: Quote,
    title: "Des encadrés",
    description:
      "« À retenir » pour l’essentiel, « Attention » pour l’erreur classique, « Pour aller plus loin » pour la curiosité — ce dernier attend la seconde lecture.",
  },
  {
    icon: ListChecks,
    title: "Des exercices gradués",
    description:
      "Trois paliers — Découverte, Entraînement, Défi — suivis de corrigés détaillés qui déroulent le raisonnement complet, étape par étape.",
  },
  {
    icon: ScrollText,
    title: "Un résumé",
    description:
      "Trois points pour garder l’essentiel, puis une phrase qui ouvre la porte du chapitre suivant.",
  },
];

const LEVELS = [
  {
    num: "Niveau 1",
    title: "La lecture suivie",
    icon: Footprints,
    description:
      "Vous lisez les chapitres dans l’ordre et vous faites les exercices « Découverte » et « Entraînement ». Les encadrés « Pour aller plus loin » attendront. Ce niveau suffit pour apprendre tout le programme.",
  },
  {
    num: "Niveau 2",
    title: "La seconde lecture",
    icon: Layers,
    description:
      "Vous relisez un chapitre déjà travaillé, avec ses encadrés. Ils ajoutent une histoire, un éclairage, un pont discret vers la suite. Rien d’obligatoire : seulement de la profondeur.",
  },
  {
    num: "Niveau 3",
    title: "La relecture libre",
    icon: Compass,
    description:
      "Vous cherchez une notion précise grâce à l’index des notions, à la fin du livre. Vous reprenez un défi pour le plaisir de le retenter. Le livre devient un compagnon de consultation, comme un dictionnaire amical.",
  },
];

const ADVICE = [
  {
    icon: PenLine,
    title: "Prenez un crayon et du papier",
    description:
      "Les mathématiques passent par la main. Un carnet garde la trace de votre route ; le relire des mois plus tard est l’une des plus grandes satisfactions que le livre puisse vous offrir.",
  },
  {
    icon: Hourglass,
    title: "Avancez à votre rythme",
    description:
      "Un chapitre par soir, un par semaine, deux dans une même après-midi : peu importe. Aucun calendrier ne vous observe ; la régularité aide, et le droit au repos existe aussi.",
  },
  {
    icon: RefreshCw,
    title: "Refaites les exercices plus tard",
    description:
      "Refaire un exercice huit jours après l’avoir réussi consolide le savoir. Un exercice refait n’est pas une punition : c’est un muscle qui se maintient.",
  },
  {
    icon: TriangleAlert,
    title: "Ne sautez jamais un chapitre",
    description:
      "Chaque chapitre s’appuie sur le précédent, comme un escalier sur ses marches. Si un chapitre semble dur, relisez le précédent : le petit manque se cache souvent là.",
  },
];

function SectionHeading({
  overline,
  title,
  intro,
  centered = false,
}: {
  overline: string;
  title: string;
  intro?: string;
  centered?: boolean;
}) {
  return (
    <div className={centered ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-800">
        {overline}
      </p>
      <h2 className="mt-3 font-display text-3xl leading-tight tracking-tight text-stone-900 sm:text-4xl">
        {title}
      </h2>
      {intro ? (
        <p className="mt-4 text-lg leading-relaxed text-stone-700">{intro}</p>
      ) : null}
    </div>
  );
}

export default function Home() {
  return (
    <div id="haut" className="flex min-h-screen flex-col bg-white text-stone-900">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-amber-700 focus:px-4 focus:py-2 focus:text-white"
      >
        Aller au contenu principal
      </a>

      {/* En-tête */}
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#haut" className="flex min-h-11 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-md bg-amber-700 text-white"
            >
              <BookOpen className="size-4" />
            </span>
            <span className="font-display text-lg tracking-tight text-stone-900">
              La Bible du Savoir
            </span>
          </a>
          <p className="hidden text-sm text-stone-500 md:block">
            Un chemin que tout le monde peut suivre.
          </p>
          <nav aria-label="Navigation principale" className="flex items-center gap-1">
            <a
              href="#chemin"
              className="hidden h-11 items-center rounded-md px-3 text-sm text-stone-600 transition-colors hover:bg-amber-50 hover:text-amber-900 sm:inline-flex"
            >
              Le chemin
            </a>
            <a
              href="#utiliser"
              className="hidden h-11 items-center rounded-md px-3 text-sm text-stone-600 transition-colors hover:bg-amber-50 hover:text-amber-900 sm:inline-flex"
            >
              Le livre
            </a>
            <a
              href="#telecharger"
              className="inline-flex h-11 items-center gap-2 rounded-md bg-amber-700 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-amber-800"
            >
              <Download className="size-4" aria-hidden="true" />
              Télécharger
            </a>
          </nav>
        </div>
      </header>

      <main id="contenu" className="flex-1">
        {/* Héros */}
        <section
          aria-labelledby="titre-heros"
          className="border-b border-stone-100 bg-gradient-to-b from-amber-50/70 via-white to-white"
        >
          <div className="mx-auto grid w-full max-w-6xl gap-12 px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-16 lg:grid-cols-12 lg:gap-10 lg:pb-24 lg:pt-20">
            <div className="lg:col-span-7">
              <Badge
                variant="outline"
                className="border-amber-700/40 bg-amber-50 px-3 py-1 text-amber-900"
              >
                Livre libre — édition 2025
              </Badge>
              <h1
                id="titre-heros"
                className="mt-5 font-display text-4xl leading-[1.1] tracking-tight text-stone-900 sm:text-5xl lg:text-6xl"
              >
                La Bible du Savoir
              </h1>
              <p className="mt-4 max-w-2xl font-display text-xl italic leading-snug text-amber-800 sm:text-2xl">
                Des premiers nombres aux grandes connaissances — un chemin que
                tout le monde peut suivre.
              </p>
              <div className="mt-7 max-w-2xl space-y-4 text-base leading-relaxed text-stone-700 sm:text-lg">
                <p>
                  Ce livre s’adresse à vous si vous n’avez jamais appris à
                  calculer, si vous avez appris puis presque tout oublié, ou si
                  l’école vous a laissé l’impression que les mathématiques
                  n’étaient pas pour vous. Elles le sont. Il n’exige qu’une
                  seule chose au départ : savoir lire le français. Tout le reste
                  s’apprend ici, pas à pas.
                </p>
                <p>
                  Sa règle d’or tient en une phrase :{" "}
                  <strong className="font-medium text-stone-900">
                    chaque chapitre n’utilise que ce qui a déjà été appris
                  </strong>
                  . Rien n’arrive avant son heure. Le livre ne saute jamais ; il
                  avance en dessinant chaque marche avant de vous demander de la
                  franchir.
                </p>
                <p>
                  Et il se lit à trois vitesses : une première lecture suivie,
                  dans l’ordre ; une seconde lecture, avec les encadrés « Pour
                  aller plus loin » ; puis une relecture libre, guidée par
                  l’index des notions. Sans note, sans classe, sans temps
                  limite.
                </p>
              </div>

              <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Button
                  asChild
                  size="lg"
                  className="h-12 bg-amber-700 px-7 text-base text-white shadow-xs hover:bg-amber-800"
                >
                  <a
                    href={PDF_HREF}
                    download
                    aria-label="Télécharger le livre au format PDF, environ 200 pages"
                  >
                    <Download className="size-5" aria-hidden="true" />
                    Télécharger le PDF
                  </a>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-12 border-stone-300 bg-white px-7 text-base text-stone-800 hover:border-amber-700 hover:bg-amber-50 hover:text-amber-900"
                >
                  <a
                    href={EPUB_HREF}
                    download
                    aria-label="Télécharger le livre au format EPUB, pour liseuse ou téléphone"
                  >
                    <BookOpen className="size-5" aria-hidden="true" />
                    Télécharger l’EPUB
                  </a>
                </Button>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-stone-600">
                PDF — environ 200 pages, à imprimer ou à lire sur écran · EPUB —
                texte qui épouse l’écran des liseuses et des téléphones.
                Gratuit, sans inscription.
              </p>
            </div>

            {/* Couverture décorative */}
            <div
              className="flex items-center justify-center lg:col-span-5"
              role="presentation"
            >
              <div
                aria-hidden="true"
                className="relative w-60 select-none transition-transform duration-300 hover:rotate-0 sm:w-72 sm:rotate-[2deg]"
              >
                <div className="relative flex min-h-[380px] flex-col rounded-r-xl rounded-l-[3px] bg-gradient-to-br from-amber-700 via-amber-900 to-stone-950 p-7 pt-9 shadow-2xl ring-1 ring-stone-950/40">
                  <div className="absolute inset-y-0 left-0 w-2.5 rounded-l-[3px] bg-gradient-to-r from-stone-950/70 to-transparent" />
                  <div className="absolute -right-1.5 bottom-1.5 top-1.5 w-1.5 rounded-r-sm bg-gradient-to-b from-stone-100 via-stone-300 to-stone-200" />
                  <div>
                    <Feather className="size-6 text-amber-300/80" />
                    <p className="mt-4 font-display text-2xl leading-snug text-amber-50 sm:text-3xl">
                      La Bible
                      <br />
                      du Savoir
                    </p>
                    <div className="mt-4 h-px w-12 bg-amber-300/50" />
                    <p className="mt-3 text-[11px] uppercase leading-relaxed tracking-[0.18em] text-amber-200/80">
                      Des premiers nombres
                      <br />
                      aux grandes connaissances
                    </p>
                  </div>
                  <p className="mt-auto pt-8 text-[10px] uppercase tracking-[0.2em] text-amber-200/60">
                    Édition libre — 2025
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Le chemin en sept parties */}
        <section
          id="chemin"
          aria-labelledby="titre-chemin"
          className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:py-24"
        >
          <div id="titre-chemin">
            <SectionHeading
              overline="Le chemin"
              title="Le chemin en sept parties"
              intro="Le livre avance en sept parties, de la caisse du marché aux machines qui calculent. Chacune vous donne un pouvoir concret, et chacune ne demande que ce que les précédentes ont déjà enseigné."
            />
          </div>

          {/* Parties I à III : rangées éditoriales */}
          <div className="mt-12 border-t border-stone-200">
            {PARTS.slice(0, 3).map((part) => (
              <article
                key={part.numeral}
                className="grid gap-2 border-b border-stone-200 py-8 sm:grid-cols-[6rem_1fr] sm:gap-8"
              >
                <span
                  aria-hidden="true"
                  className="font-display text-4xl italic leading-none text-amber-700"
                >
                  {part.numeral}
                </span>
                <div>
                  <h3 className="font-display text-2xl leading-snug text-stone-900">
                    Partie {part.numeral} — {part.title}
                  </h3>
                  <p className="mt-3 max-w-2xl leading-relaxed text-stone-700">
                    {part.description}
                  </p>
                </div>
              </article>
            ))}
          </div>

          {/* Parties IV à VII : deux colonnes */}
          <div className="mt-12 grid gap-x-14 gap-y-12 sm:grid-cols-2">
            {PARTS.slice(3).map((part) => (
              <article
                key={part.numeral}
                className="border-t-2 border-amber-700/50 pt-6"
              >
                <span
                  aria-hidden="true"
                  className="font-display text-3xl italic leading-none text-amber-700"
                >
                  {part.numeral}
                </span>
                <h3 className="mt-3 font-display text-xl leading-snug text-stone-900">
                  Partie {part.numeral} — {part.title}
                </h3>
                <p className="mt-3 leading-relaxed text-stone-700">
                  {part.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Ce que contient le livre */}
        <section
          id="livre"
          aria-labelledby="titre-livre"
          className="border-y border-stone-100 bg-stone-50"
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:py-24">
            <div id="titre-livre">
              <SectionHeading
                overline="Le livre"
                title="Ce que contient le livre"
                intro="Une ouverture, « Avant de commencer », trente-trois chapitres, un épilogue — « Apprendre toute sa vie ». Un ouvrage complet, écrit pour être terminé."
              />
            </div>

            <div className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-stone-200 bg-stone-200 shadow-xs md:grid-cols-4">
              {STATS.map((stat) => (
                <div key={stat.label} className="bg-white p-6 sm:p-8">
                  <p className="font-display text-3xl text-amber-800 sm:text-4xl">
                    {stat.value}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-stone-600">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>

            <h3 className="mt-16 font-display text-2xl text-stone-900">
              Anatomie d’un chapitre
            </h3>
            <p className="mt-2 max-w-2xl leading-relaxed text-stone-700">
              Tous les chapitres partagent la même charpente, mais jamais le
              même habillage. Vous n’êtes jamais seul face à un exercice : le
              corrigé est là, et il déroule tout.
            </p>
            <div className="mt-8 grid gap-x-12 gap-y-8 sm:grid-cols-2">
              {CHAPTER_FORMAT.map((item) => (
                <div key={item.title} className="flex gap-4">
                  <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full border border-amber-700/30 bg-amber-50 text-amber-800">
                    <item.icon className="size-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h4 className="font-medium text-stone-900">{item.title}</h4>
                    <p className="mt-1 leading-relaxed text-stone-600">
                      {item.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Comment utiliser ce livre */}
        <section
          id="utiliser"
          aria-labelledby="titre-utiliser"
          className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:py-24"
        >
          <div id="titre-utiliser">
            <SectionHeading
              overline="L’usage"
              title="Comment utiliser ce livre"
              intro="Ce livre se lit à trois vitesses, et vous êtes libre de passer de l’une à l’autre. Aucune n’est meilleure qu’une autre : elles servent des moments différents."
            />
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {LEVELS.map((level) => (
              <article
                key={level.num}
                className="flex flex-col rounded-xl border border-stone-200 bg-white p-6 shadow-xs transition-shadow hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-3">
                  <Badge
                    variant="outline"
                    className="border-amber-700/40 px-2.5 py-0.5 text-amber-900"
                  >
                    {level.num}
                  </Badge>
                  <level.icon
                    className="size-5 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                </div>
                <h3 className="mt-4 font-display text-xl text-stone-900">
                  {level.title}
                </h3>
                <p className="mt-3 leading-relaxed text-stone-600">
                  {level.description}
                </p>
              </article>
            ))}
          </div>

          <h3 className="mt-16 font-display text-2xl text-stone-900">
            Les conseils de travail
          </h3>
          <Separator className="mt-4 max-w-xs bg-amber-700/40" />
          <div className="mt-8 grid gap-x-12 gap-y-8 sm:grid-cols-2">
            {ADVICE.map((advice) => (
              <div
                key={advice.title}
                className="border-l-2 border-amber-700/50 pl-5"
              >
                <div className="flex items-center gap-2.5">
                  <advice.icon
                    className="size-5 shrink-0 text-amber-800"
                    aria-hidden="true"
                  />
                  <h4 className="font-medium text-stone-900">{advice.title}</h4>
                </div>
                <p className="mt-2 leading-relaxed text-stone-600">
                  {advice.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Téléchargement final */}
        <section
          id="telecharger"
          aria-labelledby="titre-telecharger"
          className="border-y border-amber-100 bg-gradient-to-b from-amber-50/80 to-white"
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:py-24">
            <div id="titre-telecharger">
              <SectionHeading
                overline="Emporter le livre"
                title="Téléchargez le livre"
                intro="Deux formats, un seul et même texte. Choisissez celui qui convient à votre façon de lire — le livre est le même, dans son intégralité."
                centered
              />
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-2">
              <article className="flex flex-col rounded-xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
                <div className="flex items-center gap-4">
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-amber-700 text-white">
                    <FileText className="size-6" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-xl text-stone-900">PDF</h3>
                    <p className="text-sm text-stone-500">
                      ≈ 200 pages · ≈ 90 000 mots
                    </p>
                  </div>
                </div>
                <p className="mt-5 leading-relaxed text-stone-600">
                  Pour imprimer ou lire sur ordinateur : la mise en page est
                  fixe et fidèle au livre imprimé, avec exercices et corrigés
                  détaillés.
                </p>
                <div className="mt-6 flex">
                  <Button
                    asChild
                    size="lg"
                    className="h-12 flex-1 bg-amber-700 text-white shadow-xs hover:bg-amber-800 sm:flex-none sm:px-7"
                  >
                    <a
                      href={PDF_HREF}
                      download
                      aria-label="Télécharger le fichier PDF de La Bible du Savoir"
                    >
                      <Download className="size-5" aria-hidden="true" />
                      Télécharger le PDF
                    </a>
                  </Button>
                </div>
              </article>

              <article className="flex flex-col rounded-xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
                <div className="flex items-center gap-4">
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-700">
                    <TabletSmartphone className="size-6" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-xl text-stone-900">
                      EPUB
                    </h3>
                    <p className="text-sm text-stone-500">
                      Liseuses · téléphones · ordinateurs
                    </p>
                  </div>
                </div>
                <p className="mt-5 leading-relaxed text-stone-600">
                  Pour lire sur liseuse ou téléphone : le texte épouse l’écran ;
                  taille des caractères, marges et police se règlent à votre
                  goût.
                </p>
                <div className="mt-6 flex">
                  <Button
                    asChild
                    size="lg"
                    variant="outline"
                    className="h-12 flex-1 border-stone-300 bg-white text-stone-800 hover:border-amber-700 hover:bg-amber-50 hover:text-amber-900 sm:flex-none sm:px-7"
                  >
                    <a
                      href={EPUB_HREF}
                      download
                      aria-label="Télécharger le fichier EPUB de La Bible du Savoir"
                    >
                      <Download className="size-5" aria-hidden="true" />
                      Télécharger l’EPUB
                    </a>
                  </Button>
                </div>
              </article>
            </div>

            <p className="mt-8 flex flex-wrap items-center justify-center gap-2 text-center text-sm text-stone-600">
              <CheckCircle2
                className="size-4 shrink-0 text-green-800"
                aria-hidden="true"
              />
              Fichiers libres et gratuits — aucune inscription, aucune donnée
              collectée.
            </p>
          </div>
        </section>
      </main>

      {/* Pied de page */}
      <footer className="mt-auto border-t border-stone-800 bg-stone-950 text-stone-300">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-2 px-4 py-10 text-center sm:px-6">
          <p className="font-display text-xl text-amber-50">
            La Bible du Savoir
          </p>
          <p className="text-sm text-stone-400">
            Un livre libre, écrit avec soin.
          </p>
          <Separator className="my-2 w-16 bg-stone-700" />
          <p className="text-xs text-stone-500">
            © 2025 La Bible du Savoir — Des premiers nombres aux grandes
            connaissances.
          </p>
        </div>
      </footer>
    </div>
  );
}
