# Trajet découverte : six fonctions dans une seule voiture

![Évitement d'un obstacle, avec la chaîne Voir, Prévoir, Décider, Agir](capture.png)

Une voiture parcourt 1,9 km et rencontre six situations. On peut couper une fonction, changer la météo ou l'allure, et voir quelle étape échoue.

## La chaîne

| Maillon | Calcul | Repris de |
|---|---|---|
| Voir | détections bruitées à 20 Hz, masquage, puis cumul d'indices | [fusion](../projects/fusion/README.md), [freinage d'urgence](../projects/aeb/README.md) |
| Prévoir | filtre à deux intentions pour les piétons | [prédiction](../projects/prediction/README.md) |
| Décider | la demande la plus prudente l'emporte ; face à l'obstacle, freiner ou éviter | [régulateur](../projects/acc/README.md), [trajectoire](../projects/trajectoire/README.md) |
| Agir | modèle bicyclette, pneus qui saturent, freins limités par l'adhérence | [maintien de voie](../projects/voie/README.md) |

Les fonctions de calcul sont appelées directement depuis les projets, sans copie. Le réglage est celui d'origine, sauf le gain sur la vitesse relative du régulateur, porté à 1,2.

Un freinage d'urgence reste verrouillé jusqu'à l'arrêt. Le régulateur attend ensuite 2,5 s que le conducteur le réarme.

Pour régler finement les paramètres et tracer des courbes, voir le [simulateur d'essais](../labo/README.md).

## Résultats

Étapes réussies sur 1 000 trajets au hasard, en % :

| Condition | Suivre | Virage | Plaque | Piéton qui s'arrête | Piéton qui surgit | Obstacle |
|---|---|---|---|---|---|---|
| tout allumé | 100 | 100 | 84 | 65 | 98 | 86 |
| sans régulateur | 0,1 | 100 | 83 | 63 | 99 | 87 |
| sans maintien de voie | 100 | 0 | 83 | 65 | 99,1 | 87 |
| sans fusion | 100 | 100 | 84 | 65 | 99,9 | 90 |
| sans prédiction | 100 | 100 | 84 | 100 | 45 | 87 |
| sans freinage d’urgence | 100 | 100 | 84 | 66 | 12 | 84 |
| sans évitement | 100 | 100 | 84 | 65 | 98 | 46 |
| tout éteint | 0,2 | 0 | 84 | 100 | 1,1 | 0 |
| pluie | 100 | 100 | 88 | 65 | 54 | 83 |
| brouillard | 100 | 100 | 92 | 79 | 93 | 33 |
| brouillard sans fusion | 100 | 100 | 95 | 85 | 97 | 18 |
| allure -20 % | 100 | 100 | 86 | 73 | 99,8 | 99,9 |
| allure +20 % | 100 | 100 | 86 | 61 | 91 | 26 |

- **La vitesse domine.** Rouler 20 % plus vite fait passer l'obstacle de 86 à 26 % de réussite. Rouler 20 % moins vite le fait passer à 99,9 %.
- **La prédiction a un prix.** Sans elle, plus aucun freinage inutile devant le piéton qui s'arrête, mais plus d'un piéton sur deux est heurté lorsqu'il surgit.
- **La fusion sert surtout dans le brouillard.** Par temps sec, la couper ne change presque rien. Dans le brouillard, la réussite face à l'obstacle tombe de 33 à 18 %.

Une étape est « imparfaite » si la voiture freine pour rien ou frôle le problème, « ratée » en cas de choc ou de sortie de voie.

## Le trajet de démonstration

La page s'ouvre sur la graine 26, **choisie** parmi 400 parce que chaque fonction coupée y fait échouer son étape. Elle illustre, elle ne prouve rien : seules les statistiques décrivent le comportement général.

## Limites

- Le trajet est unique et les situations se suivent toujours dans le même ordre, sans se superposer.
- Le brouillard réduit la portée de la caméra pour les objets, mais pas la lecture du marquage. La pluie agit surtout sur l'adhérence.
- Après un choc ou une sortie de voie, la voiture est replacée et continue, pour que les étapes suivantes restent visibles.
- La direction hors virage reste assurée quand le maintien de voie est coupé.
- La voiture d'en face et les piétons ne réagissent pas.
- Les conditions sont des ordres de grandeur choisis à la main.

```sh
npm run trips        # refait le tableau (simulateur/results.json)
```
