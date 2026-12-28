#!/usr/bin/env node
/* docs/results.json -> docs/*.svg */
const fs = require('node:fs'), path = require('node:path'), D = path.join(__dirname, '../docs/'), r = JSON.parse(fs.readFileSync(D + 'results.json'));
const C = { hit: '#d3132b', ghost: '#0a48a8', open: '#5b6472' };
function chart(file, title, xl, xs, max, series) {
  const W = 760, H = 400, l = 56, R = 190, t = 54, b = 56, X = v => l + (v - xs[0]) / (xs.at(-1) - xs[0]) * (W - l - R), Y = v => H - b - v / max * (H - t - b), f = v => String(v).replace('.', ',');
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Overpass,Arial,sans-serif" font-size="14" fill="#10182a" role="img" aria-label="${title}"><rect width="${W}" height="${H}" fill="#fff"/><text x="${l}" y="26" font-size="18" font-weight="700">${title}</text>`;
  for (let v = 0; v <= max; v += 10) s += `<line x1="${l}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d5dae4"/><text x="${l - 8}" y="${Y(v) + 5}" text-anchor="end">${v} %</text>`;
  for (const x of xs) s += `<text x="${X(x)}" y="${H - b + 20}" text-anchor="middle">${f(x)}</text>`;
  s += `<text x="${(l + W - R) / 2}" y="${H - 12}" text-anchor="middle">${xl}</text>`;
  for (const q of series) { s += `<polyline fill="none" stroke="${q.c}" stroke-width="2"${q.dash ? ' stroke-dasharray="6 5"' : ''} points="${q.p.map(([x, y]) => X(x) + ',' + Y(y)).join(' ')}"/>` + q.p.map(([x, y]) => `<circle cx="${X(x)}" cy="${Y(y)}" r="4" fill="${q.c}" stroke="#fff"/>`).join('');
    const e = q.p.at(-1); s += q.n.map((n, i) => `<text x="${X(e[0]) + 12}" y="${Y(e[1]) + (q.dy || 5) + i * 17}">${n}</text>`).join(''); }
  fs.writeFileSync(D + file, s + '</svg>\n');
}
const from = r.ttcMasked.filter(x => x.ttc >= 1.2), P = (a, x, k) => a.map(o => [o[x], o[k].p * 100]);
chart('seuil.svg', 'Au-delà de 1,8 s, freiner plus tôt n’évite plus de chocs', 'Seuil de déclenchement (TTC, s)', from.map(x => x.ttc), 50, [
  { c: C.ghost, n: ['Freinages fantômes'], p: P(from, 'ttc', 'ghost') }, { c: C.hit, n: ['Chocs'], dy: -6, p: P(from, 'ttc', 'hit') },
  { c: C.open, dash: 1, n: ['Chocs sans masquage'], dy: 8, p: P(r.ttcOpen.filter(x => x.ttc >= 1.2), 'ttc', 'hit') }]);
chart('freins.svg', 'Des freins plus rapides évitent des chocs sans fantômes en plus', 'Montée en pression (s)', r.lag.map(x => x.lag), 40, [
  { c: C.hit, n: ['Chocs'], p: P(r.lag, 'lag', 'hit') }, { c: C.ghost, n: ['Freinages fantômes'], p: P(r.lag, 'lag', 'ghost') }]);
