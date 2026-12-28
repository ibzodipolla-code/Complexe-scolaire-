# Chapitre 28 — Les fonctions : des machines qui transforment les nombres

> **Objectif de ce chapitre** : Vous allez conduire des machines à nombres : donner une entrée, recevoir la sortie, écrire la règle de la machine, remplir sa table de valeurs et dessiner son travail sur des axes.

Au coin de la gare, une machine attend. Vous glissez 1 € dans la fente, vous tapez B4, et une canette tombe. Vous revenez le lendemain, même geste : même canette. La machine ne choisit pas, elle applique. Les mathématiques en possèdent aussi ; elles ne rendent pas des canettes, elles rendent des nombres. Leur nom : des fonctions. Ce chapitre vous met à la commande : choisir une entrée, recevoir la sortie, écrire la règle, puis dessiner la machine au travail.

## La machine : un nombre entre, un nombre sort

### Exemple concret

Le distributeur transforme de l'argent en canette. Les fonctions font la même chose avec des nombres : un nombre entre, un nombre sort. Voici la machine « ×3 », une boîte fermée. Vous y glissez 4 : il ressort 12. Vous glissez 10 : il ressort 30. Recommencez avec 4 : 12 revient, toujours — même entrée, même sortie.

Une **fonction** — une machine à nombres : on lui donne un nombre, elle en rend un autre. Le nombre qu'on lui donne s'appelle l'**entrée** ; le nombre qu'elle rend s'appelle la **sortie**.

<!-- illustration: boîte fermée portant l'étiquette « × 3 », flèche entrant à gauche avec le nombre 4 et flèche sortant à droite avec le nombre 12 ; au-dessous, la même boîte avec les couples 1 → 3 et 10 → 30 -->

> **À retenir** — La définition tient en une phrase : une fonction est une machine à nombres — chaque entrée produit une seule sortie, et la même entrée donne toujours la même sortie.

## La règle de la machine

### Exemple concret

Une machine fermée, sans étiquette : ses sorties parlent pour elle. Entrée 2, sortie 7. Entrée 5, sortie 10. Entrée 12, sortie 17. Les écarts sont constants : 7 − 2 = 5 ; 10 − 5 = 5 ; 17 − 12 = 5. La machine ajoute cinq. Écrivons sa règle :

**sortie = entrée + 5**

Contrôlez la règle sur une entrée neuve : pour 30, la règle annonce 35, et la machine rend bien 35.

Toutes les machines n'ajoutent pas : la machine « ×3 » de la première section, elle, multiplie. Quand les écarts ne sont pas constants, essayez la multiplication.

La formule du chapitre 19, vitesse = distance ÷ temps, était déjà une machine : donnez-lui une distance et un temps, elle rend une vitesse. Les fonctions de ce chapitre sont plus petites : une entrée, une règle, une sortie.

> **À retenir** — La règle s'écrit en une ligne : ce que la machine fait à l'entrée. « sortie = entrée + 5 » vaut pour toutes les entrées.

> **Attention** — Une erreur fréquente consiste à faire tourner la machine deux fois : 30 + 5 = 35, puis encore 35 + 5 = 40. Chaque entrée est transformée une seule fois.

## La table de valeurs

### Exemple concret

Au marché, les pommes coûtent 2 € le kilogramme. Le prix à payer est une fonction du poids : entrée, le poids ; sortie, le prix ; règle, sortie = 2 × entrée. Rangons son travail dans un tableau :

| Entrée : poids (kg) | Sortie : prix (€) |
| --- | --- |
| 1 | 2 |
| 2 | 4 |
| 2,5 | 5 |
| 3 | 6 |

Chaque ligne garde ensemble une entrée et sa sortie : un **couple** — les deux nombres inséparables. Le tableau complet s'appelle la **table de valeurs** — la liste des couples, comme au chapitre 26. La règle gouverne toute la table : pour 4 kg, 2 × 4 = 8, le couple rejoint la liste.

La conversion d'argent à taux fixe rend 1,1 fois le montant : le montant plus 10 % de lui-même (chapitre 14) ; 20 € deviennent 22 €. La conversion de longueur aussi : des centimètres vers des mètres, sortie = entrée ÷ 100.

