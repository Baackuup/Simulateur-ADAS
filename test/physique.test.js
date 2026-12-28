// Chaque modèle face à un résultat connu de son domaine.
const test = require('node:test'), assert = require('node:assert'), A = require('../projects'), M = A.models;
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} / ${b} (±${e})`);

const S = M.aeb.DEFAULT_SYS, base = { v0: 40, vp: 1.4, hit: 0, gap: 8, mu: 0.8, q: 1 };
test('aeb : sans freinage, choc à la vitesse initiale', () => { const r = M.aeb.simulate('hit', base, { ...S, ttc: 0 }, 1); assert.ok(r.fail); near(r.impact, 40, 1e-6); near(r.tEnd, M.aeb.HORIZON, 1e-6); });
test('aeb : distance d’arrêt', () => { const r = M.aeb.simulate('hit', { ...base, gap: 30 }, { ...S, ttc: 3, amax: 6, lag: 0.1 }, 1, true), v = 40 / 3.6;
  assert.equal(r.fail, false); near(r.log.find(l => l.t >= r.tTrig).x - r.left, v * 0.15 + v * v / 12, 0.15); });
test('aeb : l’adhérence plafonne la décélération', () => { const r = M.aeb.simulate('hit', { ...base, mu: 0.3 }, { ...S, ttc: 3 }, 1, true); near(Math.max(...r.log.map(l => l.a)), 0.3 * A.G, 1e-9); });
test('aeb : le piéton « fantôme » s’arrête à l’écart prévu', () => { let p = Infinity; for (let t = 0; t < 9; t += 0.05) { const y = M.aeb.pedY('ghost', { ...base, stop: 0.7 }, t); assert.ok(y <= p + 1e-9); p = y; } near(p, M.aeb.EDGE + 0.7, 1e-9); });
test('aeb : masquage', () => { assert.equal(M.aeb.visible(40, 5, 8), false); assert.equal(M.aeb.visible(40, 2, 8), true); assert.equal(M.aeb.visible(7, 9, 8), true); });

test('acc : la file atténue ou amplifie selon le critère kp h² + 2 kv h >= 2', () => {
  const s = { v0: 100, dv: 5, dec: 1, hold: 0 };
  for (const [h, kp, kv] of [[2, 0.3, 0.8], [1.5, 0.5, 0.8], [2.4, 0.2, 0.5], [0.8, 0.2, 0.4], [1, 0.3, 0.3], [0.6, 0.5, 0.6]]) {
    const y = { ...M.acc.DEFAULT_SYS, h, kp, kv, delay: 0, lag: 0.1 }, peak = Math.max(...[0, 1, 2, 4, 8].map(hold => M.acc.simulate('wave', { ...s, hold }, y, 1).ratio));
    if (M.acc.stable(y)) assert.ok(peak < 1.02, `stable mais ${peak}`); else assert.ok(peak > 1.02, `instable mais ${peak}`);
  } });
test('acc : à l’équilibre, l’écart vaut d0 + h v', () => { const r = M.acc.simulate('wave', { v0: 90, dv: 1e-9, dec: 1, hold: 0 }, M.acc.DEFAULT_SYS, 1, true), x = r.log.at(-1).x; near(x[0] - x[1] - M.acc.LEN, 3 + 1.5 * 25, 1e-3); });

test('voie : braquage et lacet en régime établi (gradient de sous-virage)', () => {
  const E = M.voie, s = { v0: 60, curv: 2, mu: 1, q: 1, gust: 0, freq: 0.3 }, r = E.simulate('out', s, { ...E.DEFAULT_SYS, noise: 0 }, 1, true), v = 60 / 3.6, K = 0.002;
  near(r.r, v * K, 2e-4, 'lacet'); near(r.del, (E.L + E.KUS * v * v) * K, 2e-4, 'braquage'); near(r.log.at(-1).ay, v * v * K, 0.01, 'accélération'); });
test('voie : au-delà de l’adhérence, sortie certaine', () => assert.ok(M.voie.simulate('out', { v0: 120, curv: 10, mu: 0.5, q: 1, gust: 0, freq: 0.3 }, M.voie.DEFAULT_SYS, 1).fail));

test('fusion : fréquence de détection et corrélation des erreurs', () => {
  const E = M.fusion, sys = { ...E.DEFAULT_SYS, rc: 500, rr: 500, rej: 0 };
  const rate = sync => { let c = 0, r = 0, b = 0, n = 0; for (let i = 0; i < 300; i++) for (const l of E.simulate('fake', { v0: 90, echo: 0.4, fool: 0.3, rho: 0.5, sync }, sys, i, true).log) { c += l.c; r += l.r; b += l.c && l.r; n++; } return [c / n, r / n, b / n]; };
  const [c, r, b] = rate(0); near(c, 0.3, 0.015); near(r, 0.4, 0.015); near(b, 0.12, 0.012, 'indépendants'); assert.ok(rate(0.8)[2] > 0.19, 'erreurs communes'); });

test('prédiction : l’IMM reconnaît la marche et l’arrêt', () => {
  const E = M.prediction, R = A.rng(2), go = f => { let m = [0, 1].map(j => ({ y: f(0), v: j ? -0.5 : -1.3, a: 0.01, b: 0, d: 0.5, w: 0.5 })); for (let i = 1; i < 60; i++) { m = E.imm(m, f(i * 0.05) + 0.05 * R.n(), 0.0025, 0.6); near(m[0].w + m[1].w, 1, 1e-9); } return m; };
  const walk = go(t => 5 - 1.4 * t), stop = go(t => 1 + 1.5 * Math.exp(-t / 0.45)); assert.ok(walk[0].w > 0.8, walk[0].w); assert.ok(stop[1].w > 0.5, stop[1].w);
  assert.ok(E.crossing(walk, 2) > E.crossing(walk, 0.3)); assert.ok(E.crossing(stop, 1) < 0.05); });

test('trajectoire : distance d’arrêt et accélération latérale de l’évitement', () => {
  const E = M.trajectoire, s = { v0: 72, d: 200, w: 1.6, far: 500, vo: 80, mu: 0.6, ed: 0, ev: 0 }, r = E.simulate('hit', s, E.DEFAULT_SYS, 1, true);
  assert.equal(r.act, 'brake'); near(r.log.at(-1).x, 20 * 0.3 + 400 / (2 * 0.6 * A.G), 0.6);
  const q = E.simulate('hit', { ...s, v0: 100, d: 60, mu: 1 }, E.DEFAULT_SYS, 1, true), y = q.log.map(l => l.y), pic = Math.max(...y.slice(2, 90).map((_, i) => (y[i + 2] - 2 * y[i + 1] + y[i]) / 4e-4));
  assert.equal(q.act, 'swerve'); near(pic, Math.min(6, 0.7 * 0.7 * A.G), 0.1); });
test('trajectoire : mesures parfaites et sol sec, aucun croisement dangereux', () => { const E = M.trajectoire, R = A.rng(8); let n = 0;
  for (let i = 0; i < 4000; i++) { const z = E.DIMS.face.map(() => R.n()), s = { ...E.toScenario('face', z), ed: 0, ev: 0, mu: 1 }, r = E.simulate('face', s, { ...E.DEFAULT_SYS, gap: 0.1 }, 1); n += r.act === 'swerve'; assert.notEqual(r.res, 'face'); } assert.ok(n > 100); });
