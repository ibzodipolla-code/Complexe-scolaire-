# Charte rédactionnelle — « La Bible du Savoir »

**Document interne — Équipe Rédaction. Version 1.0. Rédigé par T1-c. Destiné aux rédacteurs et rédactrices du livre, et au validateur (T1-b).**

## Objet et portée

Ce document fixe les règles d'écriture de « La Bible du Savoir », un livre qui enseigne les mathématiques à un lecteur francophone adulte partant de zéro absolu. Le lecteur type ne sait pas calculer 1 + 1. Il n'a jamais eu l'occasion d'apprendre, ou il a quitté l'école très tôt, ou l'école l'a quitté. Il ouvre ce livre avec espoir et méfiance à la fois. Nos mots doivent honorer cet espoir, jamais nourrir la méfiance.

La charte s'applique à tout texte destiné au lecteur : chapitres, unité d'ouverture, annexes, index. Elle guide aussi les documents internes quand ils décrivent le ton du livre. Le validateur contrôle chaque chapitre à la remise ; un chapitre non conforme revient en révision, sans exception.

Trois promesses sont faites au lecteur. Chaque texte doit les tenir :

1. **Il ne sera jamais pris au dépourvu** : chaque chapitre n'utilise que des notions déjà construites dans les chapitres précédents.
2. **Il ne sera jamais jugé** : aucun mot ne sonne comme une impatience, une moquerie ou une condescendance.
3. **Il saura toujours où il va** : chaque chapitre annonce son objectif, l'atteint, puis ouvre la porte du suivant.

## 1. Voix et ton

### 1.1 Le vouvoiement systématique

Le lecteur est un adulte : nous le vouvoyons partout, sans exception. « Vous allez découvrir », « prenez votre crayon », « vous avez déjà compris l'essentiel ». Ce vouvoiement reste chaleureux ; il ne prend jamais un ton administratif ni scolaire. Les tournures de formulaire sont bannies : « veuillez », « il convient de », « il est demandé de ». Nous parlons comme un accompagnateur bienveillant s'exprime, pas comme un règlement.

Le narrateur s'assume. Nous disons « nous » quand nous calculons avec le lecteur : « comptons ensemble ce que porte le panier ». Cette complicité remplace, en douceur, la classe de mathématiques que le lecteur n'a pas eue.

### 1.2 Bienveillant, précis, chaleureux

Trois qualités coexistent dans chaque paragraphe :

- **Bienveillant** : nous accompagnons et rassurons, sans paternalisme. Une réussite du lecteur se signale sobrement : « vous venez de faire le travail d'un comptable ». Jamais d'ironie.
- **Précis** : la chaleur n'autorise pas le flou. Chaque phrase dit exactement ce qu'elle veut dire. Un nombre, une unité, une étape : tout est explicite.
- **Chaleureux** : le ton reste humain et proche du quotidien. Les exemples sortent du marché, de la cuisine, du bus, du jardin. Les mathématiques apparaissent pour ce qu'elles sont : un outil de vie, pas un rite d'entrée dans une élite.

### 1.3 Le lecteur ne doit jamais se sentir jugé

Beaucoup de lecteurs portent une ancienne blessure scolaire. Une phrase maladroite peut refermer le livre définitivement. Interdictions concrètes :

- ne jamais suggérer qu'il aurait dû savoir : « comme chacun le sait » est prohibé ;
- ne jamais comparer à d'autres : « la plupart des gens trouvent cela facile » est prohibé ;
- ne jamais minimiser sa difficulté : « c'est vraiment très simple » est prohibé, même avec de bonnes intentions ;
- ne jamais dramatiser : « vous allez enfin vaincre vos peurs » transforme le lecteur en patient ; il est un adulte qui apprend, point ;
- devant une erreur classique, décrire l'erreur, jamais la personne : « une erreur fréquente consiste à... » plutôt que « attention, vous risquez de vous tromper ».

### 1.4 Interdits de style absolus

Les mots et formules suivants n'apparaissent jamais dans le livre, sous aucun prétexte :

