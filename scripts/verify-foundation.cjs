// Freeze v0.9d-r2 except the four owner-approved v0.9e modules.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),base=require('./accepted-baseline-v0.9d-r2.json'),changed=require('./accepted-source-v0.9e.json'),expected={...base,...changed};
const files=fs.readdirSync(path.join(root,'src'),{recursive:true}).filter(n=>n.endsWith('.mjs')).map(n=>'src/'+n.split(path.sep).join('/')).sort();
assert.deepEqual(files,Object.keys(expected).sort());
assert.deepEqual(Object.keys(changed).sort(),['src/card/energy-topology-card.mjs','src/core/constants.mjs','src/topology/render.mjs','src/ui/details.mjs']);
for(const name of files)assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex'),expected[name],name+' differs from expected source');
console.log('PASS: '+(files.length-Object.keys(changed).length)+' inherited r2 modules unchanged; four scoped v0.9e modules verified (includes VERSION).');
