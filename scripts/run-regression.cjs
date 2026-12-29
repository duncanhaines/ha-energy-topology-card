'use strict';
const fs = require('node:fs'), path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const mode = process.argv[2] || 'minified';
if (!['native','minified','debug'].includes(mode)) throw Error('Expected native, minified or debug');
const lab = path.join(root, 'lab'), work = path.join(root, '.work', mode);
fs.rmSync(work, {recursive:true, force:true});
fs.mkdirSync(path.dirname(work), {recursive:true});
fs.cpSync(lab, work, {recursive:true});
const suffix = mode === 'debug' ? '.debug' : '';
fs.copyFileSync(path.join(root, 'dist', 'ha-energy-topology-card'+suffix+'.js'), path.join(work, 'ha-energy-topology-card.js'));
fs.copyFileSync(path.join(root, 'test-support', 'test-helpers'+suffix+'.js'), path.join(work, 'test-support', 'test-helpers.js'));
const env = {...process.env};
delete env.HA_ENERGY_NATIVE_SOURCE;
if (mode === 'native') env.HA_ENERGY_NATIVE_SOURCE = path.join(root, 'src');
const suites = fs.readFileSync(path.join(work,'suites.txt'),'utf8').trim().split(/\r?\n/);
let passed = 0;
for (const suite of suites) {
  const r = spawnSync(process.execPath, [suite], {cwd:work, env, stdio:'inherit'});
  if (r.status === 0) { passed++; console.log('PASS '+suite); }
  else console.error('FAIL '+suite, r.error || r.status);
}
console.log(mode+': '+passed+'/'+suites.length+' suites passed');
if (passed !== suites.length) process.exitCode = 1;
