'use strict';
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
for (const [source, destination] of [
  ['dist/ha-energy-topology-card.js', 'lab/ha-energy-topology-card.js'],
  ['test-support/test-helpers.js', 'lab/test-support/test-helpers.js'],
  ['test-support/test-helpers.debug.js', 'lab/test-support/test-helpers.debug.js']
]) fs.copyFileSync(path.join(root, source), path.join(root, destination));
