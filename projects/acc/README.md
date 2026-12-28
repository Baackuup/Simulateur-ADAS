# Régulateur de distance : quand la file amplifie un ralentissement

![Vitesse des neuf voitures au point de rupture](capture.png)

Un meneur ralentit un peu, puis reprend sa vitesse. Derrière lui, huit voitures identiques roulent en régulateur adaptatif (ACC). Si chacune freine un peu plus que la précédente, un bouchon naît sans cause visible. Pour l'éviter, on peut laisser plus d'espace, mais un voisin finit alors par s'y glisser.

Dans ce modèle :

1. Doubler la réaction à la vitesse relative supprime presque toutes les ondes à écart égal.
2. Le retard de mesure fait basculer la file brutalement, entre 0,3 et 0,5 s.

## Le modèle

Chaque voiture applique la commande classique à temps inter-véhicules constant :

$$a = k_p\,(\text{écart} - d_0 - h\,v) + k_v\,(v_{\text{devant}} - v)$$

avec un retard de mesure, un retard d'actionneur et des accélérations bornées. Deux échecs s'opposent :

- **Bouchon fantôme.** La dernière voiture perd plus de 1,05 fois la vitesse perdue par le meneur, ou une collision survient.
- **Queue de poisson.** Un voisin s'insère parce que l'écart lui suffit, et l'ACC freine à plus de 2 m/s².

## Vérification

Sans aucun retard, l'atténuation est garantie si et seulement si $k_p h^2 + 2 k_v h \ge 2$. Cette condition se déduit de la fonction de transfert entre deux voitures successives ; la notion de stabilité de file est traitée par Swaroop et Hedrick [1]. Un test vérifie que la simulation retrouve le bon côté de cette frontière pour six réglages.

## Résultats

| Réglage d'origine (h = 1,5 s, kv = 0,6) | β | Probabilité (Monte-Carlo) |
|---|---|---|
| Bouchon fantôme | 1,27 | 2,0 ± 0,2 % |
| Queue de poisson | 0,98 | 16,1 ± 0,5 % |

Le ralentissement le plus banal qui s'amplifie est petit : 11 km/h pendant 10 s, moins que la moyenne de 18 km/h. Une forte décélération n'est donc pas nécessaire.

![Taux d'échec selon le temps inter-véhicules](gains.svg)

Avec un gain de 0,6, il faut 1,6 s d'écart pour éteindre les ondes, et 24 % des voisins provoquent alors un freinage appuyé. Avec un gain de 1,2, un écart de 1,2 s suffit : 0,05 % d'ondes et 3,4 % d'insertions brusques. Le réglage d'origine est donc dominé, sans changer de matériel.

![Taux d'échec selon le retard de mesure](retard.svg)

Le retard de mesure limite ce gain. À réglage constant, les ondes passent de 5 % à 0,3 s à 91 % à 0,5 s.

## Limites

- Les voitures sont identiques. Une file réelle mélange des réglages et des conducteurs.
- Le bruit de mesure est absent, alors qu'il pénalise un gain élevé en vitesse. L'avantage du gain 1,2 est donc sans doute surestimé.
- Le voisin s'insère dès que l'écart lui suffit, quelle que soit sa voie.
- Les hypothèses sont des ordres de grandeur choisis à la main.

## Référence

1. D. Swaroop, J. K. Hedrick, « String Stability of Interconnected Systems », *IEEE Transactions on Automatic Control*, vol. 41, n° 3, 1996.
