/* Noyau commun : hasard, suivi, recherche adverse et estimation des probabilités.
 * Aucune dépendance ; navigateur, worker et Node.
 *
 * Un modèle fournit { id, system, odd, kinds, simulate(kind, scenario, sys, seed, trace) } ; simulate renvoie { fail, tEnd, log? }.
 * Un scénario est un vecteur z de normales centrées réduites ; |z| mesure à quel point il est inhabituel. */
(function (root) {
  'use strict';
  const G = 9.81;

  // sfc32 amorcé par splitmix32. Un état de 128 bits par graine évite les flux corrélés entre graines voisines.
  function rng(seed) {
    let s = seed | 0, spare = null;
    const mix = () => { s = (s + 0x9E3779B9) | 0; let t = Math.imul(s ^ (s >>> 16), 0x21F0AAAD); t = Math.imul(t ^ (t >>> 15), 0x735A2D97); return t ^ (t >>> 15); };
    let a = mix(), b = mix(), c = mix(), d = 1;
    const u = () => { const t = (((a + b) | 0) + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11); c = (c + t) | 0; return (t >>> 0) / 4294967296; };
    for (let i = 0; i < 12; i++) u();
    const n = () => { if (spare !== null) { const s = spare; spare = null; return s; }
      const r = Math.sqrt(-2 * Math.log(1 - u())), th = 2 * Math.PI * u(); spare = r * Math.sin(th); return r * Math.cos(th); };
    return { u, n };
  }

  // Filtre de Kalman position/vitesse, accélération blanche.
  function kf() {
    let p, v, a, b, c, on = false;
    return {
      init(m, r, vel, rv) { p = m; v = vel; a = r; b = 0; c = rv; on = true; },
      predict(dt, qa) { p += v * dt; a += dt * (2 * b + dt * c) + qa * dt ** 4 / 4; b += dt * c + qa * dt ** 3 / 2; c += qa * dt * dt; },
      update(m, r) { const S = a + r, k = a / S, l = b / S, e = m - p; p += k * e; v += l * e; c -= l * b; b *= 1 - k; a *= 1 - k; },
      get p() { return p; }, get v() { return v; }, get on() { return on; }
    };
  }

  const norm = z => Math.sqrt(z.reduce((s, c) => s + c * c, 0));

  /* Associe les algorithmes à un modèle. kinds[k] : dims (paramètres tirés), fixed (figés à la moyenne),
   * draws et confirm (tirages de bruit par scénario, à la majorité ; draws absent si la simulation est déterministe). */
  function bind(model) {
  const { system: SYSTEM, odd: ODD, kinds: KINDS, simulate } = model;
  const DEFAULT_SYS = Object.fromEntries(SYSTEM.map(s => [s.k, s.def]));
  const DIMS = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.dims]));

  function toScenario(kind, z, odd = ODD) {
    const s = {};
    DIMS[kind].forEach((k, i) => { const o = odd[k]; s[k] = Math.min(o.hi, Math.max(o.lo, o.mu + o.sd * z[i])); });
    for (const k of KINDS[kind].fixed || []) s[k] = odd[k].mu;
    return s;
  }

  // Majorité sur n tirages de bruit à partir de la graine from ; s'arrête dès que l'issue est acquise.
  function majority(kind, s, sys, n, from) {
    for (let i = 0, f = 0; i < n; i++) { if (simulate(kind, s, sys, from + i).fail) f++; if (f > n / 2) return true; if (f + n - 1 - i <= n / 2) return false; }
    return false;
  }
  // Un échec doit tenir sur un petit jeu de tirages, puis sur un second plus grand :
  // sans cette confirmation, la recherche sélectionne des scénarios chanceux et sous-estime beta.
  function fails(kind, z, sys, odd) {
    const s = toScenario(kind, z, odd), { draws = 1, confirm = 101 } = KINDS[kind];
    return majority(kind, s, sys, draws, 0) && (draws === 1 || majority(kind, s, sys, confirm, 1000));
  }

  /* L'adversaire : min |z| sous contrainte d'échec (le « point de conception » de Hasofer-Lind).
   * Sondage large, puis marche aléatoire qui n'accepte que des échecs plus banals. */
  function attack(kind, sys, odd = ODD, opt = {}) {
    const n = DIMS[kind].length, R = rng(opt.seed || 7), zero = Array(n).fill(0);
    const path = [], bad = opt.fail || (z => fails(kind, z, sys, odd)); let evals = 1, best = null;
    if (bad(zero)) return { z: zero, beta: 0, evals, path: [{ evals, beta: 0 }] };
    const pool = [];
    for (let i = 0; i < 700; i++) {
      const sg = 1 + 2 * (i % 5) / 4, z = zero.map(() => sg * R.n()); if (norm(z) > 5.5) continue;
      evals++; if (bad(z)) pool.push(z);
    }
    pool.sort((a, b) => norm(a) - norm(b));
    const starts = pool.filter((z, i) => i < 1 || i === (pool.length >> 3) || i === (pool.length >> 1)).slice(0, 3);
    for (const s0 of starts) {
      let z = s0, r = norm(z), sg = 0.5;
      for (let i = 0; i < 450 && sg > 0.004; i++) {
        let c = z.map(q => q * (1 - 0.35 * sg * R.u()) + sg * R.n() * r / Math.sqrt(n));
        const rc = norm(c);
        if (rc >= r) { const k = r * (1 - 0.15 * sg * R.u()) / rc; c = c.map(q => q * k); }
        evals++;
        if (bad(c)) { z = c; r = norm(c); sg = Math.min(0.8, sg * 1.35); if (!best || r < norm(best)) { best = z; path.push({ evals, beta: r }); } }
        else sg *= 0.955;
      }
      if (!best || r < norm(best)) best = z;
    }
    return best ? { z: best, beta: norm(best), evals, path } : { z: null, beta: Infinity, evals, path };
  }

  /* Probabilité d'échec par échantillonnage d'importance : moitié loi nominale, moitié recentrée
   * sur le point de rupture. Poids bornés par 2, donc variance maîtrisée. */
  function probability(kind, sys, odd = ODD, center = null, N = 4000, seed = 101) {
    const n = DIMS[kind].length, R = rng(seed), c2 = center ? norm(center) ** 2 : 0; let s1 = 0, s2 = 0;
    const mix = center && c2 > 0;
    for (let i = 0; i < N; i++) {
      const sh = mix && i % 2, z = Array.from({ length: n }, (_, j) => R.n() + (sh ? center[j] : 0));
      if (!simulate(kind, toScenario(kind, z, odd), sys, Math.imul(seed, 1000003) + i).fail) continue;
      const w = mix ? 1 / (0.5 + 0.5 * Math.exp(z.reduce((s, q, j) => s + q * center[j], 0) - c2 / 2)) : 1;
      s1 += w; s2 += w * w;
    }
    const p = s1 / N, se = Math.sqrt(Math.max(0, s2 / N - p * p) / N);
    return { p, lo: Math.max(0, p - 1.96 * se), hi: p + 1.96 * se, se, n: N };
  }

  // Un tirage qui échoue, pour la relecture (ou le premier si rien n'échoue).
  function replay(kind, z, sys, odd = ODD) {
    const s = toScenario(kind, z, odd); let k = 0;
    for (let i = 0; i < 200; i++) if (simulate(kind, s, sys, i).fail) { k = i; break; }
    return { scenario: s, seed: k, ...simulate(kind, s, sys, k, true) };
  }

  // Autres réglages logiciels à matériel constant.
  function candidate(sys, R) { const c = { ...sys };
    for (const s of SYSTEM) if (s.soft) c[s.k] = +(s.min + Math.round(R.u() * (s.max - s.min) / s.step) * s.step).toFixed(3);
    return c; }

  return { ...model, SYSTEM, ODD, KINDS, DIMS, DEFAULT_SYS, toScenario, fails, attack, probability, replay, candidate };
  }

  // Réglages non dominés ; a et b sont les deux taux d'échec.
  function front(pts) { return pts.filter(p => !pts.some(q => q !== p && q.a <= p.a && q.b <= p.b && (q.a < p.a || q.b < p.b))).sort((p, q) => p.a - q.a); }
  function phi(x) { // P(N(0,1) < -x) ; Abramowitz-Stegun 26.2.17
    if (x < 0) return 1 - phi(-x); const t = 1 / (1 + 0.2316419 * x);
    return Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); }

  const ADAS = { G, rng, kf, norm, phi, front, bind, models: {}, scenes: {}, register: m => (ADAS.models[m.id] = bind(m)) };
  if (typeof module !== 'undefined' && module.exports) module.exports = ADAS; else root.ADAS = ADAS;
})(typeof self !== 'undefined' ? self : this);
