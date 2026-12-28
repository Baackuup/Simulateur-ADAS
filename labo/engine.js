/* Moteur du simulateur : essai en ligne droite, pas de 10 ms, reproductible à graine fixe.
 * Chaîne : capteurs -> suivi (Kalman) -> AEB, ACC et conducteur -> freins et moteur -> véhicule. */
(function (A) {
  'use strict';
  const { G, rng } = A, L = A.labo, DT = 0.01, KMH = 3.6, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const AEB = ['Prêt', 'Alerte', 'Freinage partiel', 'Freinage maximal', 'Maintien à l’arrêt'], ACC = ['Coupé', 'Actif', 'Maintien à l’arrêt', 'Attend le conducteur', 'En veille'], DRV = ['Aucune action', 'Freine', 'Reprend la route'];

  // Décélération maximale permise par les freins et par l'adhérence.
  const brakeCap = (p, mu) => Math.min(p.fb * 1000 / p.m, p.eta / 100 * mu * G);
  // Suivi à deux états (position, vitesse) ; mesure de position, et de vitesse si elle existe.
  function kf(x, v, sx, sv) { return { x, v, a: sx * sx, b: 0, d: sv * sv }; }
  function predict(f, dt, q) { f.x += f.v * dt; f.a += dt * (2 * f.b + dt * f.d) + q * q * dt ** 4 / 4; f.b += dt * f.d + q * q * dt ** 3 / 2; f.d += q * q * dt * dt; }
  function update(f, z, s) { const k = f.a + s * s, g = f.a / k, h = f.b / k, r = z - f.x; f.x += g * r; f.v += h * r; f.d -= h * f.b; f.b *= 1 - g; f.a *= 1 - g; }
  function updateV(f, z, s) { const k = f.d + s * s, g = f.b / k, h = f.d / k, r = z - f.v; f.x += g * r; f.v += h * r; f.a -= g * f.b; f.b *= 1 - h; f.d *= 1 - h; }

  // Position de chaque acteur, indépendante du véhicule testé.
  function actor(o, i, sc, wid) {
    const K = L.KINDS[o.kind], v0 = sc.v / KMH, x = o.du === 's' ? o.d * v0 : o.d, s = { i, kind: o.kind, vru: !!K.vru, l: o.cross ? K.w : K.l, w: o.cross ? K.l : K.w, x, y: o.y, v: o.v / KMH, vy: 0, a: 0 };
    if (o.cross) { const c = o.cross, vy = Math.max(.1, c.vy / KMH), edge = c.side * wid / 2, yi = edge - c.side * c.imp / 100 * wid, from = c.side * Math.max(c.y0, wid / 2 + .3), stopY = c.stop === null || c.stop === undefined ? null : edge + c.side * (c.stop + s.w / 2), tHit = (x + s.l / 2) / Math.max(v0, .5), t0 = Math.max(0, tHit - Math.abs(from - yi) / vy);
      s.y = from; s.step = t => { let y = from - c.side * vy * Math.max(0, t - t0), vv = t > t0 ? -c.side * vy : 0; if (stopY !== null && (y - stopY) * c.side <= 0) { y = stopY; vv = 0; } if (y * c.side < -8) { y = -8 * c.side; vv = 0; } s.y = y; s.vy = vv; }; }
    else { const ev = [...(o.ev || [])].sort((a, b) => a.t - b.t); s.step = t => { let e = null; for (const q of ev) if (t >= q.t) e = q; const goal = e ? e.v / KMH : o.v / KMH, a = e ? Math.abs(e.a) : 0; s.a = Math.abs(goal - s.v) < a * DT + 1e-9 ? 0 : Math.sign(goal - s.v) * a; s.v = s.a ? s.v + s.a * DT : e ? goal : s.v; s.x += s.v * DT;
      if (o.lat) { const u = clamp((t - o.lat.t) / Math.max(.1, o.lat.dur), 0, 1), f = u * u * (3 - 2 * u), y = o.y + (o.lat.y - o.y) * f; s.vy = (y - s.y) / DT; s.y = y; } }; }
    return s;
  }
  // Le segment capteur -> cible coupe-t-il un autre acteur ?
  function hidden(o, all, xs) {
    const tx = o.x + o.l / 2, ty = o.y;
    for (const q of all) { if (q === o || q.vru) continue; let a = 0, b = 1; const dx = tx - xs, dy = ty, x1 = q.x, x2 = q.x + q.l, y1 = q.y - q.w / 2, y2 = q.y + q.w / 2; if (dx <= 0 || x1 > tx) continue;
      a = Math.max(a, (x1 - xs) / dx); b = Math.min(b, (x2 - xs) / dx); if (Math.abs(dy) < 1e-9) { if (y1 > 0 || y2 < 0) continue; } else { const u = y1 / dy, v = y2 / dy; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); } if (a < b) return true; }
    return false;
  }

  function run(p, sc, opt = {}) {
    const R = rng((opt.seed || 1) * 7919 + 11), mu = sc.mu, cap = brakeCap(p, mu), wE = p.wid, slope = Math.atan((sc.slope || 0) / 100), res0 = v => p.crr * G + .5 * 1.2 * p.cda * v * v / p.m;
    const acts = sc.actors.map((o, i) => actor(o, i, sc, wE)), tracks = acts.map(() => null), pend = [], bq = [], nb = Math.round(p.tb / DT), cyc = Math.max(1, Math.round(p.cyc / 1000 / DT)), lat = Math.round(p.lat / 1000 / DT) * DT;
    let t = 0, x = 0, v = sc.v / KMH, a = 0, b = 0, drive = 0, aeb = 0, acc = sc.acc && p.acc ? 1 : 0, drv = 0, cmd = 0, tFree = 0, tStop = 0, tClear = 0, tMove = null, tWarn = null, tSee = null, tDrvB = null, tCalm = 0, helped = false, hit = null, end = Infinity, tRes = 0;
    const vset = (sc.vset || sc.v) / KMH, evs = [], ev = (s, k) => { if (!hit || k === 'bad') evs.push({ t, s, k }); }, log = [], M = { vmin: v, bmax: 0, ttcMin: Infinity, gapMin: Infinity, jmax: 0, tWarn: null, tPart: null, tFull: null, tRel: null, tStop: null, vWarn: null }; let aPrev = 0; const jf = [];
    const setAcc = s => { if (s !== acc) { acc = s; ev('ACC : ' + ACC[s].toLowerCase(), 'acc'); } };
    for (let i = 0; t < Math.min(sc.dur, end) + 1e-9; i++, t = i * DT) {
      /* capteurs : mesures prises maintenant, disponibles après la latence */
      if (i % cyc === 0) acts.forEach((o, k) => {
        const dx = o.x - x, vis = dx > 0 && !hidden(o, acts, x - 1.5) , ang = Math.atan2(Math.abs(o.y), Math.max(.01, dx + o.l / 2)) * 57.2958, r1 = R.u(), r2 = R.u(), n1 = R.n(), n2 = R.n(), n3 = R.n();
        const c = !!p.cam && vis && dx < (o.vru ? p.camP : p.camR) * sc.fog / 100 && ang < p.camF && r1 * 100 < p.pd, r = !!p.rad && vis && dx < (o.vru ? p.radP : p.radR) && ang < p.radF && r2 * 100 < p.pd;
        pend.push({ at: t + lat, k, c, r, dx: dx + p.sx * n1, y: o.y + p.sy * n2, v: r ? o.v + p.sv * n3 : null, vis: vis && dx > 0 }); });
      while (pend.length && pend[0].at <= t + 1e-9) { const z = pend.shift(); let T = tracks[z.k];
        const cdt = cyc * DT, xo = z.dx; // distance relative au moment de la mesure
        if (T) { predict(T.lon, cdt, 4); T.lon.x -= (T.ve || 0) * cdt; predict(T.la, cdt, 3); }
        if (z.c || z.r) { if (!T) T = tracks[z.k] = { lon: kf(xo, z.v === null ? 0 : z.v, Math.max(.05, p.sx), z.v === null ? 8 : 1), la: kf(z.y, 0, Math.max(.02, p.sy), 2), n: 0, miss: 0, conf: false, moved: false, nc: 0, nr: 0 };
          else { update(T.lon, xo, Math.max(.05, p.sx)); update(T.la, z.y, Math.max(.02, p.sy)); }
          if (z.v !== null) updateV(T.lon, z.v, Math.max(.02, p.sv));
          T.n++; T.miss = 0; if (z.c) T.nc++; if (z.r) T.nr++; if (!T.conf && T.n >= p.nc) { T.conf = true; ev(`${L.KINDS[acts[z.k].kind].n} confirmé${acts[z.k].kind === 'car' || acts[z.k].kind === 'moto' ? 'e' : ''} à ${Math.round(acts[z.k].x - x)} m`, 'sen'); } if (T.conf && Math.abs(T.lon.v) > 1.5) T.moved = true; }
        else if (T && ++T.miss > (T.conf ? 6 : 1)) tracks[z.k] = null;
        if (tracks[z.k]) tracks[z.k].ve = v; }

      /* menaces et cible de suivi, à partir des pistes seulement */
      let best = null, lead = null;
      tracks.forEach((T, k) => { if (!T || !T.conf) return; const o = acts[k], dx = T.lon.x + (T.lon.v - v) * lat, y = T.la.x + T.la.v * lat, half = (wE + o.w) / 2; if (dx < -.5) return;
        if (!o.vru && Math.abs(y) < 1.3 && (T.moved || p.stat) && (!lead || dx < lead.dx)) lead = { dx: Math.max(.05, dx), v: T.lon.v, k };
        const rel = v - T.lon.v; if (rel < .3) return; const ttc = Math.max(.01, dx) / rel, yh = Math.abs(T.la.v) > .4 ? y + T.la.v * ttc : y, inNow = Math.abs(y) < half; if (Math.abs(yh) > half + p.marg && !(inNow && dx < 1)) return; if (p.two && !(T.nc >= p.nc && T.nr >= p.nc)) return;
        const need = rel * rel / (2 * Math.max(.1, dx - .5)); if (!best || ttc < best.ttc) best = { ttc, need, k, dx, rel }; });

      /* AEB */
      const was = aeb; if (p.aeb) {
        const on = best && best.need >= p.gate && v * KMH >= p.vMin, keep = aeb === 2 && (best && best.ttc < Math.max(p.ttcW, p.ttcP) || v < 1.5), // un freinage partiel dure tant que l'alerte dure, et va au bout à très basse vitesse
          lvl = best && best.ttc < p.ttcF && (on || keep) ? 3 : keep ? 2 : !best ? 0 : on && best.ttc < p.ttcP ? 2 : best.ttc < p.ttcW && v * KMH >= p.vMin && best.need > Math.min(p.gate, 1.5) ? 1 : 0;
        if (aeb === 4) { tFree += DT; if (tFree > p.tHold) { aeb = 0; tFree = 0; tClear = 0; } }
        else if (aeb === 3) { if (v <= .01) { aeb = 4; tFree = 0; } else if (p.rel) { tFree = lvl ? 0 : tFree + DT; if (tFree > p.tRel) { aeb = 0; tFree = 0; M.tRel = t; ev('AEB : freinage relâché, danger écarté', 'aeb'); } } }
        else if (aeb === 2) { if (lvl === 3) aeb = 3; else if (v <= .01) { aeb = 4; tFree = 0; } else if (lvl < 2) { tFree += DT; if (tFree > p.tRel) { aeb = lvl; tFree = 0; } } else tFree = 0; }
        else aeb = lvl;
        if (aeb !== was) { if (aeb > was || aeb === 0 && was !== 3) ev('AEB : ' + AEB[aeb].toLowerCase(), 'aeb'); if (aeb >= 1 && M.tWarn === null) { M.tWarn = t; M.vWarn = v; } if (aeb === 2 && M.tPart === null) M.tPart = t; if (aeb === 3 && M.tFull === null) M.tFull = t; if (aeb >= 2) helped = true; }
      }
      const bA = aeb === 3 || aeb === 4 ? p.aF : aeb === 2 ? p.aP : 0;

      /* conducteur : réagit après son temps de réaction, contrairement au système */
      let bD = 0; if (p.drv) { let danger = false; if (p.drv === 1) danger = aeb >= 1 && aeb <= 3; else for (const o of acts) { const rel = v - o.v, dx = o.x - x; if (dx > 0 && rel > .3 && !hidden(o, acts, x - 1.5) && dx / rel < 4 && rel * rel / (2 * Math.max(.1, dx - 1)) > 1.5 && Math.abs(o.y + o.vy * dx / rel) < (wE + o.w) / 2 + .3) danger = true; }
        if (danger) { if (tSee === null) tSee = t; tCalm = 0; } else { tCalm += DT; if (tCalm > .5 && !(tDrvB !== null && v > .01 && p.drv === 1)) { tSee = null; if (tDrvB !== null && v > .01 || tCalm > 1.5) tDrvB = null; } }
        if (tSee !== null && t - tSee >= p.tr && tDrvB === null) { tDrvB = t; helped = true; ev('Conducteur : freine', 'drv'); } if (tDrvB !== null) bD = p.drvB; }

      /* ACC */
      if (acc && acc !== 4 && (aeb >= 2 || bD > 0)) { setAcc(4); }
      let want = 0; const free = clamp(.6 * (vset - v), -1.5, p.accA);
      if (acc === 1) { want = clamp(free, -p.accB, p.accA); if (lead) want = Math.min(want, clamp(p.kp * (lead.dx - p.d0 - p.h * v) + p.kv * (lead.v - v), -p.accB, p.accA)); const stop = lead && lead.v < .5; if (stop && v < 4) want = clamp(-v * v / (2 * Math.max(.3, lead.dx - p.d0)), -p.accB, 0); // fin d'approche : décélération constante jusqu'à la distance d'arrêt
      if (stop && v < .4 && lead.dx < p.d0 + 1.5) { setAcc(2); tStop = 0; } }
      if (acc === 2) { tStop += DT; want = -1; if (lead ? lead.v > .8 && lead.dx > p.d0 * .8 : tStop > .5) { if (tStop <= p.tAuto) setAcc(1); else { setAcc(3); tRes = 0; } } else if (tStop > p.tAuto) { setAcc(3); tRes = 0; } }
      if (acc === 3) { want = -1; const go = !lead || lead.v > .8; tRes = go ? tRes + DT : 0; if (p.re && tRes >= p.tr) { ev('Conducteur : presse RES', 'drv'); setAcc(1); } }

      /* reprise par le conducteur après une intervention */
      let man = 0; const clear = aeb === 0 && !bD && !acts.some(o => o.x + o.l > x && o.x - x < 30 + 2 * v && Math.abs(o.y + o.vy) < (wE + o.w) / 2 + .8 && o.v < v + .5);
      if (helped) { tClear = clear ? tClear + DT : 0; if (p.re && tClear >= p.tRe && (acc === 4 || acc === 0)) { helped = false; drv = 2; ev(acc === 4 ? 'Conducteur : repart et réarme l’ACC' : 'Conducteur : repart', 'drv'); if (acc === 4) setAcc(1); } }
      const coast = -res0(v) - (v > 1 ? .4 : 0); // pied levé : traînée, roulement et frein moteur
      if (acc === 0 || acc === 4) man = helped ? (v < .05 ? -1 : coast) : free; const target = acc === 1 || acc === 2 || acc === 3 ? want : man;
      const jl = acc === 1 ? p.accJ : 12; cmd += clamp(target - cmd, -jl * DT, jl * DT); if (aeb >= 2 || bD) cmd = Math.min(cmd, 0);
      const drvS = bD > 0 ? 1 : drv === 2 && Math.abs(v - vset) > 1 ? 2 : 0; if (!drvS) drv = 0;

      /* freins : temps mort, montée en pression, plafond ; moteur : puissance et adhérence */
      bq.push(Math.max(bA, bD, -Math.min(0, cmd))); const dem = bq.length > nb ? bq[bq.length - 1 - nb] : 0, goal = Math.min(dem, cap), dB = cap / p.tm * DT; b = goal > b ? Math.min(goal, b + dB) : Math.max(goal, b - 2 * dB);
      const up = Math.min(cmd > 0 ? cmd : 0, Math.min(p.pw * 850 / (p.m * Math.max(v, 1)), .45 * mu * G)); drive += (up - drive) * DT / .25;
      const gx = -G * Math.sin(slope); a = v > 0 || drive > 0 ? drive - b + (b > .3 || drive < .05 ? gx : 0) : 0; if (v <= 0 && b >= -gx && drive < b + .01) a = Math.min(0, a);
      const vn = Math.max(0, v + a * DT); if (vn === 0 && v > 0 && M.tStop === null && !hit) { M.tStop = t; ev('Véhicule arrêté', 'veh'); }

      /* bilan et enregistrement */
      let near = null; for (const o of acts) { const dx = o.x - x, half = (wE + o.w) / 2; if (dx + o.l > 0 && Math.abs(o.y) < half + (o.vru ? 0 : 0)) { if (dx > -.5 && (!near || dx < near.dx)) near = { dx, o }; } }
      const main = acts[0], rel0 = main ? v - main.v : 0, gap0 = main ? main.x - x : null, tt = near && v - near.o.v > .1 && near.dx > 0 ? near.dx / (v - near.o.v) : null;
      if (!hit) { if (tt !== null) M.ttcMin = Math.min(M.ttcMin, tt); if (near && near.dx >= 0) M.gapMin = Math.min(M.gapMin, near.dx); M.bmax = Math.max(M.bmax, -a); M.vmin = Math.min(M.vmin, vn); jf.push(a); if (jf.length > 10) jf.shift(); }
      const J = jf.length > 9 ? (jf[9] - jf[0]) / .09 : 0; if (!hit && v > .5) M.jmax = Math.max(M.jmax, Math.abs(J));
      if (i % 2 === 0) log.push({ t, x, v, a, dem: -Math.max(bA, bD, -Math.min(0, cmd)) + Math.max(0, bA || bD ? 0 : cmd), j: J, aeb, acc, drv: drvS, ttc: tt, ttcE: best ? best.ttc : null, gap: gap0, vT: main ? main.v : null, need: best ? best.need : 0, o: acts.map((o, k) => ({ x: o.x, y: o.y, v: o.v, vy: o.vy, c: !!(tracks[k] && tracks[k].conf), n: tracks[k] ? tracks[k].n : 0, tx: tracks[k] ? x + tracks[k].lon.x : null })) });
      for (const o of acts) { if (hit) break; const dx = o.x - x; if (dx <= 0 && x - p.len < o.x + o.l && Math.abs(o.y) < (wE + o.w) / 2) { const front = dx > -.6; hit = { k: o.i, t, v: v * KMH, rel: Math.max(0, v - o.v) * KMH, front }; ev(`${front ? 'Choc' : 'Contact latéral'} avec ${L.KINDS[o.kind].n.toLowerCase()}, ${hit.rel.toFixed(0)} km/h relatifs`, 'bad'); end = t + .6; } }
      if (hit) { v = 0; a = 0; b = 0; drive = 0; cmd = 0; } else { x += (v + vn) / 2 * DT; v = vn; } for (const o of acts) if (!hit) o.step(t + DT);
      aPrev = a;
    }
    return { log, ev: evs, hit, M: { ...M, stopGap: M.tStop !== null && !hit && acts[0] ? log.reduce((g, l) => l.t <= M.tStop + .02 ? l.gap : g, null) : null, lead: M.tWarn !== null && M.tFull !== null ? M.tFull - M.tWarn : null }, cap, tEnd: log[log.length - 1].t };
  }

  // Rejoue les essais du règlement qui s'applique au véhicule : [vitesse, limite admise, vitesse d'impact simulée].
  function regulation(p, cat) {
    const Lm = L.LIMITS[cat], q = { ...p, drv: 0, acc: 0, aeb: 1 }, base = { acc: 0, road: 'piste', mu: 1, fog: 100, slope: 0, dur: 16 }, worst = (v, actors) => { let w = 0; for (let s = 1; s <= 3; s++) { const h = run(q, { ...base, v, vset: v, actors }, { seed: s }).hit; if (h) w = Math.max(w, h.rel); } return w; };
    const car = o => ({ kind: 'car', d: 6, du: 's', y: 0, v: 0, ev: [], ...o });
    return { src: Lm.src, aMin: Lm.aMin, fixe: Lm.car.map(([v, m]) => [v, m, worst(v, [car({})])]), mobile: Lm.car.filter(r => r[0] <= 70).map(([v, m]) => [v, m, worst(v + 20, [car({ v: 20 })])]), pieton: Lm.ped && Lm.ped.map(([v, m]) => [v, m, worst(v, [car({ kind: 'adult', cross: { side: -1, vy: 5, imp: 50, y0: 5, stop: null } })])]) };
  }
  Object.assign(A.labo, { run, regulation, brakeCap, AEB, ACC, DRV, DT });
  if (typeof module !== 'undefined') module.exports = A;
})(typeof module !== 'undefined' ? require('./data.js') : self.ADAS);
