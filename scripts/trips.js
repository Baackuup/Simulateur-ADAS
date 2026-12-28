#!/usr/bin/env node
/* Reproduit le tableau de simulateur/README.md : 1 000 trajets au hasard par condition. Un processus par condition, 4 au plus à la fois. */
const { execFile } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), T = require('../simulateur/engine.js').trip, N = 1000;
const off = (...k) => ({ on: Object.fromEntries(k.map(q => [q, false])) });
const CASES = { 'tout allumé': {}, ...Object.fromEntries(T.FUNCS.map(f => [`sans ${f.k}`, off(f.k)])), 'tout éteint': off(...T.FUNCS.map(f => f.k)), pluie: { weather: 'pluie' }, brouillard: { weather: 'brouillard' }, 'brouillard sans fusion': { weather: 'brouillard', ...off('fusion') }, 'allure -20 %': { pace: 0.8 }, 'allure +20 %': { pace: 1.2 } };
const one = process.argv[2];
if (one) { const c = T.STAGES.map(() => [0, 0, 0]); for (let s = 1; s <= N; s++) T.drive({ ...CASES[one], vary: true, seed: 20000 + s }).res.forEach((r, i) => c[i][r.level]++); process.stdout.write(JSON.stringify(c)); }
else { const todo = Object.keys(CASES), out = Object.fromEntries(todo.map(k => [k, null]));
  const next = () => { const k = todo.shift(); return k && new Promise((ok, ko) => execFile(process.execPath, [__filename, k], (e, o) => e ? ko(e) : ok(out[k] = JSON.parse(o)))).then(next); };
  Promise.all([0, 1, 2, 3].map(next)).then(() => { fs.writeFileSync(path.join(__dirname, '../simulateur/results.json'), JSON.stringify({ trajets: N, etapes: T.STAGES.map(s => s.k), niveaux: ['réussi', 'imparfait', 'raté'], conditions: out }) + '\n');
    for (const k in out) console.log(k.padEnd(18), out[k].map(c => c.join('/').padEnd(12)).join('')); }).catch(e => { console.error(e); process.exit(1); }); }