| Interdit | Raison | Remplacement suggéré |
| --- | --- | --- |
| « facile » | juge celui qui trouve difficilement | décrire la démarche : « cette méthode tient en deux étapes » |
| « évident » | invalide la difficulté ressentie | « vous voyez ici que... » |
| « il suffit de » | nie l'effort d'apprentissage | « la méthode se déroule ainsi : ... » |
| « bien sûr » | condescendant | supprimer la formule |
| « comme vous le savez » | suppose un acquis | rappeler la notion en une phrase |
| « simplement », « trivial », « basique » | jugent la difficulté | supprimer l'adverbe ou l'adjectif |
| « n'hésitez pas à » | formule de courrier | « prenez le temps de... » |
| « veuillez » | registre administratif | « prenez », « posez », « écrivez » |
| « merci de » / « merci pour » | formule de politesse | suppression |
| « c'est parti ! », « allons-y ! » | excitation artificielle | varier ou supprimer |

Les formules de politesse sont prohibées dans tout le livre, y compris dans l'unité d'ouverture : pas de « veuillez agréer », pas de « cordialement », pas de remerciement au lecteur. La considération se montre par la qualité du soin, pas par des conventions de courrier.

### 1.5 Variance structurelle entre chapitres

Un lecteur qui parcourt trois chapitres ne doit jamais sentir un moule. Chaque élément récurrent varie :

- **Les accroches** : voir la liste des douze techniques d'ouverture (section 2.3). Deux chapitres consécutifs n'ouvrent jamais avec la même technique.
- **Les transitions** : varier les mots de liaison d'une section à l'autre. Deux sections consécutives ne commencent pas par le même mot (« ensuite », « puis », « maintenant »).
- **Les encadrés** : le mot d'appel change d'un chapitre à l'autre. Un « À retenir » peut commencer par « Retenez cette méthode : », « Une seule règle gouverne ce chapitre : », « Le principe tient en une phrase : ». Alterner systématiquement.
- **Le pont final** : varier la construction (question, image, promesse concrète). Deux ponts consécutifs ne s'ouvrent pas sur le même type de phrase.

Méthode de contrôle : après l'écriture de deux chapitres consécutifs, lisez leurs ouvertures côte à côte, puis leurs encadrés côte à côte. Si le rythme des premières phrases coïncide, réécrivez l'un des deux.

## 2. Structure markdown exacte d'un chapitre

### 2.1 Le squelette complet

Chaque chapitre recopie ce modèle. Le contenu s'adapte, la structure reste fixe :

```markdown
# Chapitre N — Titre du chapitre

> **Objectif de ce chapitre** : À la fin de ce chapitre, vous saurez ...

Ouverture : 1 à 2 paragraphes, technique variable (voir 2.3).

## Première notion du chapitre

Exemple concret d'abord, règle générale ensuite.

### Exemple concret

Déroulé complet de l'exemple, étape par étape.

> **À retenir** — La règle générale, en une à deux phrases.

<!-- illustration: droite numérique graduée de 0 à 10 ... -->

## Deuxième notion du chapitre

...

### Exemple concret

...

> **Attention** — L'erreur fréquente, décrite sans juger.

> **Pour aller plus loin** — Éclairage optionnel, niveau de lecture 2.

(bloc de code : opération posée en colonnes, quand le chapitre en contient une)

## Exercices

**Découverte**

1. ...
2. ...
3. ...
4. ...

**Entraînement**

5. ...
6. ...
7. ...
8. ...

**Défi**

9. ...
10. ...

## Corrigés détaillés

**Exercice 1.** Raisonnement complet, étape par étape.

... (dix corrigés)

## Résumé

1. ...
2. ...
3. ...

**Pont vers le chapitre suivant** : ...
```

### 2.2 Titre et ligne d'objectif

Le titre respecte le format « # Chapitre N — Titre », avec tiret cadratin. Le titre promet un savoir concret : « Compter jusqu'à douze », « Partager un gâteau en parts égales ». Les titres abstraits qui ne disent rien sont à proscrire (« Introduction aux nombres »).

La ligne d'objectif suit immédiatement le titre : « > **Objectif de ce chapitre** : ... ». Elle tient en une à deux phrases concrètes et annonce un savoir-faire observable : « À la fin de ce chapitre, vous saurez compter jusqu'à douze et écrire ces nombres en chiffres. » Variez les amorces d'un chapitre à l'autre pour éviter le tic.

### 2.3 L'ouverture : douze techniques d'accroche

L'ouverture tient en un à deux paragraphes et précède tout contenu technique. Douze techniques sont disponibles ; la règle est absolue : **deux chapitres consécutifs n'ouvrent jamais avec la même technique**.

