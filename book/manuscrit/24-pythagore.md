# Chapitre 24 — Pythagore : la règle des triangles rectangles

> **Objectif de ce chapitre** : À la fin de ce chapitre, vous saurez repérer l'hypoténuse d'un triangle rectangle, calculer un côté manquant avec la relation de Pythagore, et vérifier si un angle est bien droit.

« Il est droit, ton coin de mur ?
— Passe-moi le mètre. Je marque trois mètres sur un mur, quatre mètres sur l'autre... et je mesure le bout à bout.
— Et alors ?
— Cinq mètres pile. Le coin est droit, tu peux poser tes carreaux. »

Sur les chantiers, ce dialogue revient tous les jours ; des bâtisseurs l'utilisent depuis des milliers d'années. Ce truc de maçon cache la plus célèbre des règles sur les triangles, celle de Pythagore, savant de la Grèce ancienne. Ce chapitre vous la montre sur un dessin, puis la met au travail : calculer un côté caché, contrôler un angle.

## Le triangle rectangle et son hypoténuse

### Exemple concret

Prenez une feuille de papier : son coin est un angle droit — le coin parfait rencontré au chapitre 20. Marquez un point à 3 cm du coin sur un bord, un autre à 4 cm du coin sur l'autre bord, puis reliez-les. Vous obtenez un triangle à trois côtés ; le troisième coupe le coin en biais.

Un tel triangle porte un nom : c'est un **triangle rectangle** — un triangle qui possède un angle droit. Ici, il se cache au coin de la feuille.

Le troisième côté, celui qui fait face à l'angle droit, porte aussi un nom : l'**hypoténuse** — le côté opposé à l'angle droit, toujours le plus long des trois. Ici, elle mesure 5 cm.

<!-- illustration: triangle rectangle avec l'angle droit marqué par un petit carré, les trois côtés nommés : 3 cm, 4 cm, et l'hypoténuse de 5 cm en couleur -->

> **À retenir** — Un triangle rectangle est un triangle avec un angle droit. Son hypoténuse est le côté opposé à cet angle droit ; c'est toujours le plus long.

> **Attention** — Une erreur fréquente consiste à appeler hypoténuse « le côté de droite ». L'hypoténuse se repère par l'angle droit, jamais par sa place : tournez le triangle, elle bouge mais reste en face de l'angle droit.

## La relation de Pythagore : des carrés qui s'assemblent

### Exemple concret

Reprenez votre triangle, posez-le sur du papier quadrillé et dessinons un carré sur chaque côté. Le chapitre 16 vous a appris à élever un nombre au carré : appliquons cela aux longueurs.

Sur le côté de 3 cm, le carré compte 3 × 3 = 9 cases ; sur le côté de 4 cm, 4 × 4 = 16 cases. Et sur l'hypoténuse ? 5 × 5 = 25 cases. Assemblez les deux petits carrés : 9 + 16 = 25. Les deux carrés remplis égalent le grand carré de l'hypoténuse.

<!-- illustration: triangle rectangle de côtés 3, 4 et 5 sur papier quadrillé, avec un carré dessiné sur chaque côté : le carré de 9 cases, le carré de 16 cases et le carré de 25 cases, colorés -->

Ce n'est pas une chance du dessin : c'est une loi de tous les triangles rectangles. La voici, en mots.

> **À retenir** — Dans un triangle rectangle, le carré de l'hypoténuse est égal à la somme des carrés des deux autres côtés. C'est la **relation de Pythagore**.

Avec des lettres, comme au chapitre 17 : a² + b² = c², où a et b sont les côtés de l'angle droit et c l'hypoténuse. Les lettres déguisent des longueurs, donc des nombres, rien de plus.

> **Attention** — Le piège guette le calcul rapide : additionner les longueurs au lieu des carrés. 3 + 4 = 7, et 7 ne fait pas 5. La relation assemble des carrés, jamais des longueurs.

> **Pour aller plus loin** — Les trios qui obéissent à la règle forment une petite famille : 3-4-5, 6-8-10, 5-12-13, 8-15-17. Le trio 6-8-10 est le double du premier : la relation tient encore. Les maçons retiennent ces trios par cœur.

## Calculer un côté manquant

### Exemple concret

Une échelle est appuyée contre un mur : pied sur le sol à 3 m du mur, haut à 4 m de hauteur. Sol et mur forment un angle droit ; sol, mur et échelle dessinent un triangle rectangle, et l'échelle est l'hypoténuse. Quelle est sa longueur ?

