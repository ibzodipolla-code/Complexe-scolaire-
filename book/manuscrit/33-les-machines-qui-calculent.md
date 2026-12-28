# Chapitre 33 — Les machines qui calculent : bits et algorithmes

> **Objectif de ce chapitre** : à la fin de ce chapitre, vous saurez écrire de petits nombres avec les deux chiffres d'une machine, lire un nombre binaire, estimer une mémoire en Mo et Go, et suivre un algorithme étape par étape — puis corriger celui qui cloche.

Regardez autour de vous : un téléphone qui se recharge, une machine à laver derrière sa porte ronde. Ces objets calculent toute la journée, avec une pauvreté surprenante : ils ne connaissent que deux chiffres, 0 et 1. La machine à laver ne sait pas ce qu'est un linge ; elle connaît des mesures et une liste d'étapes à suivre. L'odomètre d'une voiture, les paquets de dix de vos premiers chapitres, le « si... alors » de la logique : tout revient ici. Ce chapitre ouvre le capot : comment une machine compte-t-elle, comment mesure-t-on sa mémoire, et qu'est-ce qu'une recette qu'elle peut exécuter ?

## Le bit : la machine ne connaît que deux chiffres

### Exemple concret

Un interrupteur d'éclairage ne propose que deux positions : enfoncé, la lampe est éteinte ; sorti, elle est allumée. Convenez d'un code : 0 pour éteint, 1 pour allumé. Au cœur d'un ordinateur, des milliards d'interrupteurs miniatures travaillent ainsi, chacun portant son 0 ou son 1. Ce symbole à deux états porte un nom : le **bit** — le plus petit symbole qu'une machine connaisse, 0 ou 1, rien d'autre.

> **À retenir** — Une machine ne manipule qu'un symbole élémentaire : le bit, qui vaut 0 ou 1. Tout le reste — nombres, textes, images — se construit en assemblant des bits.

<!-- illustration: interrupteur à deux positions dessiné de profil, position basse notée 0 sous l'étiquette « éteint », position haute notée 1 sous l'étiquette « allumé » -->

## Compter en binaire : des paquets de deux

### Exemple concret

Vos nombres comptent par paquets de dix : dix unités font une dizaine (chapitre 6). L'odomètre d'une voiture montre la même mécanique : après 0999 vient 1000, la retenue se propage (chapitre 7). Une machine joue le même jeu avec des paquets de deux — ses interrupteurs n'ont que deux états. Comptons ensemble de 0 à 7 :

```text
dix      binaire
0        0
1        1
2        10       un paquet de deux, zéro unité
3        11       un paquet de deux, une unité
4        100      un paquet de deux paquets
5        101
6        110
7        111
```

Après 1, le paquet de deux est plein : on écrit 10. Après 11 vient 100, un paquet de paquets. Cette écriture s'appelle le **binaire** — compter avec les seuls chiffres 0 et 1, par paquets de deux. La lecture se fait chiffre par chiffre : « 10 » se lit « un, zéro », et il vaut deux.

> **À retenir** — Le binaire compte par paquets de deux : 1, 10, 11, 100, 101, 110, 111... Chaque rang vaut deux fois le rang à sa droite.

> **Attention** — Une erreur fréquente consiste à lire 1011 comme « mille onze ». En binaire, il se lit chiffre par chiffre : « un, zéro, un, un ».

<!-- illustration: tableau de deux rangées sur huit colonnes, la rangée du haut portant 0, 1, 2, 3, 4, 5, 6, 7 en écriture ordinaire, la rangée du bas les mêmes nombres en binaire -->

## Les doubles : 1, 2, 4, 8, 16...

En binaire, les rangs, de droite à gauche, valent 1, puis 2, puis 4, puis 8, puis 16, puis 32, puis 64, puis 128, puis 256. Chaque rang vaut le double du précédent. Au chapitre 16, vous avez calculé 2³ = 2 × 2 × 2 = 8 : la suite des doubles prolonge ces puissances, un facteur 2 de plus à chaque rang.

### Exemple concret

