/* Calculs hors du fil d'affichage. Message { id, type, model, sys, odd } -> réponses { id, type, ... } */
importScripts('core/core.js', ...['aeb', 'acc', 'voie', 'fusion', 'prediction', 'trajectoire'].map(p => `projects/${p}/model.js`));
onmessage = ({ data: { id, type, model, sys, odd } }) => {
  const E = self.ADAS.models[model], kinds = Object.keys(E.KINDS);
  if (type === 'attack') {
    for (const kind of kinds) { const a = E.attack(kind, sys, odd); postMessage({ id, type, kind, a, p: E.probability(kind, sys, odd, a.z) }); }
  } else if (type === 'explore') {
    const R = self.ADAS.rng(42), n = 160, N = E.cloudN || 1200;
    for (let i = 0; i < n; i++) { const c = E.candidate(sys, R), [a, b] = kinds.map(k => E.probability(k, c, odd, null, N).p); postMessage({ id, type, i: i + 1, n, pt: { sys: c, a, b } }); }
  }
};
