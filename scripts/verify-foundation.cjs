// Verify the accepted release-source fingerprint, including the runtime version.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),expected=require('./accepted-release-source.json');
const files=fs.readdirSync(path.join(root,'src'),{recursive:true}).filter(n=>n.endsWith('.mjs')).map(n=>'src/'+n.split(path.sep).join('/')).sort();
assert.deepEqual(files,Object.keys(expected).sort());
for(const name of files)assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex'),expected[name],name+' differs from accepted release source');
console.log('PASS: '+files.length+' release source modules verified (including runtime version).');
