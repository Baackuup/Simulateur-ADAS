# Freinage d'urgence : chercher l'échec le plus banal

![Vue de dessus au point de rupture](capture.png)

Un freinage d'urgence autonome (AEB) peut échouer de deux façons : ne pas éviter un choc, ou freiner à fond pour rien. Une moyenne sur des milliers de scénarios mesure ces échecs, mais n'explique pas comment ils arrivent. Cet article décrit une approche complémentaire : chercher, parmi tous les scénarios qui échouent, celui qui a le plus de chances de se produire.

Dans le modèle étudié, trois résultats ressortent :

1. Relever le seuil de déclenchement au-delà de 1,8 s n'évite plus de chocs, mais multiplie les freinages fantômes.
2. Ce plancher vient du masquage par les véhicules garés. Sans eux, il disparaît.
3. Des freins plus rapides réduisent les chocs autant qu'un seuil plus haut, sans freinage fantôme supplémentaire.

Ces résultats portent sur un modèle simplifié et des hypothèses illustratives. La section [Limites](#limites) précise ce qu'ils ne disent pas.

## Le problème

La norme ISO 21448 (SOTIF) traite des risques dus aux insuffisances d'une fonction, et non à une panne [1]. Un AEB peut ainsi être conforme à sa spécification et échouer parce qu'un piéton surgit trop tard ou que la chaussée est humide.

Tester au hasard renseigne peu quand les échecs sont rares : l'essentiel des simulations se passe bien. À l'inverse, un scénario extrême finit toujours par mettre le système en échec, sans rien apprendre d'utile. La question intéressante se situe entre les deux : quel est l'échec *le plus plausible* ?

Cette recherche de contre-exemples relève de la validation en boîte noire, dont Corso et al. proposent un état de l'art [2].

## Le modèle

Une voiture roule en ligne droite vers le point où un piéton va traverser, cinq secondes plus tard. Une file de véhicules garés cache le piéton tant que la ligne de vue ne dépasse pas le coin du premier véhicule.

- **Perception.** À 20 Hz, le capteur détecte le piéton avec une probabilité qui chute près de sa limite de portée. La position latérale est bruitée proportionnellement à la distance.
- **Suivi.** Un filtre de Kalman à vitesse constante estime la position et la vitesse latérales.
- **Décision.** Le freinage part si la piste est confirmée, si le temps avant collision (TTC) passe sous le seuil et si la position prédite tombe dans le couloir surveillé, deux cycles de suite.
- **Freinage.** Après 100 ms de temps mort, la décélération monte linéairement jusqu'au minimum entre la capacité des freins et l'adhérence.

Deux familles de scénarios s'opposent. Dans la première, le piéton traverse et l'échec est un choc. Dans la seconde, il s'arrête avant la trajectoire et l'échec est un freinage. Sans la seconde, le meilleur réglage serait de freiner tout le temps.

Chaque scénario est tiré dans des lois normales écrêtées et indépendantes :

| Paramètre | Moyenne | Écart-type |
|---|---|---|
| Vitesse de la voiture | 42 km/h | 8 |
| Vitesse du piéton | 1,4 m/s | 0,4 |
| Décalage du point d'impact (traversée) | 0 m | 0,4 |
| Écart entre le piéton arrêté et le flanc de la voiture (fantôme) | 1,9 m | 0,5 |
| Recul du véhicule garé | 8 m | 3 |
| Adhérence (traversée) | 0,8 | 0,12 |
| Qualité de perception | 0,85 | 0,12 |

## La méthode

### Trouver le point de rupture

Chaque paramètre est ramené à une variable normale centrée réduite. Un scénario devient un vecteur **z**, et sa distance à l'origine mesure à quel point il est inhabituel. Le scénario d'échec le plus probable est donc le plus proche de l'origine :

$$\beta = \min \lVert \mathbf{z} \rVert \quad \text{tel que le système échoue en } \mathbf{z}$$

C'est le point de conception de la méthode FORM, issue de la fiabilité des structures [3]. Si la frontière d'échec était plane, la probabilité d'échec vaudrait exactement Φ(−β).

La simulation n'est pas dérivable. La recherche commence donc par environ 700 tirages élargis, puis affine trois points de départ par marche aléatoire, en n'acceptant que des échecs plus proches de l'origine. Comme le capteur est bruité, un scénario compte comme un échec si la majorité de 15 tirages de bruit échoue, puis si la majorité de 101 autres tirages le confirme. L'ensemble demande environ 1 400 évaluations de scénario.

La confirmation n'est pas un détail. Sans elle, la recherche retient des scénarios chanceux sur les 15 premiers tirages : avec un bruit neuf, le point de rupture du cas fantôme n'échouait que 26 fois sur 100. Avec elle, ce taux est de 47 à 53 % dans les deux cas.

### Estimer la probabilité

β situe l'échec, mais Φ(−β) reste une approximation. La probabilité est estimée séparément par échantillonnage d'importance : la moitié des 4 000 tirages suit la loi nominale, l'autre moitié est centrée sur le point de rupture. Conserver la loi nominale dans le mélange borne les poids à 2, ce qui protège l'estimation si le point trouvé est mauvais. C'est le principe du mélange défensif [4].

### Vérifier

- Sur un problème linéaire dont la solution est connue (β = 2,5), la recherche retrouve la distance à 0,06 près.
- Avec dix graines de recherche différentes, β varie de 1,34 à 1,35 pour le choc et de 0,98 à 0,99 pour le fantôme.
- Sur 300 répétitions, les intervalles à 95 % contiennent la moyenne des estimations dans 96 à 97 % des cas.

Le tableau compare les trois estimations au Monte-Carlo direct (20 000 tirages, 100 000 pour la dernière ligne). Les intervalles sont à 95 %.

| Cas | β | Φ(−β) | Importance (4 000) | Monte-Carlo |
|---|---|---|---|---|
| Origine, choc | 1,35 | 8,8 % | 9,0 ± 0,6 % | 8,8 ± 0,4 % |
| Origine, fantôme | 0,98 | 16,4 % | 14,5 ± 0,8 % | 13,9 ± 0,5 % |
| Seuil 1,0 s, fantôme | 1,83 | 3,4 % | 3,6 ± 0,3 % | 3,2 ± 0,2 % |
| Seuil 1,8 s, choc | 1,67 | 4,7 % | 4,2 ± 0,3 % | 4,3 ± 0,3 % |
| Seuil 1,8 s, fantôme | 0,47 | 32,0 % | 28,8 ± 1,2 % | 28,1 ± 0,6 % |
| 32 km/h, seuil 1,6 s, freins 0,2 s, choc | 2,70 | 0,34 % | 0,35 ± 0,04 % | 0,36 ± 0,04 % |

L'échantillonnage d'importance concorde avec le Monte-Carlo. Sur l'événement rare de la dernière ligne, il atteint la même précision avec 25 fois moins de tirages, hors coût de la recherche. Φ(−β) reste proche ici, mais surestime les cas fantômes : la frontière d'échec n'est pas plane. Dans [Freiner ou éviter](../trajectoire/README.md), l'écart dépasse un facteur 20. Il ne faut donc pas lire β comme une probabilité.

## Résultats

### Le point de rupture est presque ordinaire

Pour le réglage d'origine (seuil 1,4 s, montée en pression 0,35 s), l'échec le plus plausible se trouve à 1,35 écart-type. Il suffit de 49 km/h au lieu de 42 et d'une adhérence de 0,69 au lieu de 0,80. Les quatre autres paramètres restent à moins de 0,25 écart-type de leur moyenne.

Le scénario désigne donc la cause : ce n'est ni la perception ni le masquage, mais la distance d'arrêt.

### Freiner plus tôt cesse d'aider

![Taux d'échec selon le seuil de déclenchement](seuil.svg)

De 1,4 à 1,8 s, les chocs passent de 8,8 à 4,3 %, et les freinages fantômes de 13,9 à 28,1 %. Au-delà, les chocs restent à 4,2 %, alors que les fantômes montent jusqu'à 43 % à 2,8 s.

L'explication la plus simple est le masquage : on ne peut pas freiner pour un piéton invisible, quel que soit le seuil. Pour le vérifier, la même expérience a été refaite avec des véhicules garés trop loin pour cacher quoi que ce soit. À 1,8 s, les chocs tombent à 0,18 %, puis sous 0,05 % à partir de 2,2 s. Le plancher vient donc bien du masquage.

### Le matériel échappe au compromis

![Taux d'échec selon la montée en pression des freins](freins.svg)

À seuil constant (1,4 s), ramener la montée en pression à 0,1 s fait tomber les chocs à 3,8 %, un niveau comparable à celui d'un seuil de 1,8 s. Les freinages fantômes restent à 13,9 %.

Cette constance découle du modèle : un fantôme est compté dès la décision de freiner, et les freins n'interviennent qu'après. Le résultat utile est ailleurs. Le seuil échange un type d'échec contre l'autre, alors que la rapidité des freins en réduit un sans toucher à l'autre. Son prix est matériel, et il n'est pas modélisé ici.

## Limites

- **Les hypothèses de circulation ne sont pas des mesures.** Ce sont des ordres de grandeur choisis à la main. Les pourcentages n'ont de sens que pour comparer des réglages dans ce modèle.
- **Les paramètres sont supposés indépendants.** En réalité, la pluie dégrade à la fois l'adhérence et la perception, ce qui rapprocherait sans doute le point de rupture.
- **Les probabilités sont conditionnelles.** Elles valent sachant qu'un piéton approche, pas par kilomètre parcouru.
- **La physique est minimale.** Ni choc latéral, ni réaction du conducteur, ni relâchement du freinage. Un système réel annulerait une partie des fantômes.
- **β dépend un peu du bruit simulé.** Même confirmé, un point de rupture reste choisi sur un nombre fini de tirages, ce qui tend à sous-estimer β.
- **Rien ne garantit l'optimum global.** La recherche peut manquer une zone d'échec isolée. Le mélange défensif en limite l'effet sur la probabilité, pas sur β.

## Prolongements

Le plus utile serait de remplacer les hypothèses par des distributions mesurées, avec leurs corrélations. La recherche ne dépend que d'une fonction qui répond « échec » ou « succès » : elle pourrait donc piloter un simulateur plus réaliste, à condition que 1 400 évaluations restent abordables.

## Reproduire

```sh
npm run experiments -- aeb && npm run figures
```

Les valeurs brutes sont dans [`results.json`](results.json). La vérification des intervalles sur 300 répétitions n'est pas incluse dans ce script ; une version réduite figure dans les tests.

## Références

1. ISO 21448:2022, *Road vehicles — Safety of the intended functionality*. [iso.org](https://www.iso.org/standard/77490.html)
2. A. Corso, R. J. Moss, M. Koren, R. Lee, M. J. Kochenderfer, « A Survey of Algorithms for Black-Box Safety Validation of Cyber-Physical Systems », *Journal of Artificial Intelligence Research*, vol. 72, p. 377-428, 2021. [arXiv:2005.02979](https://arxiv.org/abs/2005.02979)
3. A. M. Hasofer, N. C. Lind, « Exact and Invariant Second-Moment Code Format », *Journal of the Engineering Mechanics Division*, vol. 100, n° 1, p. 111-121, 1974. [doi:10.1061/JMCEA3.0001848](https://doi.org/10.1061/JMCEA3.0001848)
4. A. Owen, Y. Zhou, « Safe and Effective Importance Sampling », *Journal of the American Statistical Association*, 2000. [doi:10.1080/01621459.2000.10473909](https://doi.org/10.1080/01621459.2000.10473909)
