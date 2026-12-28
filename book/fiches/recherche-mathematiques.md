# La Bible du Savoir — Fiches mathématiques de référence

**Document interne de l'Équipe Recherche (agent T1-a), destiné aux agents rédacteurs — ne pas publier tel quel.** Une section par partie du livre : définitions de référence, notations imposées, erreurs classiques corrigées, exemples résolus, principes pédagogiques. Les conventions en section 0 sont non négociables ; aucune notion avancée sans définition préalable ; les incertitudes sont en section 8 (les rédacteurs ne devinent jamais).

## 0. Conventions transverses imposées (chef d'orchestre — à reprendre telles quelles)

| Convention | Règle stricte |
|---|---|
| Multiplication | signe × (jamais *) ; en algèbre (chap. 17+), multiplication implicite (3a) possible après introduction |
| Division | signe ÷ au début du livre ; plus tard, fraction a/b |
| Décimaux | virgule française (3,5) |
| Milliers | espace entre groupes (12 500 ; 3 000 000) |
| Pourcentages | espace avant le symbole (25 %) |
| Unités | espace entre nombre et unité (12 cm, 3 kg, 45 min) |
| Fractions dans le texte | barre oblique (3/4) avec lecture en toutes lettres (« trois quarts ») |
| Petits nombres | en toutes lettres dans le texte courant quand cela aide la lecture ; chiffres dans les calculs |
| Opérations posées | rendues par des blocs de code ``` en markdown |
| Ton | vouvoiement systématique ; jamais « facile », « évident », « il suffit de » (ni « tout simplement », « bien sûr », « comme chacun sait ») |

Règles dérivées proposées (sauf avis contraire de la Validation) : toujours un zéro avant la virgule (0,5) ; le signe − sert pour la soustraction et pour les négatifs (double lecture assumée au chapitre 15) ; espaces simples pour l'alignement dans les blocs de code.

## 1. Partie I — Les nombres et les premières opérations (chapitres 1 à 5)

### 1.1 Définitions exactes et simplifiées

- **Nombre** : un nombre exprime une quantité ; il répond à « combien ? ».
- **Chiffre** : un chiffre est un symbole qui sert à écrire les nombres ; il en existe dix : 0, 1, 2, 3, 4, 5, 6, 7, 8, 9.
- **Compter** : compter, c'est réciter les nombres dans l'ordre en désignant un objet différent à chaque mot.
- **Comparer** : comparer deux nombres, c'est décider lequel est plus grand ; celui qui vient plus loin dans la suite des nombres est le plus grand.
- **Ranger** : ranger, c'est placer des nombres du plus petit au plus grand (ordre croissant) ou l'inverse (ordre décroissant).
- **Addition** : l'addition réunit deux quantités en une seule ; son résultat s'appelle la somme, et les nombres réunis les termes.
- **Soustraction** : la soustraction enlève une quantité à une autre, ou mesure ce qui reste, ou l'écart entre deux quantités ; son résultat s'appelle la différence.
- **Zéro** : zéro est le nombre qui dit « il n'y en a pas ».
- **Égalité** : le signe = indique que les deux côtés ont exactement la même valeur.

### 1.2 Notations et conventions

- Symboles → +, −, = ; lectures imposées : « plus », « moins », « égale » ou « font ».
- Calcul → de gauche à droite, un seul signe = par ligne (jamais 3 + 2 = 5 + 1).
- Chiffre/nombre → « chiffre » réservé aux dix symboles ; jamais « le chiffre douze ».
- Texte courant → petits nombres en toutes lettres ; chiffres dès qu'un calcul apparaît.
- Vocabulaire → « en tout » (addition), « il reste » et « écart » (soustraction), « plus grand que » / « plus petit que ».
- Signes < et > → introduits après la comparaison verbale, avec définition : le côté ouvert du signe regarde le plus grand nombre.

### 1.3 Erreurs et idées fausses, avec correction pédagogique

1. **Confondre chiffre et nombre** (« le chiffre douze ») → les chiffres sont les lettres de l'écriture des nombres ; faire écrire douze avec 1 et 2.
2. **Sauter un objet ou le compter deux fois** → déplacer chaque objet en le comptant, puis vérifier ; le résultat ne dépend pas de l'ordre.
3. **Lire = comme « donne le résultat »** (écrire 3 + 2 = 5 + 1) → l'égalité est une balance : les deux plateaux portent la même valeur.
4. **Inverser l'ordre d'une soustraction** (5 − 3 = 3 − 5) → agir avec des jetons : le premier ordre fonctionne, l'inverse manque de jetons.
5. **Zéro « n'est pas un nombre »** → boîte vide : « combien de pommes ? » ; zéro répond « aucune » ; il compte comme les autres nombres.

### 1.4 Exemples de référence résolus pas à pas

**Exemple 1 — Addition au marché (chap. 4).** Vous prenez 3 pommes puis 2 poires. Combien de fruits en tout ?

1. Concret : 3 jetons et 2 jetons réunis dans une même boîte ; compter : 5.
2. Imagé : dessiner 3 ronds et 2 croix, entourer l'ensemble.
3. Abstrait : 3 + 2 = 5, lu « trois plus deux égale cinq ».
4. Vérification : recommencer dans l'ordre inverse (2 + 3) ; la somme ne change pas.

**Exemple 2 — Soustraction avec l'argent (chap. 5).** Vous avez 10 € et payez 4 € un bouquet. Combien reste-t-il ?

1. Concret : 10 pièces de 1 € ; écarter 4 pièces ; compter le reste.
2. Imagé : barrer 4 pièces sur un dessin de 10 pièces.
3. Abstrait : 10 − 4 = 6 ; phrase-réponse : « Il vous reste 6 €. »
4. Vérification par l'opération inverse : 6 + 4 = 10.

**Exemple 3 — Comparer et ranger une récolte (chap. 3).** Trois paniers contiennent 9, 3 et 6 tomates. Ranger du plus petit au plus grand.

1. Compter chaque panier : 9, 3, 6.
2. Comparer : dans la suite des nombres, 3 vient avant 6, qui vient avant 9.
3. Ranger : 3, puis 6, puis 9 ; écrire 3 < 6 < 9 après avoir défini et fait lire les signes.

### 1.5 Principes pédagogiques

- **Approche CPA** (concret – imagé – abstrait) : objets réels, puis image ou schéma, puis symboles ; jamais l'inverse.
- **Un petit pas par page** ; chaque nouveau symbole introduit par une situation vécue.
- **Geste + parole** (compter en pointant, ranger en déplaçant) et **récupération en mémoire** : courts rappels en début de section, revus les jours suivants (répétition espacée).
- **Exemple travaillé complet avant les exercices** ; jamais « facile » : valoriser méthode et vérification.

## 2. Partie II — Paquets de dix, opérations posées, multiplication et division (chapitres 6 à 10)

### 2.1 Définitions

- **Dizaine** : une dizaine est un paquet de dix objets.
- **Centaine** : une centaine est un paquet de dix dizaines, soit cent objets.
- **Valeur positionnelle** : la valeur d'un chiffre dépend de sa place ; dans 24, le 2 vaut 2 dizaines et le 4 vaut 4 unités.
- **Opération posée** : calcul écrit en colonnes, unités sous unités, dizaines sous dizaines.
- **Retenue** : paquet de dix transféré vers la colonne suivante quand une colonne dépasse 9 ; en soustraction, on parle d'emprunt quand on prend une dizaine pour pouvoir enlever les unités.
- **Multiplication** : la multiplication additionne le même nombre plusieurs fois ; 3 × 4, c'est 4 + 4 + 4 (trois paquets de quatre) ; le résultat s'appelle le produit, et les nombres multipliés les facteurs.
- **Table de multiplication** : tableau des produits des nombres de 1 à 10 pris deux à deux.
- **Division** : la division partage une quantité en parts égales, ou cherche combien de fois un nombre tient dans un autre.
- **Dividende, diviseur, quotient, reste** : dans 23 ÷ 4, le dividende est 23, le diviseur est 4, le quotient est 5, le reste est 3 (ce qui ne peut pas être partagé).
- **Multiple** : un multiple d'un nombre est le résultat de sa multiplication par un nombre entier (6 est un multiple de 3, car 3 × 2 = 6).

### 2.2 Notations et conventions

- Multiplication → signe × exclusivement ; lecture « fois » ou « paquets de » ; jamais *.
- Multiplication par 1 → montrer que 5 × 1 = 5 ; même prudence pour × 0.
- Division → signe ÷ dans toute cette partie ; la notation a/b n'arrive qu'avec les fractions (Partie III).
- Opérations posées → blocs de code ``` ; alignement strict ; écriture des retenues et disposition de la division posée à fixer (section 8).
- Ordre des opérations → dès que des calculs mixtes apparaissent : parenthèses, puis × et ÷, puis + et − ; à rang égal, de gauche à droite ; convention montrée sur un exemple où elle change le résultat (2 + 3 × 4 = 14, et non 20).

