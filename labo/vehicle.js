/* Véhicule à deux essieux : glissement des pneus (Burckhardt), ABS, transfert de charge et tangage. Forces par unité de masse, sous-pas de 1 ms. */
(function (A) {
  'use strict';
  const { G } = A, L = A.labo, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), DT = 0.001, J = 0.015; // J : inertie des roues d'un essieu rapportée à la masse du véhicule
  // mu(s) = c1 (1 - exp(-c2 s)) - c3 s, ramenée à un maximum de 1. s0 : glissement optimal.
  const SURF = Object.fromEntries(Object.entries({ sec: [1.2801, 23.99, 0.52], mouille: [0.857, 33.822, 0.347], neige: [0.1946, 94.129, 0.0646], glace: [0.05, 306.39, 0.001] }).map(([k, [a, b, c]]) => { const s0 = Math.log(a * b / c) / b, m = a * (1 - Math.exp(-b * s0)) - c * s0; return [k, { a: a / m, b, c: c / m, s0, peak: m }]; }));
  const surface = mu => mu >= 0.7 ? SURF.sec : mu >= 0.35 ? SURF.mouille : mu > 0.12 ? SURF.neige : SURF.glace;

  function vehicle(p, mu, v0) {
    const S = surface(mu), top = p.eta / 100 * mu * G, h = p.hcg / p.wb, wf = p.wf / 100, share = clamp(wf + h * 0.8, 0.3, 0.85), pmax = p.fb * 1000 / p.m, w = 2 * Math.PI * p.fp, up = 10 / p.tm;
    const o = { x: 0, v: v0, a: 0, P: 0, th: 0, dth: 0, slip: 0, abs: false }, ax = [{ u: v0, k: 1, s: 0 }, { u: v0, k: 1, s: 0 }];
    // dem : décélération demandée aux freins ; drive : accélération du moteur ; res : traînée et roulement ; gx : pesanteur le long de la pente
    o.step = (dem, drive, res, gx, dt) => {
      const x0 = o.v; o.abs = false; let smax = 0;
      for (let i = Math.round(dt / DT); i--;) {
        const goal = Math.min(dem, pmax); o.P = goal > o.P ? Math.min(goal, o.P + up * DT) : Math.max(goal, o.P - 2 * up * DT);
        const tr = h * o.th * G; let F = 0; // o.th : tangage normalisé, égal à la décélération en g une fois établi
        for (let j = 0; j < 2; j++) { const q = ax[j], N = Math.max(0.05, j ? 1 - wf - tr / G : wf + tr / G), vv = Math.max(o.v, 0.3), e = Math.exp(-S.b * q.s), f = top * N * (q.s > 0 ? S.a * (1 - e) - S.c * q.s : 0), k = Math.max(0, top * N * (S.a * S.b * e - S.c)) / vv, fb = o.P * (j ? 1 - share : share) * q.k;
          q.u = clamp(q.u + DT * (f - fb) / (J + DT * k), 0, o.v); q.s = o.v > 0.05 ? (o.v - q.u) / vv : 0; F += f;
          if (o.v > 2 && o.P > 0.5) { if (q.s > S.s0 * 1.5) { q.k = Math.max(0.05, q.k - 12 * DT); o.abs = true; } else if (q.s < S.s0 * 0.9) q.k = Math.min(1, q.k + 3 * DT); if (q.k < 0.98) o.abs = true; } else q.k = Math.min(1, q.k + 5 * DT);
          if (o.v > 1) smax = Math.max(smax, q.s); }
        let a = drive - F - res + gx; if (o.v <= 0.02 && o.P >= Math.abs(gx) && drive < o.P) { a = 0; o.v = 0; }
        if (o.v <= 0 && a < 0) a = 0; const v1 = Math.max(0, o.v + a * DT); o.x += (o.v + v1) / 2 * DT; o.v = v1;
        o.dth += (w * w * (-a / G - o.th) - 2 * 0.35 * w * o.dth) * DT; o.th += o.dth * DT;
      }
      o.a = (o.v - x0) / dt; o.slip = smax; return o;
    };
    return o;
  }
  // Freinage d'urgence, freins au maximum. d : depuis l'appui. dv : depuis le passage à la vitesse voulue, freins déjà serrés (mesure usuelle au GPS).
  function stopping(p, mu, kmh) {
    const go = (v0, mark) => { const c = vehicle(p, mu, v0), D = c.x; let t = 0, x0 = mark ? null : 0; while (c.v > 0 && t < 90) { c.step(t < p.tb ? 0 : 20, 0, 0.5 * 1.2 * p.cda * c.v * c.v / p.m + p.crr * G, 0, 0.01); t += 0.01; if (x0 === null && c.v <= kmh / 3.6) x0 = c.x; } return c.x - x0; };
    return { d: go(kmh / 3.6), dv: go(kmh / 3.6 + 8, true) }; }
  Object.assign(L, { vehicle, stopping, SURF });
  if (typeof module !== 'undefined') module.exports = A;
})(typeof module !== 'undefined' ? require('./data.js') : self.ADAS);
