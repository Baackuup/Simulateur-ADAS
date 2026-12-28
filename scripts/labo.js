#!/usr/bin/env node
/* Reproduit les tableaux de labo/README.md. */
const L = require('../labo/engine.js').labo, f = (x, d = 1) => x.toFixed(d).replace('.', ','), row = c => console.log('| ' + c.join(' | ') + ' |'), N = 20;
const worst = (p, sc) => { let w = 0, g = Infinity; for (let s = 1; s <= N; s++) { const r = L.run(p, sc, { seed: s }); if (r.hit) w = Math.max(w, r.hit.rel); g = Math.min(g, r.hit ? 0 : r.M.gapMin); } return w ? `choc ${f(w, 0)} km/h` : Number.isFinite(g) ? `évité, ${f(g)} m` : 'évité'; };
const V = ['citadine', 'berline', 'utilitaire', 'semi'], keys = ['ccrs', 'ccrm', 'ccrb', 'cpna25', 'cpfa', 'cpnco', 'cbna', 'urg'];
row(['Essai', ...V.map(v => L.VEHICLES[v].n)]); row(['---', ...V.map(() => '---')]); for (const k of keys) row([`${L.TESTS[k].n}, ${L.TESTS[k].v} km/h`, ...V.map(v => worst(L.defaults(v), L.TESTS[k]))]);
console.log(); const D = L.defaults('berline'), at = v => ({ ...L.TESTS.ccrs, v, vset: v, road: 'sec', mu: .85 });
row(['Voiture à l’arrêt', 'AEB', 'Conducteur, 0,75 s', 'Conducteur, 1,5 s']); row(['---', '---', '---', '---']); for (const v of [50, 80, 110]) row([v + ' km/h', worst(D, at(v)), ...[.75, 1.5].map(tr => worst({ ...D, aP: .01, aF: 1, gate: 9, ttcF: 0, ttcP: 0, drv: 1, tr }, at(v)))]);
console.log(); row(['Piéton déjà passé, 45 km/h', 'Vitesse minimale']); row(['---', '---']); for (const [n, rel] of [['Verrouillé jusqu’à l’arrêt', 0], ['Relâché si le danger disparaît', 1]]) row([n, f(L.run({ ...D, rel }, L.TESTS.passe).M.vmin * 3.6, 0) + ' km/h']);
