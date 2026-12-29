/* Page du simulateur : réglages A et B, scène, courbes synchronisées, mesures, contrôle réglementaire, éditeur d'essai. */
{
const A = window.ADAS, L = A.labo, D = A.draw, { fr } = D, $ = i => document.getElementById(i), still = matchMedia('(prefers-reduced-motion: reduce)').matches, clone = o => JSON.parse(JSON.stringify(o));
const cfg = id => ({ veh: id, p: L.defaults(id) }), PB = Object.fromEntries(L.PARAMS.map(p => [p.k, p]));
let S = { test: 'ccrs', sc: clone(L.TESTS.ccrs), A: cfg('berline'), B: cfg('berline'), cmp: false, edit: 'A', cam: 'suiveuse', ver: 2 };
let R = {}, t = 0, playing = false, on = false, tMax = 1, undo = [];
const cur = () => S[S.edit], dec = s => (String(s).split('.')[1] || '').length, num = (x, d = 1) => x === null || x === undefined || !Number.isFinite(x) ? '–' : fr(x, d);
const probe = document.body.appendChild(document.createElement('i')); probe.hidden = true;
const css = n => { probe.style.color = `var(${n})`; return getComputedStyle(probe).color; };

/* --- état : validation, annulation, conservation --- */
const F = { v: [1, 160], vset: [1, 160], mu: [.05, 1.2], fog: [5, 100], slope: [-15, 15], dur: [4, 60], d: [0, 400], y: [-8, 8], av: [0, 160], t: [0, 60], a: [.1, 12], rear: [0, 5], ld: [.3, 10], vy: [.5, 40], imp: [0, 100], y0: [1, 20], stop: [0, 5] };
const lim = (x, [a, b], d) => { x = typeof x === 'number' && Number.isFinite(x) ? x : d; return Math.min(b, Math.max(a, x)); };
// Réglages gardés d'une version précédente : une valeur restée à l'ancien défaut suit le nouveau.
const OLD = { ttcW: [2.6], ttcP: [1.7], ttcF: [1.2], kp: [.2, .3], kv: [.9], radF: [45], cyc: [50], fb: [14.5, 16.5, 19, 20, 26], eta: [95, 90, 80, 75], tm: [.3, .4], gate: [3, 2] };
function cleanCfg(c, ver) { const veh = c && L.VEHICLES[c.veh] ? c.veh : 'berline', p = L.defaults(veh); for (const q of L.PARAMS) if (c && c.p && c.p[q.k] !== undefined && !(ver !== 2 && OLD[q.k] && OLD[q.k].includes(c.p[q.k]))) p[q.k] = lim(+c.p[q.k], [q.min, q.max], p[q.k]); return { veh, p }; }
function cleanSc(s) {
  const o = { v: lim(s.v, F.v, 50), vset: lim(s.vset, F.vset, 50), acc: s.acc ? 1 : 0, road: L.ROADS[s.road] ? s.road : 'libre', mu: lim(s.mu, F.mu, .85), fog: lim(s.fog, F.fog, 100), wx: L.WX[s.wx] ? s.wx : 'clair', night: s.night ? 1 : 0, rear: lim(s.rear, F.rear, 0), slope: lim(s.slope, F.slope, 0), dur: lim(s.dur, F.dur, 14), same: s.same ? 1 : 0 };
  o.actors = (Array.isArray(s.actors) ? s.actors : []).slice(0, 8).filter(q => q && L.KINDS[q.kind]).map(q => ({ kind: q.kind, d: lim(q.d, F.d, 50), du: q.du === 's' ? 's' : 'm', y: lim(q.y, F.y, 0), v: lim(q.v, F.av, 0), ev: (Array.isArray(q.ev) ? q.ev : []).slice(0, 4).map(e => ({ t: lim(e.t, F.t, 2), v: lim(e.v, F.av, 0), a: lim(e.a, F.a, 4) })), lat: q.lat ? { t: lim(q.lat.t, F.t, 1), y: lim(q.lat.y, F.y, 0), dur: lim(q.lat.dur, F.ld, 2) } : null, cross: q.cross ? { side: q.cross.side === 1 ? 1 : -1, vy: lim(q.cross.vy, F.vy, 5), imp: lim(q.cross.imp, F.imp, 50), y0: lim(q.cross.y0, F.y0, 5), stop: q.cross.stop === null || q.cross.stop === undefined ? null : lim(q.cross.stop, F.stop, .7) } : null }));
  return o; }
function load(d) { if (!d || !d.sc) return false; const k = L.TESTS[d.test] ? d.test : 'perso'; S = { test: k, sc: cleanSc(d.sc), A: cleanCfg(d.A, d.ver), B: cleanCfg(d.B || d.A, d.ver), cam: ['suiveuse', 'conducteur', 'cote', 'technique'].includes(d.cam) ? d.cam : 'suiveuse', ver: 2, cmp: !!d.cmp, edit: d.edit === 'B' && d.cmp ? 'B' : 'A' }; return true; }
const pack = () => JSON.stringify(S), save = () => { try { localStorage.setItem('labo', pack()); } catch {} };
let held = null; const before = tag => { if (tag && held === tag) return; held = tag; undo.push(pack()); if (undo.length > 60) undo.shift(); $('lUndo').disabled = false; };

/* --- calcul --- */
let timer = 0; const NAMES = () => S.cmp ? ['A', 'B'] : ['A'];
function calc(keep = true) {
  R = {}; for (const n of NAMES()) R[n] = L.run(S[n].p, S.sc); tMax = Math.max(...NAMES().map(n => R[n].tEnd)); if (!keep) t = 0; t = Math.min(t, tMax);
  metrics(); draw(); save(); clearTimeout(timer); timer = setTimeout(regul, 300);
}
const at = (n, u = t) => { const l = R[n].log; return l[Math.min(l.length - 1, Math.max(0, Math.round(u / .02)))]; };

/* --- commandes --- */
const field = (id, label, val, u, [a, b], step) => `<label class="f" for="${id}"><span>${label}</span><span class="i"><input type="number" id="${id}" value="${val}" min="${a}" max="${b}" step="${step}"><em>${u}</em></span></label>`;
const pick = (id, label, val, opts) => `<label class="f" for="${id}"><span>${label}</span><select id="${id}">${opts.map(([v, n]) => `<option value="${v}"${String(v) === String(val) ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
function params() {
  const c = cur(), def = L.defaults(c.veh);
  $('groups').innerHTML = Object.entries(L.GROUPS).map(([g, n]) => { const list = L.PARAMS.filter(p => p.g === g), mod = list.filter(p => c.p[p.k] !== def[p.k]).length;
    return `<details id="g-${g}"${open.has(g) ? ' open' : ''}><summary>${n}<small>${mod ? mod + (mod > 1 ? ' modifiés' : ' modifié') : ''}</small></summary>${list.map(p => { const id = 'p-' + p.k, v = c.p[p.k], s = L.srcOf(c.veh, p), ch = v !== def[p.k];
      const inp = p.opts ? `<select id="${id}">${p.opts.map((o, i) => `<option value="${i}"${i === v ? ' selected' : ''}>${o}</option>`).join('')}</select>` : p.bool ? `<input type="checkbox" role="switch" id="${id}"${v ? ' checked' : ''}>` : `<input type="number" id="${id}" value="${v}" min="${p.min}" max="${p.max}" step="${p.step}"><em>${p.u}</em>`;
      return `<div class="p${ch ? ' mod' : ''}${p.opts ? ' wide' : ''}"><label for="${id}">${p.n}</label><span class="i">${inp}</span><button class="src${s === 'H' ? ' h' : ''}" data-k="${p.k}" aria-expanded="false" aria-label="Source de ${p.n}">${s === 'H' ? 'hyp.' : s}</button><p id="n-${p.k}" hidden></p></div>`; }).join('')}</details>`; }).join('');
  for (const d of $('groups').children) d.ontoggle = () => { const g = d.id.slice(2); d.open ? open.add(g) : open.delete(g); };
}
const open = new Set(['aeb']);
function note(k) { const p = PB[k], c = cur(), s = L.SOURCES[L.srcOf(c.veh, p)], el = $('n-' + k), d = L.defaults(c.veh)[k]; el.textContent = ''; const b = document.createElement('b'); b.textContent = s.n + '. '; el.append(b, (p.note || s.t) + ` Défaut : ${p.opts ? p.opts[d] : p.bool ? (d ? 'oui' : 'non') : num(d, dec(d)) + ' ' + p.u}.${p.opts || p.bool ? '' : ` Plage : ${num(p.min, dec(p.min))} à ${num(p.max, dec(p.max))}.`} `); if (s.u) { const a = document.createElement('a'); a.href = s.u; a.textContent = 'Ouvrir la source'; a.target = '_blank'; a.rel = 'noopener'; el.append(a); } }
$('groups').onclick = e => { const k = e.target.dataset.k; if (!k) return; const el = $('n-' + k); el.hidden = !el.hidden; e.target.setAttribute('aria-expanded', String(!el.hidden)); if (!el.hidden) note(k); };
$('groups').addEventListener('change', e => { const k = e.target.id.slice(2), p = PB[k]; if (!p) return; const old = cur().p[k]; let v = p.bool ? +e.target.checked : parseFloat(e.target.value); if (!Number.isFinite(v)) { e.target.value = old; return; } v = Math.min(p.max, Math.max(p.min, v)); if (v === old) { e.target.value = v; return; } before('p' + S.edit + k); cur().p[k] = v; const f = e.target.id; params(); const n = $(f); if (n) n.focus({ preventScroll: true }); calc(); });

function top() {
  const g = {}; for (const [k, q] of Object.entries(L.TESTS)) (g[q.g] = g[q.g] || []).push([k, q.n]);
  $('lTest').innerHTML = Object.entries(g).map(([n, l]) => `<optgroup label="${n}">${l.map(([k, q]) => `<option value="${k}">${q}</option>`).join('')}</optgroup>`).join('') + '<option value="perso">Essai personnalisé</option>'; $('lTest').value = S.test;
  $('lVeh').innerHTML = Object.entries(L.VEHICLES).map(([k, q]) => `<option value="${k}">${q.n}</option>`).join(''); $('lVeh').value = cur().veh; $('lV').value = S.sc.v;
  $('lRoad').innerHTML = Object.entries(L.ROADS).map(([k, q]) => `<option value="${k}">${q[0]} (µ ${fr(q[1], 2)})</option>`).join('') + (S.sc.road === 'libre' ? `<option value="libre">Adhérence libre (µ ${fr(S.sc.mu, 2)})</option>` : ''); $('lRoad').value = S.sc.road;
  $('lWx').innerHTML = Object.entries(L.WX).flatMap(([k, q]) => [0, 1].map(n => `<option value="${k}-${n}">${q[0]}${n ? ', nuit' : ''}</option>`)).join(''); $('lWx').value = S.sc.wx + '-' + S.sc.night; for (const b of $('lCam').children) b.setAttribute('aria-pressed', String(b.dataset.c === S.cam));
  const T = L.TESTS[S.test]; $('lDesc').textContent = (T ? T.d : 'Essai modifié dans l’éditeur.') + ' ' + L.VEHICLES[cur().veh].d + '.';
  $('lCmp').checked = S.cmp; $('lAB').hidden = !S.cmp; for (const n of ['A', 'B']) $('ed' + n).setAttribute('aria-pressed', String(S.edit === n)); $('lWho').textContent = S.cmp ? `Réglage ${S.edit}` : 'Réglages'; $('lVehL').textContent = S.cmp ? `Véhicule ${S.edit}` : 'Véhicule'; $('lUndo').disabled = !undo.length;
}
function editor() {
  const s = S.sc; $('sGen').innerHTML = field('s-v', 'Vitesse initiale', s.v, 'km/h', F.v, 1) + field('s-vset', 'Vitesse de consigne', s.vset, 'km/h', F.vset, 1) + pick('s-acc', 'ACC au départ', s.acc, [[0, 'Coupé'], [1, 'Actif']]) + field('s-mu', 'Adhérence µ', s.mu, '', F.mu, .01) + field('s-fog', 'Visibilité caméra', s.fog, '%', F.fog, 5) + field('s-rear', 'Suiveur : temps d’écart (0 = aucun)', s.rear, 's', F.rear, .1) + field('s-slope', 'Pente', s.slope, '%', F.slope, .5) + field('s-dur', 'Durée', s.dur, 's', F.dur, 1);
  $('sAct').innerHTML = s.actors.map((o, i) => { const id = k => `a-${i}-${k}`, mode = o.cross ? 'cross' : 'long';
    return `<fieldset><legend>${i + 1}. ${L.KINDS[o.kind].n}</legend><div class="fg">` + pick(id('kind'), 'Type', o.kind, Object.entries(L.KINDS).map(([k, q]) => [k, q.n])) + field(id('d'), 'Distance initiale', o.d, '', F.d, .1) + pick(id('du'), 'Unité de distance', o.du, [['m', 'mètres'], ['s', 'secondes à la vitesse initiale']]) + pick(id('mode'), 'Mouvement', mode, [['long', 'Dans l’axe de la route'], ['cross', 'Traverse la route']]) +
      (o.cross ? pick(id('side'), 'Vient de', o.cross.side, [[-1, 'la droite'], [1, 'la gauche']]) + field(id('vy'), 'Vitesse', o.cross.vy, 'km/h', F.vy, .5) + field(id('imp'), 'Impact visé, depuis son côté', o.cross.imp, '%', F.imp, 5) + field(id('y0'), 'Départ, depuis l’axe', o.cross.y0, 'm', F.y0, .5) + pick(id('st'), 'S’arrête avant', o.cross.stop === null ? 0 : 1, [[0, 'Non'], [1, 'Oui']]) + (o.cross.stop === null ? '' : field(id('stop'), 'Écart au flanc à l’arrêt', o.cross.stop, 'm', F.stop, .1))
        : field(id('v'), 'Vitesse', o.v, 'km/h', F.av, 1) + field(id('y'), 'Position latérale (gauche +)', o.y, 'm', F.y, .1) + o.ev.map((q, j) => field(id('t' + j), `Changement ${j + 1} : à`, q.t, 's', F.t, .1) + field(id('w' + j), 'nouvelle vitesse', q.v, 'km/h', F.av, 1) + field(id('c' + j), 'à raison de', q.a, 'm/s²', F.a, .1)).join('') + (o.lat ? field(id('lt'), 'Change de voie à', o.lat.t, 's', F.t, .1) + field(id('ly'), 'vers la position', o.lat.y, 'm', F.y, .1) + field(id('ld'), 'en', o.lat.dur, 's', F.ld, .1) : '')) + '</div><div class="row">' +
      (o.cross ? '' : `<button data-a="ev+" data-i="${i}">Ajouter un changement de vitesse</button>${o.ev.length ? `<button data-a="ev-" data-i="${i}">Retirer le dernier</button>` : ''}<button data-a="lat" data-i="${i}">${o.lat ? 'Retirer' : 'Ajouter'} un changement de voie</button>`) + `<button data-a="del" data-i="${i}">Supprimer</button></div></fieldset>`; }).join('');
}
const sync = () => { top(); params(); editor(); };
const custom = () => { S.test = 'perso'; };
function setV(v) { const old = S.sc.v; if (S.sc.same) for (const o of S.sc.actors) { if (o.v === old) o.v = v; for (const e of o.ev) if (e.v === old) e.v = v; } if (S.sc.vset === old) S.sc.vset = v; S.sc.v = v; }
$('lTest').onchange = e => { if (!L.TESTS[e.target.value]) { custom(); top(); return; } before(); S.test = e.target.value; S.sc = clone(L.TESTS[S.test]); sync(); calc(false); play(!still); };
$('lVeh').onchange = e => { before(); const c = cur(); S[S.edit] = cfg(e.target.value); top(); params(); calc(); };
$('lRoad').onchange = e => { const r = L.ROADS[e.target.value]; if (!r) return; before(); S.sc.road = e.target.value; S.sc.mu = r[1]; top(); editor(); calc(); };
$('lWx').onchange = e => { before(); const [w, n] = e.target.value.split('-'); S.sc.wx = w; S.sc.night = +n; const r = { pluie: 'humide', neige: 'neige' }[w] || (['humide', 'neige'].includes(S.sc.road) ? 'bitume' : null); if (r) { S.sc.road = r; S.sc.mu = L.ROADS[r][1]; } top(); editor(); calc(); };
$('lCam').onclick = e => { const c = e.target.dataset.c; if (!c) return; S.cam = c; top(); save(); draw(); };
$('lV').onchange = e => { const v = lim(parseFloat(e.target.value), F.v, S.sc.v); if (v !== S.sc.v) { before('v'); setV(v); } sync(); calc(); };
$('lCmp').onchange = e => { before(); S.cmp = e.target.checked; S.edit = S.cmp ? 'B' : 'A'; if (S.cmp) S.B = clone(S.A); top(); params(); calc(); };
for (const n of ['A', 'B']) $('ed' + n).onclick = () => { S.edit = n; held = null; top(); params(); regul(); save(); };
$('lCopy').onclick = () => { before(); const o = S.edit === 'A' ? 'B' : 'A'; S[S.edit] = clone(S[o]); top(); params(); calc(); };
$('lDef').onclick = () => { before(); S[S.edit] = cfg(cur().veh); params(); calc(); };
$('lUndo').onclick = () => { if (!undo.length) return; load(JSON.parse(undo.pop())); held = null; sync(); calc(); };
$('sGen').addEventListener('change', e => { const k = e.target.id.slice(2), v = parseFloat(e.target.value); if (!Number.isFinite(v)) { editor(); return; } before('s' + k); if (k === 'v') setV(lim(v, F.v, 50)); else if (k === 'acc') S.sc.acc = v; else { S.sc[k] = lim(v, F[k], S.sc[k]); if (k === 'mu') S.sc.road = 'libre'; } custom(); top(); editor(); $(e.target.id).focus({ preventScroll: true }); calc(); });
$('sAct').addEventListener('change', e => { const [, i, k] = e.target.id.split('-'), o = S.sc.actors[i], raw = e.target.value, v = parseFloat(raw); if (!o) return; before('a' + i + k);
  const n = (f, d) => lim(v, F[f], d), j = +k[1]; if (k === 'kind') o.kind = raw; else if (k === 'du') { const ms = S.sc.v / 3.6; if (raw !== o.du) o.d = Math.round((raw === 'm' ? o.d * ms : o.d / ms) * 100) / 100; o.du = raw; } else if (k === 'mode') { if (raw === 'cross') { o.cross = { side: -1, vy: 5, imp: 50, y0: 5, stop: null }; o.ev = []; o.lat = null; } else o.cross = null; }
  else if (k === 'side') o.cross.side = v; else if (k === 'st') o.cross.stop = v ? .7 : null; else if (['vy', 'imp', 'y0', 'stop'].includes(k)) o.cross[k] = n(k, o.cross[k]); else if (k === 'd') o.d = n('d', o.d); else if (k === 'y') o.y = n('y', o.y); else if (k === 'v') o.v = n('av', o.v); else if (k === 'lt') o.lat.t = n('t', o.lat.t); else if (k === 'ly') o.lat.y = n('y', o.lat.y); else if (k === 'ld') o.lat.dur = n('ld', o.lat.dur);
  else if (k[0] === 't') o.ev[j].t = n('t', o.ev[j].t); else if (k[0] === 'w') o.ev[j].v = n('av', o.ev[j].v); else if (k[0] === 'c') o.ev[j].a = n('a', o.ev[j].a);
  custom(); top(); editor(); const el = $(e.target.id); if (el) el.focus({ preventScroll: true }); calc(); });
$('sAct').onclick = e => { const { a, i } = e.target.dataset; if (!a) return; before(); const o = S.sc.actors[i]; if (a === 'del') S.sc.actors.splice(i, 1); if (a === 'ev+' && o.ev.length < 4) o.ev.push({ t: o.ev.length ? o.ev[o.ev.length - 1].t + 3 : 2, v: 0, a: 4 }); if (a === 'ev-') o.ev.pop(); if (a === 'lat') o.lat = o.lat ? null : { t: 1, y: 0, dur: 2 }; custom(); top(); editor(); calc(); };
$('sAdd').onclick = () => { if (S.sc.actors.length >= 8) return; before(); S.sc.actors.push({ kind: 'car', d: 60, du: 'm', y: 0, v: 0, ev: [], lat: null, cross: null }); custom(); top(); editor(); calc(); };

/* --- échanges --- */
const said = (b, s) => { const o = b.dataset.o || (b.dataset.o = b.textContent); b.textContent = s; setTimeout(() => { b.textContent = o; }, 1800); };
async function copy(b, s) { try { await navigator.clipboard.writeText(s); said(b, 'Copié'); } catch { $('xText').value = s; $('xBox').open = true; $('xText').select(); said(b, 'Texte affiché plus bas'); } }
$('xJson').onclick = e => copy(e.target, JSON.stringify({ outil: 'simulateur ADAS', ...S }, null, 1));
$('xCsv').onclick = e => { const n = NAMES(), rows = [['t_s', ...n.flatMap(q => ['x_m', 'v_kmh', 'a_mps2', 'demande_mps2', 'jerk_mps3', 'ttc_s', 'distance_m', 'v_cible_kmh', 'aeb', 'acc', 'conducteur'].map(h => h + '_' + q))].join(';')], len = Math.max(...n.map(q => R[q].log.length)), f = (x, d) => x === null || x === undefined ? '' : x.toFixed(d);
  for (let i = 0; i < len; i++) rows.push([(i * .02).toFixed(2), ...n.flatMap(q => { const l = R[q].log[i]; return l ? [f(l.x, 3), f(l.v * 3.6, 2), f(l.a, 3), f(l.dem, 3), f(l.j, 2), f(l.ttc, 3), f(l.gap, 3), l.vT === null ? '' : f(l.vT * 3.6, 2), l.aeb, l.acc, l.drv] : Array(11).fill(''); })].join(';')); copy(e.target, rows.join('\n')); };
$('xLoad').onclick = e => { try { const d = JSON.parse($('xText').value), old = pack(); if (!load(d)) throw 0; undo.push(old); held = null; sync(); calc(false); said(e.target, 'Appliqué'); } catch { said(e.target, 'JSON illisible'); } };
$('xFile').onchange = async e => { const f = e.target.files[0]; if (f) { $('xText').value = await f.text(); $('xLoad').click(); } };

/* --- mesures --- */
const end = r => r.log[r.log.length - 1], at0 = (r, u) => u === null ? null : r.log[Math.min(r.log.length - 1, Math.round(u / .02))];
const ROWS = [['Issue', r => r.hit ? (r.hit.front ? 'Choc' : 'Contact latéral') : 'Évité', null, r => r.hit ? 'bad' : 'ok'], ['Vitesse d’impact relative', r => r.hit ? r.hit.rel : 0, 1, null, 'km/h', -1], ['Distance minimale', r => r.hit ? 0 : r.M.gapMin, 2, null, 'm', 1], ['TTC minimal', r => r.hit ? 0 : r.M.ttcMin, 2, null, 's', 1], ['TTC à l’alerte', r => { const l = at0(r, r.M.tWarn); return l && l.ttcE; }, 2, null, 's', 1], ['Avance de l’alerte sur le freinage maximal', r => r.M.lead, 2, null, 's', 1], ['Décélération maximale', r => r.M.bmax, 1, null, 'm/s²', 0], ['Jerk maximal', r => r.M.jmax, 0, null, 'm/s³', -1], ['Distance à l’arrêt', r => r.M.stopGap, 2, null, 'm', 1], ['Distance de freinage depuis l’alerte', r => { const a = at0(r, r.M.tWarn), b = at0(r, r.M.tStop); return a && b && !r.hit ? b.x - a.x : null; }, 1, null, 'm', -1], ['Plongée maximale (1 = freinage à 1 g)', r => Math.max(...r.log.map(l => l.th)), 2, null, '', 0], ['Choc arrière du suiveur', r => r.log[0].xr === null ? null : r.rear ? r.rear.rel : 0, 0, null, 'km/h', -1], ['ACC en fin d’essai', r => L.ACC[end(r).acc], null]];
function metrics() {
  $('mHead').innerHTML = '<th>Mesure</th>' + NAMES().map(n => `<th class="k${n}">${S.cmp ? n + ' · ' : ''}${L.VEHICLES[S[n].veh].n}</th>`).join('') + (S.cmp ? '<th>B − A</th>' : '');
  $('mBody').innerHTML = ROWS.map(([n, f, d, c, u]) => { const v = NAMES().map(q => f(R[q])), cell = (x, q) => d === null ? `<td${c ? ` class="${c(R[q])}"` : ''}>${x}</td>` : `<td>${num(x, d)}${Number.isFinite(x) ? ' ' + u : ''}</td>`; const df = S.cmp && d !== null && Number.isFinite(v[0]) && Number.isFinite(v[1]) ? v[1] - v[0] : null; return `<tr><td>${n}</td>${v.map((x, i) => cell(x, NAMES()[i])).join('')}${S.cmp ? `<td>${df === null ? '' : (Math.abs(df) < .5 * 10 ** -d ? '' : df > 0 ? '+' : '−') + num(Math.abs(df), d)}</td>` : ''}</tr>`; }).join('');
  $('evs').innerHTML = NAMES().map(n => `<div><h3 class="k${n}">${S.cmp ? 'Réglage ' + n : ''}</h3><ol>${R[n].ev.map(e => `<li class="${e.k}"><button data-t="${e.t}">${fr(e.t, 2)} s</button>${e.s}</li>`).join('')}</ol></div>`).join('');
}
$('evs').onclick = e => { const u = e.target.dataset.t; if (u) { play(false); t = +u; draw(); } };
function regul() {
  if (!on) return; $('rep').innerHTML = NAMES().map(n => { const q = L.repeat(S[n].p, S.sc, 30), pc = x => Math.round(x / q.n * 100); return `<p class="k${n}"><b>${q.front} choc${q.front > 1 ? 's' : ''} sur ${q.n}</b>${S.cmp ? ` (réglage ${n})` : ''}${q.front ? `, médiane ${fr(q.med)} km/h, pire ${fr(q.max)} km/h` : ''}${S.sc.rear ? `. Suiveur : ${q.back} choc${q.back > 1 ? 's' : ''} arrière` : ''}.</p>`; }).join(''); const c = cur(), cat = L.VEHICLES[c.veh].cat, r = L.regulation(c.p, cat), src = L.SOURCES[r.src], row = (n, q) => q ? `<tr><td>${n}</td>${q.map(([v, m, x]) => `<td class="${x > m + .05 ? 'bad' : 'ok'}"><b>${fr(v)}</b>${x > m + .05 ? '✕' : '✓'} ${fr(x)}<small>max ${fr(m)}</small></td>`).join('')}</tr>` : '';
  const all = [r.fixe, r.mobile, r.pieton].filter(Boolean).flat(), ko = all.filter(([, m, x]) => x > m + .05).length, dem = c.p.aF >= r.aMin;
  $('rTxt').textContent = `${S.cmp ? 'Réglage ' + S.edit + ', c' : 'C'}atégorie ${cat}. ${ko ? `${ko} essai${ko > 1 ? 's' : ''} sur ${all.length} ${ko > 1 ? 'dépassent' : 'dépasse'} la limite.` : `Les ${all.length} essais respectent la limite.`} Demande de freinage : ${fr(c.p.aF, 1)} m/s² pour ${r.aMin} exigés${dem ? '.' : ', insuffisant.'}${r.pieton ? '' : ' Essais piéton non repris pour cette catégorie.'}`; $('rTxt').className = ko || !dem ? 'bad' : 'ok'; $('rSrc').textContent = src.n; $('rSrc').href = src.u;
  $('rBody').innerHTML = row('Voiture à l’arrêt', r.fixe) + row('Voiture à 20 km/h', r.mobile) + row('Piéton à 5 km/h', r.pieton);
}

/* --- scène --- */
const cv = $('lScene'), cx = cv.getContext('2d'); let W = 0, H = 0;
function vehicle(c, x, y, k, id, p, col, brake, ghost) { const l = p.len * k, w = p.wid * k; c.save(); if (ghost) { c.globalAlpha = .9; c.setLineDash([6, 4]); c.strokeStyle = col; c.lineWidth = 2.5; c.strokeRect(x - l, y - w / 2, l, w); c.restore(); return; }
  if (['citadine', 'compacte', 'berline', 'suv'].includes(id)) D.car(c, x, y, k, col, { L: p.len, w: p.wid, brake }); else { const cab = id === 'utilitaire' ? l * .3 : 2.3 * k; D.rr(c, x - l + 4, y - w / 2 + 5, l, w, 3, 'rgba(0,0,0,.28)'); D.rr(c, x - l, y - w / 2, l - cab - (id === 'utilitaire' ? 0 : .5 * k), w, 2, id === 'utilitaire' ? col : '#e4e8ee'); D.rr(c, x - cab, y - w / 2, cab, w, .4 * k, col); D.rr(c, x - cab * .45, y - w * .42, cab * .3, w * .84, 2, '#162033'); if (brake) for (const s of [-.4, .28]) D.rr(c, x - l - 2, y + w * s, 4, w * .14, 1, '#ff2d3a'); } c.restore(); }
let v3 = null, dead = false;
function scene3() {
  if (!v3) { if (dead || !self.THREE || !A.view3d) return false; try { v3 = A.view3d($('l3d')); } catch (e) { dead = true; return false; } }
  const n0 = S.cmp && S.edit === 'B' ? 'B' : 'A', n1 = n0 === 'A' ? 'B' : 'A', G9 = 9.80665, ob = n => { const l = R[n].log, i = Math.min(l.length - 1, Math.max(0, Math.floor(t / .02))), a = l[i], b = l[Math.min(i + 1, l.length - 1)], f = Math.min(1, Math.max(0, t / .02 - i)), m = g => g(a) + (g(b) - g(a)) * f; return { l: a, m, e: { veh: S[n].veh, len: S[n].p.len, wid: S[n].p.wid, pit: S[n].p.pit, x: m(q => q.x), v: a.v, a: a.a, th: m(q => q.th), brake: a.a < -.6 || a.acc === 2 || a.aeb === 4 } }; };
  const a = ob(n0), g = S.cmp ? ob(n1) : null, prev = at(n0, Math.max(0, t - .1)); a.e.color = n0 === 'B' ? '#c25a12' : '#1c4787'; if (g) g.e.color = n1 === 'B' ? '#c25a12' : '#1c4787';
  const actors = S.sc.actors.map((o, i) => { const K = L.KINDS[o.kind], m = f => a.m(q => f(q.o[i])), c = o.cross; return { kind: o.kind, kl: K.l, kw: K.w, l: c ? K.w : K.l, w: c ? K.l : K.w, x: m(q => q.x), y: m(q => q.y), v: a.l.o[i].v, vy: a.l.o[i].vy, cross: c ? -c.side : 0, seen: a.l.o[i].c, brake: !c && (prev.o[i].v > a.l.o[i].v + .02 || a.l.o[i].v < .05 && o.v > 0) }; }), ahead = actors.map(o => o.x - a.e.x).filter(x => x > -2);
  v3.size(W, H); v3.draw({ t, cam: S.cam, ego: a.e, ghost: g && g.e, rear: a.l.xr === null ? null : { x: a.m(q => q.xr), brake: a.l.vr < prev.vr - .03 }, actors, near: ahead.length ? Math.min(...ahead) : 30, wx: S.sc.wx, night: S.sc.night, boxes: $('lBox').checked, town: S.sc.actors.some(o => L.KINDS[o.kind].vru) || S.sc.v <= 60 });
  const h = $('hud'), w = a.l.aeb, d = a.l.drv === 1; h.className = w >= 2 ? 'r' : w === 1 ? 'w' : ''; h.innerHTML = `<b>${fr(a.l.v * 3.6)}</b> km/h${w ? `<span>${w === 1 ? 'Alerte collision' : w === 4 ? 'Arrêt maintenu' : 'Freinage d’urgence'}</span>` : d ? '<span>Le conducteur freine</span>' : ''}${a.l.abs && w ? '<i>ABS</i>' : ''}`; return true;
}
$('lBox').onchange = () => draw();
function scene() {
  const n0 = S.cmp && S.edit === 'B' ? 'B' : 'A', a = at(n0), p = S[n0].p, far = Math.max(...S.sc.actors.map((o, i) => a.o[i] ? a.o[i].x - a.x : 0).filter(x => x < 95), 30), k = W / Math.max(p.len + 45, Math.min(p.len + 125, p.len + 95 * (W < 600 ? .7 : 1))), ex = Math.max(p.len * k + 14, W * .16), X = m => ex + (m - a.x) * k, y0 = H * .56, Y = m => y0 - m * k;
  cx.fillStyle = '#7d8790'; cx.fillRect(0, 0, W, H); cx.fillStyle = '#4a4f58'; cx.fillRect(0, Y(5.25), W, 7 * k); cx.fillStyle = '#eceef0'; cx.fillRect(0, Y(5.1), W, 2); cx.fillRect(0, Y(-1.65), W, 2); const s0 = a.x - ex / k; for (let m = Math.floor(s0 / 9) * 9; X(m) < W; m += 9) cx.fillRect(X(m), Y(1.75) - 1, 3 * k, 2);
  if (S.sc.actors.some(o => !o.cross && o.y < -2)) { cx.fillStyle = '#5a606a'; cx.fillRect(0, Y(-1.75), W, 2.2 * k); }
  const step = k * 10 > 60 ? 10 : 20; for (let m = Math.ceil(s0 / step) * step; X(m) < W; m += step) { cx.fillStyle = 'rgba(255,255,255,.8)'; cx.fillRect(X(m), H - 24, 1.5, 7); D.text(cx, fr(m) + ' m', X(m) + 5, H - 13, { size: 13 }); }
  const fan = (r, d, col) => { cx.fillStyle = col; cx.beginPath(); cx.moveTo(ex, y0); cx.arc(ex, y0, r * k, -d / 57.3, d / 57.3); cx.fill(); }; if (p.cam) fan(p.camR * S.sc.fog / 100, p.camF, 'rgba(120,180,255,.10)'); if (p.rad) fan(p.radR, p.radF, 'rgba(255,170,60,.09)');
  a.o.forEach((o, i) => { const K = L.KINDS[S.sc.actors[i].kind], x = X(o.x), kind = S.sc.actors[i].kind, cr = S.sc.actors[i].cross, l = cr ? K.w : K.l, y = Y(o.y);
    if (x > W + 5) { if (Math.abs(o.y) < 2) { const s = `${K.n} à ${fr(o.x - a.x)} m →`; cx.font = '700 14px Overpass,Arial'; const w = cx.measureText(s).width + 16; D.rr(cx, W - w - 8, y - 13, w, 26, 5, 'rgba(16,24,42,.82)'); D.text(cx, s, W - w, y + 1, { b: 1 }); } return; } if (x + l * k < -5) return;
    if (kind === 'car') D.car(cx, x + l * k, y, k, '#f0f2f4', { L: K.l, w: K.w, brake: i === 0 && at(n0, Math.max(0, t - .1)).o[i].v > o.v + .02 }); else if (kind === 'truck') { D.rr(cx, x, y - K.w * k / 2, l * k, K.w * k, 3, '#e4e8ee'); D.rr(cx, x + (l - 2.3) * k, y - K.w * k / 2, 2.3 * k, K.w * k, 4, '#b5422f'); } else if (kind === 'block') D.rr(cx, x, y - K.w * k / 2, l * k, K.w * k, 3, '#cf7a32'); else if (kind === 'bike' || kind === 'moto') { const ln = K.l * k, q = cr ? Math.PI / 2 : 0; cx.save(); cx.translate(x + l * k / 2, y); cx.rotate(q); D.rr(cx, -ln / 2, -2.5, ln, 5, 2, '#10182a'); cx.restore(); D.ped(cx, x + l * k / 2, y, Math.max(k * 1.2, 13), 0); } else D.ped(cx, x + l * k / 2, y, Math.max(k * (kind === 'child' ? 1.1 : 1.4), 13), o.v || o.vy ? Math.sin(t * 9) * 2 : 0);
    if (o.c || o.n) { const w = Math.max(l * k, 18) + 12, h = Math.max((cr ? K.l : K.w) * k, 18) + 12, mx = x + l * k / 2; cx.strokeStyle = o.c ? '#ffd23f' : 'rgba(255,255,255,.8)'; cx.lineWidth = o.c ? 2.5 : 1.5; cx.setLineDash(o.c ? [] : [4, 4]); cx.strokeRect(mx - w / 2, y - h / 2, w, h); cx.setLineDash([]); } });
  for (const n of NAMES()) if (n !== n0) { const b = at(n); vehicle(cx, X(b.x), y0, k, S[n].veh, S[n].p, '#ffb066', false, true); D.text(cx, n, X(b.x) - S[n].p.len * k + 5, Y(S[n].p.wid / 2) - 9, { b: 1, color: '#ffb066' }); }
  if (a.xr !== null) D.car(cx, X(a.xr), y0, k, '#59616a', { L: 4.5, w: 1.85, brake: false });
  vehicle(cx, ex, y0, k, S[n0].veh, p, n0 === 'B' ? '#d9721c' : '#1d63d8', a.a < -.5); const h = R[n0].hit; if (h && t >= h.t) { cx.strokeStyle = '#ff2d3a'; cx.lineWidth = 4; cx.beginPath(); cx.arc(ex, y0, 1.6 * k + 6, 0, 7); cx.stroke(); }
}

/* --- courbes --- */
const CH = [['cV', 'Vitesse', 'km/h', l => l.v * 3.6, 0, null, l => l.vT === null ? null : l.vT * 3.6], ['cA', 'Accélération', 'm/s²', l => l.a, null, null, null, l => l.dem], ['cP', 'Glissement des pneus', '%', l => l.s * 100, 0, null], ['cJ', 'Jerk', 'm/s³', l => l.j, null, null], ['cT', 'TTC', 's', l => l.ttc !== null && l.ttc < 8 ? l.ttc : null, 0, 8], ['cG', 'Distance à la cible', 'm', l => l.gap === null || l.gap < 0 ? null : l.gap, 0, null]];
const nice = x => { const p = 10 ** Math.floor(Math.log10(x)), m = x / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; };
const PL = 46, PR = 12, size = c => { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; };
function charts() {
  const col = { A: css('--mark'), B: css('--ob') }, mut = css('--mut'), line = css('--line'), ink = css('--ink');
  CH.forEach(([id, name, u, f, lo, hi, tg, dem], ci) => { const [g, w, h] = size($(id)), T = 6, B = 8; let a = lo === null ? 0 : lo, b = hi === null ? 1 : hi; for (const n of NAMES()) for (const l of R[n].log) { for (const q of [f, tg, dem]) { const v = q ? q(l) : null; if (v !== null && v !== undefined) { if (hi === null) b = Math.max(b, v); if (lo === null) a = Math.min(a, v); } } }
    const st = nice((b - a) / 3); a = Math.floor(a / st) * st; if (hi === null) b = Math.ceil(b / st) * st; const X = q => PL + q / tMax * (w - PL - PR), Y = q => T + (b - q) / (b - a) * (h - T - B);
    g.lineWidth = 1; for (let q = a; q <= b + 1e-9; q += st) { g.strokeStyle = Math.abs(q) < 1e-9 ? mut : line; g.beginPath(); g.moveTo(PL, Y(q)); g.lineTo(w - PR, Y(q)); g.stroke(); D.text(g, fr(q, st < 1 ? 1 : 0), PL - 6, Y(q), { size: 13, color: mut, align: 'right' }); }
    const plot = (log, fn, c, wd, dash, al = 1) => { g.globalAlpha = al; g.strokeStyle = c; g.lineWidth = wd; g.setLineDash(dash); g.beginPath(); let pen = false; for (const l of log) { const v = fn(l); if (v === null || v === undefined) { pen = false; continue; } const x = X(l.t), y = Y(Math.min(b, Math.max(a, v))); pen ? g.lineTo(x, y) : g.moveTo(x, y); pen = true; } g.stroke(); g.setLineDash([]); g.globalAlpha = 1; };
    if (tg) plot(R.A.log, tg, mut, 1.5, [2, 3]); for (const n of NAMES()) { if (dem) plot(R[n].log, dem, col[n], 1.2, [3, 3], .6); plot(R[n].log, f, col[n], 2, n === 'B' ? [7, 4] : []); }
    g.strokeStyle = ink; g.lineWidth = 1; g.beginPath(); g.moveTo(X(t), 0); g.lineTo(X(t), h); g.stroke(); for (const n of NAMES()) { const v = f(at(n)); if (v !== null && v !== undefined && t <= R[n].tEnd + .02) { g.fillStyle = col[n]; g.beginPath(); g.arc(X(t), Y(Math.min(b, Math.max(a, v))), 4, 0, 7); g.fill(); } }
    $(id + 'v').innerHTML = NAMES().map(n => { const v0 = f(at(n)), v = Math.abs(v0) < .05 && v0 !== null ? 0 : v0; return `<span class="k${n}">${num(v, Math.abs(v) < 10 ? 1 : 0)}</span>`; }).join(' / ') + ' ' + u; });
  const [g, w, h] = size($('cS')), X = q => PL + q / tMax * (w - PL - PR), pal = { aeb: [null, '#e0ab00', '#e2711d', '#c8102e', '#7a1020'], acc: [null, '#1f8a5b', '#3f7fc4', '#8a6fd1', '#8a93a3'], drv: [null, '#c8102e', '#1f8a5b'] }, rows = [['AEB', 'aeb'], ['ACC', 'acc'], ['Cond.', 'drv']], rh = (h - 20) / rows.length;
  rows.forEach(([n, k], i) => { D.text(g, n, 0, i * rh + rh / 2, { size: 13, color: mut }); NAMES().forEach((q, j) => { const lg = R[q].log, bh = (rh - 6) / NAMES().length, y = i * rh + 3 + j * bh; let s = 0; for (let m = 1; m <= lg.length; m++) if (m === lg.length || lg[m][k] !== lg[s][k]) { const c = pal[k][lg[s][k]], x1 = X(lg[s].t), x2 = X(m === lg.length ? lg[m - 1].t : lg[m].t); if (c) { g.fillStyle = c; g.fillRect(x1, y, Math.max(1.5, x2 - x1 - 1), bh - 2); const lb = { aeb: L.AEB, acc: L.ACC, drv: L.DRV }[k][lg[s][k]]; g.font = '600 13px Overpass,Arial'; if (bh > 14 && g.measureText(lb).width + 10 < x2 - x1) D.text(g, lb, x1 + 5, y + (bh - 2) / 2 + 1, { size: 13, b: 1, color: c === '#e0ab00' ? '#10182a' : '#fff' }); } else { g.fillStyle = line; g.fillRect(x1, y + bh / 2 - 1, Math.max(0, x2 - x1), 1); } s = m; } }); });
  const st = nice(tMax / 8); for (let q = 0; q <= tMax + 1e-6; q += st) D.text(g, fr(q, st < 1 ? 1 : 0) + ' s', X(q), h - 7, { size: 13, color: mut, align: q === 0 ? 'left' : X(q) > w - 26 ? 'right' : 'center' }); g.strokeStyle = ink; g.beginPath(); g.moveTo(X(t), 0); g.lineTo(X(t), h - 16); g.stroke();
}
function draw() {
  if (!on || !R.A) return; const flat = S.cam === 'technique' || !(W && scene3()); $('l3d').hidden = $('hud').hidden = flat; cv.style.visibility = flat ? '' : 'hidden'; if (W && flat) scene(); charts(); $('lSeek').value = t / tMax * 1000; $('lClock').textContent = fr(t, 2) + ' s';
  $('live').innerHTML = NAMES().map(n => { const l = at(n), c = (k, v, cl) => `<div${cl ? ` class="${cl}"` : ''}><small>${k}</small><b>${v}</b></div>`; return `<div class="lr k${n}">${S.cmp ? `<strong>${n}</strong>` : ''}${c('Vitesse', num(l.v * 3.6, 0) + ' km/h')}${c('Accélération', num(Math.abs(l.a) < .05 ? 0 : l.a, 1) + ' m/s²')}${c('TTC', l.ttc !== null && l.ttc < 20 ? num(l.ttc, 2) + ' s' : '–')}${c('AEB', S[n].p.aeb ? L.AEB[l.aeb] : 'Coupé', ['', 'w', 'w', 'r', 'r'][l.aeb])}${c('ACC', L.ACC[l.acc])}${c('Conducteur', L.DRV[l.drv])}</div>`; }).join('');
}
const plots = $('plots'), seekAt = e => { const c = $('cV').getBoundingClientRect(), u = (e.clientX - c.left - PL) / (c.width - PL - PR); t = Math.min(1, Math.max(0, u)) * tMax; draw(); };
plots.addEventListener('pointerdown', e => { if (e.target.tagName !== 'CANVAS') return; play(false); seekAt(e); }); plots.addEventListener('pointermove', e => { if (e.target.tagName === 'CANVAS' && (e.buttons || e.pointerType === 'mouse' && !playing)) seekAt(e); });
let last = 0, rate = 1; function frame(n) { const dt = Math.min(.1, (n - last) / 1000); last = n; if (on && playing && R.A) { t += dt * rate; if (t >= tMax) { t = tMax; play(false); } draw(); } requestAnimationFrame(frame); }
function play(v) { playing = v; $('lPlay').textContent = v ? 'Pause' : 'Lecture'; }
$('lPlay').onclick = () => { if (!playing && t >= tMax - .01) t = 0; play(!playing); }; $('lSeek').oninput = e => { play(false); t = tMax * e.target.value / 1000; draw(); };
$('lRate').onclick = e => { const v = +e.target.dataset.v; if (!v) return; rate = v; for (const b of $('lRate').children) b.setAttribute('aria-pressed', String(+b.dataset.v === v)); };
new ResizeObserver(() => { const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); draw(); }).observe(cv);
const cho = new ResizeObserver(() => draw()); cho.observe(plots); new MutationObserver(() => draw()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => draw());

$('srcs').innerHTML = Object.entries(L.SOURCES).filter(([k]) => k !== 'H').map(([k, s]) => `<li><b>${k}</b> <a href="${s.u}" target="_blank" rel="noopener">${s.n}</a><br>${s.t}</li>`).join('');
{ const n = L.PARAMS.filter(p => p.src === 'H').length; $('srcN').textContent = `${L.PARAMS.length - n} paramètres sur ${L.PARAMS.length} s’appuient sur une source publique, au moins en partie. Les ${n} autres sont des hypothèses, marquées « hyp. ».`; }
A.lab = { state: () => S, restore(d) { let o = null; try { o = JSON.parse(localStorage.getItem('labo')); } catch {} load(d) || load(o); sync(); }, show(v) { on = v; if (!v) { play(false); return; } calc(); } };
/* confrontation aux mesures */
{ const res = (h, g) => h > .05 ? `choc à ${fr(h, 0)} km/h` : `écart ${fr(g, 1)} m`, D0 = L.defaults('compacte');
  $('vAaa').innerHTML = L.aaa().map(q => `<tr><td>${q.n}</td>${q.runs.map(r => `<td>${res(r.hit, r.gap)}</td><td>${res(r.sim.hit, r.sim.gap)}</td>`).join('')}</tr>`).join('');
  $('vAdac').innerHTML = L.ADAC.map(([n, m, d]) => { const s = L.stopping({ ...D0, m, fb: m * .0135 }, 1.17, 100).dv; return `<tr><td>${n}</td><td>${fr(d, 1)} m</td><td>${fr(s, 1)} m</td><td>${s > d ? '+' : '−'}${fr(Math.abs(s - d) / d * 100, 0)} %</td></tr>`; }).join(''); }
requestAnimationFrame(frame);
}
