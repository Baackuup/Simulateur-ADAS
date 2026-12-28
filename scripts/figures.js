#!/usr/bin/env node
/* projects/<projet>/results.json -> projects/<projet>/*.svg */
const fs = require('node:fs'), path = require('node:path');
const load = p => JSON.parse(fs.readFileSync(path.join(__dirname, `../projects/${p}/results.json`))), r = load('aeb');
const C = { hit: '#d3132b', ghost: '#0a48a8', open: '#5b6472' };
function chart(file, title, xl, xs, max, series) {
  const W = 760, H = 400, l = 56, R = 190, t = 54, b = 56, X = v => l + (v - xs[0]) / (xs.at(-1) - xs[0]) * (W - l - R), Y = v => H - b - v / max * (H - t - b), f = v => String(v).replace('.', ',');
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Overpass,Arial,sans-serif" font-size="14" fill="#10182a" role="img" aria-label="${title}"><rect width="${W}" height="${H}" fill="#fff"/><text x="${l}" y="26" font-size="18" font-weight="700">${title}</text>`;
  for (let v = 0; v <= max; v += max > 60 ? 20 : max > 20 ? 10 : 5) s += `<line x1="${l}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d5dae4"/><text x="${l - 8}" y="${Y(v) + 5}" text-anchor="end">${v} %</text>`;
  for (const x of xs) s += `<text x="${X(x)}" y="${H - b + 20}" text-anchor="middle">${f(x)}</text>`;
  s += `<text x="${(l + W - R) / 2}" y="${H - 12}" text-anchor="middle">${xl}</text>`;
  for (const q of series) { s += `<polyline fill="none" stroke="${q.c}" stroke-width="2"${q.dash ? ' stroke-dasharray="6 5"' : ''} points="${q.p.map(([x, y]) => X(x) + ',' + Y(y)).join(' ')}"/>` + q.p.map(([x, y]) => `<circle cx="${X(x)}" cy="${Y(y)}" r="4" fill="${q.c}" stroke="#fff"/>`).join('');
    const e = q.p.at(-1); s += q.n.map((n, i) => `<text x="${X(e[0]) + 12}" y="${Y(e[1]) + (q.dy || 5) + i * 17}">${n}</text>`).join(''); }
  fs.writeFileSync(path.join(__dirname, '../projects', file), s + '</svg>\n');
}
const from = r.ttcMasked.filter(x => x.ttc >= 1.2), P = (a, x, k) => a.map(o => [o[x], o[k].p * 100]);
chart('aeb/seuil.svg', 'Au-delà de 1,8 s, freiner plus tôt n’évite plus de chocs', 'Seuil de déclenchement (TTC, s)', from.map(x => x.ttc), 50, [
  { c: C.ghost, n: ['Freinages fantômes'], p: P(from, 'ttc', 'ghost') }, { c: C.hit, n: ['Chocs'], dy: -6, p: P(from, 'ttc', 'hit') },
  { c: C.open, dash: 1, n: ['Chocs sans masquage'], dy: 8, p: P(r.ttcOpen.filter(x => x.ttc >= 1.2), 'ttc', 'hit') }]);
chart('aeb/freins.svg', 'Des freins plus rapides évitent des chocs sans fantômes en plus', 'Montée en pression (s)', r.lag.map(x => x.lag), 40, [
  { c: C.hit, n: ['Chocs'], p: P(r.lag, 'lag', 'hit') }, { c: C.ghost, n: ['Freinages fantômes'], p: P(r.lag, 'lag', 'ghost') }]);

const two = (p, file, title, xl, key, x, max, a, b, dy = [5, 5]) => { const d = load(p)[key], [ka, kb] = Object.keys(d[0]).filter(k => k !== x);
  chart(`${p}/${file}`, title, xl, d.map(o => o[x]), max, [{ c: C.hit, n: a, dy: dy[0], p: P(d, x, ka) }, { c: C.ghost, n: b, dy: dy[1], p: P(d, x, kb) }]); };
{ const { h, hkv } = load('acc');
  chart('acc/gains.svg', 'Mieux réagir à la vitesse permet de rouler plus près', 'Temps inter-véhicules (s)', h.map(o => o.h), 100, [
    { c: C.hit, n: ['Ondes amplifiées,', 'gain 0,6'], dy: -26, p: P(h, 'h', 'wave') }, { c: C.open, dash: 1, n: ['Ondes, gain 1,2'], dy: 5, p: P(hkv, 'h', 'wave') }, { c: C.ghost, n: ['Insertions brusques'], p: P(h, 'h', 'cut') }]); }
two('acc', 'retard.svg', 'Le retard de mesure fait basculer la file entre 0,3 et 0,5 s', 'Retard de mesure (s)', 'delay', 'delay', 100, ['Ondes amplifiées'], ['Insertions brusques']);
two('voie', 'gain.svg', 'Un gain fort resserre le virage, puis déstabilise', 'Gain de recentrage (°/m)', 'gain', 'gain', 50, ['Sorties de voie'], ['Louvoiements']);
two('voie', 'latence.svg', 'La latence ne pardonne plus au-delà de 0,2 s', 'Latence de la caméra (s)', 'lat', 'lat', 50, ['Sorties de voie'], ['Louvoiements']);
two('fusion', 'persistance.svg', 'Des erreurs qui durent trompent la fusion', 'Persistance moyenne des erreurs', 'rho', 'rho', 50, ['Obstacles manqués'], ['Fausses détections']);
two('fusion', 'commune.svg', 'Des erreurs communes aux capteurs pèsent beaucoup moins', 'Part moyenne d’erreur commune', 'sync', 'sync', 50, ['Obstacles manqués'], ['Fausses détections']);
two('prediction', 'seuil.svg', 'Aucun seuil ne règle les deux problèmes', 'Seuil d’alerte', 'th', 'th', 100, ['Alertes tardives'], ['Fausses alertes']);
two('prediction', 'bruit.svg', 'Mesurer plus finement réduit les deux échecs', 'Bruit de position (m)', 'sig', 'sig', 60, ['Alertes tardives'], ['Fausses alertes'], [-2, 14]);
two('trajectoire', 'marge.svg', 'La marge en face échange un risque contre l’autre', 'Marge avec la voiture d’en face (s)', 'gap', 'gap', 25, ['Chocs avec l’obstacle'], ['Croisements dangereux']);
two('trajectoire', 'reaction.svg', 'Réagir vite compte plus que tout réglage', 'Temps de réaction (s)', 'lat', 'lat', 40, ['Chocs avec l’obstacle'], ['Croisements dangereux']);
