// node --test
const test = require('node:test'), assert = require('node:assert'), E = require('../engine.js');
const S = E.DEFAULT_SYS, near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} vs ${b} (±${e})`);
const base = { v0: 40, vp: 1.4, hit: 0, gap: 8, mu: 0.8, q: 1 };

test('sans freinage, le choc a lieu à la vitesse initiale', () => {
  const r = E.simulate('hit', base, { ...S, ttc: 0 }, 1); assert.ok(r.fail); near(r.impact, 40, 1e-6); near(r.tEnd, E.HORIZON, 1e-6);
});
test('distance d’arrêt conforme à la cinématique', () => {
  const s = { ...base, gap: 30, hit: 0 }, sys = { ...S, ttc: 3, amax: 6, lag: 0.1 }, r = E.simulate('hit', s, sys, 1, true);
  const v = 40 / 3.6, x0 = r.log.find(l => l.t >= r.tTrig).x, d = v * (0.1 + 0.05) + v * v / 12; // temps mort + demi-rampe
  assert.equal(r.fail, false); near(x0 - r.left, d, 0.15);
});
test('l’adhérence plafonne la décélération', () => {
  const r = E.simulate('hit', { ...base, mu: 0.3 }, { ...S, ttc: 3 }, 1, true); near(Math.max(...r.log.map(l => l.a)), 0.3 * E.G, 1e-9);
});
test('le piéton « fantôme » s’arrête à l’écart prévu, sans rebrousser chemin', () => {
  const s = { ...base, stop: 0.7 }; let p = Infinity;
  for (let t = 0; t < 9; t += 0.05) { const y = E.pedY('ghost', s, t); assert.ok(y <= p + 1e-9); p = y; } near(p, E.EDGE + 0.7, 1e-9);
});
test('masquage : caché derrière le coin, visible une fois le flanc dépassé', () => {
  assert.equal(E.visible(40, 5, 8), false); assert.equal(E.visible(40, 2, 8), true); assert.equal(E.visible(7, 9, 8), true);
});
test('Kalman : la vitesse converge', () => {
  const k = E.kf(), R = E.rng(3); k.init(7, 0.01, 0, 4);
  for (let i = 1; i < 60; i++) { k.predict(0.05, 0.5); k.update(7 - 1.4 * i * 0.05 + 0.1 * R.n(), 0.01); } near(k.v, -1.4, 0.25);
});
test('même graine, même résultat', () => assert.deepEqual(E.simulate('hit', base, S, 5), E.simulate('hit', base, S, 5)));
test('adversaire : retrouve le point exact d’un problème linéaire connu', () => {
  const u = [0.6, 0, -0.8, 0, 0, 0], a = E.attack('hit', S, E.ODD, { fail: z => z.reduce((s, c, i) => s + c * u[i], 0) >= 2.5 });
  near(a.beta, 2.5, 0.06); near(a.z[0], 1.5, 0.25); near(a.z[2], -2, 0.25);
});
test('échantillonnage d’importance = Monte-Carlo brut', () => {
  for (const kind of ['hit', 'ghost']) for (const sys of [S, { ...S, ttc: 1.1 }, { ...S, lag: 0.15, margin: 0.1 }]) {
    const a = E.attack(kind, sys), i = E.probability(kind, sys, E.ODD, a.z, 6000), m = E.probability(kind, sys, E.ODD, null, 30000, 9);
    near(i.p, m.p, 3.3 * Math.hypot(i.se, m.se) + 1e-9, kind);
  }
});
test('le point de rupture échoue vraiment à la relecture', () => {
  for (const k of ['hit', 'ghost']) { const a = E.attack(k, S); assert.ok(E.replay(k, a.z, S).fail); }
});
test('front de Pareto', () => assert.equal(E.front([{ hit: 1, ghost: 3 }, { hit: 2, ghost: 2 }, { hit: 3, ghost: 2.5 }]).length, 2));
test('les intervalles de confiance ont la bonne largeur', () => {
  const r = Array.from({ length: 150 }, (_, s) => E.probability('ghost', S, E.ODD, null, 600, 300 + s)), m = r.reduce((a, b) => a + b.p, 0) / r.length;
  const sd = Math.sqrt(r.reduce((a, b) => a + (b.p - m) ** 2, 0) / (r.length - 1)), se = r.reduce((a, b) => a + b.se, 0) / r.length;
  near(sd / se, 1, 0.2, 'dispersion observée / annoncée');
});