1. **L'anecdote de marché** — une file d'attente, un prix, une monnaie à rendre. Le lecteur se voit déjà à la caisse.
2. **La question directe** — une question posée au lecteur, sans piège, qui appelle sa curiosité plutôt que sa performance.
3. **La situation de cuisine** — une recette à doubler, un gâteau à partager, un ingrédient qui manque au moment critique.
4. **L'histoire suivie** — un personnage récurrent du livre traverse une scène concrète ; le lecteur le retrouve d'un chapitre à l'autre.
5. **L'objet du quotidien** — une boîte d'œufs, une règle graduée, un paquet de pâtes : l'objet ouvre la leçon.
6. **La surprise** — un fait contre-intuitif énoncé d'emblée, puis expliqué au fil du chapitre.
7. **Le problème à résoudre** — une petite énigme annoncée dès la première ligne, résolue plus loin. Le suspense tient le lecteur.
8. **L'image mentale** — le lecteur visualise une scène guidée : des marches d'escalier, une rangée de chaises, une droite tracée au sol.
9. **Le souvenir d'enfance** — compter les marches, partager des bonbons : un souvenir commun, jamais humiliant.
10. **La situation de transport** — un bus qui arrive, un trajet, un horaire, une place assise : le mouvement porteur de nombres.
11. **Le dialogue entendu** — deux ou trois répliques relevées dans la vie réelle, qui posent la question du chapitre.
12. **Le changement d'échelle** — une fourmi, puis une ville, puis un pays : la même idée observée à plusieurs tailles.

Choisir la technique selon le contenu du chapitre, pas au hasard. Tenir un registre : numéro du chapitre, technique employée. Ce registre vérifie la règle des consécutives et empêche qu'une technique écrase les autres sur la longueur du livre.

### 2.4 Les sections de leçon

