/* Balayage hors du fil d'affichage. Message { id, p, sc, axes, n, cells: [[i, valeurs]] } -> une réponse { id, i, r } par case. */
importScripts('../core/core.js', 'data.js', 'vehicle.js', 'engine.js');
onmessage = ({ data: { id, p, sc, axes, n, cells } }) => { for (const [i, v] of cells) postMessage({ id, i, r: self.ADAS.labo.cell(p, sc, axes, v, n) }); };
