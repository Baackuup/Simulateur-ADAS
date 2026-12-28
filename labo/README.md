# Simulateur d'essais : freinage d'urgence et régulateur adaptatif

![Freinage brutal devant, deux réglages comparés](capture.png)

Un essai en ligne droite, rejoué à l'identique après chaque changement de paramètre. On lit la vitesse, l'accélération, le jerk, le TTC, la distance et l'état de chaque fonction au même instant, pour un réglage ou pour deux.

## Le modèle

| Maillon | Ce qui est simulé |
|---|---|
| Capteurs | caméra et radar : portée, champ, bruit, taux de détection, masquage, latence |
| Suivi | filtre de Kalman, confirmation après N détections |
| AEB | alerte, freinage partiel, freinage maximal, maintien à l'arrêt |
| ACC | actif, maintien à l'arrêt, attente du conducteur, en veille |
| Conducteur | aucun, réagit à l'alerte, ou attentif ; temps de réaction et reprise de la route |
| Véhicule | masse, force de freinage, adhérence, temps mort, montée en pression, puissance, traînée |

Le pas est de 10 ms. La décélération est plafonnée par le plus faible de deux termes : la force des freins divisée par la masse, et la part utilisable de l'adhérence.

### Freinage d'urgence

Chaque palier a son seuil de TTC. Le freinage maximal est **verrouillé jusqu'à l'arrêt**. Un autre réglage le relâche si le danger a disparu depuis un délai choisi. Le règlement ONU 152 admet les deux : il autorise à interrompre le freinage quand les conditions de collision cessent.

### Régulateur

- **Après un freinage d'urgence ou un appui sur le frein**, il passe en veille. Le conducteur doit le réarmer.
- **Après un arrêt en file**, il repart seul si l'arrêt a duré moins de 3 s. Sinon il attend le conducteur.

Ces deux comportements et la valeur de 3 s viennent de la notice Renault.

### Délais

Le système n'a pas de temps de réaction humain. Son retard est la somme de la latence, des cycles de confirmation, du temps mort et de la montée en pression. Seul le conducteur a un temps de réaction.

## Résultats

Pire résultat sur 20 tirages, réglages par défaut. « Évité » indique la distance minimale.

| Essai | Citadine | Berline | Utilitaire | Semi-remorque 40 t |
| --- | --- | --- | --- | --- |
| Voiture à l’arrêt (CCRs), 50 km/h | évité, 5,1 m | évité, 5,1 m | évité, 4,9 m | évité, 6,0 m |
| Voiture lente à 20 km/h (CCRm), 60 km/h | évité, 4,8 m | évité, 4,8 m | évité, 4,7 m | évité, 10,7 m |
| Voiture qui freine (CCRb), 50 km/h | évité, 1,7 m | évité, 1,7 m | évité, 1,2 m | choc 14 km/h |
| Piéton adulte depuis la droite, 25 % (CPNA), 40 km/h | évité, 4,8 m | évité, 4,8 m | évité, 4,7 m | évité, 6,0 m |
| Piéton qui court depuis la gauche (CPFA), 40 km/h | évité, 3,2 m | évité, 3,7 m | évité, 4,7 m | évité, 10,4 m |
| Enfant masqué depuis la droite (CPNCO), 40 km/h | évité, 3,2 m | évité, 3,2 m | évité, 2,5 m | choc 19 km/h |
| Cycliste depuis la droite (CBNA), 40 km/h | évité, 1,7 m | évité, 2,2 m | évité, 2,0 m | évité, 11,5 m |
| Freinage brutal devant, ACC actif, 90 km/h | évité, 0,0 m | évité, 0,0 m | choc 13 km/h | choc 27 km/h |

- **Le camion échoue là où la voiture réussit.** Dans l'essai CCRb, l'écart est de 1,0 s pour tous. Avec 6 m/s² au lieu de 9,3 et des freins plus lents, il ne suffit plus.
- **Le TTC ne voit pas venir un freinage.** Il suppose que la cible garde sa vitesse. Dans l'essai CCRb, c'est la décélération nécessaire exigée avant d'agir qui décide : à 2 m/s² ou moins, la berline évite le choc, à 3 m/s² elle percute à 9 km/h.