> **À retenir** — Une table de valeurs range les couples entrée-sortie de la machine. La règle remplit toute la table : même entrée, même sortie, ligne après ligne.

> **Pour aller plus loin** — Une machine ne comprend pas ce qu'elle fait : elle applique sa règle, sans discuter. Au chapitre 33, vous verrez que les ordinateurs ne font rien d'autre.

## Dessiner le travail d'une machine

### Exemple concret

Reprenons la table des pommes. Le chapitre 26 vous a appris à lire un point sur deux axes : d'abord l'horizontal, puis le vertical. Construisons les axes : entrées couchées sur l'horizontal, sorties debout sur le vertical, gradués de zéro à huit. Chaque couple devient un point : l'entrée fixe la place sur l'horizontal, la sortie la hauteur. Le couple (1 ; 2) — 1 kg, 2 € — se dessine face à la graduation 1, à la hauteur 2. Placez de même 2 kg → 4 €, 2,5 kg → 5 € et 3 kg → 6 €, puis reliez les quatre points : ils s'alignent en ligne droite montante — plus de kilogrammes, plus d'euros.

La droite répond même aux entrées absentes de la table. Pour 4 kg : montez depuis la graduation 4 jusqu'à la droite, puis rejoignez l'axe vertical : 8 €.

<!-- illustration: deux axes perpendiculaires gradués de 0 à 8, l'axe horizontal légendé « poids en kg », l'axe vertical légendé « prix en € » ; les points des couples (1 ; 2), (2 ; 4), (2,5 ; 5) et (3 ; 6) placés puis reliés par une droite montante -->

> **À retenir** — Le graphique d'une machine : chaque couple devient un point — entrée sur l'axe horizontal, sortie sur l'axe vertical — puis on relie les points. La droite raconte la règle.

> **Attention** — Une erreur fréquente consiste à échanger les axes : entrées debout, sorties couchées. Avant de placer un point, relisez les légendes des axes.

## Des machines à deux étages

### Exemple concret

La facture d'eau d'un pavillon porte deux lignes : 20 € d'abonnement, à payer même sans goutte consommée, puis 3 € par m³. Voici une machine à deux étages : la multiplication d'abord, 3 € par m³ ; l'addition ensuite, les 20 € d'abonnement. La règle :

**sortie = 3 × entrée + 20**

Pour 7 m³ : 3 × 7 = 21, puis 21 + 20 = 41. La facture s'élève à 41 €. Le chapitre 16 vous a appris l'ordre : la multiplication passe avant l'addition, sans parenthèses. Et pour 0 m³ ? 3 × 0 = 0, puis 0 + 20 = 20 : la machine rend l'abonnement. L'eau s'arrête, la facture non.

> **À retenir** — Les machines à deux étages se lisent dans l'ordre : d'abord la multiplication, puis l'addition. « sortie = 3 × entrée + 20 » se dit : trois fois l'entrée, plus vingt.

> **Attention** — Une erreur fréquente consiste à oublier la partie fixe : calculer 3 × 7 = 21 et répondre 21 €, sans l'abonnement. La facture commence toujours par ses 20 €.

## Exercices

**Découverte**

1. La leçon a retrouvé la règle « sortie = entrée + 5 ». Faites de même avec la machine « +3 » : donnez les sorties pour les entrées 2, 7 et 15, puis écrivez sa règle.
2. La machine « ×4 » : donnez les sorties pour les entrées 3, 6 et 9, puis écrivez sa règle.
3. Une machine mystère rend 6 pour l'entrée 2, 9 pour l'entrée 3 et 15 pour l'entrée 5. Retrouvez sa règle, puis sa sortie pour l'entrée 10.
4. Les fraises coûtent 3 € le kilogramme. Construisez la table de valeurs de la machine « prix » pour 1 kg, 2 kg, 2,5 kg et 4 kg, puis écrivez la règle.

**Entraînement**