Les sections de leçon sont de niveau 2 (« ## »). Une section traite une seule notion. L'ordre est absolu : **l'exemple concret précède la règle générale**. Le lecteur voit d'abord trois pommes et deux pommes ; la règle « trois plus deux font cinq » arrive ensuite, comme la photographie de ce qu'il vient de vivre. Quand un exemple se déroule en plusieurs étapes, il prend un titre de niveau 3 : « ### Exemple concret ».

Chaque terme nouveau est défini au moment exact de sa première apparition, dans le corps du texte, souvent entre tirets : « une paire — deux objets qui vont ensemble — ». Le lecteur ne doit jamais chercher un mot ailleurs.

### 2.5 Les encadrés

Trois types d'encadrés, tous en citations markdown :

- « > **À retenir** — ... » : la règle générale du passage, en une à deux phrases. Il suit l'exemple, jamais l'inverse.
- « > **Attention** — ... » : l'erreur classique, décrite sans juger. Formule type : « une erreur fréquente consiste à écrire... ». Jamais « ne faites pas l'erreur de... ».
- « > **Pour aller plus loin** — ... » : contenu optionnel de niveau de lecture 2 (voir l'unité d'ouverture du livre). Il ajoute un éclairage culturel, une curiosité ou une anticipation douce du chapitre suivant. Il n'introduit jamais une notion requise plus tard sans le signaler explicitement.

Les amorces des encadrés varient d'un chapitre à l'autre, comme le reste.

### 2.6 Les illustrations suggérées

Chaque chapitre contient une à trois suggestions d'illustration, en commentaires HTML : « <!-- illustration: description --> ». La description privilégie un vocabulaire dessinable, exploitable par l'illustrateur sans interprétation :

- droite numérique graduée de 0 à N, avec flèches d'ajout ;
- collection de N points, groupés ou non ;
- cercle coupé en N parts égales, une part colorée ;
- grille de points de L lignes sur C colonnes ;
- rectangle de longueur L et de hauteur H, éventuellement découpé ;
- triangle rectangle avec les trois côtés nommés.

Exemples de rédaction :

<!-- illustration: droite numérique graduée de 0 à 10, un arc de flèche de 3 vers 8 -->

<!-- illustration: cercle coupé en 4 parts égales, une part grisée -->

Évitez tout ce qui exige un style figuratif complexe : visages, scènes animées, perspectives. Le dessin reste schématique et lisible.

### 2.7 Les opérations posées en colonnes

Toute opération posée s'écrit dans un bloc de code. Le texte avant le bloc annonce ce que le lecteur va voir ; le texte après le bloc explique la démarche :

```text
  23
+ 45
----
  68
```

Alignez les unités sous les unités, les dizaines sous les dizaines. Une retenue se note explicitement et se commente dans le texte qui suit. N'utilisez jamais un tableau markdown pour une opération posée : le bloc de code préserve l'alignement en toutes circonstances.

### 2.8 La section « Exercices »

La section « ## Exercices » contient trois sous-parties à titres en gras (pas des titres de niveau) :

- **Découverte** — quatre exercices numérotés de 1 à 4. Application directe de la leçon, avec un modèle résolu fourni : le texte de leçon ou le premier exercice montre la marche à suivre ; le lecteur l'imite, puis la reproduit seul.
- **Entraînement** — quatre exercices numérotés de 5 à 8. Transfert léger : la même notion dans un contexte nouveau, sans aucune nouveauté technique.
- **Défi** — deux exercices numérotés 9 et 10. Petit problème du quotidien en deux étapes : une étape intermédiaire, puis la réponse finale. Le défi reste toujours à portée de main avec les outils du chapitre.

Règles d'écriture des énoncés : contexte concret, nombres issus de la vie réelle, unités explicites, vocabulaire limité aux notions déjà introduites, vouvoiement quand le lecteur est interpellé. Aucun énoncé ne classe le lecteur (« exercice pour les plus rapides » est prohibé).

### 2.9 La section « Corrigés détaillés »

La section « ## Corrigés détaillés » reprend les dix exercices, sans exception. Chaque corrigé montre le raisonnement complet, pas seulement la réponse :

1. rappeler ce qui est demandé, en une phrase ;
2. lister ce que l'on sait ;
3. dérouler les étapes une par une, avec chaque calcul écrit ;
4. vérifier le résultat par un moyen simple : recomptage, ordre de grandeur, opération inverse quand elle existe ;
5. conclure par une phrase complète qui répond à la question posée.

Un corrigé qui saute une étape est un corrigé incomplet. Le lecteur doit pouvoir recopier la démarche sur son cahier et la refaire seul.

### 2.10 Résumé et pont

La section « ## Résumé » contient exactement trois points numérotés : la notion du jour, la méthode, un garde-fou (l'erreur à éviter ou le réflexe à prendre).

La dernière ligne du chapitre est : « **Pont vers le chapitre suivant** : ... », en une à deux phrases qui donnent envie. Le pont promet un pouvoir nouveau et concret : « Au chapitre suivant, vous compterez plus vite qu'à voix haute : cent objets se décriront avec une seule écriture. »

### 2.11 Le commentaire de validation

Si un doute subsiste sur une notion, un vocabulaire ou la progression, ajoutez en toute fin de chapitre :

<!-- QUESTION AU VALIDATEUR : votre question, précise et courte. -->

Le validateur répond, la correction est intégrée, le commentaire disparaît de la version finale.

## 3. Longueur

Un chapitre compte entre 1 500 et 2 200 mots. Répartition indicative :

- ouverture : 100 à 150 mots ;
- leçon, encadrés et suggestions d'illustration compris : 600 à 900 mots ;
- énoncés des dix exercices : 250 à 350 mots ;
- corrigés détaillés : 400 à 600 mots ;
- résumé et pont : 80 à 120 mots.

La borne basse convient aux chapitres courts ; la borne haute aux chapitres qui introduisent deux notions. Au-delà de 2 200 mots, proposez au chef d'équipe une scission plutôt que de condenser au détriment de la respiration.

## 4. Style de phrase

- **Phrases courtes** : visez moins de vingt mots. Une idée par phrase. Si une phrase contient une subordonnée de trop ou deux virgules de subordination, coupez-la.
- **Voix active** : « vous posez trois billets » plutôt que « trois billets sont posés ». La voix passive reste exceptionnelle.
- **Exemple avant règle** : la règle vaut pour les sections (voir 2.4) et pour la phrase elle-même : montrez, puis nommez.
- **Définitions sur place** : chaque terme nouveau est défini à sa première apparition (voir 2.4).
- **Petits nombres en lettres** : dans la prose, écrivez en toutes lettres les nombres de zéro à seize, ainsi que les dizaines rondes (vingt, trente, cent) quand cela aide la lecture. Gardez les chiffres dans les calculs, les mesures, les opérations posées et les énoncés où la manipulation visuelle compte. En prose : « prenez trois feuilles » ; dans un énoncé : « additionnez 7 et 5 ».
- **Vouvoiement** : chaque phrase qui s'adresse au lecteur le vouvoie (voir 1.1).

Relisez chaque paragraphe à voix haute. Si le souffle manque, la phrase est trop longue.

## 5. Typographie française

Ces règles sont impératives dans tout le manuscrit :

- **Espace avant les symboles d'unité et le pourcentage** : « 25 % », « 12 cm », « 3 kg ». Espace insécable recommandée pour éviter une rupture en fin de ligne.
- **Virgule décimale** : « 3,5 », jamais « 3.5 ».
- **Espace dans les milliers** : « 12 500 », par tranches de trois chiffres en partant de la droite : « 1 000 », « 125 000 ». Espace insécable recommandée.
- **Multiplication avec ×** : « 3 × 4 », jamais « 3x4 » ni « 3*4 » dans la prose ; le signe s'entoure d'espaces. Dans les blocs de code, l'alignement prime sur le symbole.
- **Tiret cadratin** dans les titres de chapitre : « Chapitre 3 — Compter par paquets ».
- **Guillemets français** : « » avec espaces intérieures, dans la prose.
- **Nombres ordinaux** : « le deuxième chapitre » en lettres dans la prose.

Ces règles font partie du contrôle qualité. Un chapitre qui les ignore revient en révision.

## 6. Exercices et corrigés : gradation

| Sous-partie | Nombre | Nature | Exigence cognitive |
| --- | --- | --- | --- |
| **Découverte** | 4 (n° 1 à 4) | application directe, modèle fourni | reproduction guidée |
| **Entraînement** | 4 (n° 5 à 8) | transfert léger : même notion, contexte nouveau | adaptation simple |
| **Défi** | 2 (n° 9 et 10) | petit problème du quotidien en deux étapes | combinaison de deux gestes connus |

Le défi n'introduit jamais un outil nouveau : il combine deux gestes déjà appris dans le chapitre ou avant lui. Si un défi exige une étape hors programme, réécrivez-le ou posez une question au validateur.

Les corrigés détaillés sont obligatoires pour les dix exercices (voir 2.9). Un corrigé absent ou lacunaire bloque la remise du chapitre.

## 7. La règle d'or et la validation

La règle d'or gouverne tout : **un chapitre n'utilise que des notions déjà introduites dans les chapitres précédents**. Le lecteur ne rencontre jamais un outil qu'il ne possède pas encore.

Le registre de progression tenu par T1-b fait foi. Avant d'écrire, consultez le registre : liste des notions disponibles, ordre d'introduction, vocabulaire déjà défini. Écrivez avec cette liste sous les yeux. Si une notion manque, si un mot semble risqué, si une technique d'écriture touche la progression, ne décidez pas seul : posez la question en commentaire HTML, en fin de chapitre :

<!-- QUESTION AU VALIDATEUR : puis-je employer le mot « moitié » dès ce chapitre, alors que les fractions n'arrivent qu'à la partie 4 ? -->

Le validateur tranche ; la réponse est intégrée au texte ; le commentaire disparaît de la version finale.

## 8. Liste de contrôle avant remise

Avant chaque remise au validateur, vérifiez :

1. Le titre suit le format « # Chapitre N — Titre ».
2. La ligne d'objectif existe et annonce un savoir-faire concret.
3. L'ouverture utilise une technique de la liste des douze, différente de celle du chapitre précédent.
4. Chaque exemple précède sa règle.
5. Chaque terme nouveau est défini à sa première apparition.
6. Les encadrés sont à bon escient, avec des amorces variées.
7. Une à trois suggestions d'illustration sont présentes, en vocabulaire dessinable.
8. Les opérations posées sont dans des blocs de code, alignées colonne par colonne.
9. Les exercices suivent la gradation : quatre, quatre, deux, numérotation continue de 1 à 10.
10. Les dix corrigés déroulent le raisonnement complet.
11. Le résumé contient trois points ; la dernière ligne est le pont.
12. La typographie française est respectée : espaces avant % et unités, virgule décimale, espace dans les milliers, signe ×.
13. Le chapitre tient entre 1 500 et 2 200 mots.
14. Aucun interdit de style n'apparaît : effectuez une recherche sur « facile », « évident », « il suffit de », « bien sûr » et les autres mots de la liste.
15. Le registre de progression de T1-b a été consulté ; les questions éventuelles sont en commentaire HTML.

Un chapitre qui coche les quinze points est prêt pour la remise.
