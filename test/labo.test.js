// Le simulateur d'essais face à des résultats calculables à la main et aux comportements décrits par les sources.
const test = require('node:test'), assert = require('node:assert'), A = require('../labo/engine.js'), L = A.labo, D = L.defaults('berline'), T = L.TESTS;
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} / ${b} (±${e})`), says = (r, s) => r.ev.some(e => e.s.includes(s)), end = r => r.log[r.log.length - 1];
const at = (r, t) => r.log[Math.round(t / 0.02)], exact = { ...D, sx: 0, sy: 0, sv: 0, pd: 100, cda: 0.3, crr: 0.003 };

test('décélération : le plus faible des freins et de l’adhérence', () => { near(L.brakeCap({ fb: 17, m: 1700, eta: 100 }, 1.1), 10, 1e-9); near(L.brakeCap({ fb: 30, m: 1700, eta: 90 }, 0.5), 0.45 * A.G, 1e-9); });
test('distance d’arrêt : v·(temps mort + montée/2) + v²/2a', () => {
  const p = { ...exact, tb: 0.15, tm: 0.3 }, r = L.run(p, T.ccrs), f = at(r, r.M.tFull), s = at(r, r.M.tStop), v = f.v, a = L.brakeCap(p, 1), b0 = -f.a; // le palier partiel est déjà établi à b0
  const ramp = p.tm * (1 - b0 / a), v1 = v - b0 * p.tb, v2 = v1 - (b0 + a) / 2 * ramp, d = v * p.tb - b0 * p.tb ** 2 / 2 + v1 * ramp - b0 * ramp ** 2 / 2 - (a - b0) * ramp ** 2 / 6 + v2 * v2 / (2 * a); near(s.x - f.x, d, 0.15); });
test('l’alerte part au seuil de TTC, plus la latence non compensée', () => { const r = L.run({ ...exact, ttcW: 2.5 }, T.ccrs); near(at(r, r.M.tWarn).gap / (50 / 3.6), 2.5, 0.12); });
test('sans aucune aide, choc à la vitesse initiale moins la traînée', () => { const r = L.run({ ...exact, aeb: 0 }, { ...T.ccrs, acc: 0 }); assert.ok(r.hit); near(r.hit.rel, 50, 1); });
test('AEB : le freinage maximal reste verrouillé jusqu’à l’arrêt, même si le piéton est passé', () => { const r = L.run(D, T.passe), a = r.log.findIndex(l => l.aeb === 3), z = r.log.findIndex(l => l.aeb === 4); assert.ok(a > 0 && z > a); for (const l of r.log.slice(a, z)) assert.equal(l.aeb, 3); assert.ok(r.log[z].v < 0.02); });
test('AEB : l’autre réglage relâche dès que le danger a disparu', () => { const r = L.run({ ...D, rel: 1 }, T.passe); assert.ok(r.M.tFull !== null && r.M.tRel > r.M.tFull && r.M.vmin * 3.6 > 3 && !r.hit); });
test('un freinage partiel commencé va au bout sous la vitesse d’activation', () => { const r = L.run({ ...D, ttcF: 0 }, { ...T.ccrs, v: 20, vset: 20, actors: [{ ...T.ccrs.actors[0], d: 6 }] }); assert.ok(!r.hit && r.M.vmin < 0.05); });
test('ACC : en veille après une urgence, et rien ne repart sans le conducteur', () => { const r = L.run({ ...D, re: 0 }, T.urg); assert.ok(says(r, 'ACC : en veille')); assert.equal(end(r).acc, 4); assert.ok(end(r).v < 0.02); const q = L.run(D, T.urg); assert.ok(says(q, 'réarme l’ACC')); assert.ok(end(q).v * 3.6 > 85); });
test('ACC : repart seul après un arrêt court, attend le conducteur après un arrêt long', () => { const a = L.run(D, T.sgc), b = L.run(D, T.sgl), c = L.run({ ...D, re: 0 }, T.sgl); assert.ok(a.log.some(l => l.acc === 2) && !a.log.some(l => l.acc === 3) && end(a).v > 10); assert.ok(says(b, 'presse RES') && end(b).v > 10); assert.equal(end(c).acc, 3); assert.ok(end(c).v < 0.02); });
test('ACC : à l’équilibre, l’écart vaut d0 + h·v', () => { const r = L.run(exact, { ...T.urg, v: 80, vset: 100, dur: 60, actors: [{ ...T.urg.actors[0], v: 80, ev: [] }] }), v = 80 / 3.6; near(end(r).gap, D.d0 + D.h * v, 1.5); });
test('ACC : ne freine jamais au-delà de sa limite', () => { for (const k of ['sgc', 'sgl', 'cutin']) for (const l of L.run(D, T[k]).log) if (l.acc === 1) assert.ok(l.dem >= -D.accB - 1e-9); });
test('le système n’attend pas le temps de réaction du conducteur', () => { const a = L.run({ ...D, tr: 0.3 }, T.ccrs), b = L.run({ ...D, tr: 4 }, T.ccrs); assert.deepEqual(a.log, b.log); });
test('le conducteur freine après l’alerte et son temps de réaction', () => { const r = L.run({ ...D, drv: 1, tr: 0.8 }, T.ccrs), l = r.log.find(q => q.drv === 1); near(l.t - r.M.tWarn, 0.8, 0.03); });
test('un enfant masqué n’est pas détecté avant de sortir de derrière la voiture', () => { const r = L.run({ ...D, camP: 200, radP: 200 }, T.cpnco), f = r.log.find(l => l.o[0].n > 0); assert.ok(f && f.o[0].y > -4, `y = ${f && f.o[0].y}`); assert.ok(f.t > 1); });
test('décélération jamais au-dessus du plafond, pour chaque véhicule et chaque essai', () => { for (const v in L.VEHICLES) for (const k in T) { const r = L.run(L.defaults(v), T[k]); for (const l of r.log) assert.ok(-l.a <= r.cap + 0.8 && l.v >= 0 && Number.isFinite(l.x), `${v} ${k} ${l.a}`); } }); // 0,8 m/s² : traînée et frein moteur
test('même graine, même essai', () => assert.deepEqual(L.run(D, T.cpnco), L.run(D, T.cpnco)));
test('réglages par défaut : limites de vitesse des règlements 152 et 131 respectées, et contrôle sensible', () => { for (const v in L.VEHICLES) { const r = L.regulation(L.defaults(v), L.VEHICLES[v].cat); for (const [q, m, x] of [r.fixe, r.mobile, r.pieton].filter(Boolean).flat()) assert.ok(x <= m, `${v} ${q} : ${x} > ${m}`); } const bad = L.regulation({ ...D, ttcP: 0.5, ttcF: 0.4 }, 'M1'); assert.ok(bad.fixe.some(([, m, x]) => x > m)); });
test('chaque paramètre a une source connue et un défaut dans sa plage', () => { for (const v in L.VEHICLES) { const p = L.defaults(v); for (const q of L.PARAMS) { assert.ok(L.SOURCES[L.srcOf(v, q)], q.k); assert.ok(p[q.k] >= q.min && p[q.k] <= q.max, `${v} ${q.k}`); } } });

/* face aux mesures et nouvelle physique */
const C = L.defaults('compacte'), adac = m => L.stopping({ ...C, m, fb: m * 0.0135 }, 1.17, 100).dv;
test('100 à 0 km/h sur sec : à moins de 2,5 m des trois mesures ADAC', () => { for (const [n, m, d] of L.ADAC) near(adac(m), d, 2.5, n); });
test('80 à 0 km/h : mouillé vers 31 à 34 m (ADAC), semi-remorque vers 41 m (DEKRA)', () => { near(L.stopping(C, 0.8, 80).dv, 32.5, 1.6); near(L.stopping(L.defaults('semi'), 1.17, 80).dv, 41, 2); });
test('ABS : le glissement oscille sous le blocage des roues, et reste nul sans appel de freinage', () => { const r = L.run(D, T.ccrs), l = r.log.filter(q => q.aeb === 3 && q.v > 5), s = l.map(q => q.s); assert.ok(l.some(q => q.abs) && Math.max(...s) < 0.45 && Math.max(...s) > 0.06, String(Math.max(...s))); });
test('tangage : la caisse plonge au freinage puis revient', () => { const r = L.run(D, T.ccrs); assert.ok(Math.max(...r.log.map(l => l.th)) > 0.7); near(end(r).th, 0, 0.1); });
test('AAA 2022 : 48 km/h calé à moins de 4 km/h, et les deux ordres de grandeur prédits à 64 km/h', () => { const q = L.aaa(); for (const c of q) assert.ok(Math.abs(c.runs[0].hit - c.runs[0].sim.hit) < 4, c.n); const x = n => q.find(c => c.n.includes(n)).runs[1].sim.hit; near(x('Explorer'), 13.2, 4); assert.equal(x('CR-V'), 0); });
test('cible qui freine : en tenir compte évite des chocs', () => { const n = e => L.repeat({ ...D, etc: e }, T.ccrb).front; assert.ok(n(1) === 0 && n(0) > 5, `${n(1)} ${n(0)}`); });
test('ACC : s’arrête à distance derrière la file, sans AEB', () => { const r = L.run(D, T.sgl), z = r.log.find(l => l.v < 0.02); assert.ok(z.gap > 2 && z.gap < 6, String(z.gap)); assert.ok(r.log.every(l => l.aeb < 2)); });
test('suiveur : trop près, il percute ; à 2,2 s, non', () => { const n = rear => L.repeat(D, { ...T.ccrs, rear }).back; assert.ok(n(0.5) > 20 && n(2.2) === 0); });
test('météo : jamais mieux par neige que par temps clair', () => { const an = { ...T.cpna25, v: 60, vset: 60 }; assert.ok(L.repeat(D, { ...an, wx: 'neige', mu: 0.2 }).front > L.repeat(D, an).front); });
test('30 passages : même graine, même résultat', () => assert.deepEqual(L.repeat(D, T.cpnco), L.repeat(D, T.cpnco)));
