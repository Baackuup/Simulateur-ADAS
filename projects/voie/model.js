/* Maintien de voie : modèle bicyclette dynamique, pneus saturés par l'adhérence, commande à anticipation.
 * e = écart latéral au centre de la voie (m), psi = écart de cap (rad), courbure positive à gauche. */
(function (A) {
  'use strict';
  const { G, rng } = A;
  const M = 1600, IZ = 2600, LA = 1.25, LB = 1.45, L = LA + LB, CF = 95000, CR = 125000;
  const DT = 0.01, SENSE = 4, HALF = 0.85, ENTRY = 40, CLOTH = 60, FELT = 0.55; // voie 3,5 m, voiture 1,8 m
  const KUS = M * (LB * CR - LA * CF) / (L * CF * CR);     // gradient de sous-virage (rad s²/m)
  const system = [
    { k: 'gain', label: 'Gain de recentrage', unit: '°/m', min: 0.1, max: 4, step: 0.1, def: 1, soft: true },
    { k: 'look', label: 'Anticipation', unit: 's', min: 0.1, max: 1.8, step: 0.1, def: 0.7, soft: true },
    { k: 'tau', label: 'Lissage de la caméra', unit: 's', min: 0, max: 1, step: 0.05, def: 0.2, soft: true },
    { k: 'lat', label: 'Latence de la caméra', unit: 's', min: 0.04, max: 0.4, step: 0.04, def: 0.12 },
    { k: 'rate', label: 'Vitesse de braquage des roues', unit: '°/s', min: 2, max: 40, step: 1, def: 15 },
    { k: 'noise', label: 'Bruit de la caméra (1 σ)', unit: 'm', min: 0.01, max: 0.2, step: 0.01, def: 0.05 }
  ];
  const odd = {
    v0: { label: 'Vitesse de la voiture', unit: 'km/h', mu: 85, sd: 12, lo: 30, hi: 150, d: 0 },
    curv: { label: 'Courbure du virage', unit: '1/km', mu: 3, sd: 1.2, lo: 0, hi: 15, d: 1 },
    mu: { label: 'Adhérence', unit: '', mu: 0.8, sd: 0.12, lo: 0.12, hi: 1.1, d: 2 },
    q: { label: 'Netteté du marquage', unit: '', mu: 0.8, sd: 0.15, lo: 0.15, hi: 1, d: 2 },
    gust: { label: 'Vent latéral, amplitude', unit: 'N', mu: 500, sd: 250, lo: 0, hi: 3000, d: 0 },
    freq: { label: 'Fréquence des rafales', unit: 'Hz', mu: 0.35, sd: 0.12, lo: 0.05, hi: 1.5, d: 2 }
  };
  const kinds = {
    out: { tab: 'Sortie de voie', rate: 'des virages finissent hors de la voie', axis: 'Sorties de voie', draws: 15, confirm: 61, dims: ['v0', 'curv', 'mu', 'q', 'gust', 'freq'] },
    sway: { tab: 'Louvoiement', rate: 'des lignes droites deviennent inconfortables', axis: 'Louvoiements', draws: 15, confirm: 61, dims: ['v0', 'q', 'gust', 'freq'], fixed: ['mu'] }
  };
  const tire = (C, al, cap) => cap * Math.tanh(C * al / cap);

  // Un pas du modèle bicyclette. st = { e, psi, vy, r } ; k = courbure de la route ; fw = force latérale du vent.
  function bike(st, del, v, k, mu, fw, dt) {
    const F1 = tire(CF, del - (st.vy + LA * st.r) / v, mu * M * G * LB / L), F2 = tire(CR, (LB * st.r - st.vy) / v, mu * M * G * LA / L), ay = (F1 + F2 + fw) / M;
    st.vy += (ay - v * st.r) * dt; st.r += (LA * F1 - LB * F2) / IZ * dt; st.psi += (st.r - k * v) * dt; st.e += (st.vy + v * st.psi) * dt; return ay;
  }
  function simulate(kind, s, sys, seed, trace) {
    const R = rng(seed + 1), v = s.v0 / 3.6, K = kind === 'out' ? s.curv / 1000 : 0, log = trace ? [] : null;
    const T = kind === 'out' ? Math.min(20, (ENTRY + CLOTH + 170) / v) : 12, D = Math.round(sys.lat / (DT * SENSE));
    const curv = d => K * Math.min(1, Math.max(0, (d - ENTRY) / CLOTH)), W = 2 * Math.PI * s.freq, g = sys.gain * Math.PI / 180, rmax = sys.rate * Math.PI / 180;
    const st = { e: 0, psi: 0, vy: 0, r: 0 }; let e = 0, psi = 0, del = 0, cmd = 0, d = 0, t = 0, fe = 0, sum = 0, n = 0, tOut = null, max = 0; const buf = [];
    for (let i = 0; t < T; i++, t = i * DT) {
      const k = curv(d);
      if (i % SENSE === 0) {
        const m = e + v * sys.look * psi + sys.noise / s.q * R.n();
        buf.push([m, curv(d + v * Math.min(sys.look, 1.2 * s.q) / 2)]); // un marquage effacé raccourcit la vue
        const [me, mk] = buf[Math.max(0, buf.length - 1 - D)];
        fe += (me - fe) * Math.min(1, DT * SENSE / Math.max(sys.tau, DT * SENSE));
        cmd = mk * (L + KUS * v * v) - g * fe;
      }
      del += Math.max(-rmax * DT, Math.min(rmax * DT, cmd - del));
      const ay = bike(st, del, v, k, s.mu, s.gust * Math.sin(W * t), DT); ({ e, psi } = st); d += v * DT;
      if (t > 1) { sum += (ay - k * v * v) ** 2; n++; } max = Math.max(max, Math.abs(e));
      if (log && i % 5 === 0) log.push({ t, e, psi, d, del, ay, k });
      if (tOut === null && Math.abs(e) > HALF) { tOut = t; if (!trace) break; }
      if (Math.abs(e) > 6) { t += DT; break; }
    }
    const rms = Math.sqrt(sum / Math.max(1, n));
    return { fail: kind === 'out' ? tOut !== null : rms > FELT || tOut !== null, tOut, max, rms, need: K * v * v, r: st.r, vy: st.vy, del, tEnd: t, log };
  }
  A.register({ id: 'voie', name: 'Maintien de voie', question: 'Quel virage ordinaire fait sortir la voiture de sa voie ?', system, odd, kinds, simulate, bike, HALF, ENTRY, CLOTH, KUS, L, cloudN: 200 });
})(typeof module !== 'undefined' ? (module.exports = require('../../core/core.js')) : self.ADAS);