La méthode se déroule en trois temps. Un : écrire les carrés — 3² = 9 et 4² = 16. Deux : les assembler — 9 + 16 = 25, le carré de l'hypoténuse vaut 25. Trois : remonter par la racine carrée du chapitre 16 — √ 25 = 5, car 5 × 5 = 25. L'échelle mesure 5 m.

Il arrive que le côté manquant ne soit pas l'hypoténuse : le carré de l'hypoténuse est alors connu. Retranchez le carré d'un côté connu : il reste le carré du côté cher. L'exercice 6 déroule ce calcul en entier.

Et quand rien ne tombe juste ? Triangle rectangle de côtés 4 m et 7 m autour de l'angle droit : 4² + 7² = 16 + 49 = 65. Mais 65 n'est pas un carré parfait. Au chapitre 16, vous avez appris à encadrer : 8 × 8 = 64 est trop petit, 9 × 9 = 81 trop grand. La racine tombe entre deux entiers consécutifs : l'hypoténuse mesure plus de 8 m et moins de 9 m.

<!-- illustration: triangle rectangle avec un côté vertical « mur », un côté horizontal « sol » et l'hypoténuse « échelle », longueurs 3 m, 4 m, 5 m -->

> **À retenir** — Retenez cette méthode en trois temps : repérer l'angle droit et l'hypoténuse ; assembler les carrés ; terminer par la racine. Si le résultat n'est pas un carré parfait, encadrez la racine entre deux entiers consécutifs.

> **Attention** — Un arrêt prématuré attend les calculs pressés : on trouve 169 et on répond « 169 m ». Le carré est une étape ; la longueur arrive après la racine : √ 169 = 13.

## Le sens inverse : vérifier qu'un angle est droit

### Exemple concret

Un menuisier assemble deux planches en coin et veut contrôler son angle droit, sans rapporteur sous la main. Il mesure 6 cm sur une planche à partir du coin, 8 cm sur l'autre, puis le bout à bout entre les deux marques : 10 cm. Vérifions : 6² = 36 ; 8² = 64 ; 36 + 64 = 100. Et le grand côté : 10² = 100. Les carrés s'assemblent : l'angle est droit, le menuisier peut clouer.

Supposez que le bout à bout ait donné 9 cm : 9² = 81, et 36 + 64 = 100 ne serait pas 81. Les carrés refuseraient de s'assembler : l'angle penche. Voilà le secret du maçon de l'ouverture. La relation travaille dans les deux sens : elle calcule un côté manquant, elle contrôle un angle.

> **À retenir** — Pour contrôler un angle sans outil, mesurez les trois côtés du triangle qu'il forme. Si le carré du plus long côté égale la somme des deux autres carrés, l'angle est droit.

> **Attention** — Une erreur fréquente consiste à appliquer la relation à n'importe quel triangle. Elle ne parle qu'aux triangles rectangles ; c'est justement ce qui la rend utile pour les repérer.

> **Pour aller plus loin** — Pythagore a vécu en Grèce ancienne, il y a environ 2 500 ans. Sa règle était pourtant déjà au travail chez des bâtisseurs plus anciens : une corde nouée à intervalles réguliers, tendue en triangle 3-4-5, donnait un angle droit sans aucun calcul.

## Exercices

**Découverte**

1. Modèle résolu : pour des côtés de 3 cm et 4 cm autour de l'angle droit, le modèle donne 3² = 9 ; 4² = 16 ; 9 + 16 = 25 ; √ 25 = 5, donc 5 cm d'hypoténuse. Refaites la même suite pour des côtés de 6 cm et 8 cm.
2. Un triangle rectangle a des côtés de 5 cm et 12 cm autour de l'angle droit. Calculez le carré de l'hypoténuse, puis l'hypoténuse avec une racine carrée.
3. Dans un triangle rectangle, les côtés de l'angle droit mesurent 8 cm et 15 cm. Quelle est la longueur de l'hypoténuse ?
4. Un triangle rectangle a trois côtés qui mesurent 9 cm, 12 cm et 15 cm. Nommez l'hypoténuse sans dessin, puis vérifiez la relation de Pythagore par des calculs.

**Entraînement**

