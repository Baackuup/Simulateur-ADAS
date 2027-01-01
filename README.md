# ADAS

Un simulateur d'essais de freinage d'urgence, de régulateur adaptatif, de maintien de voie et d'évitement, six bancs d'essai interactifs, et un trajet de découverte.

- **[Le simulateur](labo/README.md)** : vue 3D, 87 paramètres avec leur source ou leur statut d'hypothèse, 24 essais modifiables, 7 véhicules, comparaison à des mesures réelles, courbes synchronisées, balayage de paramètres et comparaison de deux réglages.
- **Les bancs d'essai** : on règle un système, puis une recherche adverse trouve le scénario le plus plausible qui le met en échec et le rejoue.
- **[Le trajet découverte](simulateur/README.md)** : pour tous publics, on coupe une fonction et on voit quelle étape échoue.

*English summary: an AEB, ACC, lane-keeping and evasive-steering test simulator with sourced parameters, an editable scenario library inspired by Euro NCAP, synchronised plots and A/B comparison, plus six interactive test benches for driver-assistance functions. Each bench searches for the most plausible failing scenario (FORM design point) and estimates failure probabilities by importance sampling. Plain JavaScript, no dependencies. Interface and docs are in French.*

![Simulateur : obstacle révélé par un camion, deux réglages comparés](labo/capture.png)

## Projets

| Projet | Échecs opposés | Ce qu'on y apprend |
|---|---|---|
| [Freinage d'urgence](projects/aeb/README.md) | choc, freinage fantôme | Au-delà de 1,8 s, freiner plus tôt n'évite plus de chocs |
| [Régulateur de distance](projects/acc/README.md) | bouchon fantôme, queue de poisson | Mieux réagir à la vitesse permet de rouler plus près |
| [Maintien de voie](projects/voie/README.md) | sortie de voie, louvoiement | La sortie survient bien avant la limite d'adhérence |
| [Fusion de capteurs](projects/fusion/README.md) | obstacle manqué, fausse détection | Une erreur qui dure pèse plus que deux erreurs simultanées |
| [Prédiction de piétons](projects/prediction/README.md) | traversée surprise, fausse alerte | La position seule ne suffit pas à lire une intention |
| [Freiner ou éviter](projects/trajectoire/README.md) | choc, croisement dangereux | Supposer trop peu d'adhérence augmente les chocs |

Ces conclusions valent dans des modèles simplifiés, avec des hypothèses choisies à la main. La méthode est détaillée dans [l'article sur le freinage d'urgence](projects/aeb/README.md#la-méthode).

## Démarrer

Aucune installation : il faut Python 3 (ou un autre serveur statique) pour l'interface, et Node.js 20 ou plus pour la ligne de commande et les tests.

```sh
python3 -m http.server                    # interface : http://localhost:8000
node cli.js                               # liste des projets et de leurs paramètres
node cli.js aeb --ttc 1.6 --lag 0.2       # analyse d'un réglage
node cli.js acc --odd odd.json --json     # autres hypothèses, sortie JSON
npm test
```

L'interface utilise un Web Worker, elle ne s'ouvre donc pas directement en `file://`. Le fichier `odd.json` remplace tout ou partie des hypothèses (moyenne `mu`, écart-type `sd`, bornes `lo` et `hi`) :

```json
{ "v0": { "mu": 80, "sd": 5 } }
```

## Organisation

| Chemin | Contenu |
|---|---|
| `core/core.js` | hasard, filtre de Kalman, recherche adverse, estimation des probabilités |
| `core/draw.js` | primitives de dessin |
| `projects/<projet>/model.js` | paramètres, hypothèses et simulation |
| `projects/<projet>/scene.js` | animation et textes |
| `projects/<projet>/README.md` | article |
| `labo/` | simulateur d'essais : données et sources, véhicule, moteur, vue 3D, page et article |
| `vendor/` | three.js r159 (licence MIT), pour la vue 3D |
| `simulateur/` | trajet découverte : moteur, dessin, commandes et article |
| `index.html`, `app.js`, `worker.js`, `style.css` | interface commune |
| `test/` | vérifications communes, et chaque modèle face à un résultat théorique |
| `scripts/` | expériences et figures des articles |

## Ajouter un projet

Un modèle déclare ses paramètres (`system`), ses hypothèses (`odd`), deux types d'échec (`kinds`) et une fonction :

```js
simulate(kind, scenario, sys, seed, trace) // -> { fail, tEnd, log }
```

La recherche, les probabilités, l'interface et la ligne de commande s'appliquent sans autre code. Il reste à écrire la scène et à ajouter le projet à `projects/index.js`, `worker.js` et `index.html`.

## Reproduire les résultats

```sh
npm run experiments            # tous les projets, moins d'une minute sur 4 cœurs
npm run experiments -- acc     # un seul
npm run figures
npm run labo                   # tableaux du simulateur
npm run trips                  # statistiques du trajet découverte
```

Les tirages sont à graine fixe : deux exécutions donnent les mêmes nombres.

## Limites

Ce dépôt aide à raisonner sur des réglages. Il ne valide aucun système réel et ne doit pas servir à une décision de sécurité. Les limites propres à chaque modèle figurent dans son article.

## Licence

[MIT](LICENSE)
