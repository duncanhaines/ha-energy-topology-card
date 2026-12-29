'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'.work','pages');
fs.rmSync(output,{recursive:true,force:true});fs.mkdirSync(output,{recursive:true});
const assets={
 'index.html':'demo/index.html','demo.css':'demo/demo.css','demo.js':'demo/demo.js',
 'preview.html':'lab/preview.html','preview.js':'lab/preview.js','fixtures.js':'lab/fixtures.js',
 'LICENSE':'LICENSE','MDI-ICON-LICENSE.txt':'lab/MDI-ICON-LICENSE.txt','ha-energy-topology-card.js':'dist/ha-energy-topology-card.js'
};
for(const [dest,source] of Object.entries(assets))fs.copyFileSync(path.join(root,source),path.join(output,dest));
fs.writeFileSync(path.join(output,'.nojekyll'),'');
assert(fs.readFileSync(path.join(output,'ha-energy-topology-card.js')).equals(fs.readFileSync(path.join(root,'dist','ha-energy-topology-card.js'))));
console.log('Static demo ready in .work/pages (exact distribution JS; synthetic fixtures only).');