### 2.3 Erreurs et idées fausses

1. **Écrire sans aligner les colonnes** → cadrer sur papier à carreaux ; l'unité est toujours la colonne la plus à droite.
2. **Oublier la retenue ou l'ajouter deux fois** → une colonne à la fois, en disant la règle à voix haute (« j'écris 5, je retiens 1 ») ; puis vérifier autrement.
3. **Confondre multiplication et addition** (3 × 4 = 7) → dessiner trois paquets de quatre, compter, puis relier 3 × 4 = 12 à 4 + 4 + 4.
4. **Réciter les tables sans les comprendre** → construire chaque ligne par sauts sur une droite numérique, puis automatiser ; ordre conseillé : ×2, ×5, ×10, puis ×3, ×4 ; exploiter 3 × 4 = 4 × 3.
5. **Croire que multiplier rend toujours plus grand** → montrer 5 × 1 = 5 et 5 × 0 = 0 avec des paquets réels.
6. **Laisser un reste plus grand que le diviseur** (23 ÷ 4 = 4 reste 7) → contrôle : le reste doit être plus petit que le diviseur ; vérification : 4 × 5 + 3 = 23.
7. **Prendre l'interdiction de diviser par zéro pour une règle arbitraire** → partager 3 pommes entre 0 personnes n'est pas une question qui a un sens.
8. **Confondre les deux sens de la division** → « partager 20 entre 4 » et « combien de fois 4 tient dans 20 » donnent le même calcul (20 ÷ 4 = 5) ; une seule écriture suffit.

### 2.4 Exemples de référence résolus pas à pas

**Exemple 1 — Addition posée avec retenue (chap. 7).** Deux caisses pèsent 27 kg et 48 kg. Poids total ?

```
  ¹
  2 7
+ 4 8
-----
  7 5
```

1. Aligner : unités sous unités.
2. Unités : 7 + 8 = 15 ; j'écris 5, je retiens 1 dizaine ; dizaines : 2 + 4 + 1 = 7.
3. Réponse : 75 kg ; vérification dans l'ordre inverse (48 + 27) ; estimation : proche de 30 + 50 = 80.

**Exemple 2 — Soustraction posée avec emprunt (chap. 7).** Vous avez 52 € et dépensez 27 €. Reste ?

```
   4 12      ← 5 dizaines deviennent 4 ; les 2 unités deviennent 12
   5  2
−  2  7
-------
   2  5
```

1. Unités : 2 − 7 impossible ; on emprunte une dizaine : 12 − 7 = 5.
2. Dizaines : 4 − 2 = 2 ; réponse : 25 € ; vérification par addition : 25 + 27 = 52.
3. Remarque : la méthode par compensation existe aussi ; le livre en choisit une seule (section 8).

**Exemple 3 — Division avec reste (chap. 10).** 23 cookies partagés également entre 4 enfants.

1. Sens : combien de paquets de 4 tiennent dans 23 ; table de 4 : 4 × 5 = 20 ; 4 × 6 = 24, trop grand ; donc 5 chacun.
2. Reste : 23 − 20 = 3 ; écriture : 23 ÷ 4 = 5 et il reste 3.
3. Vérification : 4 × 5 + 3 = 23 ; le reste (3) est plus petit que le diviseur (4) ; phrase-réponse : « Chaque enfant reçoit 5 cookies, et il reste 3 cookies. »

### 2.5 Principes pédagogiques

