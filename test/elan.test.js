/* Test de l'élan (ISO 3888-2) : la table affichée est refaite, et comparée aux 127 voitures mesurées par km77 (66 à 83 km/h, moyenne 76). */
const test = require('node:test'), ok = require('node:assert/strict'), { execFile } = require('node:child_process'), L = require('../labo/engine.js').labo;
const go = v => new Promise((y, n) => execFile(process.execPath, ['-e', `const L=require('./labo/engine.js').labo;console.log(L.moose(L.defaults('${v}')).v)`], { cwd: `${__dirname}/..` }, (e, o) => e ? n(e) : y(+o)));
test('la table de l’élan est à jour', async () => { const k = Object.keys(L.ELK), r = await Promise.all(k.map(go)); k.forEach((v, i) => ok.ok(Math.abs(r[i] - L.ELK[v][0]) <= 1, `${v} : ${r[i]} au lieu de ${L.ELK[v][0]}`)); });
test('les voitures tombent dans la plage mesurée', () => { for (const v of ['citadine', 'compacte', 'berline', 'suv']) ok.ok(L.ELK[v][0] >= 66 && L.ELK[v][0] <= 83, v); });
