/* Régulateur adaptatif (ACC) : une file de 8 voitures identiques derrière un meneur.
 * Commande : a = kp (écart - d0 - h v) + kv (v_devant - v), avec retard de mesure et retard d'actionneur. */
(function (A) {
  'use strict';
  const DT = 0.1, N = 8, LEN = 4.6, D0 = 3, AMAX = 1.5, HARD = 2;
  const system = [
    { k: 'h', label: 'Temps inter-véhicules', unit: 's', min: 0.6, max: 2.8, step: 0.05, def: 1.5, soft: true },
    { k: 'kp', label: 'Gain sur la distance', unit: '1/s²', min: 0.05, max: 0.8, step: 0.05, def: 0.2, soft: true },
    { k: 'kv', label: 'Gain sur la vitesse relative', unit: '1/s', min: 0.1, max: 2, step: 0.05, def: 0.6, soft: true },
    { k: 'delay', label: 'Retard de mesure', unit: 's', min: 0, max: 0.8, step: 0.1, def: 0.2 },
    { k: 'lag', label: 'Retard moteur et freins', unit: 's', min: 0.1, max: 0.8, step: 0.05, def: 0.3 },
    { k: 'bmax', label: 'Freinage maximal de l’ACC', unit: 'm/s²', min: 2, max: 8, step: 0.5, def: 3.5 }
  ];
  const odd = {
    v0: { label: 'Vitesse de la file', unit: 'km/h', mu: 100, sd: 15, lo: 40, hi: 150, d: 0 },
    dv: { label: 'Ralentissement du meneur', unit: 'km/h', mu: 18, sd: 7, lo: 3, hi: 60, d: 0 },
    dec: { label: 'Décélération du meneur', unit: 'm/s²', mu: 1.5, sd: 0.5, lo: 0.3, hi: 6, d: 1 },
    hold: { label: 'Durée du ralentissement', unit: 's', mu: 8, sd: 3.5, lo: 0, hi: 30, d: 1 },
    accept: { label: 'Écart accepté par le voisin', unit: 's', mu: 2, sd: 0.4, lo: 0.5, hi: 5, d: 2 },
    slow: { label: 'Voisin plus lent de', unit: 'km/h', mu: 6, sd: 6, lo: -20, hi: 50, d: 0 },
    frac: { label: 'Place laissée derrière lui', unit: '% de l’écart', mu: 45, sd: 10, lo: 10, hi: 80, d: 0 }
  };
  const kinds = {
    wave: { tab: 'Bouchon fantôme', rate: 'des ralentissements s’amplifient dans la file', axis: 'Ondes amplifiées', dims: ['v0', 'dv', 'dec', 'hold'] },
    cut: { tab: 'Queue de poisson', rate: 'des voisins s’insèrent et forcent un freinage appuyé', axis: 'Insertions brusques', dims: ['v0', 'accept', 'slow', 'frac'] }
  };
  const follow = (sys, gap, dv, v) => Math.min(AMAX, Math.max(-sys.bmax, sys.kp * (gap - D0 - sys.h * v) + sys.kv * dv));
  // Sans retard, la file atténue toute perturbation si et seulement si kp h² + 2 kv h >= 2.
  const stable = s => s.kp * s.h ** 2 + 2 * s.kv * s.h >= 2;

  function simulate(kind, s, sys, seed, trace) {
    const v0 = s.v0 / 3.6, log = trace ? [] : null, n = kind === 'wave' ? N : 1, D = Math.round(sys.delay / DT);
    const gap0 = D0 + sys.h * v0, x = [], v = [], a = [], hist = [];
    for (let i = 0; i <= n; i++) { x.push(-i * (gap0 + LEN)); v.push(v0); a.push(0); }
    let min = v0, crash = null, peak = 0, inserted = kind === 'cut' && gap0 / v0 > s.accept;
    const dv = Math.min(s.dv / 3.6, v0), t1 = 2, t2 = t1 + dv / s.dec, t3 = t2 + s.hold, tEnd = kind === 'wave' ? Math.min(110, t3 + 45) : 14;
    let cutIn = false;
    let t = 0;
    for (let k = 0; t < tEnd; k++, t = k * DT) {
      const g = [], w = [];
      for (let i = 1; i <= n; i++) { g[i] = x[i - 1] - x[i] - LEN; w[i] = v[i - 1] - v[i]; }
      hist.push([g, w]); const [gm, wm] = hist[Math.max(0, k - D)];
      if (log) log.push({ t, x: x.slice(), v: v.slice(), a: a.slice() });
      if (inserted && t >= 2 && !cutIn) { cutIn = true; x[0] = x[1] + LEN + gap0 * s.frac / 100; v[0] = Math.max(0, v0 - s.slow / 3.6); } // mesuré après le retard, comme le reste
      if (kind === 'wave') { a[0] = t < t1 || (t >= t2 && t < t3) ? 0 : t < t2 ? -s.dec : v[0] < v0 ? 1 : 0; }
      for (let i = n; i >= 1; i--) { a[i] += (follow(sys, gm[i], wm[i], v[i]) - a[i]) * DT / sys.lag; }
      for (let i = 0; i <= n; i++) { const nv = Math.max(0, v[i] + a[i] * DT); x[i] += (v[i] + nv) / 2 * DT; v[i] = nv; if (i === 0 && kind === 'wave' && t >= t3) v[0] = Math.min(v[0], v0); }
      for (let i = 1; i <= n; i++) if (crash === null && x[i - 1] - x[i] < LEN) crash = i;
      min = Math.min(min, v[n]); peak = Math.min(peak, a[n]);
      if (crash !== null && !trace) break;
    }
    const drop = v0 - min, ratio = drop / dv;
    return { fail: crash !== null || (kind === 'wave' ? ratio > 1.05 : inserted && peak < -HARD), crash, ratio, drop: drop * 3.6, peak: -peak, inserted, gap0, tEnd, log };
  }
  A.register({ id: 'acc', name: 'Régulateur de distance', question: 'Quel petit ralentissement une file de voitures transforme-t-elle en bouchon ?', system, odd, kinds, simulate, follow, stable, N, LEN, cloudN: 300 });
})(typeof module !== 'undefined' ? (module.exports = require('../../core/core.js')) : self.ADAS);
