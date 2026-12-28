(function (A) {
  'use strict';
  const D = A.draw, { fr } = D, E = A.models.aeb;
  A.scenes.aeb = {
    limits: 'Une voiture en ligne droite, un seul piéton, un conducteur qui ne réagit pas et un freinage qui ne se relâche jamais. Les chocs latéraux sont ignorés.',
    slow: .45,
    story(kind, r, sys) { const s = r.scenario, seen = r.tSeen === null ? null : E.HORIZON - r.tSeen;
      if (kind === 'ghost') return `Le piéton marche à ${fr(s.vp, 1)} m/s et s’arrête à ${fr(s.stop, 2)} m du passage de la voiture. Le système a freiné à fond pour rien, ${fr(E.HORIZON - r.tTrig, 2)} s avant le croisement prévu.`;
      if (r.tTrig === null) return `Le piéton devient visible ${seen === null ? 'trop tard' : fr(seen, 2) + ' s avant l’impact'}, et le système ne freine jamais. Choc à ${fr(r.impact)} km/h.`;
      return `Piéton visible ${fr(seen, 2)} s avant l’impact prévu, freinage demandé ${fr(r.tTrig - r.tSeen, 2)} s plus tard. Choc à ${fr(r.impact)} km/h pour une vitesse initiale de ${fr(s.v0)} km/h.`; },
    draw(c, W, H, t, r, sys, kind) {
      const g = D.at(r.log, t), x = g.of(l => l.x), y = g.of(l => l.y), v = g.of(l => l.v), s = r.scenario;
      const k = Math.min(H / 11.5, W / 21), px = W - Math.min(5.2, W / k / 6) * k, y0 = Math.min(H - 6.3 * k, H * .6), Y = m => y0 + m * k, X = m => px - m * k;
      D.ground(c, W, H); const curb = Y(4.6); c.fillStyle = '#a9adb3'; c.fillRect(0, curb, W, H); c.fillStyle = '#d2d5d9'; c.fillRect(0, curb, W, .22 * k);
      c.strokeStyle = '#979ba2'; c.lineWidth = 1; for (let m = -6; m < 60; m += 2) { c.beginPath(); c.moveTo(X(m), curb + .22 * k); c.lineTo(X(m), H); c.stroke(); }
      c.fillStyle = '#eceef0'; for (let m = -6; m < 80; m += 4.5) c.fillRect(X(m), Y(-2), 1.6 * k, .14 * k);
      const w = E.EDGE + sys.margin; c.fillStyle = 'rgba(120,170,255,.2)'; c.fillRect(X(x), Y(-w), px + 1.2 * k - X(x), 2 * w * k);
      const seen = E.visible(x, y, s.gap);
      if (x > .3) { if (seen) D.line(c, [[X(x), Y(0)], [px, Y(y)]], '#fff'); else { const e = x - s.gap, q = [[X(x), Y(0)], [X(s.gap), Y(E.PARK_Y)]]; if (e > 0) q.push([px, Y(E.PARK_Y * x / e)]); D.line(c, q, 'rgba(255,255,255,.45)', 1.5, [6, 6]); } }
      ['#8793a3', '#5f6b7a', '#b8bdc4', '#74808e'].forEach((q, j) => D.car(c, X(s.gap + j * 5.6), Y(E.PARK_Y + .95), k, q, { L: 4.6, w: 1.9 }));
      if (y < 9) D.ped(c, px, Y(y), k, Math.abs(g.p.y - g.q.y) > 1e-4 ? Math.sin(t * 9) * .2 * k : 0);
      D.car(c, X(x), Y(0), k, '#1d63d8', { brake: g.p.a > .2 });
      const end = t >= r.tEnd - 1e-6, trig = r.tTrig !== null && t >= r.tTrig;
      return { left: `${fr(v * 3.6)} km/h, à ${fr(Math.max(0, x), 1)} m`, red: trig, badge: end && r.impact ? `Choc à ${fr(r.impact)} km/h` : trig ? (kind === 'ghost' ? 'Freinage pour rien' : 'Freinage') : seen ? 'Piéton visible' : 'Piéton masqué' };
    }
  };
})(self.ADAS);
