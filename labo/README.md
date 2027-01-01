# Simulateur d'essais : freinage, régulateur, maintien de voie et évitement

![Obstacle révélé par un camion : freiner seulement, ou éviter aussi](capture.png)

Un essai en ligne droite ou en virage, rejoué à l'identique après chaque changement de paramètre. On lit la vitesse, l'accélération, le jerk, le TTC, la distance et l'état de chaque fonction au même instant, pour un réglage ou pour deux. La vue 3D suit le même calcul : la caisse plonge avec le tangage simulé, les feux s'allument avec le freinage, les roues tournent à la vitesse du véhicule.

## Le modèle

| Maillon | Ce qui est simulé |
|---|---|
| Capteurs | caméra et radar : portée, champ, latence, bruit qui croît avec la distance, détection qui baisse avec la distance, la météo et la nuit, pertes qui durent |
| Suivi | filtre de Kalman, confirmation après N détections, estimation du freinage de la cible |
| AEB | alerte, freinage partiel, freinage maximal, maintien à l'arrêt ; seuils qui montent avec la vitesse de rapprochement |
| ACC | actif, maintien à l'arrêt, attente du conducteur, en veille ; retard de réponse |
| Conducteur | aucun, réagit à l'alerte, ou attentif ; temps de réaction, appui progressif et reprise de la route |
| Véhicule | deux essieux, transfert de charge, glissement des pneus, ABS, tangage, temps mort et montée en pression, puissance, traînée |
| Direction | maintien de voie limité en accélération et en jerk, évitement d'urgence, conducteur au volant ; latence, vitesse de braquage |
| Dynamique latérale | dérive des pneus combinée au freinage, lacet, sous-virage, roulis, ESC, dévers, sortie de route, renversement |
| Suiveur | conducteur qui suit au temps choisi et freine 1,25 s après ; il peut percuter l'arrière |

Le pas est de 10 ms. La force d'un pneu suit la courbe de Burckhardt : elle passe par un maximum, puis baisse si la roue se bloque. L'ABS relâche et reprend la pression autour de ce maximum. Le freinage n'est donc plus un plafond fixe : il oscille.

### Freinage d'urgence

Chaque palier a son seuil de TTC. Le freinage maximal est **verrouillé jusqu'à l'arrêt**. Un autre réglage le relâche si le danger a disparu depuis un délai choisi. Le règlement ONU 152 admet les deux : il autorise à interrompre le freinage quand les conditions de collision cessent.

**Cible qui freine.** Le TTC simple suppose que la cible garde sa vitesse. L'AEB estime ici sa décélération et la prolonge jusqu'à l'arrêt. Le réglage se coupe.

### Régulateur

- **Après un freinage d'urgence ou un appui sur le frein**, il passe en veille. Le conducteur doit le réarmer.
- **Après un arrêt en file**, il repart seul si l'arrêt a duré moins de 3 s. Sinon il attend le conducteur.

Ces deux comportements et la valeur de 3 s viennent de la notice Renault.

### Virages et maintien de voie

Une droite, un raccordement progressif, un arc, puis une droite. Le maintien de voie suit le règlement ONU 79 : 3 m/s² au plus (2,5 pour un véhicule lourd) et 5 m/s³ en moyenne sur 0,5 s. Au-delà, il alerte et la voiture élargit. L'ACC peut ralentir avant le virage.

**Choix de la cible en virage.** Le système prévoit sa trajectoire avec le marquage vu par la caméra, ou avec la seule vitesse de lacet. La seconde méthode freine pour une voiture garée à l'extérieur du virage.

### Évitement

Il ne part que si le freinage ne suffit plus et si aucun véhicule détecté n'occupe la place. Deux versions :

- **Dans la voie**, comme l'exige le règlement 79 : aucune ligne franchie.
- **Par la voie de gauche**, hors règlement, pour montrer ce que cette interdiction évite.

L'écart visé est corrigé pendant la manœuvre, à mesure que l'obstacle se précise.

