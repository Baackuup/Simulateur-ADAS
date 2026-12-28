// Node : charge tous les modèles et renvoie le noyau.
const ADAS = require('../core/core.js');
for (const id of ['aeb', 'acc', 'voie', 'fusion', 'prediction', 'trajectoire']) require(`./${id}/model.js`);
module.exports = ADAS;