5. Le câble d'une tente part du sommet d'un mât de 4 m et touche le sol à 3 m du pied du mât. Quelle est la longueur de ce câble ?
6. Une échelle de 10 m repose contre un mur, son pied à 6 m du mur. À quelle hauteur le haut de l'échelle touche-t-il le mur ?
7. Un triangle rectangle a des côtés de l'angle droit de 4 m et 7 m. Montrez que son hypoténuse mesure plus de 8 m et moins de 9 m.
8. Voici deux triangles, donnés par leurs trois côtés : le premier 6 cm, 8 cm, 10 cm ; le deuxième 4 cm, 5 cm, 6 cm. Vérifiez si la relation de Pythagore tient pour chacun, puis dites si le triangle est rectangle.

**Défi**

9. Vous posez du carrelage et vous contrôlez un coin de mur : un point à 60 cm du coin sur le premier mur, un autre à 80 cm sur le deuxième, et le bout à bout entre les deux mesure 100 cm. Le coin est-il droit ? Déroulez la vérification complète.
10. Un parc rectangulaire mesure 12 m sur 9 m. Pour relier deux coins opposés, vous pouvez longer les deux côtés ou couper tout droit à travers le parc. Quelle est la longueur du raccourci, et combien de mètres économise-t-il ?

**Pour consolider**

11. Un écran mesure 30 cm de large et 40 cm de haut. Deux côtés qui se rejoignent au coin et la diagonale qui relie le coin opposé dessinent un triangle rectangle. Calculez la longueur de la diagonale.
12. Un triangle rectangle a une hypoténuse de 25 m et un côté de l'angle droit de 20 m. Calculez le troisième côté, puis montrez que ses trois côtés sont le trio 3-4-5 multiplié par cinq.
13. Révision éclair (chapitre 16) : les carrés reviennent à chaque calcul du chapitre. Calculez 11², 12², 13², 14² et 15².
14. Révision éclair (chapitre 16) : racines carrées. Donnez √ 144, √ 169 et √ 225, puis vérifiez chacune par une multiplication.

## Corrigés détaillés

**Exercice 1.** On demande l'hypoténuse d'un triangle rectangle de côtés 6 cm et 8 cm autour de l'angle droit. Calculs : 6² = 36 ; 8² = 64 ; 36 + 64 = 100 ; √ 100 = 10, car 10 × 10 = 100. Vérification : 10 est bien plus long que 6 et 8. Réponse : l'hypoténuse mesure 10 cm.

**Exercice 2.** On cherche l'hypoténuse pour des côtés de 5 cm et 12 cm. Calculs : 5² = 25 ; 12² = 144 ; 25 + 144 = 169 ; √ 169 = 13, car 13 × 13 = 169. Vérification : 13 dépasse 5 et 12. Réponse : l'hypoténuse mesure 13 cm.

**Exercice 3.** On cherche l'hypoténuse pour des côtés de 8 cm et 15 cm. Calculs : 8² = 64 ; 15² = 225 ; 64 + 225 = 289 ; √ 289 = 17, car 17 × 17 = 289. Vérification : 17 est le plus long. Réponse : l'hypoténuse mesure 17 cm.

**Exercice 4.** On demande de nommer l'hypoténuse, puis de vérifier la relation. L'hypoténuse est le plus long côté : 15 cm. Vérification : 9² = 81 ; 12² = 144 ; 81 + 144 = 225 ; 15² = 225. Les carrés s'assemblent : la relation tient. Réponse : hypoténuse de 15 cm, relation vérifiée.

**Exercice 5.** On cherche la longueur du câble, hypoténuse d'un triangle rectangle : le mât vertical de 4 m, les 3 m de sol jusqu'au point d'arrivée, le câble tendu entre les deux. Calculs : 3² = 9 ; 4² = 16 ; 9 + 16 = 25 ; √ 25 = 5. Vérification : 5 × 5 = 25. Réponse : le câble mesure 5 m.

**Exercice 6.** On cherche la hauteur ; l'échelle de 10 m est l'hypoténuse, son carré vaut 10² = 100. Le pied est à 6 m du mur : 6² = 36. Le carré de la hauteur vaut 100 − 36 = 64. Puis √ 64 = 8, car 8 × 8 = 64. Vérification : 6-8-10 est le trio 3-4-5 multiplié par deux. Réponse : le haut touche le mur à 8 m de hauteur.

