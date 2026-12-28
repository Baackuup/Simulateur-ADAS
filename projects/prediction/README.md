# Prédiction de piétons : traverser ou s'arrêter ?

![Probabilité de traversée estimée au point de rupture](capture.png)

Un piéton marche vers la chaussée. Va-t-il traverser ou s'arrêter au bord ? Tant qu'il n'a pas ralenti, les deux intentions produisent la même trajectoire.

Dans ce modèle :

1. En ne réglant que le seuil d'alerte, le meilleur équilibre laisse environ 35 % d'échecs de chaque côté.
2. Une position mesurée plus finement réduit les deux échecs ensemble.
3. Une latence plus courte ne réduit que les alertes tardives.

## Le modèle

Un filtre à modèles multiples interagissants (IMM) [1] suit le piéton avec deux hypothèses : il marche à vitesse constante, ou il s'arrête progressivement. La probabilité de traversée est celle de se trouver sur la chaussée au bout de l'horizon choisi, pondérée par ces deux hypothèses. L'alerte part après trois images consécutives au-dessus du seuil.

- **Traversée surprise.** Le piéton hésite, ralentit, puis traverse. L'alerte tient depuis moins de 0,6 s lorsqu'il entre sur la chaussée.
- **Fausse alerte.** Le piéton s'arrête avant le bord, mais l'alerte est partie.

## Vérification

Des tests contrôlent que le filtre attribue la bonne intention à une marche régulière et à un arrêt net, que les probabilités des deux modes somment à 1, et que la probabilité de traversée croît avec l'horizon.

## Résultats

| Réglage d'origine | β | Probabilité (Monte-Carlo) |
|---|---|---|
| Traversée surprise | 0,63 | 28,8 ± 0,6 % |
| Fausse alerte | 0,11 | 37,9 ± 0,7 % |

Ces échecs sont ordinaires : le piéton moyen met presque le système en défaut. Il suffit d'un ralentissement de 29 % à un mètre du bord pour que l'alerte retombe, puis reparte trop tard.

![Taux d'échec selon le seuil d'alerte](seuil.svg)

![Taux d'échec selon le bruit de position](bruit.svg)

Passer le bruit de 8 à 2 cm ramène les alertes tardives de 29 à 12 % et les fausses alertes de 38 à 27 %. Même alors, l'ambiguïté demeure. La position seule ne suffit pas, ce qui plaide pour des indices que ce modèle ignore : regard, posture, passage piéton ou feu.

## Limites

- Un seul piéton, qui se déplace perpendiculairement à la chaussée.
- Ses comportements sont schématiques. Sans données réelles, les taux n'ont qu'une valeur comparative.
- Les deux probabilités valent chacune dans son propre scénario. Leur poids respectif dépend de la part de piétons qui s'arrêtent vraiment.

## Référence

1. H. A. P. Blom, Y. Bar-Shalom, « The Interacting Multiple Model Algorithm for Systems with Markovian Switching Coefficients », *IEEE Transactions on Automatic Control*, vol. 33, n° 8, 1988.
