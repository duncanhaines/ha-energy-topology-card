// Reproducible standard bundler; no intermediate source rewriting.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),esbuild=require('esbuild');
const root=path.resolve(__dirname,'..'),pkg=require('../package.json');
assert.equal(process.versions.node,pkg.engines.node,'Use pinned Node version');
assert.equal(esbuild.version,pkg.devDependencies.esbuild,'Use lockfile-pinned esbuild');
const {VERSION:version}=require('../src/core/constants.mjs');
const lock=require('../package-lock.json');
assert.equal(version,pkg.version,'Runtime and package versions must match');
assert.equal(lock.version,pkg.version,'Lockfile version must match package');
assert.equal(lock.packages[''].version,pkg.version,'Root lockfile package version must match');
const licence=fs.readFileSync(path.join(root,'LICENSE'),'utf8').trim();
assert(!licence.includes('*/'),'Unsafe licence comment terminator');
const banner='/* HA Energy Topology Card v'+version+' — standalone Lovelace card */\n/*!\n'+licence+'\n*/';
function output(entry,minify,production){
 const result=esbuild.buildSync({
  absWorkingDir:root,entryPoints:[entry],bundle:true,format:'iife',platform:'browser',
  target:'es2022',charset:'utf8',minify,keepNames:true,legalComments:'inline',
  treeShaking:true,write:false,metafile:true,logLevel:'warning',banner:{js:production?banner:'/* Test-only helpers; not a Lovelace resource. */'}
 });
 assert.equal(result.outputFiles.length,1);
 for(const output of Object.values(result.metafile.outputs))assert.deepEqual(output.imports,[],'Standalone output must not import any modules');
 if(production){
  assert(!Object.keys(result.metafile.inputs).some(n=>n.endsWith('test-entry.mjs')),'Test entry must not be in distribution');
  assert(!result.outputFiles[0].text.includes('M18.97,15.95C19.8,15.87'),'Obsolete derived crescent in production');
 }
 return result.outputFiles[0].contents;
}
const release=output('src/index.mjs',true,true),debug=output('src/index.mjs',false,true);
const helpers=output('src/test-entry.mjs',true,false),debugHelpers=output('src/test-entry.mjs',false,false);
assert(release.length<debug.length,'Minified release should be smaller');
for(const [name,data] of [['ha-energy-topology-card.js',release],['dist/ha-energy-topology-card.js',release],['dist/ha-energy-topology-card.debug.js',debug],['test-support/test-helpers.js',helpers],['test-support/test-helpers.debug.js',debugHelpers]]){
 const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,data);
}
console.log('esbuild '+esbuild.version+': '+release.length+' byte minified standalone; '+debug.length+' byte readable debug bundle; separate test helpers.');