**Exercice 7.** On demande d'encadrer l'hypoténuse. Calculs : 4² = 16 ; 7² = 49 ; 16 + 49 = 65. Le nombre 65 n'est pas un carré parfait : 8 × 8 = 64 est trop petit, 9 × 9 = 81 trop grand. La racine tombe entre 8 et 9. Réponse : l'hypoténuse mesure plus de 8 m et moins de 9 m.

**Exercice 8.** On vérifie la relation pour deux triangles. Premier : 6² = 36 ; 8² = 64 ; 36 + 64 = 100 ; 10² = 100 : les carrés s'assemblent, il est rectangle. Deuxième : 4² = 16 ; 5² = 25 ; 16 + 25 = 41 ; 6² = 36. Or 41 n'est pas égal à 36 : les carrés refusent de s'assembler. Réponses : oui ; non.

**Exercice 9.** On veut savoir si le coin est droit, avec 60 cm sur un mur, 80 cm sur l'autre et un bout à bout de 100 cm. Calculez les carrés : 60² = 3 600 et 80² = 6 400. Posez l'addition :

```text
  3 600
+ 6 400
-------
 10 000
```

Puis le carré du bout à bout : 100² = 10 000. Les deux résultats sont égaux : les carrés s'assemblent. Vérification : 60-80-100 est le trio 3-4-5 multiplié par vingt. Réponse : le coin est droit, vous pouvez poser vos carreaux.

**Exercice 10.** Deux questions. D'abord le raccourci : les angles droits du parc en font un triangle rectangle de côtés 12 m et 9 m, le trajet direct pour hypoténuse. Calculs : 12² = 144 ; 9² = 81 ; 144 + 81 = 225 ; √ 225 = 15, car 15 × 15 = 225. Le raccourci mesure 15 m. Ensuite l'économie : le tour par les côtés fait 12 + 9 = 21 m, et 21 − 15 = 6. Réponse : le raccourci mesure 15 m, soit 6 m de moins.

**Exercice 11.** On cherche la diagonale, hypoténuse d'un triangle rectangle de côtés 30 cm et 40 cm. Calculs : 30² = 900 ; 40² = 1 600 ; 900 + 1 600 = 2 500 ; √ 2 500 = 50, car 50 × 50 = 2 500. Vérification : 50 dépasse 30 et 40 ; et 30-40-50 est le trio 3-4-5 multiplié par dix. La diagonale de l'écran mesure 50 cm.

**Exercice 12.** On cherche un côté de l'angle droit : le carré de l'hypoténuse est connu. Calculs : 25² = 625 ; 20² = 400 ; le carré du côté cher vaut 625 − 400 = 225 ; √ 225 = 15, car 15 × 15 = 225. Vérification : 15² + 20² = 225 + 400 = 625 = 25², les carrés s'assemblent ; et 15-20-25 est bien le trio 3-4-5 multiplié par cinq. Le troisième côté mesure 15 m.

**Exercice 13.** On demande cinq carrés. 11² = 121 ; 12² = 144 ; 13² = 169 ; 14² = 196 ; 15² = 225. Détail d'un calcul : 14 × 14 se décompose en 14 × 10 = 140, puis 140 + 56 = 196. Vérification : recomposons-en un autre, 13 × 13 = 130 + 39 = 169. Réponses : 121, 144, 169, 196 et 225.

**Exercice 14.** On demande trois racines carrées. √ 144 = 12, car 12 × 12 = 144 ; √ 169 = 13, car 13 × 13 = 169 ; √ 225 = 15, car 15 × 15 = 225. Vérification : chaque résultat multiplié par lui-même redonne le nombre de départ. Réponses : 12, 13 et 15 — trois longueurs déjà rencontrées dans ce chapitre.

## Résumé

1. Un triangle rectangle possède un angle droit ; son hypoténuse — le côté opposé à cet angle — est toujours le plus long des trois côtés.
2. Méthode : le carré de l'hypoténuse égale la somme des carrés des deux autres côtés (a² + b² = c²) ; assemblez les carrés, puis terminez par la racine — encadrée entre deux entiers si elle ne tombe pas juste.
3. Garde-fou : la relation ne vaut qu'avec un angle droit ; pour contrôler un angle, mesurez les trois côtés et regardez si les carrés s'assemblent.

**Pont vers le chapitre suivant** : les figures quittent la feuille : cubes, pavés et cylindres prennent de l'épaisseur, et vous mesurerez ce qu'une boîte contient.
