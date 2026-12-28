# Maintien de voie : sortir d'un virage qui passait

![Trajectoire au point de rupture](capture.png)

Une caméra lit le marquage, et la direction garde la voiture au centre. Trop mou, le système élargit les virages. Trop vif, il louvoie en ligne droite.

Dans ce modèle :

1. Le point de rupture n'atteint pas la limite d'adhérence : le virage demande environ la moitié de ce que la chaussée peut offrir.
2. Il faut plusieurs causes à la fois. Retirer la latence, le vent ou le manque d'adhérence suffit à éviter la sortie.
3. Au-delà de 0,2 s de latence, les deux types d'échec augmentent ensemble : il n'y a plus de compromis à trouver.

## Le modèle

La voiture suit un modèle bicyclette dynamique [1], à vitesse constante, avec des pneus dont la force sature à la limite d'adhérence. La commande additionne deux termes :

- une anticipation, qui calcule le braquage à partir de la courbure lue sur la route ;
- un recentrage, proportionnel à l'écart prévu un peu plus loin.

La mesure est bruitée, lissée et retardée. Le braquage des roues est limité en vitesse. Deux échecs s'opposent :

- **Sortie de voie.** Le centre de la voiture s'écarte de plus de 0,85 m, ce qui l'amène sur la ligne.
- **Louvoiement.** En ligne droite, sous un vent variable, l'accélération latérale efficace dépasse 0,55 m/s². Ce seuil est un choix, pas une norme.

## Vérification

En virage établi, un test compare la simulation à la théorie : vitesse de lacet $vK$, accélération latérale $v^2K$ et braquage $(L + K_{us} v^2)K$, où $K_{us}$ est le gradient de sous-virage.

## Résultats

| Réglage d'origine | β | Probabilité (Monte-Carlo) |
|---|---|---|
| Sortie de voie | 2,40 | 0,8 ± 0,1 % |
| Louvoiement | 0,80 | 6,4 ± 0,3 % |

La sortie de voie la plus plausible survient à 104 km/h, dans un virage de 219 m de rayon, avec une adhérence de 0,74 et des rafales de 670 N. L'entrée du virage lance une oscillation, que la latence et le vent entretiennent. Des essais complémentaires sur un point voisin, à 200 tirages de bruit chacun, montrent que les sorties passent de 28 à 0 % si l'on ramène la latence à 0,04 s, si le vent tombe ou si l'adhérence monte à 1,1.

![Taux d'échec selon le gain](gain.svg)

Passer le gain de 0,2 à 0,5 °/m divise les sorties de voie par 3,6 sans coût visible. Ensuite, chaque sortie évitée se paie en louvoiements, et au-delà de 2,3 °/m la boucle se dégrade aussi en virage.

![Taux d'échec selon la latence](latence.svg)

## Limites

- Ni roulis, ni transfert de charge, ni correcteur de trajectoire (ESP), ni conducteur.
- La vitesse est constante, alors qu'un conducteur ou un régulateur ralentirait souvent avant le virage.
- La courbure de la route est supposée bien lue, avec un simple retard.
- Les hypothèses sont des ordres de grandeur choisis à la main.

## Référence

1. R. Rajamani, *Vehicle Dynamics and Control*, 2e édition, Springer, 2012.