### Délais

Le système n'a pas de temps de réaction humain. Son retard est la somme de la latence, des cycles de confirmation, du temps mort et de la montée en pression. Seul le conducteur a un temps de réaction.

## Face à des mesures réelles

### Freinage d'urgence de voitures du commerce

L'AAA a mesuré quatre modèles 2022 face à une voiture à l'arrêt. Le moment du freinage, la masse et la vitesse viennent du rapport. La décélération est calée sur l'essai à 48 km/h. **L'essai à 64 km/h est prédit, sans recalage.**

| Voiture (AAA 2022) | 48 km/h mesuré | 48 km/h simulé (calé) | 64 km/h mesuré | 64 km/h prédit |
| --- | --- | --- | --- | --- |
| Chevrolet Equinox | choc 2 km/h | évité, 0,7 m | choc 36 km/h | choc 24 km/h |
| Ford Explorer | évité, 2,1 m | évité, 2,9 m | choc 13 km/h | choc 13 km/h |
| Honda CR-V | évité, 2,2 m | évité, 4,1 m | évité, 2,8 m | évité, 4,7 m |
| Toyota RAV4 | évité, 1,4 m | choc 3 km/h | évité, 1,0 m | choc 29 km/h |

- **Bien prédits :** l'Explorer et la CR-V.
- **Sous-estimé :** l'Equinox percute à 36 km/h, le modèle annonce 24.
- **Raté :** la RAV4 s'arrête à 64 km/h, le modèle la fait percuter. Elle semble freiner plus fort quand elle roule plus vite, ce qu'une décélération constante ne reproduit pas.
- **Écartés :** les passages où la voiture réelle a relâché les freins avant l'arrêt (CR-V, passages 2 et 4 à 48 km/h, 2 à 4 à 64 km/h) et le passage 3 de la RAV4 à 64 km/h, qui a percuté à 51 km/h. Le modèle ne reproduit pas ces défaillances.

### Distance d'arrêt

| 100 à 0 km/h, sec | ADAC | Simulé |
| --- | --- | --- |
| VW Golf 1.5 TSI, toutes saisons | 36,7 m | 34,6 m |
| VW Golf Variant, pneus été | 34,5 m | 34,8 m |
| Peugeot e-3008, pneus été | 34,3 m | 34,7 m |

Le modèle utilise le même pneu pour les trois voitures : il ne sait pas que le pneu toutes saisons freine moins bien. Sur mouillé, il donne 32,4 m de 80 à 0 km/h, contre 31,3 m pour le meilleur pneu de l'ADAC et 34 m pour un bon pneu. Le semi-remorque s'arrête en 41,9 m depuis 80 km/h, contre 41 m chez DEKRA.

### Test de l'élan

Deux changements de voie d'urgence entre des cônes, pied levé à l'entrée, sur le tracé ISO 3888-2. Le magazine km77 a mesuré 127 voitures : **de 66 à 83 km/h, 76 en moyenne**. L'adhérence latérale est calée sur un autre essai (0,89 g pour une BMW 330i ; 0,79 à 0,85 g pour des SUV compacts). La vitesse de l'élan est prédite, sans recalage.

| Véhicule | Élan, prédit | Adhérence latérale |
| --- | --- | --- |
| Citadine | 72 km/h | 0,88 g |
| Compacte | 75 km/h | 0,88 g |
| Berline | 76 km/h | 0,89 g |
| SUV | 76 km/h | 0,83 g |
| Utilitaire | 67 km/h | 0,79 g |

Les quatre voitures tombent dans la plage mesurée. La concordance porte sur un ordre de grandeur, pas sur un modèle précis : les voitures de km77 ont des pneus et des châssis différents. La conduite est celle d'un pilote simulé qui cherche le meilleur tracé. Rien n'a été trouvé pour vérifier l'utilitaire.

Le tracé vient de descriptions publiques de l'édition 2002. La norme est payante et n'a pas été lue ; la largeur de la deuxième porte (largeur du véhicule + 1 m) n'a pas pu être recoupée.