- **Matériel de numération avant le tableau de nombres** : faire réellement des paquets de dix ; l'écriture positionnelle décrit ce geste.
- **Droite numérique** comme fil rouge des tables (sauts réguliers).
- **Tables automatisées avec répétition espacée** : courtes sessions quotidiennes, révisions à J+2, J+7, J+30 ; viser la fluidité avec du sens.
- **Vérification par l'opération inverse** systématique ; **estimation d'ordre de grandeur** avant chaque calcul posé ; **un seul algorithme par opération**, fixé une fois pour toutes.

## 3. Partie III — Très grands nombres, fractions, décimaux, pourcentages, négatifs (chapitres 11 à 15)

### 3.1 Définitions

- **Mille** : mille, c'est dix centaines ; on l'écrit 1 000.
- **Million** : un million, c'est mille milliers ; on l'écrit 1 000 000.
- **Milliard** : un milliard, c'est mille millions ; on l'écrit 1 000 000 000 (le mot « billion », au sens variable, n'est jamais employé — section 8).
- **Fraction** : une fraction partage une unité en parts égales et en prend un certain nombre ; 3/4 se lit « trois quarts ».
- **Numérateur, dénominateur** : dans 3/4, le nombre du haut dit combien de parts on prend ; le nombre du bas dit en combien de parts égales on a partagé.
- **Fraction et division** : la fraction a/b exprime aussi le partage de a objets entre b personnes.
- **Nombre décimal** : un nombre décimal s'écrit avec une virgule ; à gauche les unités entières, à droite des parts plus petites que l'unité.
- **Dixième, centième** : un dixième est une unité partagée en dix parts égales (0,1) ; un centième, en cent parts (0,01).
- **Pourcentage** : un pourcentage est une fraction dont le dénominateur est toujours 100 ; 25 % veut dire « 25 sur 100 » ; 100 % veut dire « la totalité ».
- **Nombre négatif** : un nombre négatif représente ce qui manque, une dette, ou une valeur sous un repère (température sous zéro) ; il s'écrit avec un signe − devant lui.
- **Droite numérique** : ligne graduée où chaque nombre a une place, les nombres augmentant de gauche à droite ; les négatifs sont à gauche de zéro.

### 3.2 Notations et conventions

- Décimaux → virgule française ; toujours un chiffre avant la virgule (0,5) ; espaces de milliers (12 500).
- Pourcentages → espace avant % (25 %) ; sens toujours ramené à « sur 100 ».
- Fractions → barre oblique dans le texte avec lecture en toutes lettres ; la conserver dans les calculs posés de cette partie ; rendu « fraction empilée » à arbitrer (section 8).
- Négatifs → signe − collé au nombre (−3) ; « moins trois » pour le nombre, « moins » pour l'opération.
- Températures → degré Celsius, écriture −3 °C ; la position du ° pour les angles est traitée séparément (section 8).

### 3.3 Erreurs et idées fausses

1. **Croire que 0,25 est plus grand que 0,5 car il a plus de chiffres** → revenir aux dixièmes (0,5 = 0,50) ; comparer entiers, puis dixièmes, puis centièmes ; rectangles partagés (moitié contre quart).
2. **Additionner « en haut et en bas »** (1/2 + 1/3 = 2/5) → « on ne peut réunir des parts que si elles ont la même taille » ; montrer avec des bandes de papier ; jusqu'où aller est à arbitrer (section 8).
3. **Confondre moitié, tiers et quart** → associer mot-fraction et geste de partage (plier, couper, dessiner).
4. **Croire qu'une hausse de 20 % puis une baisse de 20 % redonne le prix initial** → calculer : 100 devient 120 puis 96 ; un pourcentage s'applique toujours au prix du moment.
5. **Mal interpréter les pourcentages supérieurs à 100** → 100 % est la totalité, 200 % est le double ; demander « 100 % de quoi ? ».
6. **Croire que −3 est plus grand que −1** (« il y a un 3 ») → droite numérique : plus on va à gauche, plus le nombre est petit ; ancrage thermomètre : −3 °C est plus froid que −1 °C.
7. **Calculer −5 − 3 comme −2** (« on remonte ») → on continue de descendre : −5 − 3 = −8 ; « la dette s'aggrave ».

### 3.4 Exemples de référence résolus pas à pas

**Exemple 1 — Fraction à la cuisine (chap. 12).** Une tarte est coupée en 8 parts égales ; vous en mangez 3. Quelle fraction ?

1. Le nombre du bas dit le partage : 8 parts égales.
2. Le nombre du haut dit ce qu'on prend : 3 parts.
3. Écriture et lecture : 3/8, « trois huitièmes ».
4. Contrôle : les parts restantes font 5/8, et 3/8 + 5/8 = 8/8, la tarte entière.

**Exemple 2 — Pourcentage au marché (chap. 14).** Un panier à 40 € a une remise de 25 %. Prix payé ?

1. Sens : 25 % = 25 sur 100 = un quart du prix.
2. Remise : 40 × 25 ÷ 100 = 1 000 ÷ 100 = 10 € (ou un quart de 40 = 10).
3. Prix payé : 40 − 10 = 30 €.
4. Variante ensuite : 25 % = 0,25 et 40 × 0,25 = 10 ; même résultat par deux routes.

**Exemple 3 — Négatifs : thermomètre et argent (chap. 15).** (a) La température passe de 2 °C à −3 °C : baisse de combien ? (b) Votre compte affiche −20 € ; vous déposez 50 € : nouveau solde ?

1. (a) De 2 à 0 : 2 degrés ; de 0 à −3 : encore 3 ; baisse totale 2 + 3 = 5 degrés.
2. (b) Déposer 50 fait remonter de 50 crans sur la droite numérique : −20 + 50 = +30 ; solde : 30 €.
3. Phrase-clé : ajouter un nombre positif fait avancer vers la droite ; ajouter un négatif fait reculer vers la gauche.

### 3.5 Principes pédagogiques

- **Matériel de fractions** (bandes de papier, disques) avant toute règle écrite.
- **Ancres à 100 %** : 50 % = moitié, 25 % = quart, 10 % = dixième, 100 % = tout ; tout autre pourcentage s'y ramène d'abord.
- **Droite numérique universelle** pour les négatifs ; thermomètre et ascenseur comme images mentales.
- **Grandes quantités comparées à du connu** (population d'une ville, prix d'un logement) pour installer les ordres de grandeur.
- **Règles jamais avant le sens** : « déplacer la virgule » arrive après avoir vu qu'un décimal prolonge la numération positionnelle vers la droite.

## 4. Partie IV — Puissances, algèbre, équations, formules du quotidien, géométrie de base (chapitres 16 à 20)

### 4.1 Définitions

- **Puissance** : une puissance répète une multiplication du même nombre ; 2³ (lire « deux puissance trois ») veut dire 2 × 2 × 2 = 8 ; le 2 est la base (le nombre multiplié), le petit 3 en haut est l'exposant (combien de fois).
- **Carré, cube** : le carré d'un nombre est sa puissance 2 (5² = 5 × 5 = 25) ; le cube est sa puissance 3 (2³ = 8).
- **Racine carrée** : la racine carrée d'un nombre positif est le nombre qui, multiplié par lui-même, redonne ce nombre ; √9 = 3 car 3 × 3 = 9.
- **Inconnue (variable)** : une lettre (x ou n) remplace un nombre pas encore connu, ou un nombre quelconque qui peut varier.
- **Expression algébrique** : écriture combinant nombres, lettres et opérations, comme x + 3 ou 2 × x (qui s'écrit aussi 2x).
- **Équation** : une équation est une égalité contenant une inconnue ; la résoudre, c'est trouver la valeur qui rend l'égalité vraie.
- **Formule** : une formule est une règle générale écrite avec des lettres, qui relie des grandeurs du quotidien.
- **Vitesse** : la vitesse est la distance parcourue pendant un temps donné ; v = d ÷ t ; en km/h, elle donne les kilomètres parcourus en une heure.
- **Intérêt simple** : l'intérêt est l'argent gagné (ou payé) en plus ; I = C × t × n, où C est le capital, t le taux annuel en décimal (5 % devient 0,05) et n le nombre d'années.
- **Échelle** : une échelle dit combien de longueur sur un dessin représente une longueur réelle ; à l'échelle 1/100, 1 cm sur le dessin représente 100 cm réels.
- **Point, droite, segment** : un point est une position ; une droite continue sans fin des deux côtés ; un segment est un morceau de droite entre deux points.
- **Angle** : un angle mesure l'ouverture entre deux lignes partant d'un même point ; il se mesure en degrés ; un tour complet vaut 360° ; l'angle droit vaut 90°.

### 4.2 Notations et conventions

- Puissances → exposant typographique (2³, 5²) ; le caret 2^3 est exclu du livre (section 8).
- Racine carrée → signe √, lecture « racine de » ; introduite avec les carrés parfaits (1, 4, 9, 16, 25, 36, 49, 64, 81, 100) comme outil de contrôle.
- Multiplication implicite → autorisée à partir du chapitre 17, après une section qui introduit explicitement « 2 × x s'écrit aussi 2x » ; nombre avant lettre (2x, jamais x2) ; interdite avant.
- Équations → même opération des deux côtés du signe = à chaque étape ; vérification finale obligatoire dans les exemples travaillés.
- Formules → unités écrites à côté des valeurs (60 km, 2 h, 30 km/h) ; taux présentés en pourcentage puis convertis en décimal avant calcul (5 % = 0,05).
- Géométrie → vocabulaire verbal d'abord (« le segment qui va du point A au point B ») ; notation [AB] optionnelle (section 8).

### 4.3 Erreurs et idées fausses

1. **Calculer 2³ comme 2 × 3 = 6** → l'exposant compte les facteurs ; écrire la chaîne complète 2 × 2 × 2 = 8 jusqu'à l'automatisme.
2. **Croire que √9 + √16 = √25 = 5** → calculer séparément : 3 + 4 = 7 ; les racines ne « fusionnent » pas dans une addition.
3. **Penser que la lettre change de valeur dans un même problème** → dans une même équation, la même lettre désigne le même nombre ; « variable » veut dire qu'elle varie d'un problème à l'autre.
4. **Réduire 2x + 3x en 5x², ou 2a + 3b en 5ab** → image des paniers : 2 paniers de x et 3 paniers de x font 5 paniers de x ; on ne mélange pas pommes (a) et poires (b).
5. **« Déplacer » un terme d'un côté du signe = sans opérer des deux côtés** → imposer la balance : toute opération se fait des deux côtés en même temps.
6. **Calculer 2 + 3 × 4 de gauche à droite (20)** → priorité à la multiplication : 2 + 12 = 14 ; avec parenthèses : (2 + 3) × 4 = 20 ; les deux résultats justifient la convention.
7. **Confondre km et km/h** (« j'ai parcouru 60 km/h ») → la vitesse répond à « combien de kilomètres en une heure ? ».
8. **Croire qu'un angle dépend de la longueur des côtés dessinés** → dessiner le même angle avec des « bras » longs et courts ; un angle mesure une ouverture.

### 4.4 Exemples de référence résolus pas à pas

**Exemple 1 — Équation au marché (chap. 18).** Vous payez 8 € pour 3 € de baguette et des pommes. Prix des pommes ?

1. Mise en équation : si x est le prix des pommes, x + 3 = 8.
2. Balance : enlever 3 des deux côtés : x + 3 − 3 = 8 − 3, donc x = 5.
3. Vérification : 5 + 3 = 8 ; phrase-réponse : « Les pommes coûtent 5 €. »
4. Remarque : elle se résout aussi par 8 − 3 ; l'apport du chapitre est la méthode générale.

**Exemple 2 — Vitesse et trajet (chap. 19).** Un car parcourt 90 km à la vitesse constante de 45 km/h. Durée du trajet ?

1. Formule : v = d ÷ t ; autrement dit t = d ÷ v.
2. Calcul : 90 ÷ 45 = 2 heures.
3. Contrôle par le sens : 45 × 2 = 90 km ; c'est bien la distance annoncée.
4. Phrase-réponse : « Le trajet dure 2 h. »

**Exemple 3 — Échelle d'un plan (chap. 19).** Sur un plan à l'échelle 1/50, un mur réel mesure 3 m. Longueur sur le plan ?

1. Mêmes unités des deux côtés : 3 m = 300 cm.
2. Échelle : 1 cm sur le plan pour 50 cm réels ; 300 ÷ 50 = 6 cm.
3. Vérification : 6 × 50 = 300 cm = 3 m ; phrase-réponse : « Le mur mesure 6 cm sur le plan. »

### 4.5 Principes pédagogiques

- **Balance et machine** : l'équation comme balance à deux plateaux (tout geste est répété des deux côtés) ; la fonction comme machine à entrée-sortie ; images avant symboles.
- **Substitution avant résolution** : remplacer la lettre par une valeur dans des formules connues avant d'apprendre à résoudre.
- **Exemples travaillés avec dialogue** (question, méthode, calcul, vérification, réponse en phrase) ; **vérification obligatoire** : replacer la solution dans l'équation initiale — réflexe d'honnêteté mathématique à installer pour la vie.
- **Ordre des opérations présenté comme une convention de la communauté mathématique**, motivée par des exemples d'ambiguïté ; **petits pas** : une seule manipulation par exemple.

## 5. Partie V — Mesures et conversions, périmètres et aires, cercle et π, Pythagore, solides et volumes (chapitres 21 à 25)

### 5.1 Définitions

- **Mesurer** : mesurer, c'est comparer une grandeur à une unité choisie et compter combien de fois cette unité y rentre.
- **Grandeur** : ce qu'on peut mesurer : longueur, masse, capacité, durée, prix, température.
- **Unités de base** : le mètre (m), le gramme (g) et le kilogramme (kg), le litre (L), la seconde (s), la minute (min), l'heure (h).
- **Préfixes** : kilo- = mille fois plus grand (1 km = 1 000 m) ; centi- = cent fois plus petit (1 m = 100 cm) ; milli- = mille fois plus petit (1 g = 1 000 mg ; 1 L = 1 000 mL).
- **Conversion** : changer d'unité sans changer la quantité mesurée.
- **Périmètre** : le périmètre d'une figure est la longueur de son tour.
- **Aire** : l'aire d'une figure est sa surface, en nombre de carrés d'unité nécessaires pour la couvrir ; l'aire d'un rectangle vaut longueur × largeur.
- **Cercle et disque** : le cercle est la ligne formée par tous les points à la même distance d'un point central ; le disque est la surface intérieure.
- **Rayon, diamètre** : le rayon va du centre au cercle ; le diamètre traverse de part en part en passant par le centre et vaut 2 × le rayon.
- **π (pi)** : π est le nombre qui compare le tour d'un cercle à son diamètre ; pour tout cercle, tour ÷ diamètre donne environ 3,14.
- **Circonférence, aire du disque** : la circonférence (longueur du tour) vaut π × diamètre ; l'aire du disque vaut π × rayon × rayon.
- **Triangle rectangle, hypoténuse** : un triangle rectangle a un angle droit ; l'hypoténuse est son côté le plus long, en face de l'angle droit.
- **Pythagore** : dans un triangle rectangle, le carré de la longueur de l'hypoténuse est égal à la somme des carrés des longueurs des deux autres côtés (a² + b² = c²).
- **Solides usuels** : le cube a 6 faces carrées identiques ; le pavé droit (boîte à chaussures) a des faces rectangulaires ; le cylindre a deux disques pour bases.
- **Volume** : le volume d'un solide est la place qu'il occupe dans l'espace, mesurée en cubes d'unité ; volume du pavé = longueur × largeur × hauteur ; volume du cube = côté × côté × côté.
- **Lien litres–cubes** : 1 L = 1 dm³ (cube de 10 cm de côté) ; 1 m³ = 1 000 L.

### 5.2 Notations et conventions

- Unités → espace entre nombre et unité (12 cm, 3 kg, −3 °C) ; symboles officiels : km, m, cm, mm ; kg, g ; L, mL ; min, h, s.
- Aires et volumes → cm², m², cm³, m³ ; à chaque première rencontre : le petit 2 signifie « des carrés de cette unité », le petit 3 « des cubes ».
- Conversions → toujours passer par le tableau des unités (km, hm, dam, m, dm, cm, mm), jamais par une règle mémorisée à l'aveugle.
- π → toujours « environ » ; valeur par défaut : 3,14 ; signe ≈ (lire « environ égal à ») introduit à cette occasion avec sa définition.
- Pythagore → a² + b² = c² avec c l'hypoténuse ; nommer l'angle droit et l'hypoténuse avant d'appliquer la formule.
- Durées → l'heure vaut 60 minutes, et non 100 ; contre-exemple à signaler au lecteur.

### 5.3 Erreurs et idées fausses

1. **Confondre périmètre et aire** → images fixes : le périmètre est la clôture du champ, l'aire le gazon intérieur ; parcourir le tour du doigt, puis remplir de carreaux.
2. **Croire que 1 m² = 100 cm²** → dessiner un carré de 1 m de côté en carreaux de 10 cm : 10 × 10 = 100 carreaux, donc 1 m² = 100 dm² = 10 000 cm².
3. **Déplacer la virgule dans le mauvais sens** → une unité plus petite donne un nombre plus grand (1,5 L = 1 500 mL) ; contrôle par le bon sens.
4. **Prendre π = 3 « pile », ou confondre tour et diamètre** → mesurer tour et diamètre de plusieurs objets ronds : le rapport reste proche de 3,1 ; ≈ signale un choix d'approximation.
5. **Appliquer Pythagore sans angle droit** → vérifier l'angle droit d'abord ; repérer l'hypoténuse comme le plus grand côté ; le triple 3-4-5 sert de contrôle mental rapide.
6. **Confondre aire et volume** (m² et m³) → aire : une surface ; volume : un espace rempli ; jamais de mélange d'unités.
7. **Convertir les capacités comme les longueurs (×10)** → 1 L = 1 000 mL ; le facteur est mille ; ancrage : une bouteille de 1,5 L contient 1 500 mL.
8. **Lire 1 h 30 comme « 1,30 heure »** → les durées ne se comptent pas en base cent ; 1 h 30 = 1,5 h ; piège à signaler explicitement.

### 5.4 Exemples de référence résolus pas à pas

**Exemple 1 — Périmètre et aire d'un potager (chap. 22).** Un potager rectangulaire mesure 8 m sur 5 m. Longueur de clôture ? Surface à semer ?

1. Clôture = périmètre : 8 + 5 + 8 + 5 = 26 m (ou 2 × (8 + 5) = 26 m).
2. Surface = aire : 8 × 5 = 40 m².
3. Contrôle du sens : la clôture est une longueur (m), la surface une aire (m²) ; phrase-réponse : « Il faut 26 m de clôture ; le potager couvre 40 m². »

**Exemple 2 — Le tour d'un bassin rond (chap. 23).** Un bassin circulaire a un diamètre de 4 m. Longueur du tour ?

1. Formule : circonférence = π × diamètre ; calcul : 3,14 × 4 = 12,56 m.
2. Arrondi honnête : « Le tour du bassin mesure environ 12,6 m » ; « environ » accompagne toujours un résultat avec π.

**Exemple 3 — Volume et capacité d'un aquarium (chap. 25).** 50 cm de long, 30 cm de large, 40 cm de haut. Volume en litres ?

1. Volume = 50 × 30 × 40 cm³ ; calcul en deux temps : 50 × 30 = 1 500 ; puis 1 500 × 40 = 60 000 cm³.
2. Conversion : 1 000 cm³ = 1 L, donc 60 000 cm³ = 60 L.
3. Contrôle de vraisemblance : un aquarium d'un mètre de long contiendrait environ 1 000 L ; 60 L est plausible ; phrase-réponse : « L'aquarium peut contenir 60 L d'eau. »

### 5.5 Principes pédagogiques

- **Mesurer avant de calculer** : pas, coudes, envergures avant le mètre ; les unités officielles sont des standards partagés, pas des décrets.
- **Tableau de conversion unique** (longueurs, masses, capacités) réutilisé dans tout le livre.
- **Compter avant les formules** : tour parcouru, carreaux comptés, cubes empilés ; les formules sont des raccourcis de ces comptages.
- **Découverte de π par la mesure** de plusieurs objets ronds : la constance du rapport est une expérience, pas un dogme ; **contrôle de vraisemblance** à chaque résultat ; une grandeur à la fois au début.

## 6. Partie VI — Statistiques, probabilités, fonctions, logique (chapitres 26 à 29)

### 6.1 Définitions

- **Statistique** : les statistiques résument une liste de nombres par quelques valeurs qui parlent.
- **Moyenne** : la moyenne est la valeur que chacun aurait si on partageait également le total entre tous ; moyenne = total ÷ nombre de valeurs.
- **Médiane** : la médiane est la valeur du milieu quand on a rangé tous les nombres du plus petit au plus grand.
- **Graphique en barres, courbe** : les barres comparent des quantités par leur hauteur ; une courbe montre l'évolution d'une valeur au fil du temps.
- **Probabilité** : la probabilité d'un événement est un nombre entre 0 et 1 qui dit à quel point il est susceptible d'arriver ; 0 = impossible, 1 = certain ; 1/2 = autant de chances d'arriver que de ne pas arriver.
- **Événement, hasard** : un événement est un résultat qu'on observe (tirer une bille rouge) ; le hasard échappe à la prévision exacte.
- **Fonction** : une fonction est une machine à nombres : chaque nombre d'entrée produit un seul nombre de sortie, et une même entrée donne toujours la même sortie.
- **Proposition** : une proposition est une phrase qui est soit vraie, soit fausse (jamais les deux à la fois).
- **Et, ou, non** : « A et B » est vrai seulement si les deux sont vraies ; « A ou B » est vrai si au moins l'une est vraie (les deux peuvent l'être) ; « non A » est vrai quand A est fausse.
- **Si–alors** : « si A alors B » est une promesse ; elle n'est trompée que dans un seul cas : A est vraie alors que B est fausse.

### 6.2 Notations et conventions

- Moyenne → résultat toujours accompagné de son unité (« moyenne de 120 € ») ; la division par le nombre de valeurs est écrite explicitement.
- Probabilités → fractions en priorité (3/5), pourcentage possible ensuite (60 %) ; toujours entre 0 et 1 ; lecture en toutes lettres (« trois chances sur cinq »).
- Fonctions → d'abord table entrée-sortie et image de la machine ; la notation f(x) n'apparaît qu'après cette familiarisation (niveau d'exigence à arbitrer).
- Logique → les mots *et*, *ou*, *non*, *si... alors* en italique au sens logique strict ; aucun symbole spécial (∧, ∨, ¬, →) dans ce livre.
- Graphiques → axes toujours légendés, échelles toujours annoncées ; si un axe ne commence pas à 0, le livre le dit en toutes lettres ; réflexe du lecteur : lire les échelles avant les courbes.
- Si–alors → chaque « si–alors » du livre passe en revue les quatre cas possibles.

### 6.3 Erreurs et idées fausses

1. **Croire que la moyenne décrit toujours bien la liste** → avec des gains de 40, 50, 50, 60 et 400 €, la moyenne (120 €) ne correspond à personne ; les valeurs extrêmes la tirent vers le haut ; la médiane (50 €) décrit mieux le milieu.
2. **Comprendre « ou » comme exclusif** (« café ou thé ») → en mathématiques, *ou* accepte les deux ; le dire explicitement avec un exemple de menu.
3. **Renverser une promesse** (« il a pris son parapluie, donc il a plu ») → passer les quatre cas en revue ; seul « il pleut et pas de parapluie » casse la promesse ; prendre le parapluie ne prouve pas la pluie.
4. **Sophisme du joueur** (« 5 fois face, donc pile va sortir ») → une pièce équilibrée n'a pas de mémoire ; à chaque lancer, la probabilité de face reste 1/2 ; la compensation se voit sur de longues séries.
5. **Croire que 1/2 signifie « une fois sur deux exactement »** → sur peu d'essais, tout arrive ; sur beaucoup d'essais, la part de faces s'approche de la moitié ; expérimenter avec 100 lancers.

### 6.4 Exemples de référence résolus pas à pas

**Exemple 1 — Moyenne et médiane des gains du marché (chap. 26).** Cinq vendeurs gagnent 40 €, 50 €, 50 €, 60 € et 400 €. Moyenne ? Médiane ? Laquelle décrit le mieux « le vendeur du milieu » ?

1. Moyenne : 40 + 50 + 50 + 60 + 400 = 600 ; 600 ÷ 5 = 120 €.
2. Médiane : ranger : 40, 50, 50, 60, 400 ; la troisième valeur sur cinq est 50 €.
3. Comparaison : personne ne gagne 120 € ; le gain de 400 € tire la moyenne vers le haut ; la médiane (50 €) décrit mieux la situation habituelle.
4. Moralité : moyenne et médiane sont deux résumés ; le choix dépend de la question posée.

**Exemple 2 — Probabilité dans un sac (chap. 27).** Un sac contient 3 billes rouges et 2 billes vertes, identiques au toucher. On tire une bille au hasard. Probabilité qu'elle soit rouge ?

1. Cas possibles : 3 + 2 = 5 billes, toutes aussi faciles à tirer.
2. Cas favorables : 3 billes rouges.
3. Probabilité : 3/5 ; lecture « trois chances sur cinq » ; en pourcentage : 60 %.
4. Contrôle : la verte vaut 2/5, et 3/5 + 2/5 = 1 (l'une des deux sort forcément).

**Exemple 3 — Fonction prix (chap. 28).** Les pommes coûtent 2 € le kilogramme. Le prix à payer est une fonction du poids acheté.

1. Machine : entrée = poids en kg ; sortie = prix en euros ; sortie = 2 × entrée.
2. Table de valeurs : 1 kg → 2 € ; 2 kg → 4 € ; 3 kg → 6 € ; 2,5 kg → 5 €.
3. Graphique : chaque couple (poids, prix) devient un point ; tous les points s'alignent en ligne droite.
4. Lien avec la définition : une même entrée donne toujours la même sortie.

### 6.5 Principes pédagogiques

- **Données réelles d'abord** : récoltes, températures, prix du marché ; les statistiques ont du sens sur des données vécues ou imaginées concrètement.
- **Barres avant courbes** ; graphiques circulaires seulement quand les fractions sont solides.
- **Expérimentation des probabilités** : lancers, tirages réels, cumul dans des tableaux ; la stabilisation des fréquences se constate, elle ne se décrète pas.
- **Machine avant notation** : table entrée-sortie puis graphique, avant f(x) ; **tables de cas en logique** : jamais de règle abstraite sans passage complet des cas ; moyenne, médiane et probabilités reviennent ensuite sous d'autres habits (taux, pourcentages).

## 7. Partie VII — Vulgarisation : matière et énergie, le vivant, Terre et Univers, machines qui calculent (chapitres 30 à 33)

Partie moins calculatoire : les chiffres et les unités servent le récit, jamais l'inverse ; chaque notion est reliée aux mathématiques déjà apprises.

### 7.1 Définitions

- **Atome** : un atome est une brique minuscule de matière, si petite qu'il en faut des milliards pour faire un grain de sable visible.
- **Molécule** : une molécule est un petit groupe d'atomes liés ensemble ; la molécule d'eau, H₂O, relie deux atomes d'hydrogène et un atome d'oxygène.
- **Énergie** : l'énergie est ce qui permet de produire du mouvement, de la lumière ou de la chaleur.
- **Transformation de l'énergie** : l'énergie ne disparaît pas et ne naît pas de rien : elle se transforme (l'électricité devient lumière et chaleur dans une ampoule).
- **Cellule** : la cellule est la plus petite unité vivante ; tous les êtres vivants sont construits avec des cellules.
- **ADN** : l'ADN est le mode d'emploi inscrit dans chaque cellule, qui transmet les caractéristiques d'une génération à la suivante.
- **Planète, étoile** : une étoile est une énorme boule de gaz qui produit sa propre lumière (comme le Soleil) ; une planète, comme la Terre, tourne autour d'une étoile et n'éclaire pas d'elle-même.
- **Système solaire, galaxie** : le système solaire réunit le Soleil et ce qui tourne autour de lui ; notre galaxie (la Voie lactée) réunit des centaines de milliards d'étoiles.
- **Année-lumière** : une année-lumière est une distance : celle que la lumière parcourt en un an, environ 9 500 milliards de kilomètres.
- **Bit** : un bit est la plus petite information possible ; il ne prend que deux valeurs, 0 ou 1 ; un octet est un paquet de 8 bits.
- **Algorithme** : un algorithme est une suite d'instructions précises et ordonnées qui permet d'obtenir un résultat ; une recette de cuisine est un algorithme.
- **Programme** : un programme est un algorithme écrit dans un langage qu'une machine sait exécuter ; elle exécute sans comprendre.

### 7.2 Notations et conventions

- Formules chimiques → indices en caractères réduits (H₂O, CO₂) ; chaque formule expliquée en mots à sa première apparition.
- Grandes valeurs → toujours « environ » + comparaison concrète (la lumière du Soleil met environ 8 minutes pour nous atteindre ; la Terre est à environ 150 millions de kilomètres du Soleil).
- Bits et binaire → présentés comme des paquets de deux, en miroir des paquets de dix de la Partie II ; aucune conversion binaire imposée au-delà des petits nombres.
- Températures → °C partout ; énergie décrite d'abord qualitativement ; le kilowattheure n'est introduit que si la facture d'électricité est traitée (section 8).

### 7.3 Erreurs et idées fausses

1. **Croire que l'énergie « se perd »** → la transformer : l'électricité devient lumière et chaleur ; la chaleur dispersée est moins utile, mais rien n'a disparu.
2. **Croire que le Soleil tourne autour de la Terre** → c'est la rotation de la Terre qui fait lever et coucher le Soleil ; image du manège.
3. **Croire qu'une année-lumière est une durée** → c'est une distance ; test : remplacer « années-lumière » par « la distance que la lumière fait en un an ».
4. **Confondre étoile et « étoile filante »** → une étoile filante est un petit caillou qui brûle en traversant l'atmosphère ; les étoiles du ciel sont des soleils lointains.
5. **Croire que l'ordinateur « comprend »** → la machine exécute des instructions écrites par des humains, très vite et sans comprendre ; l'algorithme est la liste des instructions.
6. **Croire que le binaire est une langue exotique** → c'est compter avec des paquets de deux au lieu de paquets de dix ; dénombrement concret avant tout symbole.
7. **Croire que l'ADN « détermine tout »** → l'ADN est un mode d'emploi, pas un destin complet ; l'environnement et le vécu comptent aussi ; formulation prudente imposée.

### 7.4 Exemples de référence résolus pas à pas

**Exemple 1 — Une recette est un algorithme (chap. 33).** Montrer qu'une recette de crêpes suit la définition d'un algorithme.

1. Lister les instructions dans l'ordre : mélanger farine, œufs et lait ; chauffer la poêle ; verser une louche ; retourner quand la couleur change ; recommencer jusqu'à épuisement.
2. Tester la définition : instructions précises, ordonnées, résultat attendu ; en inversant les étapes 1 et 3, la recette échoue — l'ordre est essentiel.
3. Lien vers les maths : le « recommencer » est une boucle ; les machines exécutent des boucles sans se lasser.

**Exemple 2 — Compter avec des paquets de deux (chap. 33).** Compter de 0 à 4 comme une machine, avec seulement les chiffres 0 et 1.

1. 0 s'écrit 0 ; 1 s'écrit 1 ; ensuite, comme après 9 en base dix, on passe au paquet : 2 s'écrit 10 (un paquet de deux, zéro unité).
2. 3 s'écrit 11 (un paquet et une unité) ; 4 s'écrit 100 (un paquet de deux paquets de deux).
3. Tableau de référence :

```
dix    binaire
0      0
1      1
2      10
3      11
4      100
```

4. Lien rétroactif : même logique que les paquets de dix du chapitre 7, avec des paquets plus petits.

**Exemple 3 — La lumière du Soleil (chap. 32).** La Terre est à environ 150 millions de km du Soleil ; la lumière avance d'environ 300 000 km chaque seconde. Temps du voyage ?

1. Étalonner : 300 000 km en 1 seconde.
2. Diviser : 150 000 000 ÷ 300 000 = 500 secondes ; convertir : 500 s = 8 min 20 s, soit environ 8 minutes.
3. La lumière visible du Soleil (sans jamais le fixer directement !) est partie 8 minutes plus tôt ; regarder loin, c'est regarder dans le passé.
4. Contrôle de méthode : division (Partie II) et conversion de durées (Partie V) uniquement.

### 7.5 Principes pédagogiques

- **Ordres de grandeur racontés** : chaque grand nombre accompagné d'une comparaison sensorielle (poids d'un éléphant, temps d'un trajet en train) ; jamais un chiffre nu.
- **Analogies annoncées et bornées** : chaque analogie (atome-brique, ADN-mode d'emploi) est introduite avec sa limite ; l'analogie ne remplace jamais la définition.
- **Chiffres au service du récit** : pas d'exercices calculatoires lourds ; les calculs servis sont des rappels de techniques déjà maîtrisées (rétro-liens vers les Parties II à V).
- **Honnêteté des incertitudes** : dire « environ », « selon les mesures actuelles », « les chercheurs pensent que » quand c'est le cas ; le binaire est relié explicitement aux « paquets » de la Partie II.

## 8. Points à arbitrer par la Validation

Les rédacteurs ne tranchent jamais eux-mêmes ces points ; en cas de doute, renvoyer à la Validation.

1. **Lecture de la multiplication** : fixer « 3 × 4 = trois paquets de quatre » et maintenir ce choix partout.
2. **Rendu des opérations posées en markdown** : écriture des retenues et emprunts (exposant ¹ ou ligne explicative, cf. 2.4) ; disposition de la division posée (potence ou forme en ligne).
3. **Méthode de soustraction posée** : par emprunt ou par compensation ; une seule méthode dans tout le livre.
4. **Étendue des tables** : jusqu'à 10 × 10 (recommandé) ou 12 × 12 ; ordre d'automatisation proposé (×2, ×5, ×10, ×3, ×4, puis les autres) à valider.
5. **Notation des puissances** : exposant typographique (2³) recommandé ; confirmer l'interdiction du caret (2^3) et la place d'introduction du signe ≈ (proposée au chapitre 23, avec π).
6. **Rendu des fractions** : barre oblique partout (recommandé dans le texte), ou fractions « empilées » dans certains calculs posés ; à trancher selon le gabarit du livre.
7. **Caractère d'espacement** : espace insécable ou espace simple pour les milliers (12 500), avant % et avant les unités ; à fixer pour l'export final.
8. **Degrés d'angle** : « 90° » collé ou « 90 ° » espacé (les températures restant en « −3 °C ») ; fixer une règle distincte.
9. **Zéro dans les opérations** : traitement de 5 × 0 et de la division par zéro (mention ou section dédiée) ; règle « moins × moins = plus » : enseigner, mentionner, ou réserver ?
10. **Addition de fractions de dénominateurs différents** : se limiter aux parts de même taille, ou introduire la mise au même dénominateur dès la Partie III ?
11. **Intérêts** : intérêts simples seulement (I = C × t × n), ou ouverture sur les intérêts composés ; articulation exacte des chapitres 16 et 19 à préciser.
12. **Notation des fonctions** : garder f(x) introduite après les tables (recommandé), ou s'en tenir aux tables entrée-sortie sans notation.
13. **Notation géométrique** : introduire [AB] et (AB), ou rester verbal ; convention des points (majuscules A, B, C) à confirmer.
14. **Précision de π et arrondis** : 3,14 partout (recommandé) ; nombre de décimales des résultats à uniformiser (12,56 m ou 12,6 m) ; autoriser la touche π de la calculatrice ?
15. **Durées décimales** : autoriser 1,5 h (recommandé, avec explication) ; standardiser l'affichage des horaires (1 h 30).
16. **Devise et prix** : euro (recommandé) avec deux décimales (3,50 €) ; confirmer l'arrondi systématique dans les exemples d'argent.
17. **Médiane avec un nombre pair de valeurs** : définir la moyenne des deux valeurs centrales, ou limiter les exemples à un nombre impair ?
18. **Valeur citée de l'année-lumière** : « environ 9 500 milliards de km » (recommandé) ou 9 461 milliards ; cohérence avec le chapitre 32.
19. **Mode statistique et notation scientifique** (1,5 × 10⁶) : introduire ou non, et dans quelle partie ?
20. **Mot « billion »** : confirmer l'interdiction stricte (sens variable en français) et l'usage exclusif de « milliard » pour 1 000 000 000.
21. **Place de la règle d'ordre des opérations** : dès la Partie II (recommandé, les calculs mixtes y apparaissent) ou seulement en Partie IV ?
22. **Orthographe des nombres en toutes lettres** (« quatre-vingt-dix », accords de « cent » et « mille ») : à standardiser avec la Validation linguistique.

---

Fin du document ; toute contradiction avec les conventions du chef d'orchestre est signalée à la Validation avant rédaction.
