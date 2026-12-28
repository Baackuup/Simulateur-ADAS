(function (A) {
  'use strict';
  const D = A.draw, { fr } = D, E = A.models.trajectoire;
  A.scenes.trajectoire = {
    limits: 'Une décision unique, prise à l’apparition de l’obstacle et jamais révisée : ni freinage pendant l’évitement, ni réaction de la voiture d’en face. Un vrai planificateur recalcule sa trajectoire plusieurs fois par seconde.',
    slow: .6,
    story(kind, r, sys) { const s = r.scenario, p = r.plan, why = r.act === 'swerve' ? 'choisit d’éviter' : p.canStop ? 'choisit de freiner, car la distance semble suffire' : p.canPass ? 'freine, car la voie d’en face semble prise' : 'freine, faute de place pour éviter';
      const end = r.res === 'hit' ? `Choc avec l’obstacle à ${fr(r.impact)} km/h.` : r.res === 'face' ? `Les deux voitures se croisent à moins d’un mètre, à ${fr(r.impact)} km/h de vitesse relative.` : 'Tout se passe bien.';
      return `Obstacle à ${fr(s.d)} m, à ${fr(s.v0)} km/h, adhérence réelle ${fr(s.mu, 2)} contre ${fr(sys.mua, 2)} supposée. Le système ${why}. ${end}`; },
    draw(c, W, H, t, r, sys, kind) {
      const g = D.at(r.log, t), x = g.of(l => l.x), y = g.of(l => l.y), v = g.of(l => l.v), xo = g.of(l => l.xo), s = r.scenario, k = Math.max(W / (s.d + 48), Math.min(9, H / 16)), cam = Math.max(-9, Math.min(x - 14, s.d + 30 - W / k)), X = m => (m - cam) * k, y0 = H * .5 + 1.75 * k, Y = m => y0 - m * k;
      c.fillStyle = '#7f8791'; c.fillRect(0, 0, W, H); c.fillStyle = '#4a4f58'; c.fillRect(0, Y(5.6), W, 7.7 * k); c.fillStyle = '#eceef0'; c.fillRect(0, Y(5.35), W, 2); c.fillRect(0, Y(-1.8), W, 2);
      for (let m = Math.floor(cam / 9) * 9; m < cam + W / k; m += 9) c.fillRect(X(m), Y(1.75), 3 * k, 2);
      if (r.act === 'swerve') D.line(c, r.log.map(l => [X(l.x), Y(l.y)]), 'rgba(255,210,63,.75)', 2, [7, 5]); else { const stop = v * v / (2 * Math.min(9, s.mu * 9.81)); D.line(c, [[X(x), Y(0)], [X(x + stop), Y(0)]], 'rgba(255,210,63,.75)', 3); }
      D.rr(c, X(s.d), Y(s.w - 1.05), E.LEN * k, (s.w - 1.05 + 1.5) * k, 4, '#c65a1e'); D.rr(c, X(s.d) + .3 * k, Y(s.w - 1.05) + .2 * k, (E.LEN - .6) * k, Math.max(3, (s.w - .05) * k), 3, '#e27a35');
      D.car(c, X(xo), Y(3.5), k, '#b8bdc4', { flip: true }); D.car(c, X(x), Y(y), k, '#1d63d8', { brake: r.act === 'brake' && t >= sys.lat && v > 0 });
      const end = t >= r.tEnd - 1e-6;
      return { left: `${fr(v * 3.6)} km/h, obstacle à ${fr(Math.max(0, s.d - x))} m`, red: end && r.fail || (r.act === 'brake' && t >= sys.lat), badge: end && r.res === 'hit' ? `Choc à ${fr(r.impact)} km/h` : end && r.res === 'face' ? 'Croisement à moins d’un mètre' : t < sys.lat ? 'Décision' : r.act === 'brake' ? 'Freinage' : 'Évitement' };
    }
  };
})(self.ADAS);