## Résultats

Pire résultat sur 20 tirages, réglages par défaut. « Évité » indique la distance minimale.

| Essai | Citadine | Berline | Utilitaire | Semi-remorque 40 t |
| --- | --- | --- | --- | --- |
| Voiture à l’arrêt (CCRs), 50 km/h | évité, 3,5 m | évité, 3,5 m | évité, 2,9 m | évité, 5,4 m |
| Voiture lente à 20 km/h (CCRm), 60 km/h | évité, 3,6 m | évité, 3,6 m | évité, 3,1 m | évité, 10,1 m |
| Voiture qui freine (CCRb), 50 km/h | évité, 1,6 m | évité, 1,6 m | évité, 0,6 m | évité, 6,3 m |
| Piéton adulte depuis la droite, 25 % (CPNA), 40 km/h | évité, 3,5 m | évité, 3,5 m | évité, 3,2 m | évité, 7,0 m |
| Piéton qui court depuis la gauche (CPFA), 40 km/h | évité, 3,5 m | évité, 3,5 m | évité, 3,2 m | évité, 10,0 m |
| Enfant masqué depuis la droite (CPNCO), 40 km/h | évité, 3,5 m | évité, 3,5 m | évité, 2,6 m | choc 16 km/h |
| Cycliste depuis la droite (CBNA), 40 km/h | évité, 3,5 m | évité, 3,5 m | évité, 3,2 m | évité, 11,3 m |
| Freinage brutal devant, ACC actif, 90 km/h | évité, 0,4 m | évité, 0,5 m | choc 6 km/h | évité, 3,1 m |

Voiture à l'arrêt sur route sèche usée, AEB seul ou conducteur seul réagissant à la même alerte :

| Voiture à l’arrêt | AEB | Conducteur, 0,75 s | Conducteur, 1,5 s |
| --- | --- | --- | --- |
| 50 km/h | évité, 2,3 m | évité, 3,3 m | choc 34 km/h |
| 80 km/h | choc 18 km/h | choc 25 km/h | choc 58 km/h |
| 110 km/h | choc 47 km/h | choc 56 km/h | choc 83 km/h |

Choix de la fin du freinage :

| Piéton déjà passé, 45 km/h | Vitesse minimale |
| --- | --- |
| Verrouillé jusqu’à l’arrêt | 0 km/h |
| Relâché si le danger disparaît | 13 km/h |

### Météo et nuit

Chaque passage fait varier les seuils, l'adhérence, le conducteur et le bruit des capteurs.

| 30 passages, berline | Chocs | Impact médian |
| --- | --- | --- |
| Enfant masqué, 40 km/h, clair | 0 sur 30 | — |
| Enfant masqué, pluie et nuit | 0 sur 30 | — |
| Enfant masqué, 50 km/h, pluie et nuit | 1 sur 30 | 10 km/h |
| Piéton adulte, 60 km/h, clair | 0 sur 30 | — |
| Piéton adulte, 60 km/h, pluie et nuit | 2 sur 30 | 7 km/h |
| Piéton adulte, 60 km/h, neige | 30 sur 30 | 48 km/h |

**Ces résultats de nuit et sous la pluie sont probablement optimistes.** La baisse de détection par la météo et la nuit est une hypothèse, et aucune mesure de nuit n'a servi à la vérifier. Sur la neige, c'est l'adhérence qui manque, pas la détection.

### Le prix d'un freinage pour rien

Un piéton s'arrête au bord du trottoir et l'AEB freine. Ce que subit la voiture qui suit :

| Suiveur à | AEB verrouillé | AEB qui relâche |
| --- | --- | --- |
| 0,8 s | 19 chocs arrière sur 30 | 0 chocs arrière sur 30 |
| 1,2 s | 19 chocs arrière sur 30 | 0 chocs arrière sur 30 |
| 1,8 s | 0 chocs arrière sur 30 | 0 chocs arrière sur 30 |