Écrivons 13 en binaire. Posez les rangs : 16, 8, 4, 2, 1. Le rang 16 dépasse 13 : il reste vide. 13 = 8 + 5, et 5 = 4 + 1. Donc 13 = 8 + 4 + 1 :

```text
rang  : 16    8    4    2    1
bit   :  —    1    1    0    1
```

Sous chaque rang utilisé, on met 1 ; sous les autres, 0. Le nombre 13 s'écrit 1101, à lire « un, un, zéro, un ». Vérifions : 8 + 4 + 1 = 13. Et le 1011 de tout à l'heure ? 8 + 2 + 1 = 11 — onze, pas mille onze.

> **À retenir** — Retenez cette méthode : décomposez le nombre en somme de doubles — chaque double servi une seule fois —, puis écrivez 1 sous chaque rang utilisé, 0 sous les autres.

<!-- illustration: rangée de cinq cases alignées, au-dessus des cases les valeurs 16, 8, 4, 2, 1, la case 16 barrée d'une croix, les cases 8, 4 et 1 remplies pour montrer 13 -->

## Octets, Mo, Go : mesurer la mémoire

Un bit est petit. Une lettre de votre messagerie, une photo, une chanson réclament des milliards de bits : la lettre devient un nombre, la photo des millions de nombres, le son une liste de mesures. Tout finit en nombres, et les nombres finissent en bits.

Pour éviter des suites interminables, la machine groupe ses bits : un **octet** est un paquet de huit bits. Puis on compte les octets par échelles de 1 000 : 1 ko vaut 1 000 octets ; 1 Mo vaut 1 000 ko (« méga » = × 1 000 000) ; 1 Go vaut 1 000 Mo (« giga » = × 1 000 000 000).

> **À retenir** — Gardez ces échelles en tête : huit bits font un octet ; 1 ko vaut 1 000 octets, 1 Mo vaut 1 000 ko, 1 Go vaut 1 000 Mo. « Méga » dit million, « giga » dit milliard.

> **Attention** — Sur certaines notices, 1 ko vaut 1 024 octets, et non 1 000 — un nombre sorti de la suite des doubles (2 × 2 × ... × 2, dix facteurs 2). L'écart explique qu'une clé « 16 Go » offre parfois un peu moins d'espace qu'annoncé.

## L'algorithme : une recette d'étapes précises

### Exemple concret

Voici la recette du thé, écrite comme une machine la recevrait :

1. Faites bouillir l'eau.
2. Posez le sachet dans la tasse.
3. Versez l'eau bouillante sur le sachet.
4. Attendez trois minutes.
5. Goûtez : si la couleur est trop pâle, alors retournez à l'étape 4.
6. Retirez le sachet. Le thé est prêt.

Une telle liste porte un nom : un **algorithme** — une recette d'étapes précises, dans un ordre qui compte, qui mène à un résultat. L'ordre n'est pas un détail : inversez les étapes 2 et 3, et l'eau bouillante se verse sur une tasse vide.

La liste contient vos deux outils de machine. La **condition** reprend le « si... alors » du chapitre 29 : la machine teste, puis agit. La **répétition** dit de refaire : « retournez à l'étape 4 » forme une **boucle** — un passage qui rejoue les mêmes étapes tant que la condition tient.

Les machines excellent dans ce jeu : chercher en coupant en deux. Cherchez un mot dans un dictionnaire de 1 000 pages : ouvrez au milieu, comparez le mot de la page avec le vôtre (chapitre 3), puis gardez la moitié qui peut contenir le vôtre. Recommencez avec la moitié gardée : à chaque coupure, le nombre de pages tombe de moitié — 1 000, puis 500, puis 250... En une dizaine de coupures, il reste une page.

> **À retenir** — Un algorithme est une suite d'étapes précises, dans un ordre qui compte. Une condition dit « si... alors » ; une répétition (une boucle) dit « retournez à l'étape... ».

> **Attention** — Une erreur fréquente consiste à déplacer ou à oublier une étape. La machine ne devine rien : elle exécute la liste à la lettre. Une étape changée, et le résultat change.

## Des machines partout, très vite, et rien de plus

