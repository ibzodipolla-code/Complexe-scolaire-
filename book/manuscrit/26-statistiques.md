# Chapitre 26 — Statistiques : moyenne, médiane, et bien lire un graphique

> **Objectif de ce chapitre** : deux résumés nouveaux — la moyenne et la médiane — plus un œil neuf pour les graphiques : les calculer, lire un graphique en barres, repérer un graphique trompeur.

Le bus du matin n'arrive jamais deux fois à la même minute : sept minutes de retard ce lundi, trois le mardi, douze le mercredi. Chaque soir, vous notez le chiffre du jour ; au septième soir, votre carnet porte sept données — des nombres relevés sur le monde : retards, prix, notes. Quel nombre résume la semaine ? Voici le fait qui déroute : une seule liste de nombres peut posséder plusieurs résumés exacts — qui ne disent pas toujours la même chose. Plusieurs résumés corrects pour une même liste : lequel croire ? Les deux.

Ce chapitre vous installe dans les statistiques — l'art de résumer des données. Vous y apprendrez la moyenne et la médiane, deux résumés qui ne regardent pas la liste par le même bout. Puis vous apprendrez à lire un graphique — et à repérer celui qui trompe.

## La moyenne : partager le total en parts égales

### Exemple concret

Voici les températures du matin, du lundi au dimanche : 12 °C, 15 °C, 14 °C, 16 °C, 13 °C, 18 °C et 17 °C. Quelle température résume la semaine ?

Premier geste, la somme :

```text
  12
  15
  14
  16
  13
  18
+ 17
-----
 105
```

Le total vaut 105. On divise par le nombre de valeurs : 105 ÷ 7 = 15 — vérification : 7 × 15 = 105. La moyenne est 15 °C.

Si chaque matin avait offert la même température — un partage en sept parts égales — il aurait fait 15 °C chaque jour. Au chapitre 19, la vitesse partageait déjà les kilomètres entre les heures : c'était une moyenne.

> **À retenir** — La moyenne tient en deux gestes : additionnez toutes les valeurs, puis divisez le total par leur nombre. C'est la valeur du partage équitable, avec son unité.

<!-- illustration: rectangle de longueur 105 partagé en 7 parts égales, chaque part marquée 15 -->

> **Attention** — Une erreur fréquente consiste à oublier une valeur dans la somme, ou à diviser par le mauvais nombre.

## La médiane : la valeur du milieu

### Exemple concret

Un chaton est pesé à cinq visites chez le vétérinaire : 500 g, 620 g, 550 g, 600 g et 580 g. Où se tient le milieu ?

Deux gestes. D'abord le rangement (chapitre 3) : la liste devient 500, 550, 580, 600 et 620. Ensuite le comptage : deux valeurs avant le milieu, deux après. Le milieu est 580 : la médiane du chaton est 580 g.

Et si la liste compte un nombre pair de valeurs ? Le milieu tombe alors entre deux nombres. Reprenez les retards du bus, notés dans votre carnet : les six premiers jours donnent 7, 3, 12, 5, 9 et 11 minutes. Rangés : 3, 5, 7, 9, 11 et 12 — trois valeurs avant le milieu, trois après. La règle du cas pair s'applique : la médiane est la moyenne des deux valeurs du milieu. La moyenne, apprise au début du chapitre, fait le travail : (7 + 9) ÷ 2 = 16 ÷ 2 = 8. La médiane vaut 8 minutes.

> **À retenir** — La médiane est la valeur du milieu d'une liste rangée du plus petit au plus grand. Si la liste compte un nombre pair de valeurs, la médiane est la moyenne des deux valeurs du milieu. Rangez d'abord, cherchez ensuite.

> **Attention** — Une erreur fréquente consiste à cueillir « le nombre du milieu » dans la liste telle qu'elle arrive : dans l'exemple du chaton, 550, près du début de la liste rangée.

Un troisième résumé se repère en mots : la valeur la plus fréquente — celle qui revient le plus souvent.

## Quand moyenne et médiane racontent des histoires différentes

### Exemple concret

Cinq vendeurs d'un marché relèvent leur gain du jour : 40 €, 50 €, 50 €, 60 € et 400 €.

La moyenne : la somme en colonnes,

```text
   40
   50
   50
   60
+ 400
-----
  600
```

puis le partage : 600 ÷ 5 = 120 € de moyenne.

La médiane : rangés, les gains deviennent 40, 50, 50, 60 et 400 ; la troisième valeur, 50 €.

