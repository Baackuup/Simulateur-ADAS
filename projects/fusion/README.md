# Fusion de capteurs : une erreur qui dure vaut plus que deux erreurs simultanées

![Indice cumulé de la fusion au point de rupture](capture.png)

Une caméra et un radar regardent la route. La fusion doit confirmer assez tôt un obstacle réel, sans prendre une plaque métallique pour une voiture. On craint souvent que les deux capteurs se trompent en même temps. Ce modèle désigne un autre coupable.

1. La persistance des erreurs d'une image à l'autre fait passer les fausses détections de 5 à 45 %.
2. La part d'erreur commune aux deux capteurs ne les fait passer que de 22 à 36 %.
3. Donner plus de poids à la caméra aide, puis nuit.

## Le modèle

À 20 Hz, chaque capteur détecte ou non l'objet, avec une probabilité qui chute près de sa limite de portée. La fusion additionne des indices : +2,2 par détection et −0,9 par absence, multipliés par le poids du capteur. L'objet est confirmé quand la somme passe le seuil.

Les erreurs ne sont pas indépendantes. Une variable latente autorégressive règle leur persistance, et une composante partagée règle leur part commune. La probabilité de détection à chaque image reste exacte, quelles que soient ces corrélations.

- **Obstacle manqué.** L'obstacle est confirmé trop tard pour s'arrêter à 6 m/s² avec 0,6 s de réaction.
- **Fausse détection.** Une plaque métallique est confirmée comme obstacle.

## Vérification

Un test compare les fréquences de détection aux probabilités imposées, avec et sans corrélation, et le taux de détections simultanées au produit des deux probabilités lorsque les capteurs sont indépendants.

## Résultats

| Réglage d'origine | β | Probabilité (Monte-Carlo) |
|---|---|---|
| Obstacle manqué | 2,21 | 4,6 ± 0,3 % |
| Fausse détection | 0,70 | 25,6 ± 0,6 % |

L'obstacle manqué le plus plausible est surtout une affaire de vitesse : à 120 km/h, il faut confirmer à 112 m, au-delà de la portée de la caméra (100 m). Le radar est alors seul, face à un objet peu réfléchissant.

![Fausses détections selon la persistance des erreurs](persistance.svg)

![Fausses détections selon la part d'erreur commune](commune.svg)

L'explication tient au cumul des indices. Des erreurs brèves se compensent d'une image à l'autre. Une erreur qui dure pousse la somme toujours dans le même sens, jusqu'au seuil. En pratique, compter des images successives comme autant de preuves indépendantes rend la fusion trop confiante.

Le poids de la caméra a un optimum. De 0 à 0,5, les fausses détections baissent de 29 à 22 %. À 1,5, elles atteignent 40 %.

## Limites

- Un seul objet, droit devant, sans position latérale ni association de pistes.
- Les poids sont fixes, alors qu'un système réel les adapte au contexte.
- L'écart entre persistance et part commune dépend des plages choisies pour les deux paramètres. Une autre règle de fusion, par exemple exiger l'accord des deux capteurs, pourrait inverser la conclusion.
- Les fausses détections valent sachant qu'une plaque est présente, pas par kilomètre.
