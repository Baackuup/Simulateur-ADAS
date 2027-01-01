/* Données du simulateur : sources, paramètres, véhicules, essais. Une valeur sans source publique est marquée H (hypothèse). */
(function (A) {
  'use strict';
  const SOURCES = {
    H: { n: 'Hypothèse', t: 'Ordre de grandeur choisi sans source publique vérifiée. À remplacer par ta valeur.' },
    R152: { n: 'Règlement ONU 152', t: 'Freinage d’urgence automatique des véhicules M1 et N1.', u: 'https://eur-lex.europa.eu/eli/reg/2024/2497/oj' },
    R131: { n: 'Règlement ONU 131', t: 'Freinage d’urgence automatique des véhicules lourds.', u: 'https://eur-lex.europa.eu/eli/reg/2025/1329/oj' },
    AAA: { n: 'AAA (2022), essais AEB de quatre voitures du commerce', t: 'Alerte et début de freinage mesurés à 48 et 64 km/h, 40 essais : tableaux 7 et 11 à 19.', u: 'https://newsroom.aaa.com/wp-content/uploads/2022/09/Research-Report-2022-AEB-Evaluation-FINAL-9-26-22.pdf' },
    GUN: { n: 'Gunter et al. (2019), sept voitures avec ACC', t: 'Gains, retard et temps de suivi identifiés sur route, tableau II.', u: 'https://arxiv.org/pdf/1905.02108' },
    ADAC: { n: 'ADAC Autotest, distances d’arrêt mesurées', t: 'Depuis 100 km/h : Golf 1.5 TSI 36,7 m (pneus toutes saisons), Golf Variant 34,5 m, Peugeot e-3008 34,3 m.', u: 'https://assets.adac.de/image/upload/Autodatenbank/Autotest/at6463-vw-golf-15-tsi-life/vw-golf-15-tsi-life.pdf' },
    BURCK: { n: 'Modèle de pneu de Burckhardt', t: 'Bitume sec 1,2801 / 23,99 / 0,52, mouillé 0,857 / 33,822 / 0,347, neige et glace. Tableau 2 de Mechanics & Industry (2024), lu dans un extrait de recherche.', u: 'https://www.mechanics-industry.org/articles/meca/full_html/2024/01/mi230053/T2.html' },
    ARS: { n: 'Continental ARS540, radar longue portée', t: 'Environ 300 m, ±60°, précision angulaire ±0,1°, mesure toutes les 60 ms. Lu dans un extrait de recherche.', u: 'https://www.continental-automotive.com/en-gl/Passenger-Cars/Autonomous-Mobility/Enablers/Radars/Long-Range-Radar/ARS540' },
    R13H: { n: 'Règlement ONU 13-H', t: 'Freinage des voitures particulières.', u: 'https://eur-lex.europa.eu/eli/reg/2023/401/oj' },
    R13: { n: 'Règlement ONU 13', t: 'Freinage des véhicules lourds.', u: 'https://documents.un.org/doc/undoc/gen/g04/238/76/pdf/g0423876.pdf' },
    NCAP: { n: 'Euro NCAP, Frontal Collisions v1.2 (juillet 2026)', t: 'Vitesses et configurations des essais.', u: 'https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Crash_Avoidance_Frontal_Collisions_v1_2_220d87e28a.pdf' },
    REN: { n: 'Notice Renault, régulateur adaptatif Stop & Go', t: 'Temps de suivi, redémarrage automatique, mise en veille.', u: 'https://www.user-manual.renault.com/ko/node/22142' },
    MDPI: { n: 'Étude AEB expérimentale, Vehicles 7(4):152', t: 'Temps de réponse d’un freinage hydraulique : 0,2 à 0,4 s.', u: 'https://www.mdpi.com/2624-8921/7/4/152' },
    BOSCH: { n: 'Bosch, Multi purpose camera', t: 'Champ horizontal ±60°, portée jusqu’à 300 m.', u: 'https://www.bosch-mobility.com/en/solutions/camera/multi-purpose-camera/' },
    GREEN: { n: 'Green (2000), Transportation Human Factors 2(3)', t: 'Temps de freinage du conducteur : 0,70 à 0,75 s attendu, 1,25 s inattendu, 1,5 s surprise. Valeurs lues dans des résumés, pas dans l’article.', u: 'https://doi.org/10.1207/STHF0203_2' },
    WONG: { n: 'Wong, Theory of Ground Vehicles, 2e éd., p. 26', t: 'Adhérence maximale : bitume sec 0,80 à 0,90, mouillé 0,50 à 0,70, neige tassée 0,20, glace 0,10. Repris par hpwizard.com.', u: 'https://hpwizard.com/tire-friction-coefficient.html' },
    DEKRA: { n: 'DEKRA, essai d’un ensemble articulé de 38,5 t', t: 'Environ 41 m depuis 80 km/h, soit près de 6 m/s². Valeur lue dans un extrait de recherche, la page n’a pas pu être ouverte.', u: 'https://www.dekra-roadsafety.com/en/braking-distance-reduced-almost-third/' },
    R79: { n: 'Règlement ONU 79', t: 'Direction : maintien de voie limité à 3 m/s² et 5 m/s³, évitement d’urgence sans franchir de marquage.', u: 'https://eur-lex.europa.eu/eli/reg/2025/3/oj' },
    SKID: { n: 'Car and Driver, adhérence latérale', t: 'BMW 330i xDrive : 0,89 g, cité par BMWBLOG. SUV compacts : 0,79 à 0,85 g.', u: 'https://www.bmwblog.com/2019/04/04/nissan-altima-performs-better-than-bmw-3-series-on-skid-pad-per-cd/' },
    KM77: { n: 'km77, 127 voitures au test de l’élan', t: 'Vitesses d’entrée réussies sur le tracé ISO 3888-2 : 66 à 83 km/h, 76 en moyenne.', u: 'https://www.km77.com/revista/engendro-mecanico/el-neumatico-y-la-velocidad-en-la-prueba-de-esquiva/' },
    DIM: { n: 'Wikipédia (en), fiches des modèles', t: 'Dimensions : Clio VI, Golf 8, Série 3 G20, 3008 III, Master IV.', u: 'https://en.wikipedia.org/wiki/BMW_3_Series_(G20)' },
    D9653: { n: 'Directive 96/53/CE, annexe I', t: 'Ensemble articulé : 16,50 m et 40 t au maximum.', u: 'https://www.legislation.gov.uk/eudr/1996/53/annex/I' }
  };
  const GROUPS = { aeb: 'Freinage d’urgence (AEB)', acc: 'Régulateur adaptatif (ACC)', dir: 'Direction : voie et évitement', drv: 'Conducteur', sen: 'Capteurs et perception', veh: 'Véhicule' };
  // [clé, groupe, nom, unité, min, max, pas, défaut, source, précision]
  const P = [
    ['aeb', 'aeb', 'AEB actif', '', 0, 1, 1, 1, 'R152', '§5.1 : actif par défaut'],
    ['ttcW', 'aeb', 'Alerte : seuil TTC', 's', 0, 8, .05, 2.4, 'AAA', 'Mesuré entre 1,85 et 2,87 s à 48 km/h, 2,37 s en moyenne. R152 §5.2.1.1 demande au moins 0,8 s avant le freinage d’urgence.'],
    ['ttcP', 'aeb', 'Freinage partiel : seuil TTC', 's', 0, 6, .05, 1.4, 'AAA', 'Freinage mesuré à partir de 0,90 à 1,25 s à 48 km/h (0,15 g atteint).'],
    ['aP', 'aeb', 'Freinage partiel : demande', 'm/s²', 0, 10, .1, 4, 'H', 'R152 impose au moins 5 m/s² pour la phase d’urgence, pas pour ce palier.'],
    ['ttcF', 'aeb', 'Freinage maximal : seuil TTC', 's', 0, 5, .05, 1.1, 'AAA', 'Même mesure. Le rapport ne distingue pas les deux paliers.'],
    ['ttcS', 'aeb', 'Hausse des seuils par tranche de 10 km/h', 's', 0, .5, .01, .07, 'AAA', 'De 48 à 64 km/h, le freinage commence 0,01 à 0,25 s plus tôt selon la voiture, 0,11 s en moyenne.'],
    ['aF', 'aeb', 'Freinage maximal : demande', 'm/s²', 1, 12, .1, 10, 'R152', '§5.2.1.2 : au moins 5,0 m/s². L’adhérence plafonne ensuite.'],
    ['gate', 'aeb', 'Décélération nécessaire minimale', 'm/s²', 0, 9, .1, 1.5, 'H', 'Sous ce besoin, un freinage doux suffit et l’AEB n’intervient pas.'],
    ['etc', 'aeb', 'Tient compte du freinage de la cible', '', 0, 1, 1, 1, 'H', 'Sinon le TTC suppose que la cible garde sa vitesse, et l’AEB réagit tard quand elle freine.'],
    ['marg', 'aeb', 'Marge latérale du couloir', 'm', 0, 1.5, .05, .25, 'H', ''],
    ['vMin', 'aeb', 'Vitesse minimale d’activation', 'km/h', 0, 60, 1, 5, 'R152', '§5.2.1.3 : actif au moins de 10 à 60 km/h. Un freinage commencé se poursuit au-dessous.'],
    ['rel', 'aeb', 'Fin du freinage maximal', '', 0, 1, 1, 0, 'R152', '§5.2.1.2 : le freinage peut s’interrompre si le danger disparaît. Le règlement autorise donc les deux choix.', ['Verrouillé jusqu’à l’arrêt', 'Relâché si le danger disparaît']],
    ['tRel', 'aeb', 'Danger absent avant relâche', 's', 0, 3, .05, .4, 'H', ''],
    ['tHold', 'aeb', 'Maintien des freins après l’arrêt', 's', 0, 10, .1, 2, 'H', ''],
    ['acc', 'acc', 'ACC actif au départ', '', 0, 1, 1, 1, 'REN', 'Ignoré dans les essais où l’ACC est coupé.'],
    ['h', 'acc', 'Temps de suivi', 's', .6, 4, .05, 2, 'REN', 'Quatre réglages : 1,2, 1,6, 2,0 (défaut) et 2,4 s.'],
    ['d0', 'acc', 'Distance à l’arrêt', 'm', 1, 10, .1, 4, 'REN', '« Quelques mètres ». La valeur exacte est une hypothèse.'],
    ['kp', 'acc', 'Gain sur la distance', '1/s²', .01, 1, .001, .05, 'GUN', 'Mesuré entre 0,012 et 0,071.'],
    ['kv', 'acc', 'Gain sur la vitesse relative', '1/s', .05, 3, .01, .2, 'GUN', 'Mesuré entre 0,116 et 0,338, 0,20 en moyenne.'],
    ['tacc', 'acc', 'Retard de la consigne', 's', 0, 3, .05, .65, 'GUN', 'Mesuré entre 0,15 et 0,99 s, 0,66 s en moyenne.'],
    ['accB', 'acc', 'Freinage maximal de l’ACC', 'm/s²', .5, 6, .1, 3, 'REN', 'Jusqu’à un tiers de la capacité de freinage.'],
    ['accA', 'acc', 'Accélération maximale', 'm/s²', .2, 4, .1, 1.5, 'H', ''],
    ['accJ', 'acc', 'Jerk maximal', 'm/s³', .3, 15, .1, 2.5, 'H', 'La norme ISO 15622 fixe une limite, mais son texte est payant : non vérifiée.'],
    ['tAuto', 'acc', 'Redémarrage automatique si arrêt inférieur à', 's', 0, 60, .5, 3, 'REN', 'Environ 3 s, ou 30 s selon l’équipement. Au-delà, il faut presser RES ou accélérer.'],
    ['stat', 'acc', 'Suit une cible jamais vue en mouvement', '', 0, 1, 1, 0, 'REN', 'La notice demande de reprendre la main face à un véhicule arrêté ou très lent.'],
    ['lka', 'dir', 'Maintien au centre de la voie', '', 0, 1, 1, 1, 'R79', 'Fonction ACSF B1, §5.6.2. Coupée, c’est le conducteur qui tient le volant.'],
    ['lkaA', 'dir', 'Accélération latérale maximale du maintien', 'm/s²', .3, 6, .1, 3, 'R79', '§5.6.2.1.3 : 3 m/s² au plus pour une voiture ou un utilitaire, 2,5 pour un véhicule lourd. Au-delà, la voiture élargit.'],
    ['lkaJ', 'dir', 'Jerk latéral maximal du maintien', 'm/s³', .5, 20, .5, 5, 'R79', '§5.6.2.1.3 : 5 m/s³ au plus, en moyenne sur 0,5 s.'],
    ['lkaK', 'dir', 'Rappel vers le centre', '1/s²', .05, 5, .05, .8, 'H', 'Accélération latérale demandée par mètre d’écart.'],
    ['sl', 'dir', 'Bruit sur la position dans la voie', 'm', 0, .5, .01, .04, 'H', 'Écart-type.'],
    ['path', 'dir', 'Trajectoire prévue pour choisir les cibles', '', 0, 1, 1, 1, 'H', 'Avec le lacet seul, une voiture garée à l’extérieur d’un virage semble être sur la route avant l’entrée.', ['Vitesse de lacet seule', 'Marquage vu par la caméra']],
    ['pathR', 'dir', 'Portée de lecture du marquage', 'm', 5, 150, 5, 60, 'H', 'Au-delà, la courbure vue est prolongée.'],
    ['vc', 'dir', 'L’ACC ralentit avant un virage', '', 0, 1, 1, 0, 'H', 'Selon les modèles.'],
    ['vcA', 'dir', 'Accélération latérale visée en virage', 'm/s²', .5, 6, .1, 2.5, 'H', ''],
    ['aes', 'dir', 'Évitement d’urgence par la direction', '', 0, 2, 1, 0, 'R79', '§5.1.6.2.3 : l’évitement ne doit pas franchir de marquage. Le dernier choix sort donc du règlement.', ['Coupé', 'En restant dans sa voie', 'Par la voie de gauche (hors règlement 79)']],
    ['aesA', 'dir', 'Évitement : accélération latérale', 'm/s²', 1, 10, .1, 6, 'H', ''],
    ['aesM', 'dir', 'Évitement : marge avec l’obstacle', 'm', 0, 1.5, .05, .6, 'H', 'Réduite, jusqu’à 0,1 m, si la voie est trop étroite.'],
    ['aesN', 'dir', 'Freinage jugé possible', 'm/s²', 2, 12, .1, 8.5, 'H', 'L’évitement ne part que si ce freinage ne suffit plus.'],
    ['aesB', 'dir', 'Freinage gardé pendant l’évitement', 'm/s²', 0, 10, .1, 1, 'H', 'Freiner prend de l’adhérence à la direction.'],
    ['drv', 'drv', 'Réaction du conducteur', '', 0, 2, 1, 0, 'H', 'Les essais réglementaires excluent l’intervention du conducteur.', ['Aucune, comme en essai', 'Freine à l’alerte', 'Attentif à la route']],
    ['tr', 'drv', 'Temps de réaction', 's', .2, 4, .05, 1.25, 'GREEN', '0,75 s attendu, 1,25 s inattendu, 1,5 s surprise.'],
    ['drvB', 'drv', 'Freinage du conducteur', 'm/s²', 1, 10, .1, 6, 'H', ''],
    ['tped', 'drv', 'Montée de l’effort au pied', 's', .05, 1.5, .05, .3, 'H', 'De 0 à l’effort choisi, après le temps de réaction.'],
    ['re', 'drv', 'Reprend la route après l’AEB', '', 0, 1, 1, 1, 'H', 'Le conducteur redémarre et réarme l’ACC. Sinon le véhicule reste arrêté.'],
    ['tRe', 'drv', 'Délai avant reprise, voie libre', 's', 0, 20, .1, 2, 'H', ''],
    ['cam', 'sen', 'Caméra active', '', 0, 1, 1, 1, 'BOSCH', ''],
    ['camR', 'sen', 'Caméra : portée sur véhicule', 'm', 5, 300, 5, 150, 'BOSCH', 'Jusqu’à 300 m annoncés. 150 m retenus par prudence (hypothèse).'],
    ['camP', 'sen', 'Caméra : portée sur piéton', 'm', 5, 200, 5, 80, 'H', ''],
    ['camF', 'sen', 'Caméra : demi-champ horizontal', '°', 5, 90, 1, 60, 'BOSCH', '±60°'],
    ['rad', 'sen', 'Radar actif', '', 0, 1, 1, 1, 'H', ''],
    ['radR', 'sen', 'Radar : portée sur véhicule', 'm', 5, 350, 5, 200, 'ARS', 'Environ 300 m annoncés. 200 m retenus (hypothèse).'],
    ['radP', 'sen', 'Radar : portée sur piéton', 'm', 5, 200, 5, 60, 'H', ''],
    ['radF', 'sen', 'Radar : demi-champ horizontal', '°', 3, 90, 1, 60, 'ARS', '±60°'],
    ['radS', 'sen', 'Radar : détection d’une cible immobile', '%', 0, 100, 5, 60, 'H', 'Un objet arrêté se confond avec les ponts, plaques et glissières.'],
    ['pd', 'sen', 'Taux de détection par cycle', '%', 5, 100, 1, 95, 'H', 'Par capteur, à courte distance. Le taux tombe à la moitié à la portée indiquée, et les pertes durent plusieurs cycles.'],
    ['cyc', 'sen', 'Période de mesure', 'ms', 10, 200, 10, 60, 'ARS', '60 ms'],
    ['lat', 'sen', 'Latence capteur et calcul', 'ms', 0, 600, 10, 100, 'H', 'Seul « temps de réaction » du système, avec la confirmation et les freins.'],
    ['nc', 'sen', 'Détections pour confirmer', '', 1, 20, 1, 3, 'H', 'Tous capteurs confondus. Un cycle manqué est toléré.'],
    ['two', 'sen', 'L’AEB exige l’accord des deux capteurs', '', 0, 1, 1, 0, 'H', 'Moins de fausses alertes, mais confirmation plus tardive.'],
    ['sx', 'sen', 'Radar : bruit de distance', 'm', 0, 5, .05, .3, 'H', 'Écart-type.'],
    ['camE', 'sen', 'Caméra : erreur de distance à 50 m', '%', 0, 40, 1, 6, 'H', 'Écart-type. L’erreur croît avec le carré de la distance.'],
    ['ang', 'sen', 'Radar : bruit angulaire', '°', 0, 3, .05, .2, 'ARS', '±0,1° annoncé pour un radar haut de gamme.'],
    ['sy', 'sen', 'Caméra : bruit latéral', 'm', 0, 1, .01, .08, 'H', 'Écart-type à courte distance.'],
    ['sv', 'sen', 'Bruit de vitesse radar', 'm/s', 0, 2, .01, .1, 'H', 'Écart-type.'],
    ['m', 'veh', 'Masse en charge', 'kg', 600, 44000, 10, 1700, 'H', ''],
    ['len', 'veh', 'Longueur', 'm', 2, 18.75, .01, 4.71, 'DIM', ''],
    ['wid', 'veh', 'Largeur', 'm', 1.2, 2.6, .01, 1.83, 'DIM', ''],
    ['fb', 'veh', 'Force de freinage maximale', 'kN', 3, 500, .5, 23, 'H', 'Plafond des freins. Au-dessous, c’est l’adhérence qui limite.'],
    ['eta', 'veh', 'Qualité des pneus', '%', 30, 130, 1, 97, 'ADAC', '100 % : le pneu atteint l’adhérence affichée de la route. Calé sur les distances d’arrêt de l’ADAC.'],
    ['wb', 'veh', 'Empattement', 'm', 1.8, 12, .01, 2.85, 'H', ''],
    ['hcg', 'veh', 'Hauteur du centre de gravité', 'm', .3, 2.5, .01, .55, 'H', ''],
    ['wf', 'veh', 'Charge sur l’essieu avant', '%', 20, 75, 1, 52, 'AAA', '48,5 à 54,9 % sur quatre SUV chargés pour l’essai.'],
    ['pit', 'veh', 'Tangage au freinage', '°/g', 0, 6, .1, 2, 'H', 'Angle de plongée, une fois établi.'],
    ['fp', 'veh', 'Fréquence propre de tangage', 'Hz', .5, 4, .1, 1.5, 'H', ''],
    ['tw', 'veh', 'Voie (écart entre les roues)', 'm', 1.2, 2.3, .01, 1.58, 'H', 'Avec la hauteur du centre de gravité, fixe le seuil de renversement.'],
    ['ky', 'veh', 'Adhérence latérale, en part de la longitudinale', '%', 40, 120, 1, 80, 'SKID', 'Calée sur 0,89 g, mesuré sur un cercle de 300 pieds avec une BMW 330i xDrive.'],
    ['dF', 'veh', 'Dérive de l’essieu avant', '°/g', 1, 14, .1, 5.2, 'H', 'Souplesse des pneus et de la suspension. Plus grande qu’à l’arrière : voiture sous-vireuse.'],
    ['dR', 'veh', 'Dérive de l’essieu arrière', '°/g', 1, 14, .1, 3.4, 'H', ''],
    ['rol', 'veh', 'Roulis', '°/g', 0, 12, .1, 4, 'H', ''],
    ['dlr', 'veh', 'Vitesse de braquage des roues', '°/s', 2, 80, 1, 30, 'H', 'Limite de la direction assistée commandée par le système.'],
    ['rat', 'veh', 'Démultiplication de la direction', '', 8, 30, .1, 15, 'H', 'Angle au volant divisé par angle des roues.'],
    ['esc', 'veh', 'Contrôle de stabilité (ESC)', '', 0, 1, 1, 1, 'H', ''],
    ['tb', 'veh', 'Temps mort des freins', 's', 0, 1, .01, .1, 'MDPI', 'Temps mort et montée : 0,2 à 0,4 s au total.'],
    ['tm', 'veh', 'Montée en pression, de 0 à 10 m/s²', 's', .02, 1.5, .01, .25, 'MDPI', 'R13 et R13-H limitent la réponse totale à 0,6 s.'],
    ['pw', 'veh', 'Puissance', 'kW', 20, 600, 1, 135, 'H', ''],
    ['cda', 'veh', 'Traînée SCx', 'm²', .3, 10, .01, .6, 'H', ''],
    ['crr', 'veh', 'Résistance au roulement', '', .003, .05, .001, .012, 'H', '']
  ].map(([k, g, n, u, min, max, step, def, src, note, opts]) => ({ k, g, n, u, min, max, step, def, src, note, opts, bool: max === 1 && step === 1 && !opts }));
  const dimS = { len: 'DIM', wid: 'DIM' };
  const VEHICLES = {
    citadine: { n: 'Citadine', cat: 'M1', color: '#1d63d8', p: { m: 1300, len: 4.12, wid: 1.77, wb: 2.59, wf: 58, hcg: .54, fb: 17.5, pw: 75, cda: .65, tw: 1.5 }, s: dimS, d: 'Gabarit Clio VI' },
    compacte: { n: 'Compacte', cat: 'M1', color: '#1d63d8', p: { m: 1500, len: 4.28, wid: 1.79, wb: 2.64, wf: 57, hcg: .54, fb: 20, pw: 110, cda: .62, tw: 1.54 }, s: { ...dimS, m: 'DIM', wb: 'DIM', wf: 'H' }, d: 'Gabarit Golf 8' },
    berline: { n: 'Berline', cat: 'M1', color: '#1d63d8', p: {}, s: { ...dimS, m: 'DIM' }, d: 'Gabarit Série 3 G20' },
    suv: { n: 'SUV', cat: 'M1', color: '#1d63d8', p: { m: 1850, len: 4.54, wid: 1.89, wb: 2.74, wf: 55, hcg: .65, fb: 25, pw: 120, cda: .75, tw: 1.59, ky: 75, rol: 5 }, s: dimS, d: 'Gabarit 3008 III' },
    utilitaire: { n: 'Utilitaire', cat: 'N1', color: '#1d63d8', p: { m: 2800, len: 5.58, wid: 2.08, wb: 3.63, wf: 48, hcg: .85, fb: 30, eta: 88, pw: 110, cda: 1.6, tm: .35, tw: 1.75, ky: 78, aesA: 4.5, dF: 6, dR: 4.5, rol: 6 }, s: { len: 'DIM' }, d: 'Gabarit Master IV L2' },
    porteur: { n: 'Camion porteur 19 t', cat: 'N3', color: '#1d63d8', p: { m: 16000, len: 9.5, wid: 2.55, wb: 5.6, wf: 35, hcg: 1.4, pit: 1, fp: 1.2, fb: 100, eta: 68, tw: 2.05, ky: 80, dF: 6.5, dR: 5, rol: 6, dlr: 18, rat: 19, lkaA: 2.5, aesA: 3, pw: 210, cda: 5.2, crr: .007, tb: .2, tm: .6, ttcW: 3.9, ttcP: 2.9, ttcF: 2.2, ttcS: .1, aF: 7, gate: 1, accB: 2, accA: .8 }, s: { tb: 'R13', tm: 'R13', eta: 'WONG' }, d: 'Freins pneumatiques' },
    semi: { n: 'Semi-remorque 40 t', cat: 'N3', color: '#1d63d8', p: { m: 38500, len: 16.5, wid: 2.55, wb: 9, wf: 40, hcg: 1.7, pit: .8, fp: 1.1, fb: 231, eta: 68, tw: 2.05, ky: 80, dF: 6.5, dR: 5.5, rol: 6, dlr: 18, rat: 19, lkaA: 2.5, aesA: 3, pw: 340, cda: 5.8, crr: .006, tb: .2, tm: .6, ttcW: 3.9, ttcP: 2.9, ttcF: 2.2, ttcS: .1, aF: 7, gate: 1, accB: 2, accA: .6 }, s: { m: 'DEKRA', fb: 'DEKRA', len: 'D9653', eta: 'WONG', tb: 'R13', tm: 'R13' }, d: '231 kN pour 38,5 t, soit 6 m/s²' }
  };
  const KINDS = { car: { n: 'Voiture', l: 4.3, w: 1.8 }, truck: { n: 'Camion', l: 12, w: 2.5 }, moto: { n: 'Moto', l: 2.1, w: .8 }, bike: { n: 'Vélo', l: 1.8, w: .5, vru: 1 }, adult: { n: 'Piéton adulte', l: .5, w: .5, vru: 1 }, child: { n: 'Piéton enfant', l: .4, w: .4, vru: 1 }, block: { n: 'Obstacle fixe', l: 1.5, w: 1.8 } };
  const ROADS = { piste: ['Piste d’essai sèche', 1.0, 'R152', '§2.14 : au moins 0,9 ou 1,017 selon le pneu de mesure'], bitume: ['Bitume sec, bon revêtement', 1.17, 'BURCK', 'Maximum de la courbe'], sec: ['Route sèche usée', .85, 'WONG', '0,80 à 0,90'], humide: ['Bitume mouillé, bon revêtement', .8, 'BURCK', 'Maximum de la courbe'], mouille: ['Route mouillée', .6, 'WONG', '0,50 à 0,70'], neige: ['Neige tassée', .2, 'WONG', ''], glace: ['Glace', .1, 'WONG', ''] };
  /* Acteur : d = distance initiale (du : 's' = secondes à la vitesse de l'ego, 'm' = mètres), y = position latérale (m, >0 à gauche),
   * v = vitesse (km/h), ev = changements de vitesse { t, v, a }, lat = changement de voie { t, y, dur },
   * cross = traversée { side: -1 droite / 1 gauche, vy km/h, imp % de la largeur, y0 m, stop : s'arrête à cette distance du flanc (m) }. */
  const car = o => ({ kind: 'car', d: 5, du: 's', y: 0, v: 0, ev: [], lat: null, cross: null, opp: 0, ...o }), ped = o => car({ kind: 'adult', ...o });
  const T = (n, g, d, v, actors, o = {}) => ({ n, g, d, v, vset: v, acc: 0, road: 'piste', mu: 1, fog: 100, wx: 'clair', night: 0, rear: 0, slope: 0, cR: 0, cDir: 1, cS: 60, cT: 40, cL: 0, cB: 0, dur: 14, actors, ...o });
  const B = { acc: 1, road: 'bitume', mu: 1.17 };
  const parked = (d, y = -2.75) => car({ d, du: 'm', y });
  const TESTS = {
    ccrs: T('Voiture à l’arrêt (CCRs)', 'Euro NCAP', 'AEB noté de 10 à 50 km/h, alerte seule de 60 à 80 km/h.', 50, [car({ d: 5 })], { src: 'NCAP' }),
    ccrm: T('Voiture lente à 20 km/h (CCRm)', 'Euro NCAP', 'AEB noté de 30 à 130 km/h. Cible à 20 km/h jusqu’à 80 km/h, puis plus rapide.', 60, [car({ d: 5, v: 20 })], { src: 'NCAP' }),
    ccrb: T('Voiture qui freine (CCRb)', 'Euro NCAP', 'Même vitesse, 1,0 s d’écart, cible à −4 m/s².', 50, [car({ d: 1, v: 50, ev: [{ t: 2, v: 0, a: 4 }] })], { src: 'NCAP', same: 1 }),
    cpna25: T('Piéton adulte depuis la droite, 25 % (CPNA)', 'Euro NCAP', 'Marche à 5 km/h, impact visé à 25 % de la largeur.', 40, [ped({ d: 5, cross: { side: -1, vy: 5, imp: 25, y0: 5, stop: null } })], { src: 'NCAP' }),
    cpna75: T('Piéton adulte depuis la droite, 75 % (CPNA)', 'Euro NCAP', 'Marche à 5 km/h, impact visé à 75 % de la largeur.', 40, [ped({ d: 5, cross: { side: -1, vy: 5, imp: 75, y0: 5, stop: null } })], { src: 'NCAP' }),
    cpfa: T('Piéton qui court depuis la gauche (CPFA)', 'Euro NCAP', 'Court à 8 km/h, impact visé à 50 %.', 40, [ped({ d: 5, cross: { side: 1, vy: 8, imp: 50, y0: 6, stop: null } })], { src: 'NCAP' }),
    cpnco: T('Enfant masqué depuis la droite (CPNCO)', 'Euro NCAP', '5 km/h, derrière deux véhicules garés. Les cotes du masque sont simplifiées.', 40, [ped({ kind: 'child', d: 60, du: 'm', cross: { side: -1, vy: 5, imp: 50, y0: 4, stop: null } }), parked(54.5), parked(49.5)], { src: 'NCAP' }),
    cpla: T('Piéton qui marche dans la voie (CPLA)', 'Euro NCAP', 'Marche à 5 km/h dans le même sens.', 50, [ped({ d: 5, v: 5 })], { src: 'NCAP' }),
    cbna: T('Cycliste depuis la droite (CBNA)', 'Euro NCAP', 'Roule à 15 km/h, impact visé à 50 %.', 40, [ped({ kind: 'bike', d: 5, cross: { side: -1, vy: 15, imp: 50, y0: 12, stop: null } })], { src: 'NCAP' }),
    sgc: T('Arrêt court en file', 'Usage', 'La file repart juste après l’arrêt : l’ACC repart seul.', 50, [car({ d: 2.6, v: 50, ev: [{ t: 3, v: 0, a: 2 }, { t: 16.5, v: 50, a: 1.5 }] })], { acc: 1, same: 1, dur: 34, road: 'bitume', mu: 1.17 }),
    sgl: T('Arrêt long en file', 'Usage', 'La voiture de devant s’arrête longtemps : l’ACC attend le conducteur.', 50, [car({ d: 2.6, v: 50, ev: [{ t: 3, v: 0, a: 2 }, { t: 22, v: 50, a: 1.5 }] })], { acc: 1, same: 1, dur: 44, road: 'bitume', mu: 1.17 }),
    urg: T('Freinage brutal devant, ACC actif', 'Usage', 'L’ACC ne suffit plus, l’AEB prend le relais, puis l’ACC se met en veille.', 90, [car({ d: 2, v: 90, ev: [{ t: 3, v: 0, a: 7 }, { t: 14, v: 90, a: 2 }] })], { acc: 1, same: 1, dur: 40, road: 'bitume', mu: 1.17 }),
    cutin: T('Queue de poisson', 'Usage', 'Une voiture plus lente se rabat devant, à moins d’une seconde.', 90, [car({ d: 28, du: 'm', y: 3.5, v: 70, lat: { t: .5, y: 0, dur: 2 } })], { acc: 1, dur: 25, road: 'bitume', mu: 1.17 }),
    passe: T('Piéton déjà passé', 'Usage', 'Le piéton dégage la voie juste avant : montre l’effet du choix de fin de freinage.', 45, [ped({ d: 5, cross: { side: -1, vy: 7, imp: 96, y0: 5, stop: null } })], { acc: 1, dur: 26, road: 'bitume', mu: 1.17 }),
    bord: T('Piéton qui s’arrête au bord', 'Usage', 'Aucun danger réel : tout freinage est injustifié.', 50, [ped({ d: 5, cross: { side: -1, vy: 5, imp: 50, y0: 5, stop: .7 } })], { acc: 1, dur: 18, road: 'bitume', mu: 1.17 }),
    vir: T('Virage ordinaire', 'Virages', 'Rayon 400 m. Le maintien de voie reste sous sa limite de 3 m/s².', 110, [], { ...B, cR: 400, cT: 70, dur: 14 }),
    virs: T('Virage trop serré pour le système', 'Virages', 'Rayon 230 m à 110 km/h : il faudrait 4 m/s², le système s’arrête à 3. Sans conducteur, la voiture élargit.', 110, [], { ...B, cR: 230, cT: 60, dur: 12 }),
    virn: T('Virage sur neige', 'Virages', 'Rayon 120 m. C’est l’adhérence qui manque, pas l’assistance.', 60, [], { acc: 1, road: 'neige', mu: .2, wx: 'neige', cR: 120, cT: 35, dur: 14 }),
    virb: T('Voiture arrêtée en plein virage', 'Virages', 'Rayon 150 m. Le système doit savoir que la voiture est dans sa voie.', 70, [car({ d: 125, du: 'm' })], { ...B, acc: 0, cR: 150, cT: 40, cS: 40 }),
    virp: T('Voiture garée à l’extérieur du virage', 'Virages', 'Aucun danger : tout freinage est injustifié. A lit le marquage, B ne se fie qu’à la vitesse de lacet.', 60, [car({ d: 82, du: 'm', y: -3.1 })], { ...B, acc: 0, cR: 120, cT: 12, cS: 55, dur: 12, cmp: [{ path: 1 }, { path: 0 }] }),
    evi: T('Bouchon révélé par un camion', 'Évitement', 'Le camion change de voie et découvre une voiture arrêtée. A freine seulement, B évite aussi.', 110, [car({ d: 128, du: 'm' }), car({ kind: 'truck', d: 1.1, v: 110, lat: { t: .3, y: 3.5, dur: 1.9 } })], { ...B, acc: 0, dur: 12, same: 1, cmp: [{ aes: 0 }, { aes: 2 }] }),
    evf: T('Même obstacle, voiture en face visible', 'Évitement', 'La voie de gauche est occupée : B renonce à éviter et freine.', 100, [car({ d: 96, du: 'm' }), car({ kind: 'truck', d: 1.1, v: 100, lat: { t: .2, y: 3.5, dur: 1.9 } }), car({ d: 240, du: 'm', y: 3.5, v: 80, opp: 1 })], { ...B, acc: 0, dur: 10, same: 1, cmp: [{ aes: 0 }, { aes: 2 }] }),
    evc: T('Même obstacle, voiture en face cachée', 'Évitement', 'Le camion cache encore la voiture d’en face quand B décide. Franchir la ligne transforme un choc en choc frontal : le règlement 79 l’interdit.', 110, [car({ d: 88, du: 'm' }), car({ kind: 'truck', d: 1.1, v: 110, lat: { t: .2, y: 3.5, dur: 1.9 } }), car({ d: 240, du: 'm', y: 3.5, v: 80, opp: 1 })], { ...B, acc: 0, dur: 10, same: 1, cmp: [{ aes: 0 }, { aes: 2 }] }),
evp: T('Voiture mal garée qui mord sur la voie', 'Évitement', 'Découverte tard derrière un camion. Le système se décale sans franchir de ligne, comme l’exige le règlement 79.', 100, [car({ d: 100, du: 'm', y: -1.65 }), car({ kind: 'truck', d: 1.1, v: 100, lat: { t: .3, y: 3.5, dur: 1.9 } })], { ...B, acc: 0, dur: 11, same: 1, cmp: [{ aes: 0 }, { aes: 1 }] })
  };
  // Vitesse d'impact relative maximale admise (km/h), véhicule en ordre de marche. [vitesse, limite]
  const LIMITS = {
    M1: { src: 'R152', car: [[10, 0], [20, 0], [30, 0], [40, 0], [42, 0], [45, 15], [50, 25], [55, 30], [60, 35]], ped: [[20, 0], [30, 0], [40, 0], [42, 0], [45, 15], [50, 25], [55, 30], [60, 35]], aMin: 5 },
    N1: { src: 'R152', car: [[10, 0], [20, 0], [30, 0], [40, 0], [42, 0], [45, 15], [50, 25], [55, 30], [60, 35]], ped: null, aMin: 5 },
    N3: { src: 'R131', car: [[10, 0], [20, 0], [30, 0], [40, 0], [50, 0], [60, 0], [70, 0], [80, 28], [90, 42]], ped: [[20, 0], [26, 13], [30, 18], [40, 29], [50, 39], [60, 49]], aMin: 4 }
  };
  // Essais AAA 2022 : moyennes des passages où le freinage n'a pas été interrompu. [alerte TTC s, freinage TTC s, décélération moyenne g, impact mph, écart ft, passages retenus]
  // Écartés : CR-V, passages 2 et 4 à 48 km/h et 2 à 4 à 64 km/h (freins relâchés avant l'arrêt) ; RAV4, passage 3 à 64 km/h (choc à 32 mph).
  const mph = 1.609344, ft = .3048, lb = .45359237, AAA = [
    ['Chevrolet Equinox', 3754, 2062, [2.870, .899, .774, 1.3, 1.0, 5], [2.945, .956, .607, 22.5, 0, 5]],
    ['Ford Explorer', 4719, 2290, [1.845, 1.056, .823, 0, 7.0, 5], [2.043, 1.069, .845, 8.2, 0, 5]],
    ['Honda CR-V', 4019, 2189, [2.212, 1.190, .701, 0, 7.1, 3], [2.482, 1.473, .702, 0, 9.25, 2]],
    ['Toyota RAV4', 3822, 2088, [2.572, 1.250, .522, 0, 4.5, 5], [2.599, 1.395, .593, 0, 3.2, 4]]
  ].map(([n, m, f, a, b]) => ({ n, m: Math.round(m * lb), wf: Math.round(f / m * 100), runs: [a, b].map(([w, t, g, i, s, k], j) => ({ v: (j ? 40 : 30) * mph, ttcW: w, ttcB: t, g, hit: i * mph, gap: s * ft, k })) }));
  const ADAC = [['VW Golf 1.5 TSI, toutes saisons', 1800, 36.7], ['VW Golf Variant, pneus été', 1536, 34.5], ['Peugeot e-3008, pneus été', 2194, 34.3]];
  // Meteo : facteurs de portée [caméra véhicule, caméra piéton, radar]. Ordres de grandeur, sans source publique.
  const WX = { clair: ['Clair', 1, 1, 1], pluie: ['Pluie', .7, .65, .85], brouillard: ['Brouillard', .35, .35, .95], neige: ['Chute de neige', .5, .5, .75] }, NIGHT = [.8, .5, 1];
  // Test de l'élan simulé (km/h à l'entrée) et adhérence latérale (g), réglages par défaut : calcul long, refait et vérifié par les tests.
  const ELK = { citadine: [72, 0.88], compacte: [75, 0.88], berline: [76, 0.89], suv: [76, 0.83], utilitaire: [67, 0.79] };
  const defaults = id => ({ ...Object.fromEntries(P.map(p => [p.k, p.def])), ...VEHICLES[id].p });
  const srcOf = (id, p) => id && VEHICLES[id].p[p.k] !== undefined ? VEHICLES[id].s[p.k] || (p.g === 'veh' ? 'H' : p.src) : id && VEHICLES[id].s[p.k] || p.src;
  A.labo = { AAA, ADAC, ELK, WX, NIGHT, SOURCES, GROUPS, PARAMS: P, VEHICLES, KINDS, ROADS, TESTS, LIMITS, defaults, srcOf };
  if (typeof module !== 'undefined') module.exports = A;
})(typeof module !== 'undefined' ? require('../projects') : self.ADAS);