Le téléphone, la machine à laver, la voiture, le distributeur de boissons : tous exécutent des algorithmes écrits par des humains, et tous ne travaillent qu'avec des bits. La différence avec vous ne tient pas à la compréhension — la machine n'en a aucune — mais à la vitesse : elle rejoue ses listes des millions de fois par seconde, sans se demander pourquoi. Vos mathématiques rejoignent ici les machines : compter par paquets (chapitre 6), comparer et ranger (chapitre 3), tester un « si... alors » (chapitre 29), dérouler un tableau (chapitre 26) — chaque geste pratiqué à vitesse humaine se retrouve ici, rejoué très vite.

> **Pour aller plus loin** — Les premiers ordinateurs occupaient une salle entière et pesaient plusieurs tonnes ; votre téléphone en fait davantage, et tient dans une poche. Les machines changent d'échelle ; les principes de ce chapitre, eux, n'ont pas bougé.

## Exercices

**Découverte**

1. Modèle : 10 = 8 + 2, donc 10 s'écrit 1010 en binaire. Écrivez 9 en binaire par la même méthode.
2. Écrivez 12 en binaire. Posez les rangs 16, 8, 4, 2, 1, puis mettez 1 sous chaque rang utilisé.
3. Que vaut 1011 ? Lisez-le chiffre par chiffre — « un, zéro, un, un » —, puis décomposez-le avec les rangs 8, 4, 2, 1.
4. Complétez la suite binaire : 100, 101, ..., ... . Donnez la valeur de chacun des deux nombres écrits.

**Entraînement**

5. Voici l'algorithme des doubles. Étape 1 : écrivez 1. Étape 2 : doublez le dernier nombre écrit. Étape 3 : si le nombre obtenu est plus petit que 20, alors retournez à l'étape 2. Étape 4 : arrêtez-vous. Dressez le tableau des tours (tour, nombre, décision), puis donnez la liste complète écrite.
6. Une photo pèse environ 2 Mo. Une carte mémoire affiche 16 Go. Environ combien de photos cette carte peut-elle ranger ?
7. Rédigez, en quatre étapes numérotées, un algorithme « remplir un arrosoir ». Votre liste doit contenir une condition avec « si... alors » et une répétition qui demande de revenir à une étape précédente.
8. Vous comparez deux téléphones : le modèle A annonce 32 Go, le modèle B en annonce 64. Vous prévoyez 30 Go de photos et 17 Go d'applications. Quel modèle convient ? Combien de Go restent libres ?

**Défi**

9. Deux étapes pour monter haut. a) Écrivez la suite des doubles qui commence à 1 et s'arrête à 32. Vous pouvez noter 16 sous la forme 2⁴ : un petit 4 en haut compte quatre facteurs 2, et 2⁴ = 2 × 2 × 2 × 2. b) Décomposez 31 en somme de ces doubles, puis écrivez 31 en binaire.
10. Voici un algorithme du thé écrit dans le désordre : 1) Faites bouillir l'eau. 2) Attendez trois minutes. 3) Posez le sachet dans la tasse. 4) Versez l'eau bouillante sur le sachet. 5) Si la couleur convient, alors retirez le sachet. a) Repérez l'étape fautive et expliquez ce qui se passerait. b) Réécrivez l'algorithme corrigé, numéroté de 1 à 5.

**Pour consolider**

11. Chaque phrase cache une erreur : recopiez-la corrigée. a) Un bit vaut 0, 1 ou 2. b) 1 Go vaut 100 Mo. c) Le nombre binaire 110 se lit « cent dix ». d) Une boucle exécute les étapes qu'elle contient une seule fois.
12. Une clé USB affiche 16 Go, une autre 256 Go. a) Recopiez et complétez la suite des doubles : 16, 32, … , … , 256. b) La clé de 256 Go contient combien de fois celle de 16 Go ?
13. Révision éclair (chapitre 16) : calculez 2³ et 5². Un seul des deux résultats figure dans la suite des doubles 1, 2, 4, 8, 16, 32, 64, 128, 256 : lequel ?
14. Révision éclair (chapitre 29) : voici deux affirmations. A) « Un octet est un paquet de huit bits. » B) « Un octet est un paquet de deux bits. » a) Jugez l'affirmation « A et B » : vraie ou fausse ? b) Jugez l'affirmation « A ou B » : vraie ou fausse ?

