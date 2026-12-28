# Point de rupture

[![tests](../../actions/workflows/tests.yml/badge.svg)](../../actions/workflows/tests.yml)

Banc d'essai d'un freinage d'urgence autonome (AEB) face à un piéton masqué. On règle le système, puis une recherche adverse trouve le scénario le plus probable qui le met en échec, par choc ou par freinage fantôme, et le rejoue.

*English summary: an interactive test bench for pedestrian automatic emergency braking. It searches for the most likely failing scenario (FORM design point), then estimates failure probability by importance sampling. Plain JavaScript, no dependencies. Interface and docs are in French.*

![Vue de dessus d'un choc au point de rupture, avec sa distance et sa probabilité](docs/capture.png)

La méthode, les résultats et leurs limites sont détaillés dans [l'article technique](docs/article.md).

## Démarrer

Aucune installation : il faut Python 3 (ou tout autre serveur statique) pour l'interface, et Node.js 20 ou plus pour la ligne de commande et les tests.

```sh
python3 -m http.server      # interface : http://localhost:8000
node cli.js                 # analyse du réglage par défaut
npm test
```

L'interface utilise un Web Worker, elle ne s'ouvre donc pas directement en `file://`.

## Ligne de commande

```sh
node cli.js --ttc 1.6 --lag 0.2 --json
node cli.js --odd odd.json
```

| Option | Rôle | Défaut |
|---|---|---|
| `--ttc` | seuil de déclenchement, temps avant collision (s) | 1,4 |
| `--conf` | images de confirmation, à 20 Hz | 4 |
| `--margin` | marge latérale du couloir surveillé (m) | 0,3 |
| `--range` | portée du capteur (m) | 70 |
| `--ang` | bruit angulaire, 1 σ (°) | 0,5 |
| `--lag` | montée en pression des freins (s) | 0,35 |
| `--amax` | décélération maximale (m/s²) | 9 |
| `--odd` | fichier JSON qui surcharge les hypothèses de circulation | |
| `--json` | sortie JSON | |

Exemple de fichier `odd.json` (moyenne `mu`, écart-type `sd`, bornes `lo` et `hi`) :

```json
{ "v0": { "mu": 32, "sd": 5 }, "gap": { "mu": 5 } }
```

Les paramètres disponibles sont décrits par la constante `ODD` de [`engine.js`](engine.js).

## Organisation

| Fichier | Contenu |
|---|---|
| `engine.js` | simulation, suivi de Kalman, recherche adverse, estimation des probabilités |
| `index.html`, `style.css`, `app.js`, `worker.js` | interface |
| `cli.js` | ligne de commande |
| `test/` | tests |
| `scripts/` | expériences et figures de l'article |

`attack()` accepte n'importe quel critère d'échec par `opt.fail(z)`, où `z` est un vecteur de variables normales centrées réduites :

```js
const E = require('./engine.js');
E.attack('hit', E.DEFAULT_SYS, E.ODD, { fail: z => z[0] - z[2] > 3 }).beta; // ≈ 2,12
```

## Reproduire les résultats

```sh
npm run experiments   # écrit docs/results.json, environ 10 s sur 4 cœurs
npm run figures       # écrit docs/*.svg
```

Les tirages sont à graine fixe : deux exécutions donnent les mêmes nombres.

## Limites

- Les hypothèses de circulation sont des ordres de grandeur choisis à la main, pas des mesures. Toutes les probabilités en dépendent.
- Le modèle se limite à une voiture en ligne droite, un piéton et un conducteur passif. Les chocs latéraux sont ignorés et le freinage ne se relâche jamais.
- Ce projet ne valide pas un système réel et ne doit pas servir à une décision de sécurité.

## Licence

[MIT](LICENSE)