Freiner jusqu'à l'arrêt protège si le danger est réel, mais expose à un choc arrière quand il ne l'est pas. Le relâchement lève ce risque dans cet essai. Le résultat dépend du conducteur suiveur, qui est une hypothèse.

### Virages et évitement

| 30 passages, berline | Chocs | Sorties de route | Ligne franchie |
| --- | --- | --- | --- |
| Virage de 400 m à 110 km/h, maintien de voie | 0 sur 30 | 0 sur 30 | 0 sur 30 |
| Virage de 230 m à 110 km/h, maintien de voie | 0 sur 30 | 30 sur 30 | 30 sur 30 |
| … le conducteur reprend le volant à l’alerte | 0 sur 30 | 16 sur 30 | 30 sur 30 |
| … l’ACC ralentit avant | 0 sur 30 | 0 sur 30 | 0 sur 30 |
| Voiture qui mord sur la voie, 100 km/h, freinage seul | 19 sur 30, médiane 11 km/h | 0 sur 30 | 0 sur 30 |
| … évitement dans la voie | 0 sur 30 | 0 sur 30 | 0 sur 30 |
| Voiture à l’arrêt, 110 km/h, freinage seul | 30 sur 30, médiane 23 km/h | 0 sur 30 | 0 sur 30 |
| … évitement par la gauche, voie libre | 0 sur 30 | 0 sur 30 | 30 sur 30 |
| Voiture en face cachée, 110 km/h, freinage seul | 30 sur 30, médiane 30 km/h | 0 sur 30 | 0 sur 30 |
| … évitement par la gauche | 29 sur 30, médiane 146 km/h | 0 sur 30 | 26 sur 30 |

- **Éviter dans sa voie** supprime les chocs quand l'obstacle ne mord que sur le bord.
- **Changer de voie** évite l'obstacle si la gauche est libre. Si une voiture en face est cachée, le choc passe de 30 à 146 km/h : c'est ce que l'interdiction du règlement 79 empêche.
- **Reprendre le volant après l'alerte** ne suffit qu'une fois sur deux dans le virage trop serré. Ralentir avant suffit toujours.

### Balayage de paramètres

Un ou deux paramètres varient sur une plage choisie, et chaque point rejoue l'essai 1, 10 ou 30 fois. Deux axes donnent une carte, un seul donne une courbe avec son intervalle de confiance à 95 % (Wilson). Un clic applique les valeurs du point et rejoue l'essai. Les mêmes tirages servent à tous les points : un écart vient donc du réglage, pas du hasard.

**Une carte sans échec ne suffit pas.** Exemple avec le seuil du freinage maximal, berline, 30 passages :

| Seuil de TTC | Voiture à l'arrêt, 110 km/h : échecs | Piéton qui s'arrête au bord : freinages maximaux pour rien |
| --- | --- | --- |
| 0,8 s | 30 sur 30 | 0 sur 30 |
| 1,1 s | 30 sur 30 | 19 sur 30 |
| 1,4 s | 6 sur 30 | 30 sur 30 |
| 1,8 s | 0 sur 30 | 30 sur 30 |

## D'où viennent les valeurs

Chaque paramètre affiche sa source dans la page. 36 paramètres sur 87 s'appuient au moins en partie sur une source publique. Les 51 autres sont des hypothèses, marquées « hyp. ». Les **seuils de déclenchement** des voitures s'inspirent des délais mesurés par l'AAA, car les constructeurs ne publient pas les leurs. Ceux des camions restent des hypothèses.

