(function (A) {
  'use strict';
  const D = A.draw, { fr } = D, E = A.models.fusion;
  A.scenes.fusion = {
    limits: 'Un seul objet, droit devant, sans position latérale ni association de pistes. Chaque capteur se résume à une probabilité de détection. Les poids sont fixes, alors qu’un vrai système les adapte au contexte.',
    story(kind, r, sys) { const s = r.scenario;
      if (kind === 'fake') return r.xOk === null ? 'La plaque n’est jamais confirmée.' : `Une plaque métallique au sol renvoie un écho radar, et la caméra hésite. La fusion confirme un obstacle inexistant à ${fr(r.xOk)} m.`;
      return `À ${fr(s.v0)} km/h, il faut confirmer l’obstacle avant ${fr(r.need)} m pour s’arrêter à 6 m/s². ${r.xOk === null ? 'Il n’est jamais confirmé.' : `La fusion le confirme à ${fr(r.xOk)} m.`}`; },
    draw(c, W, H, t, r, sys, kind) {
      const g = D.at(r.log, t), x = g.of(l => l.x), l = 16, rt = 26, X = m => W - rt - m / E.START * (W - l - rt), k = Math.max(4, W / 150), y = H * .24, top = H * .44;
      D.ground(c, W, H); const cone = (R, a, f) => { c.fillStyle = f; c.beginPath(); c.moveTo(X(x), y); const e = Math.min(W, X(x - R)), h = (e - X(x)) * a; c.lineTo(e, y - h); c.lineTo(e, y + h); c.fill(); };
      c.save(); c.beginPath(); c.rect(0, 0, W, top); c.clip(); cone(sys.rr, .05, 'rgba(255,170,60,.28)'); cone(sys.rc, .13, 'rgba(120,170,255,.28)'); c.restore();
      c.fillStyle = '#eceef0'; for (let m = 0; m < 190; m += 12) { c.fillRect(X(m), y - 2.6 * k, 4 / E.START * W, 2); }
      if (kind === 'miss') D.car(c, X(0) + 4 * k, y, k, '#e0303f'); else { D.rr(c, X(0) - k, y - .9 * k, 2.4 * k, 1.8 * k, 3, '#aab1ba'); D.line(c, [[X(0) - .5 * k, y], [X(0) + .9 * k, y]], '#6d747e', 2); }
      D.car(c, X(x), y, k, '#1d63d8', { brake: r.tOk !== null && t >= r.tOk });
      c.fillStyle = '#2f343c'; c.fillRect(0, top, W, H - top); const b = H - 58, tp = top + 26, V = q => b - (Math.max(-3, q) + 3) / 28 * (b - tp);
      D.line(c, [[l, V(sys.th)], [W - rt, V(sys.th)]], '#fff', 1.5, [6, 5]); D.text(c, 'Seuil de confirmation', l, V(sys.th) - 10, { size: 13 });
      if (kind === 'miss') { D.line(c, [[X(r.need), top], [X(r.need), H]], '#ff5a66', 2); D.text(c, `Limite : ${fr(r.need)} m`, X(r.need) - 6, tp - 10, { size: 13, align: 'right' }); }
      const past = r.log.slice(0, g.i + 1); D.line(c, past.map(q => [X(q.x), V(q.ev)]), '#ffd23f', 2.5);
      [['Caméra', 'c', 'seenC', '#7fb0ff'], ['Radar', 'r', 'seenR', '#ffaa3c']].forEach(([n, f, s, col], j) => { const yy = H - 38 + j * 21; for (const q of past) if (q[s]) { c.fillStyle = q[f] ? col : 'rgba(255,255,255,.16)'; c.fillRect(X(q.x), yy - 6, Math.max(1.5, W / 190), 12); } D.rr(c, l - 6, yy - 10, 62, 20, 3, '#2f343c'); D.text(c, n, l, yy, { size: 13 }); });
      const ok = r.tOk !== null && t >= r.tOk;
      return { left: `À ${fr(x)} m, indice cumulé ${fr(g.p.ev, 1)}`, red: kind === 'fake' ? ok : x < r.need && !(ok && r.xOk >= r.need), badge: ok ? (kind === 'fake' ? 'Obstacle inexistant confirmé' : 'Obstacle confirmé') : kind === 'miss' && x < r.need ? 'Trop tard' : 'Non confirmé' };
    }
  };
})(self.ADAS);