Personne ne gagne 120 € : le gain de 400 € tire la moyenne vers le haut. La médiane, 50 €, décrit le vendeur du milieu — le bon résumé dépend de la question posée.

Même phénomène pour les salaires : un seul salaire très élevé fait monter la moyenne au-dessus de presque tous les salaires réels ; la médiane reste au niveau de la vie ordinaire.

> **À retenir** — Le principe tient en une phrase : moyenne et médiane sont deux résumés d'une même liste. Les valeurs extrêmes tirent la moyenne vers elles ; la médiane reste au milieu.

## Du tableau au graphique en barres

### Exemple concret

Un stand de limonade note ses ventes pendant cinq jours. Les données se rangent dans un **tableau de données** — des valeurs organisées en lignes et en colonnes :

| Jour | Limonades vendues |
| --- | :---: |
| Lundi | 12 |
| Mardi | 9 |
| Mercredi | 15 |
| Jeudi | 6 |
| Vendredi | 12 |

Le tableau devient un **graphique en barres** — des barres verticales dont la hauteur dit la quantité. Une barre par jour : mercredi monte à 15, jeudi s'arrête à 6.

Avant les barres, lisez l'**échelle** — ce que chaque graduation représente : ici, de 0 à 16, de deux en deux. La barre la plus haute : mercredi, 15 limonades. Les barres jumelles de lundi et vendredi : la valeur la plus fréquente, 12.

Deux autres portraits existent : le graphique en lignes — une courbe qui suit une valeur au fil du temps — et le graphique en parts — un cercle partagé en parts, lues en pourcentages (chapitre 14).

<!-- illustration: graphique en barres de cinq barres (12, 9, 15, 6, 12), axe vertical gradué de 0 à 16 de deux en deux, légende « limonades vendues », jours du lundi au vendredi sous les barres -->

> **À retenir** — Le tableau rassemble, le graphique montre : une barre par catégorie, la hauteur pour la quantité, l'échelle avant la lecture.

## Lire un point sur le graphique : les coordonnées

### Exemple concret

Un thermomètre note la température d'une journée. Le graphique en lignes porte deux axes : l'horizontal pour l'heure, le vertical pour la température. La courbe relie les relevés : 12 °C à 8 heures, 21 °C à midi, 19 °C à 16 heures, 15 °C à 18 heures.

Lisons le point de midi, dans un ordre fixe. D'abord l'axe horizontal : nous suivons la graduation 12. Ensuite nous montons jusqu'au point, puis nous traversons vers l'axe vertical : 21 °C. Le point de midi se note (12 ; 21). Ce couple — ces deux nombres qui vont ensemble — s'appelle les **coordonnées** : les deux valeurs qui situent un point.

Le point de 16 h se lit de même : (16 ; 19).

<!-- illustration: axe horizontal « heure » gradué de 8 à 18, axe vertical « température en °C » gradué de 10 à 25, courbe passant par (8 ; 12), (12 ; 21), (16 ; 19) et (18 ; 15), point de midi marqué d'une croix -->

> **À retenir** — Une seule règle gouverne la lecture d'un point : d'abord l'axe horizontal, ensuite l'axe vertical. Les coordonnées s'écrivent dans cet ordre : (16 ; 19).

> **Attention** — Une erreur fréquente consiste à échanger les deux nombres : (12 ; 21) recopié en (21 ; 12). Le premier nombre appartient toujours à l'axe horizontal.

## Le réflexe qui protège : lire l'échelle d'abord

Deux affiches racontent les mêmes ventes de gâteaux : 96, 100 et 104. La première gradue son axe de 90 à 105 ; la deuxième part de 0.

Sur la première, la barre de 104 touche le sommet et celle de 96 rampe en bas : une envolée. Sur la deuxième, les trois barres sont presque jumelles. Mêmes données, deux impressions.

Qui ment ? Personne — mais le secret de la première : son axe ne commence pas à zéro. En coupant les 90 premiers gâteaux, elle grossit la différence : 104 − 96 = 8.

> **À retenir** — Le réflexe qui protège : lisez l'échelle avant les barres. Un axe qui ne commence pas à zéro grossit les différences ; ce livre, quand il s'en sert, le dit en toutes lettres.

## Exercices

**Découverte**