| Donnée | Source |
|---|---|
| Moment du freinage, vitesses d'impact | [AAA, 2022](https://newsroom.aaa.com/wp-content/uploads/2022/09/Research-Report-2022-AEB-Evaluation-FINAL-9-26-22.pdf) |
| Distances d'arrêt | essais ADAC, liens dans la page |
| Gains et retard de l'ACC | Gunter et al. (2019), sept voitures mesurées |
| Courbe de pneu | Burckhardt, lue dans un extrait de recherche |
| Capteur radar | Continental ARS540, lu dans un extrait de recherche |
| Alerte, demande minimale, plages de vitesse, limites d'impact | [Règlement ONU 152](https://eur-lex.europa.eu/eli/reg/2024/2497/oj) et [131](https://eur-lex.europa.eu/eli/reg/2025/1329/oj) |
| Configurations d'essai | [Euro NCAP, Frontal Collisions v1.2](https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Crash_Avoidance_Frontal_Collisions_v1_2_220d87e28a.pdf) |
| Temps de suivi, redémarrage, mise en veille de l'ACC | [notice Renault](https://www.user-manual.renault.com/ko/node/22142) |
| Réponse des freins | [Vehicles 7(4):152](https://www.mdpi.com/2624-8921/7/4/152), règlements ONU 13 et 13-H |
| Adhérence | Wong, *Theory of Ground Vehicles*, repris par [hpwizard.com](https://hpwizard.com/tire-friction-coefficient.html) |
| Limites du maintien de voie et de l'évitement | [Règlement ONU 79](https://eur-lex.europa.eu/eli/reg/2025/3/oj) |
| Vitesses au test de l'élan | [km77](https://www.km77.com/revista/engendro-mecanico/el-neumatico-y-la-velocidad-en-la-prueba-de-esquiva/) |
| Adhérence latérale | Car and Driver : [BMW 330i](https://www.bmwblog.com/2019/04/04/nissan-altima-performs-better-than-bmw-3-series-on-skid-pad-per-cd/) cité par BMWBLOG, [SUV compacts](https://news.yahoo.com/tech/comparison-test-2024-compact-suvs-134700326.html) |
| Temps de réaction | Green (2000), [doi:10.1207/STHF0203_2](https://doi.org/10.1207/STHF0203_2), lu dans des résumés |
| Freinage du camion | [DEKRA](https://www.dekra-roadsafety.com/en/braking-distance-reduced-almost-third/), lu dans un extrait de recherche |

La norme ISO 15622 sur l'ACC est payante : ses limites n'ont pas été vérifiées et ne sont pas utilisées.

### Contrôle face au règlement

La page rejoue les vitesses des règlements 152 (M1, N1) ou 131 (N3) et compare la vitesse d'impact aux limites. Les réglages par défaut les respectent tous. Ce contrôle reprend les tableaux de vitesse, pas la procédure d'homologation. Les essais piéton ne sont pas repris pour les utilitaires.

### Vérifications

`test/labo.test.js` compare le moteur à des résultats calculables à la main : distance d'arrêt, plafond de décélération, écart d'équilibre de l'ACC. Il vérifie aussi le verrouillage de l'AEB, la mise en veille, le redémarrage après 3 s et le masquage. Il contrôle enfin les distances d'arrêt et les vitesses d'impact face aux mesures ci-dessus.

`test/virage.test.js` vérifie l'accélération v²/R, l'angle de braquage d'Ackermann corrigé du sous-virage, la géométrie de la route, la symétrie gauche-droite, les limites du règlement 79 et le partage de l'adhérence entre freinage et direction. `test/balayage.test.js` vérifie le balayage. `test/elan.test.js` refait la table de l'élan.

## Limites

- Route plate, une seule courbe par essai.
- La souplesse de dérive, le roulis et tous les seuils de l'évitement sont des hypothèses : aucune mesure publique trouvée.
- L'évitement traite un seul obstacle et ne surveille pas l'angle mort.
- La remorque du semi ne pivote pas : pas de mise en portefeuille ni de balayage en virage.
- Adhérence constante, freins sans échauffement.
- Les autres usagers suivent leur programme sans réagir, sauf le suiveur.
- Les cotes des véhicules masquant l'enfant sont simplifiées par rapport à Euro NCAP.

```sh
npm run labo        # refait les tableaux ci-dessus
```
