// Entry point: require('./agents') returns the whole toolkit (steps, gates, tree builder, coaches).
['framework', 'model', 'rules', 'tree', 'coach'].forEach((f) => require(`./${f}.js`));
module.exports = globalThis.CDH;