Voiture à l'arrêt sur route sèche, AEB seul ou conducteur seul réagissant à la même alerte (6 m/s²) :

| Voiture à l’arrêt | AEB | Conducteur, 0,75 s | Conducteur, 1,5 s |
| --- | --- | --- | --- |
| 50 km/h | évité, 4,0 m | évité, 6,3 m | choc 25 km/h |
| 80 km/h | choc 29 km/h | choc 29 km/h | choc 58 km/h |
| 110 km/h | choc 66 km/h | choc 67 km/h | choc 89 km/h |

Le gain de l'AEB dépend donc du conducteur auquel on le compare. Avec une réaction de 0,75 s, le conducteur fait aussi bien, car il agit dès l'alerte alors que l'AEB attend un seuil plus tardif. À 1,5 s, l'écart atteint 29 km/h à 80 km/h.

Choix de la fin du freinage :

| Piéton déjà passé, 45 km/h | Vitesse minimale |
| --- | --- |
| Verrouillé jusqu’à l’arrêt | 0 km/h |
| Relâché si le danger disparaît | 8 km/h |

## D'où viennent les valeurs

Chaque paramètre affiche sa source dans la page. 19 paramètres sur 53 s'appuient au moins en partie sur une source publique. Les 34 autres sont des hypothèses, marquées « hyp. ». Les **seuils de déclenchement** en font partie, car les constructeurs ne publient pas les leurs.

| Donnée | Source |
|---|---|
| Alerte, demande minimale, plages de vitesse, limites d'impact | [Règlement ONU 152](https://eur-lex.europa.eu/eli/reg/2024/2497/oj) et [131](https://eur-lex.europa.eu/eli/reg/2025/1329/oj) |
| Configurations d'essai | [Euro NCAP, Frontal Collisions v1.2](https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Crash_Avoidance_Frontal_Collisions_v1_2_220d87e28a.pdf) |
| Temps de suivi, redémarrage, mise en veille de l'ACC | [notice Renault](https://www.user-manual.renault.com/ko/node/22142) |
| Réponse des freins | [Vehicles 7(4):152](https://www.mdpi.com/2624-8921/7/4/152), règlements ONU 13 et 13-H |
| Adhérence | Wong, *Theory of Ground Vehicles*, repris par [hpwizard.com](https://hpwizard.com/tire-friction-coefficient.html) |
| Temps de réaction | Green (2000), [doi:10.1207/STHF0203_2](https://doi.org/10.1207/STHF0203_2), lu dans des résumés |
| Freinage du camion | [DEKRA](https://www.dekra-roadsafety.com/en/braking-distance-reduced-almost-third/), lu dans un extrait de recherche |

La norme ISO 15622 sur l'ACC est payante : ses limites n'ont pas été vérifiées et ne sont pas utilisées.

### Contrôle face au règlement

La page rejoue les vitesses des règlements 152 (M1, N1) ou 131 (N3) et compare la vitesse d'impact aux limites. Les réglages par défaut les respectent tous. Ce contrôle reprend les tableaux de vitesse, pas la procédure d'homologation. Les essais piéton ne sont pas repris pour les utilitaires.

### Vérifications

`test/labo.test.js` compare le moteur à des résultats calculables à la main : distance d'arrêt, plafond de décélération, écart d'équilibre de l'ACC. Il vérifie aussi le verrouillage de l'AEB, la mise en veille, le redémarrage après 3 s et le masquage. Rien n'a été comparé à des mesures sur un véhicule réel.

## Limites

- Ligne droite seulement : ni virage, ni évitement, ni transfert de charge. Le maintien de voie et l'évitement ont leurs propres bancs d'essai.
- Adhérence constante, freins sans échauffement, semi-remorque traitée comme un seul bloc.
- Les autres usagers suivent leur programme sans réagir.
- Les cotes des véhicules masquant l'enfant sont simplifiées par rapport à Euro NCAP.

```sh
npm run labo        # refait les tableaux ci-dessus
```
