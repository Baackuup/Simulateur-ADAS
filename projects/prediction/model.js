/* Prédiction d'un piéton au bord de la chaussée : filtre IMM à deux modes, « marche » et « s'arrête ».
 * y = distance à la chaussée (m, >0 = trottoir). L'alerte part si la probabilité de traversée dépasse le seuil. */
(function (A) {
  'use strict';
  const { rng, phi } = A;
  const DT = 0.05, TAU = 0.45, WARN = 0.6, HOLD = 3;   // préavis utile (s) ; cycles consécutifs pour alerter
  const system = [
    { k: 'hor', label: 'Horizon de prédiction', unit: 's', min: 0.6, max: 3, step: 0.1, def: 1.2, soft: true },
    { k: 'th', label: 'Seuil d’alerte', unit: '', min: 0.05, max: 0.95, step: 0.05, def: 0.4, soft: true },
    { k: 'sw', label: 'Changement d’intention supposé', unit: '/s', min: 0.1, max: 3, step: 0.1, def: 0.6, soft: true },
    { k: 'sig', label: 'Bruit de position (1 σ)', unit: 'm', min: 0.02, max: 0.4, step: 0.02, def: 0.08 },
    { k: 'lat', label: 'Latence', unit: 's', min: 0, max: 0.5, step: 0.05, def: 0.1 },
    { k: 'from', label: 'Suivi à partir de', unit: 'm', min: 0.5, max: 6, step: 0.5, def: 4 }
  ];
  const odd = {
    vp: { label: 'Vitesse du piéton', unit: 'm/s', mu: 1.4, sd: 0.3, lo: 0.4, hi: 4, d: 1 },
    hes: { label: 'Hésitation : vitesse perdue', unit: '%', mu: 20, sd: 20, lo: 0, hi: 100, d: 0 },
    at: { label: 'Hésitation : distance au bord', unit: 'm', mu: 1, sd: 0.4, lo: 0.1, hi: 3, d: 2 },
    acc: { label: 'Accélération pour repartir', unit: 'm/s²', mu: 1.5, sd: 0.5, lo: 0.3, hi: 5, d: 1 },
    stop: { label: 'Arrêt : distance au bord', unit: 'm', mu: 1.4, sd: 0.4, lo: 0.05, hi: 3, d: 2 },
    dec: { label: 'Décélération avant l’arrêt', unit: 'm/s²', mu: 1.6, sd: 0.5, lo: 0.4, hi: 6, d: 1 }
  };
  const kinds = {
    late: { tab: 'Traversée surprise', rate: 'des traversées sont annoncées trop tard', axis: 'Alertes tardives', draws: 15, dims: ['vp', 'hes', 'at', 'acc'] },
    alarm: { tab: 'Fausse alerte', rate: 'des piétons qui s’arrêtent déclenchent une alerte', axis: 'Fausses alertes', draws: 15, dims: ['vp', 'stop', 'dec'] }
  };
  // Mouvement réel : intégration de la vitesse voulue.
  function step(kind, s, p) {
    let a = 0;
    if (kind === 'alarm') { if (p.y - s.stop <= p.v * p.v / (2 * s.dec) && p.v > 0) a = -s.dec; }
    else { const low = s.vp * (1 - s.hes / 100); if (p.y <= s.at && !p.done) { a = -2.5; if (p.v + a * DT <= low) { p.done = true; a = (low - p.v) / DT; } } else if (p.done && p.v < s.vp) a = Math.min(s.acc, (s.vp - p.v) / DT); }
    const nv = Math.max(0, p.v + a * DT); p.y -= (p.v + nv) / 2 * DT; p.v = nv;
  }
  // Un cycle de l'IMM : mélange, prédiction, correction, poids des modes. Mode 0 = marche, 1 = s'arrête.
  function imm(m, z, R2, sw) {
    const q = 1 - Math.exp(-sw * DT), P = [[1 - q, q], [q, 1 - q]], c = [0, 1].map(j => m[0].w * P[0][j] + m[1].w * P[1][j]);
    const mix = [0, 1].map(j => { const u = [0, 1].map(i => m[i].w * P[i][j] / c[j]), y = u[0] * m[0].y + u[1] * m[1].y, v = u[0] * m[0].v + u[1] * m[1].v; let a = 0, b = 0, d = 0;
      for (const i of [0, 1]) { const dy = m[i].y - y, dv = m[i].v - v; a += u[i] * (m[i].a + dy * dy); b += u[i] * (m[i].b + dy * dv); d += u[i] * (m[i].d + dv * dv); } return { y, v, a, b, d }; });
    let tot = 0;
    const out = mix.map((s, j) => { const f = j ? Math.exp(-DT / TAU) : 1, g = j ? TAU * (1 - f) : DT, qa = j ? 1 : 0.6;
      const y = s.y + g * s.v, v = f * s.v, a = s.a + 2 * g * s.b + g * g * s.d + qa * DT ** 3 / 3, b = f * (s.b + g * s.d) + qa * DT ** 2 / 2, d = f * f * s.d + qa * DT;
      const S = a + R2, e = z - y, K = a / S, H = b / S, w = c[j] * Math.exp(-e * e / (2 * S)) / Math.sqrt(S) + 1e-12; tot += w;
      return { y: y + K * e, v: v + H * e, a: (1 - K) * a, b: (1 - K) * b, d: d - H * b, w }; });
    out.forEach(o => { o.w /= tot; }); return out;
  }
  // Probabilité d'être sur la chaussée dans T secondes (v < 0 = vers la chaussée).
  function crossing(m, T) {
    return m.reduce((p, s, j) => { const g = j ? TAU * (1 - Math.exp(-T / TAU)) : T, sd = Math.sqrt(s.a + 2 * g * s.b + g * g * s.d); return p + s.w * phi((s.y + g * s.v) / sd); }, 0);
  }
  function simulate(kind, s, sys, seed, trace) {
    const R = rng(seed + 1), log = trace ? [] : null, p = { y: 6, v: s.vp, done: false }, D = Math.round(sys.lat / DT), out = [];
    let m = null, t = 0, run = 0, tAlert = null, tIn = null, still = 0;
    for (let i = 0; t < 25; i++, t = i * DT) {
      const n = R.n(); let pr = 0;
      if (p.y < sys.from) { const z = p.y + sys.sig * n;
        m = m ? imm(m, z, sys.sig ** 2, sys.sw) : [0, 1].map(j => ({ y: z, v: j ? -0.5 : -1.3, a: sys.sig ** 2, b: 0, d: 0.5, w: j ? 0.3 : 0.7 }));
        pr = crossing(m, sys.hor); }
      out.push(pr); const seen = out[i - D] || 0;
      run = seen > sys.th ? run + 1 : 0;
      if (run >= HOLD) { if (tAlert === null) tAlert = t; } else if (kind === 'late') tAlert = null; // une alerte interrompue ne compte plus
      if (log) log.push({ t, y: p.y, v: p.v, p: seen, stop: m ? m[1].w : 0 });
      if (kind === 'alarm' && tAlert !== null && !trace) break;
      if (p.y <= 0 && tIn === null) { tIn = t; break; }
      if (kind === 'alarm' && p.v === 0 && ++still > 30) break;
      step(kind, s, p);
    }
    const warn = tIn !== null && tAlert !== null ? tIn - tAlert : 0;
    return { fail: kind === 'late' ? tIn !== null && warn < WARN : tAlert !== null, tAlert, tIn, warn, tEnd: t, log };
  }
  A.register({ id: 'prediction', name: 'Prédiction de piétons', question: 'Quel comportement banal trompe la prédiction d’un piéton ?', system, odd, kinds, simulate, step, imm, crossing, WARN, cloudN: 300 });
})(typeof module !== 'undefined' ? (module.exports = require('../../core/core.js')) : self.ADAS);