1. Modèle résolu : pour les notes 8, 7, 6 et 9, on additionne (30), puis on divise par 4 : 7,5. Refaites la même suite pour 9 °C, 11 °C, 8 °C et 12 °C.
2. Un vide-grenier propose cinq objets à 3 €, 8 €, 2 €, 5 € et 4 €. Rangez les prix, puis donnez la médiane.
3. Un graphique en barres montre les gâteaux vendus par une pâtisserie : mardi 8, mercredi 14, jeudi 11, vendredi 8, samedi 17. Quel jour a vendu le plus ? Quelle est la valeur la plus fréquente ?
4. Sur la courbe d'une journée : 12 °C à 8 h, 20 °C à 14 h, 15 °C à 18 h. Écrivez chaque point sous la forme (heure ; température).

**Entraînement**

5. Vos minutes de lecture du lundi au vendredi : 20, 25, 15, 30 et 20. Faites le tableau de données, calculez la moyenne, puis la valeur la plus fréquente.
6. Livres lus pendant sept mois : 2, 5, 3, 6, 4, 5 et 7. Rangez, puis donnez la médiane.
7. Un club de marche réunit cinq membres de 52, 47, 88, 51 et 49 ans. Calculez la moyenne et la médiane des âges. Laquelle décrit le mieux le membre du milieu ?
8. Huit personnes répondent à un sondage sur le fruit préféré. Le graphique en parts montre : pomme 50 %, poire 25 %, raisin 25 %. Combien de personnes pour chaque fruit ?

**Défi**

9. Une librairie affiche deux posters des mêmes ventes : 45, 50 et 58 livres. Le premier gradue son axe de 40 à 60 ; le deuxième part de 0. Décrivez l'impression de chaque poster, calculez la vraie différence entre les journées extrêmes, puis dites quel poster raconte le mieux la réalité.
10. Six plantes mesurent 14 cm, 11 cm, 17 cm, 12 cm, 16 cm et 18 cm. Rangez les hauteurs. Le nombre de valeurs est pair : le milieu tombe entre deux nombres. Trouvez ces deux nombres, puis appliquez la règle du cas pair : quelle est la médiane ?

**Pour consolider**

11. La moyenne se lit aussi à l'envers : un apiculteur relève la production de quatre ruches — 12 kg, 9 kg, 15 kg, et une quatrième dont le chiffre s'est effacé du carnet. La moyenne des quatre productions vaut 11 kg. Retrouvez la production effacée.
12. Trois situations, un graphique à choisir pour chacune — en barres, en lignes ou en parts : a) la répartition de 40 bonbons d'un paquet entre trois couleurs ; b) la taille d'un chaton mesurée chaque mois pendant un an ; c) le nombre de livres empruntés dans quatre bibliothèques différentes. Justifiez chaque choix en une phrase.
13. Révision éclair — chapitre 14 : une remise de 30 % s'applique sur un livre à 60 €. Quel est le montant de la remise ?
14. Révision éclair — chapitre 13 : cinq amis partagent équitablement une addition de 17,50 €. Combien chacun paie-t-il ?

## Corrigés détaillés

**Exercice 1.** On demande la moyenne des quatre températures. Somme : 9 + 11 = 20 ; 20 + 8 = 28 ; 28 + 12 = 40. Division par quatre : 40 ÷ 4 = 10. Vérification : 4 × 10 = 40. Réponse : la moyenne du matin est 10 °C.

**Exercice 2.** On demande la médiane des cinq prix. Rangement : 2, 3, 4, 5 et 8. Milieu : deux valeurs avant (2 et 3), deux après (5 et 8). Réponse : la médiane est 4 €.

**Exercice 3.** On demande le jour record et la valeur la plus fréquente. Barre la plus haute : 17, sous « samedi ». La valeur 8 apparaît deux fois, chaque autre une fois. Réponse : samedi, 17 gâteaux ; valeur la plus fréquente, 8.

**Exercice 4.** On demande les coordonnées, l'heure d'abord. 12 °C à 8 h : (8 ; 12) ; 20 °C à 14 h : (14 ; 20) ; 15 °C à 18 h : (18 ; 15). Vérification : heure d'abord, température ensuite. Réponse : (8 ; 12), (14 ; 20), (18 ; 15).

**Exercice 5.** On demande tableau, moyenne et valeur la plus fréquente. Somme : 20 + 25 = 45 ; 45 + 15 = 60 ; 60 + 30 = 90 ; 90 + 20 = 110. Moyenne : 110 ÷ 5 = 22 ; vérification : 5 × 22 = 110. La valeur 20 revient deux fois. Réponse : moyenne de 22 minutes ; valeur la plus fréquente, 20 minutes.

