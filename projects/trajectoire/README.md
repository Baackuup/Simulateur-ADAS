# Freiner ou éviter : quand la prudence provoque le choc

![Évitement au point de rupture](capture.png)

Un obstacle apparaît, et une voiture arrive en face. Freiner risque de ne pas suffire. Éviter oblige à empiéter sur l'autre voie.

Dans ce modèle :

1. Supposer une adhérence trop faible augmente les chocs au lieu de les réduire.
2. Le temps de réaction pèse plus que tous les réglages testés.
3. Un échec peut être tout proche de la situation moyenne et rester rare.

## Le modèle

Le planificateur connaît sa vitesse et la distance de l'obstacle. Il suppose une adhérence, et mesure la voiture d'en face avec une erreur. Il freine si la distance d'arrêt prévue suffit. Sinon, il évite, à condition d'avoir la place et le temps. À défaut, il freine quand même.

La physique applique ensuite l'adhérence réelle, au freinage comme en latéral. L'évitement est un déport en S, dont l'accélération latérale de pointe vaut $2\pi w / T^2$.

- **Choc avec l'obstacle.**
- **Croisement dangereux.** Les deux voitures se croisent à moins d'un mètre. Ce n'est pas forcément un choc.

Les erreurs de mesure font partie du scénario. L'adversaire peut donc les choisir, et la simulation est déterministe.

## Vérification

Des tests comparent la distance d'arrêt et l'accélération latérale de pointe à leurs formules. Un autre vérifie sur 4 000 scénarios qu'avec des mesures parfaites, un sol sec et 0,1 s de marge, aucun croisement n'est dangereux.

## Résultats

| Réglage d'origine | β | Φ(−β) | Probabilité (Monte-Carlo) |
|---|---|---|---|
| Choc avec l'obstacle | 1,10 | 13,5 % | 14,1 ± 0,5 % |
| Croisement dangereux | 0,72 | 23,7 % | 1,0 ± 0,1 % |

La deuxième ligne montre pourquoi β n'est pas une probabilité. L'échec est très proche de la moyenne, mais il occupe une zone étroite : il faut que l'autre voiture arrive juste au mauvais moment. Φ(−β) surestime alors le risque d'un facteur 23.

### Trop de prudence coûte cher

| Adhérence supposée | Chocs avec l'obstacle | Croisements dangereux |
|---|---|---|
| 0,4 | 21,7 ± 0,8 % | 1,5 ± 0,2 % |
| 0,7 | 13,9 ± 0,7 % | 1,1 ± 0,2 % |
| 0,8 | 12,1 ± 0,6 % | 0,7 ± 0,2 % |
| 1,0 | 12,5 ± 0,7 % | 0,4 ± 0,1 % |

L'adhérence réelle vaut 0,8 en moyenne. En supposant 0,4, le planificateur croit manquer de place pour éviter et freine droit vers l'obstacle. Sur 20 000 scénarios, 1 535 chocs de ce type n'ont pas lieu avec une hypothèse de 0,7. Une hypothèse prudente pour une manœuvre peut donc être dangereuse pour le choix entre deux manœuvres.

### La marge échange un risque contre l'autre

![Taux d'échec selon la marge avec la voiture d'en face](marge.svg)

![Taux d'échec selon le temps de réaction](reaction.svg)

Ramener le temps de réaction de 0,3 à 0,1 s divise les chocs par deux, sans dégrader les croisements. Aucun réglage logiciel balayé ici n'en fait autant.

## Limites

- La décision est unique et jamais révisée. Un planificateur réel recalcule sa trajectoire plusieurs fois par seconde.
- Le système ne freine pas pendant l'évitement, et la voiture d'en face ne réagit pas.
- L'adhérence supposée est fixe, alors qu'un véhicule peut l'estimer en roulant.
- Les hypothèses sont des ordres de grandeur choisis à la main.