5. Un bureau de change rend 1,1 fois le montant : le montant plus 10 % de lui-même. Complétez la table de valeurs pour 10 €, 20 € et 50 €, puis écrivez la règle.
6. Une machine mystère rend 10 pour l'entrée 3, 15 pour l'entrée 8 et 27 pour l'entrée 20. Retrouvez sa règle, puis sa sortie pour l'entrée 100.
7. Vous roulez à 90 km/h : la machine « distance » rend des kilomètres, sortie = 90 × entrée. Remplissez la table pour 1 h, 2 h et 3 h, puis la sortie pour 2,5 h.
8. La machine « ×2 » : construisez sa table de valeurs pour les entrées 1, 2, 3 et 4. Sur un quadrillage, placez les quatre points — entrées en bas, sorties debout — puis reliez-les. Que voyez-vous ?

**Défi**

9. Votre facture d'eau suit la machine du chapitre : 20 € d'abonnement, plus 3 € par m³. Écrivez la règle et calculez la facture pour 7 m³. Puis la facture atteint 62 € : remontez la machine — enlever les 20 €, partager par 3 — pour retrouver la consommation.
10. Le taxi A fait payer 2 € par kilomètre ; le taxi B prend 5 € de prise en charge, puis 1 € par kilomètre. Calculez les deux prix pour 3 km, puis pour 8 km. Quel taxi choisir dans chaque cas ?

**Pour consolider**

11. Une machine mystère à deux étages a livré ces couples (entrée ; sortie) : (0 ; 3), (1 ; 5), (2 ; 7) et (4 ; 11). Retrouvez sa règle, contrôlez-la sur chaque couple, puis donnez sa sortie pour l'entrée 10.
12. La machine de conversion transforme des centimètres en mètres : sortie = entrée ÷ 100. Construisez sa table de valeurs pour les entrées 50, 120, 250 et 1 000, puis vérifiez une ligne de votre choix avec l'opération contraire.
13. Révision éclair — chapitre 18 : résolvez l'équation 2 × x + 3 = 11, puis vérifiez votre solution.
14. Révision éclair — chapitre 16 : calculez 4 + 3 × 5, puis 20 − 2 × 7, en respectant les priorités.

## Corrigés détaillés

**Exercice 1.** La règle « +3 » donne les sorties : 2 + 3 = 5 ; 7 + 3 = 10 ; 15 + 3 = 18. Vérification : 18 − 3 = 15. Réponse : 5, 10, 18 ; règle sortie = entrée + 3.

**Exercice 2.** La règle « ×4 » donne les sorties : 3 × 4 = 12 ; 6 × 4 = 24 ; 9 × 4 = 36. Vérification : 36 ÷ 4 = 9. Réponse : 12, 24, 36 ; règle sortie = 4 × entrée.

**Exercice 3.** On demande la règle. On sait : 2 → 6 ; 3 → 9 ; 5 → 15. Les écarts ne sont pas constants : essayez la multiplication — 2 × 3 = 6 ; 3 × 3 = 9 ; 5 × 3 = 15 — les trois sorties conviennent. Contrôle sur l'entrée neuve 10 : 10 × 3 = 30. Réponse : règle sortie = 3 × entrée ; sortie 30.

**Exercice 4.** On demande la table. Règle : sortie = 3 × entrée. Calculs : 1 × 3 = 3 ; 2 × 3 = 6 ; 2,5 × 3 = 7,5 ; 4 × 3 = 12. Vérification : 2,5 + 2,5 + 2,5 = 7,5. Réponse : 3 €, 6 €, 7,5 €, 12 € ; règle sortie = 3 × entrée.

**Exercice 5.** On demande les sorties. Pour 10 € : 10 % valent 1 €, donc 11 €. Pour 20 € : 10 % valent 2 €, donc 22 €. Pour 50 € : 10 % valent 5 €, donc 55 €. Réponse : 11 €, 22 €, 55 € ; règle sortie = 1,1 × entrée.

**Exercice 6.** On demande la règle. On sait : 3 → 10 ; 8 → 15 ; 20 → 27. Chaque sortie dépasse son entrée de sept. Contrôle sur l'entrée neuve 100 : 100 + 7 = 107. Réponse : règle sortie = entrée + 7 ; sortie 107.

**Exercice 7.** On demande la table. Calculs : 90 × 1 = 90 ; 90 × 2 = 180 ; 90 × 3 = 270. Pour 2,5 h : 180 + 45 = 225, la moitié de 90 étant 45. Vérification : 225 ÷ 90 = 2,5. Réponse : 90 km, 180 km, 270 km, puis 225 km.