**Exercice 6.** On demande la médiane des livres lus. Rangement : 2, 3, 4, 5, 5, 6 et 7. Sept valeurs : trois avant le milieu, trois après ; le milieu est le 5. Réponse : la médiane est 5 livres.

**Exercice 7.** On demande moyenne et médiane des âges. Somme : 52 + 47 = 99 ; 99 + 88 = 187 ; 187 + 51 = 238 ; 238 + 49 = 287. Moyenne : 287 ÷ 5 = 57,4 (5 × 57 = 285 ; reste 2, soit 0,4). Rangés : 47, 49, 51, 52, 88 ; le milieu est 51. Les 88 ans tirent la moyenne vers le haut. Réponse : moyenne 57,4 ans, médiane 51 ans ; la médiane décrit le mieux le milieu.

**Exercice 8.** On demande des effectifs depuis des pourcentages. Pomme : 50 % de 8 — la moitié : 8 ÷ 2 = 4. Poire : 25 % — un quart : 8 ÷ 4 = 2. Raisin : 25 %, soit 2. Contrôle : 4 + 2 + 2 = 8 — tout le monde est compté. Réponse : 4 personnes pour la pomme, 2 pour la poire, 2 pour le raisin.

**Exercice 9.** Impressions : sur l'axe de 40 à 60, la barre de 58 touche le sommet et celle de 45 rampe en bas — une envolée ; sur l'axe partant de 0, les barres sont presque jumelles. Vraie différence : 58 − 45 = 13, sur des journées autour de cinquante. Réponse : le poster qui part de 0 raconte le mieux la réalité.

**Exercice 10.** On demande la médiane de six valeurs. Rangement : 11, 12, 14, 16, 17 et 18. Le milieu tombe entre la troisième et la quatrième : 14 et 16. Vérification : deux valeurs plus petites (11, 12), deux plus grandes (17, 18). La règle du cas pair : la médiane est la moyenne des deux valeurs du milieu — (14 + 16) ÷ 2 = 30 ÷ 2 = 15. Réponse : la médiane est 15 cm.

**Exercice 11.** On demande la production effacée, la moyenne étant connue. La moyenne partage le total en parts égales : le total vaut 11 × 4 = 44 kg. Somme des trois productions connues : 12 + 9 = 21, puis 21 + 15 = 36. La production effacée : 44 − 36 = 8. Vérification : 12 + 9 + 15 + 8 = 44, et 44 ÷ 4 = 11 — la moyenne revient. Réponse : la quatrième ruche a produit 8 kg.

**Exercice 12.** On demande le bon graphique pour chaque situation. a) Un tout se partage entre trois couleurs : le graphique en parts, lues en pourcentages. b) Une valeur suit le temps, mois après mois : le graphique en lignes. c) Quatre catégories à comparer, sans ordre de temps : le graphique en barres. Vérification : chaque choix colle à la définition de la leçon. Réponse : a) en parts ; b) en lignes ; c) en barres.

**Exercice 13.** On demande 30 % de 60 €. En étapes : 60 ÷ 100 = 0,60, puis 0,60 × 30 = 18. Vérification : 10 % de 60 € valent 6 €, et 6 × 3 = 18. Réponse : la remise s'élève à 18 €.

**Exercice 14.** On demande la part de chacun. Partage équitable : 17,50 ÷ 5 = 3,50. Vérification : 5 × 3,50 = 17,50 — la multiplication défait la division. Réponse : chacun paie 3,50 €.

## Résumé

1. La moyenne partage le total en parts égales : additionnez les valeurs, divisez par leur nombre, gardez l'unité. La médiane est la valeur du milieu d'une liste rangée ; si la liste compte un nombre pair de valeurs, faites la moyenne des deux valeurs du milieu.
2. La méthode de lecture : l'échelle d'abord, les barres ensuite ; un point se lit d'abord sur l'axe horizontal, puis sur le vertical — ses coordonnées dans cet ordre.
3. Le garde-fou : les valeurs extrêmes tirent la moyenne — comparez avec la médiane avant de conclure ; un axe qui ne part pas de zéro grossit les différences.

**Pont vers le chapitre suivant** : Et quand la liste n'existe pas encore, quand tout dépend du hasard ? Le chapitre 27 vous apprendra à mettre un nombre sur la chance : un nombre entre zéro et un.