## Corrigés détaillés

**Exercice 1.** On demande l'écriture binaire de 9. On sait : les rangs sont 16, 8, 4, 2, 1. Étapes : 9 = 8 + 1 ; les rangs 4 et 2 restent vides ; sous les rangs utilisés, 1, sous les autres 0 : 1001. Vérification : 8 + 1 = 9. Réponse : 9 s'écrit 1001, à lire « un, zéro, zéro, un ».

**Exercice 2.** On demande l'écriture binaire de 12. On sait : les rangs sont 16, 8, 4, 2, 1. Étapes : 16 reste vide ; 12 = 8 + 4 ; les rangs 2 et 1 restent vides ; sous chaque rang utilisé, 1 : 1100. Vérification : 8 + 4 = 12. Réponse : 12 s'écrit 1100, à lire « un, un, zéro, zéro ».

**Exercice 3.** On demande la valeur de 1011. On sait : la lecture binaire se fait chiffre par chiffre. Étapes : lisez « un, zéro, un, un » ; posez les rangs 8, 4, 2, 1 sous les quatre chiffres ; les bits 1 marquent 8, puis 2, puis 1 ; le bit 0 du rang 4 ne compte pas. Additionnez : 8 + 2 + 1 = 11. Vérification : 11 se place entre 8 et 16, les rangs qui l'encadrent. Réponse : 1011 vaut 11.

**Exercice 4.** On demande les nombres qui suivent 101 en binaire. On sait : on ajoute 1, avec retenue quand un rang est plein. Étapes : après 101 vient 110 (le dernier rang, vide, reçoit 1) ; après 110 vient 111. Valeurs : 110 = 4 + 2 = 6 ; 111 = 4 + 2 + 1 = 7. Vérification : 4, 5, 6, 7 se suivent de un en un. Réponse : 110 et 111, qui valent 6 et 7.

**Exercice 5.** On demande le tableau des tours et la liste finale. On sait : chaque tour double le dernier nombre, puis on teste « plus petit que 20 ». Voici le tableau :

| Tour | Nombre | Décision |
| --- | --- | --- |
| 1 | 2 | continuer |
| 2 | 4 | continuer |
| 3 | 8 | continuer |
| 4 | 16 | continuer |
| 5 | 32 | arrêt |

Vérification : chaque nombre vaut le double du précédent. Réponse : la liste complète est 1, 2, 4, 8, 16, 32.

**Exercice 6.** On demande un nombre de photos. On sait : une photo pèse environ 2 Mo ; la carte affiche 16 Go ; 1 Go vaut 1 000 Mo. Étapes : 16 Go = 16 000 Mo ; 16 000 ÷ 2 = 8 000. Vérification : 8 000 × 2 = 16 000 Mo, soit 16 Go. Réponse : environ 8 000 photos.

**Exercice 7.** On demande un algorithme en quatre étapes, avec une condition et une répétition. Une réponse possible : 1) Placez l'arrosoir sous le robinet et ouvrez le robinet. 2) Regardez le niveau : si l'eau atteint le bord, alors fermez le robinet et passez à l'étape 4. 3) Attendez encore, puis retournez à l'étape 2. 4) Transportez l'arrosoir. Vérification : la condition figure à l'étape 2, la répétition à l'étape 3 ; l'ordre mène au résultat. Réponse : l'algorithme ci-dessus convient ; d'autres listes conviennent aussi.

**Exercice 8.** On demande le modèle qui convient et l'espace restant. On sait : A offre 32 Go, B en offre 64 ; les besoins valent photos plus applications. Étapes : 30 + 17 = 47 Go ; 47 dépasse 32 — le modèle A ne suffit pas ; 47 tient sous 64 — le modèle B convient ; 64 − 47 = 17 Go restants. Vérification : 47 + 17 = 64, la mémoire est entièrement répartie. Réponse : le modèle B convient ; il reste 17 Go libres.