**Exercice 8.** On demande la table puis le graphique. Table : 1 → 2 ; 2 → 4 ; 3 → 6 ; 4 → 8. Les points — entrée en bas, sortie debout — montent ; reliés, ils s'alignent en ligne droite. Vérification : face à 3, la hauteur vaut 6. Réponse : une droite montante.

**Exercice 9.** On demande la règle, la facture pour 7 m³, puis la consommation. Règle : sortie = 3 × entrée + 20. Pour 7 m³ : 3 × 7 = 21, puis 21 + 20 = 41 ; facture de 41 €. Remontée : 62 − 20 = 42, puis 42 ÷ 3 = 14. Vérification : 3 × 14 = 42, puis 42 + 20 = 62 — la facture revient. Réponse : facture de 41 € ; consommation de 14 m³.

**Exercice 10.** On compare les machines. À 3 km : A, 2 × 3 = 6 € ; B : 1 × 3 = 3, puis 5 + 3 = 8 € ; comme 6 < 8, le taxi A coûte moins cher. À 8 km : A, 2 × 8 = 16 € ; B : 1 × 8 = 8, puis 5 + 8 = 13 € ; comme 13 < 16, le taxi B coûte moins cher. Vérification : à 5 km, les deux coûtent 10 €. Réponse : le taxi A pour le court trajet, le taxi B pour le long trajet.

**Exercice 11.** On demande la règle, puis une sortie. Les écarts ne sont pas constants : 5 − 3 = 2, mais 11 − 7 = 4 — essayons la multiplication puis l'addition. La sortie dépasse le double de l'entrée de trois : règle sortie = 2 × entrée + 3. Contrôles : 2 × 0 + 3 = 3 ; 2 × 1 + 3 = 5 ; 2 × 2 + 3 = 7 ; 2 × 4 + 3 = 11 — les quatre couples reviennent. Pour l'entrée 10 : 2 × 10 + 3 = 23. Réponse : sortie = 2 × entrée + 3 ; sortie 23.

**Exercice 12.** On demande la table de valeurs. Calculs : 50 ÷ 100 = 0,5 ; 120 ÷ 100 = 1,2 ; 250 ÷ 100 = 2,5 ; 1 000 ÷ 100 = 10. Sorties : 0,5 m, 1,2 m, 2,5 m et 10 m. Vérification : l'opération contraire multiplie par 100 — 1,2 × 100 = 120, la ligne revient. Réponse : 0,5 m ; 1,2 m ; 2,5 m ; 10 m.

**Exercice 13.** On demande la solution. Méthode de la balance : d'abord enlever le + 3 des deux côtés — 11 − 3 = 8, il reste 2 × x = 8 ; ensuite partager les deux côtés en deux — 8 ÷ 2 = 4, donc x = 4. Vérification : 2 × 4 + 3 = 11, l'égalité tombe juste. Réponse : x = 4.

**Exercice 14.** On demande deux calculs en étapes. La multiplication passe avant l'addition et la soustraction : 3 × 5 = 15, puis 4 + 15 = 19. Ensuite : 2 × 7 = 14, puis 20 − 14 = 6. Vérification : 19 − 4 = 15 et 20 − 6 = 14, les produits retrouvés. Réponse : 19 et 6.

## Résumé

1. Une fonction est une machine à nombres : une entrée, une règle, une sortie ; la même entrée donne toujours la même sortie.
2. La méthode : écrire la règle en une ligne, la contrôler sur une entrée neuve, remplir la table de valeurs, puis placer les points et les relier.
3. Garde-fou : appliquez la règle une seule fois, dans l'ordre de ses étages — multiplication d'abord, addition ensuite — et comptez toujours la partie fixe.

**Pont vers le chapitre suivant** : Une machine peut-elle hésiter ? Elle n'a jamais le choix : sa règle commande chaque geste. Et vous, comment jugez-vous une règle ? Au chapitre suivant, la logique vous apprend à juger une affirmation — vraie ou fausse — et à manier « et », « ou », « si... alors ».
