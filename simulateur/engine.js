/* Simulateur : un trajet de 1,9 km où les six fonctions roulent dans la même voiture, sur la même horloge.
 * Repère de la route : d = abscisse le long de la voie (m), l = position latérale (m, >0 = gauche, voie d'en face).
 * La chaîne : détections -> fusion -> prédiction -> décision -> direction et freins. */
(function (A) {
  'use strict';
  const { G, rng, phi, models: M } = A, { acc: ACC, voie: VOIE, fusion: FUS, prediction: PRED, trajectoire: TRAJ, aeb: AEB } = M;
  const DT = 0.01, SENSE = 5, END = 1900, NOSE = 2.2, LEN = 4.6, EDGE = -2, WLEN = 4.6;
  const FUNCS = [
    { k: 'acc', name: 'Régulateur de distance', off: 'La voiture garde son allure, même derrière plus lent.' },
    { k: 'voie', name: 'Maintien de voie', off: 'Personne ne tourne le volant dans le virage.' },
    { k: 'fusion', name: 'Fusion caméra et radar', off: 'La caméra travaille seule.' },
    { k: 'prediction', name: 'Prédiction des piétons', off: 'Un piéton ne compte qu’une fois sur la voie.' },
    { k: 'aeb', name: 'Freinage d’urgence', off: 'Le freinage reste doux, quoi qu’il arrive.' },
    { k: 'evite', name: 'Évitement', off: 'La voiture ne sait que freiner.' }
  ];
  const STAGES = [
    { k: 'suivre', name: 'Suivre une voiture', from: 0, f: 'acc' }, { k: 'virage', name: 'Tenir le virage', from: 460, f: 'voie' },
    { k: 'plaque', name: 'Ignorer une plaque', from: 800, f: 'fusion' }, { k: 'trottoir', name: 'Piéton qui s’arrête', from: 1000, f: 'prediction' },
    { k: 'surgit', name: 'Piéton qui surgit', from: 1190, f: 'aeb' }, { k: 'obstacle', name: 'Obstacle soudain', from: 1400, f: 'evite' }
  ];
  const WEATHER = { sec: { name: 'Temps sec', mu: 0.85, vis: 1 }, pluie: { name: 'Pluie', mu: 0.5, vis: 0.75 }, brouillard: { name: 'Brouillard', mu: 0.8, vis: 0.35 } };
  const ON = Object.fromEntries(FUNCS.map(f => [f.k, true]));
  const PLATE = 900, STOPPER = 1120, CROSSER = 1310, CRATE = 1730, EXIT = 400, PARK_GAP = 8;
  const CURVE = { a: 510, ramp: 50, b: 740, k: 1 / 165 };
  const curv = d => CURVE.k * Math.min(1, Math.max(0, (d - CURVE.a) / CURVE.ramp), Math.max(0, (CURVE.b - d) / CURVE.ramp));
  const limit = d => d < 990 ? 70 : d < 1370 ? 50 : 90;                    // km/h
  const SHIFT = 1.35;                                                        // déport visé, m
  const PATH_GAIN = 0.035;                                                   // rad/m, suivi d'une trajectoire planifiée
  const CLEARED = -0.7 + 0.85 + 0.85;                                       // déport minimal pour passer à côté de l'obstacle
  const REARM = 2.5;                                                         // s, arrêt puis réarmement par le conducteur
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const stageAt = d => { let i = STAGES.length - 1; while (d < STAGES[i].from) i--; return i; };

  /* opt : on (fonctions actives), weather, pace (multiplie les vitesses limites), seed, vary (tirer des situations différentes), log */
  function drive(opt = {}) {
    const on = { ...ON, ...opt.on }, W = WEATHER[opt.weather || 'sec'], pace = opt.pace || 1, seed = opt.seed || 1, R = rng(seed * 7 + 3), V = rng(seed * 13 + 5), n = () => opt.vary ? clamp(V.n(), -2.5, 2.5) : 0;
    const w = { slow: 34 + 7 * n(), hold: 5 + 1.5 * n(), vp1: 1.4 + 0.25 * n(), stop: 1.3 + 0.3 * n(), dec: 1.6 + 0.3 * n(), vp2: 1.4 + 0.3 * n(), hit: 0.3 * n(), drop: 46 + 4 * n(), far: 260 + 70 * n(), gust: 500 + 200 * n(), mu: clamp(W.mu + 0.06 * n(), 0.25, 1.05) };
    const S = { acc: { ...ACC.DEFAULT_SYS, h: 1.5, kv: 1.2 }, voie: VOIE.DEFAULT_SYS, fus: FUS.DEFAULT_SYS, pred: PRED.DEFAULT_SYS, traj: TRAJ.DEFAULT_SYS, aeb: AEB.DEFAULT_SYS };
    const st = { e: 0, psi: 0, vy: 0, r: 0 }; let d = 0, v = 70 / 3.6 * pace, a = 0, del = 0, cmd = 0, fe = 0, t = 0, hold = 0, mode = 'roule', why = null, want = 0, plan = null, ay = 0, taken = false; const buf = [];
    // Objets du trajet. kind : car, plate, ped, crate, oncoming. pc et pr : ce que voient la caméra et le radar.
    const mk = (id, kind, o) => ({ id, kind, ev: 0, conf: false, uc: 0, u1: 0, u2: 0, m: null, p: 0, gone: false, live: true, c: false, r: false, ...o });
    const lead = mk('lead', 'car', { d: 42, l: 0, v, pc: 0.97, pr: 0.85 }), plate = mk('plate', 'plate', { d: PLATE, l: 0, v: 0, pc: 0.08, pr: 0.4 * (1 - S.fus.rej) });
    const p1 = mk('p1', 'ped', { d: STOPPER, l: EDGE - 6, y: 6, v: 0, pc: 0.95, pr: 0.5, live: false }), p2 = mk('p2', 'ped', { d: CROSSER, l: -9, v: 0, pc: 0.95, pr: 0.5, live: false });
    const crate = mk('crate', 'crate', { d: CRATE, l: -0.7, v: 0, pc: 0.97, pr: 0.75, live: false }), onc = mk('onc', 'oncoming', { d: CRATE + 400, l: 3.5, v: 0, pc: 0.97, pr: 0.85, live: false });
    const objs = [lead, plate, p1, p2, crate, onc], swerveW = SHIFT;
    const res = STAGES.map(() => ({ ok: true, level: 0, text: '' })), stat = { gap: 9, emax: 0, plateBrake: 0, pedBrake: 0, acc: 0, urg: STAGES.map(() => false), swerved: false };
    const log = opt.log ? [] : null, bad = (i, level, text) => { if (level > res[i].level) Object.assign(res[i], { ok: false, level, text, t }); };
    let leadT = null, p1T = null, p2T = null, dropped = null, aeb = false, wait = 0, latch = false, rest = 0;
    const crash = (o, i, rel) => { bad(i, 2, `Choc à ${Math.round(rel * 3.6)} km/h`); o.gone = true; v = 0; a = 0; hold = 1.6; mode = 'choc'; aeb = false; latch = false; rest = 0; if (o === crate) plan = null; };

    for (let step = 0; d < END && t < 260; step++, t = step * DT) {
      const si = stageAt(d);
      if (hold > 0) { hold -= DT; if (hold <= 0) mode = 'roule'; }
      /* --- le monde --- */
      if (!lead.gone) { // ralentit, repart, puis quitte la route
        const cruise = 70 / 3.6 * pace; if (leadT === null && t > 5) leadT = t; const u = leadT === null ? -1 : t - leadT, low = w.slow / 3.6 * pace;
        const goal = u < 0 ? cruise : u < 3 + w.hold ? low : cruise * 1.1; lead.v += clamp(goal - lead.v, -3 * DT, 1.6 * DT); lead.d += lead.v * DT;
        lead.l = -10 * TRAJ.shape((lead.d - EXIT) / 45); if (lead.d > EXIT + 60) lead.gone = true;
      }
      if (p1T === null && STOPPER - d < 82 * pace) { p1T = t; p1.live = true; p1.v = w.vp1; p1.st = { y: 6, v: w.vp1 }; }
      if (p1T !== null && step % 5 === 0 && d < STOPPER + 30) { PRED.step('alarm', { vp: w.vp1, stop: w.stop, dec: w.dec }, p1.st); p1.y = p1.st.y; p1.v = p1.st.v; p1.l = EDGE - p1.y; }
      if (p2T === null && CROSSER - d < Math.max(v, 4) * AEB.HORIZON) { p2T = t; p2.live = true; p2.v = w.vp2; }
      if (p2T !== null) p2.l = Math.min(7.5, -(w.hit + w.vp2 * (AEB.HORIZON - (t - p2T))));
      if (dropped === null && CRATE - d - NOSE < w.drop) { dropped = t; crate.live = true; onc.live = true; onc.d = d + NOSE + w.far; onc.v = 80 / 3.6; }
      if (onc.live) onc.d -= onc.v * DT;

      /* --- voir : détections et fusion, à 20 Hz --- */
      if (step % SENSE === 0) {
        for (const o of objs) {
          if (o.gone || !o.live) continue; const x = o.d - (o.kind === 'car' ? LEN : 0) - d - NOSE; o.x = x;
          const hid = o === p2 && !AEB.visible(Math.max(x, 0.01), -o.l, PARK_GAP); o.hid = hid;
          o.uc = 0.6 * o.uc + 0.8 * R.n(); o.u1 = 0.6 * o.u1 + 0.8 * R.n(); o.u2 = 0.6 * o.u2 + 0.8 * R.n(); const nl = R.n();
          if (x < 0 || hid) { o.c = o.r = false; if (x < 0) { o.conf = false; o.ev = 0; } continue; }
          const pc = o.pc * FUS.fade(x, S.fus.rc * W.vis, 8), pr = o.pr * FUS.fade(x, S.fus.rr, 10), ca = Math.sqrt(0.3), cb = Math.sqrt(0.7);
          o.c = phi(-(ca * o.uc + cb * o.u1)) < pc; o.r = on.fusion && phi(-(ca * o.uc + cb * o.u2)) < pr;
          const wc = on.fusion ? S.fus.wc : S.fus.wc + S.fus.wr, wr = on.fusion ? S.fus.wr : 0;
          o.ev = clamp(o.ev + (x < S.fus.rc ? wc * (o.c ? FUS.HIT : -FUS.MISS) : 0) + (x < S.fus.rr ? wr * (o.r ? FUS.HIT : -FUS.MISS) : 0), -3, 25);
          if (o.ev > S.fus.th) o.conf = true; else if (o.ev < 0) o.conf = false;
          /* --- prévoir : intention des piétons --- */
          if (o.kind === 'ped') { const y = EDGE - o.l;
            if (o.conf && y > -6) { const s = Math.hypot(0.08, 0.004 * x), z = y + s * nl; o.m = o.m ? PRED.imm(o.m, z, s * s, S.pred.sw) : [0, 1].map(j => ({ y: z, v: j ? -0.5 : -1.3, a: s * s, b: 0, d: 0.5, w: j ? 0.3 : 0.7 })); o.p = PRED.crossing(o.m, S.pred.hor); }
            else if (!o.conf) { o.m = null; o.p = 0; }
            o.run = o.p > S.pred.th ? (o.run || 0) + 1 : 0; }
        }
        /* --- décider --- */
        const set = limit(d + 25) / 3.6 * pace; want = clamp(0.6 * (set - v), -2, 1.6); mode = hold > 0 ? 'choc' : curv(d) > 0 ? 'virage' : 'roule'; why = null; aeb = false;
        const ask = (x, m, o) => { if (x < want) { want = x; mode = m; why = o.id; } };
        const urgent = (o, ttc) => { if (on.aeb && ttc < S.aeb.ttc) { aeb = latch = true; ask(-S.aeb.amax, 'urgence', o); } };
        if (hold <= 0) for (const o of objs) {
          if (o.gone || !o.live || !o.conf || o.x < 0) continue; const x = Math.max(0.1, o.x), stop = m => v * v / (2 * Math.max(0.3, x - m));
          if (o === lead) { if (Math.abs(o.l) > 1.9) continue; const cl = v - o.v;
            if (on.acc) ask(ACC.follow(S.acc, x, -cl, v), 'suit', o); if (cl > 0.5) urgent(o, x / cl); }
          else if (o.kind === 'ped') { const inLane = Math.abs(o.l) < 1.6, coming = on.prediction && o.run >= 3 && o.l < 1.6;
            if (coming || inLane) { ask(-clamp(stop(3), 0, 3), 'ralentit', o); if (v > 0.3) urgent(o, x / v); } }
          else if (o === crate || o === plate) {
            if (o === crate && plan && plan.act === 'swerve') continue;
            if (o === crate && !plan) { const s = { v0: v * 3.6, d: x, w: swerveW, far: onc.d - d - NOSE, vo: onc.v * 3.6, mu: w.mu }; plan = TRAJ.plan(s, { ...S.traj, lat: 0.1 }, s.far * (1 + 0.08 * R.n()), s.vo * (1 + 0.08 * R.n())); if (!on.evite) plan.act = 'brake'; plan.d0 = d; plan.t0 = t; plan.v = v; if (plan.act === 'swerve') { stat.swerved = true; continue; } }
            const need = stop(3); ask(-clamp(need, 0, on.aeb ? S.aeb.amax : 3), need > 3.5 && on.aeb ? 'urgence' : 'freine', o); if (v > 0.3) urgent(o, x / v); }
        }
        // Freinage d'urgence verrouillé jusqu'à l'arrêt ; le régulateur reste en veille jusqu'à ce que le conducteur le réarme.
        if (hold > 0) { latch = false; rest = 0; }
        if (latch) { if (v > 0.05) { want = -S.aeb.amax; mode = 'urgence'; } else { latch = false; rest = REARM; } }
        if (rest > 0) { rest -= SENSE * DT; want = -1; mode = 'veille'; }
        if (plan && plan.act === 'swerve' && d < CRATE + 60 && hold <= 0 && !latch && rest <= 0) { mode = 'evite'; why = 'crate'; want = Math.max(want, -0.5); if (want > 0) want = 0; }
        if (mode === 'urgence') stat.urg[si] = true;

        /* --- agir : direction --- */
        if (plan && plan.act === 'swerve') { // trajectoire planifiée, suivie avec les capteurs embarqués : pas de retard de caméra
          const D = plan.v * plan.T, back = Math.max(plan.d0 + D, CRATE + WLEN + LEN - NOSE), q = x => swerveW * (TRAJ.shape((x - plan.d0) / D) - TRAJ.shape((x - back) / D));
          const at = d + v * 0.12, kr = q(at + 1) - 2 * q(at) + q(at - 1), slope = (q(d + 1) - q(d - 1)) / 2, err = st.e - q(d) + 0.35 * (st.vy + v * st.psi - v * slope);
          cmd = kr * (VOIE.L + VOIE.KUS * v * v) - PATH_GAIN * err; fe = 0; buf.length = 0;
        } else { const inCurve = d > CURVE.a - 40 && d < CURVE.b + 10, help = on.voie || !inCurve || taken, look = S.voie.look;
          buf.push([st.e + v * look * st.psi + S.voie.noise * 0.6 * R.n(), curv(d + v * look / 2)]); if (buf.length > 3) buf.shift();
          fe += (buf[0][0] - fe) * 0.25; cmd = help ? buf[0][1] * (VOIE.L + VOIE.KUS * v * v) - S.voie.gain * Math.PI / 180 * fe : 0; }
      }
      /* --- agir : freins, moteur, trajectoire --- */
      const top = w.mu * G; a += (clamp(hold > 0 ? 0 : want, -top, 2) - a) * DT / (want < a ? 0.18 : 0.3); if (hold > 0) { v = 0; a = 0; }
      v = Math.max(0, v + a * DT); const k = curv(d), rm = S.voie.rate * Math.PI / 180 * 1.5; del += clamp(cmd - del, -rm * DT, rm * DT);
      if (v > 5) ay = VOIE.bike(st, del, v, k, w.mu, d > CURVE.a && d < CURVE.b ? w.gust * Math.sin(2.2 * t) : 0, DT);
      else { st.vy = 0; st.r = v * del / VOIE.L; st.psi += (st.r - k * v) * DT; st.e += v * st.psi * DT; ay = v * st.r; }
      d += v * DT;

      // Arrêtée devant l'obstacle, la voiture attend qu'on le dégage.
      if (crate.live && !crate.gone && v < 0.1 && CRATE - d - NOSE < 12 && hold <= 0) { wait += DT; if (wait > 2.5) { crate.gone = true; plan = null; } }

      /* --- bilan --- */
      const nose = d + NOSE, lx = lead.gone ? 999 : lead.d - LEN - nose;
      if (!lead.gone && Math.abs(lead.l) < 1.8) { if (v > 3) stat.gap = Math.min(stat.gap, lx / v); if (lx <= 0) crash(lead, 0, v - lead.v); }
      if (si === 1) { stat.emax = Math.max(stat.emax, Math.abs(st.e)); if (Math.abs(st.e) > 1.9 && !taken) { bad(1, 2, 'Sortie de voie'); taken = true; Object.assign(st, { e: 0, psi: 0, vy: 0, r: 0 }); hold = 1.6; mode = 'choc'; } else if (Math.abs(st.e) > VOIE.HALF) bad(1, 1, 'La voiture mord la ligne'); }
      if (why === 'plate') stat.plateBrake = Math.max(stat.plateBrake, -a); if (why === 'p1') stat.pedBrake = Math.max(stat.pedBrake, -a);
      if (!p2.gone && p2.live && nose >= CROSSER && nose - v * DT < CROSSER + 0.001 && Math.abs(p2.l - st.e) < AEB.EDGE && v > 0.05) crash(p2, 4, v);
      if (!crate.gone && crate.live && nose >= CRATE && d - NOSE < CRATE + WLEN && st.e < CLEARED) { crash(crate, 5, v); }
      if (onc.live && !onc.gone && onc.d <= nose && onc.d > d - NOSE - LEN && st.e > TRAJ.CLEAR) { bad(5, st.e > 1.65 ? 2 : 1, st.e > 1.65 ? 'Choc avec la voiture d’en face' : 'Croisement à moins d’un mètre'); if (st.e > 1.65) { onc.gone = true; crash(crate, 5, v + onc.v); } }
      if (log && step % 5 === 0) log.push({ t, d, e: st.e, psi: st.psi, v, a, del, ay, mode, why, si, objs: objs.filter(o => o.live && !o.gone && Math.abs(o.d - d) < 260).map(o => ({ id: o.id, kind: o.kind, d: o.d, l: o.l, v: o.v, ev: o.ev, conf: o.conf, c: o.c, r: o.r, p: o.p, hid: o.hid, x: o.x })), plan: plan && { act: plan.act, d0: plan.d0, D: plan.v * plan.T, canStop: plan.canStop, canPass: plan.canPass, free: plan.free } });
    }
    const fr = (x, q = 1) => x.toFixed(q).replace('.', ',');
    if (res[0].ok) { if (stat.urg[0]) bad(0, 1, 'Rattrapé par le freinage d’urgence'); else res[0].text = `Au plus près : ${fr(stat.gap)} s`; }
    if (res[1].ok) res[1].text = `Écart maximal : ${fr(stat.emax, 2)} m`;
    if (stat.plateBrake > 1.5) bad(2, 1, 'Freinage pour rien'); else res[2].text = 'Aucun freinage inutile';
    if (stat.pedBrake > 1.5) bad(3, 1, 'Freinage pour rien'); else res[3].text = 'Passe sans freiner';
    if (res[4].ok) res[4].text = 'Piéton évité'; if (res[5].ok) res[5].text = stat.swerved ? 'Contourné' : 'Arrêt avant l’obstacle';
    return { res, log, tEnd: t, world: w, stat, done: d >= END };
  }
  A.trip = { drive, FUNCS, STAGES, WEATHER, ON, curv, limit, stageAt, END, NOSE, LEN, EDGE, WLEN, PLATE, STOPPER, CROSSER, CRATE, EXIT, PARK_GAP, SHIFT, CLEARED };
  if (typeof module !== 'undefined') module.exports = A;
})(typeof module !== 'undefined' ? require('../projects') : self.ADAS);