**Exercice 9.** a) La suite des doubles de 1 à 32 : 1, 2, 4, 8, 16, 32 — chaque terme double le précédent ; 16 = 2⁴ = 2 × 2 × 2 × 2, quatre facteurs 2. b) On demande l'écriture binaire de 31. Étapes : posez les rangs 16, 8, 4, 2, 1 ; 31 = 16 + 8 + 4 + 2 + 1, aucun rang ne reste vide ; mettez 1 sous les cinq rangs : 11111. Vérification : 16 + 8 + 4 + 2 + 1 = 31. Réponse : 31 s'écrit 11111, à lire « un, un, un, un, un ».

**Exercice 10.** a) On demande l'étape fautive. Lisez la liste dans l'ordre : l'étape 2 fait attendre trois minutes avant que le sachet rencontre l'eau ; pendant cette attente, rien n'infuse. b) Algorithme corrigé : 1) Faites bouillir l'eau. 2) Posez le sachet dans la tasse. 3) Versez l'eau bouillante sur le sachet. 4) Attendez trois minutes. 5) Si la couleur convient, alors retirez le sachet. Vérification : l'eau bout avant le versement, le sachet est posé avant, l'attente suit le versement. Réponse : l'étape fautive était l'étape 2.

**Exercice 11.** On demande de corriger quatre phrases. a) Un bit vaut 0 ou 1, rien d'autre : deux états, comme l'interrupteur. b) 1 Go vaut 1 000 Mo (« giga » dit milliard). c) 110 se lit « un, un, zéro » et vaut 4 + 2 = 6. d) Une boucle rejoue les mêmes étapes tant que la condition tient — c'est la répétition. Contrôle : chaque correction reprend une règle du chapitre. Conclusion : quatre erreurs retirées, quatre phrases recopiées justes.

**Exercice 12.** a) Chaque terme double le précédent : 16, 32, 64, 128, 256. b) On cherche combien de fois 16 tient dans 256 : 256 ÷ 16 = 16. Contrôle : doublez 16 quatre fois — 32, 64, 128, 256 —, et 2 × 2 × 2 × 2 = 16. Conclusion : la clé de 256 Go contient seize fois celle de 16 Go.

**Exercice 13.** On calcule deux puissances. Étapes : 2³ = 2 × 2 × 2 = 8 ; 5² = 5 × 5 = 25. La suite des doubles contient 8 ; entre 16 et 32, aucun rang ne vaut 25. Contrôle : relisez la suite — 8 y figure, 25 non. Conclusion : 2³ = 8 figure dans la suite des doubles ; 5² = 25 n'y figure pas.

**Exercice 14.** On juge deux affirmations composées. On sait : A est vraie — huit bits font un octet ; B est fausse — deux bits ne font pas un octet. a) « A et B » est fausse : le « et » logique n'est vrai que si les deux affirmations le sont, et B est fausse. b) « A ou B » est vraie : le « ou » logique est vrai dès qu'une des deux l'est — l'un, l'autre, ou les deux —, et A est vraie, cela suffit. Contrôle : les tables de vérité du « et » et du « ou » du chapitre 29. Conclusion : « A et B » est fausse, « A ou B » est vraie — le « et » exige les deux, le « ou » se contente d'une seule affirmation vraie.

## Résumé

1. Une machine ne connaît que deux chiffres : le bit, 0 ou 1. Le binaire compte par paquets de deux — 1, 10, 11, 100, 101... —, huit bits forment un octet, et les mémoires se mesurent en ko, Mo et Go, par échelles de 1 000.
2. Pour écrire un nombre en binaire, décomposez-le en somme de doubles — 1, 2, 4, 8, 16, 32... —, puis mettez 1 sous chaque rang utilisé et 0 sous les autres.
3. Un algorithme est une recette d'étapes précises, dans un ordre qui compte, avec des conditions « si... alors » et des répétitions en boucle. La machine exécute la liste à la lettre, rien de plus : une étape déplacée change le résultat.

**Pont vers le chapitre suivant** : vous avez commencé ce livre en comptant des pommes, et vous venez de lire les nombres d'une machine. L'épilogue reprend tout le chemin parcouru, pour vous laisser repartir avec votre façon d'apprendre — la vôtre.

