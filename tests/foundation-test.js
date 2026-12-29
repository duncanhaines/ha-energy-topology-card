'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),cp=require('node:child_process');
const {load}=require('../test-support/test-loader.cjs');
const root=path.resolve(__dirname,'..'),file=path.join(root,'ha-energy-topology-card.js');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const artifacts=['ha-energy-topology-card.js','dist/ha-energy-topology-card.js','dist/ha-energy-topology-card.debug.js','test-support/test-helpers.js','test-support/test-helpers.debug.js'];
const read=n=>fs.readFileSync(path.join(root,n));
const plain=x=>JSON.parse(JSON.stringify(x));
const signatures=c=>Object.fromEntries(Object.getOwnPropertyNames(c.prototype).sort().map(k=>{const d=Object.getOwnPropertyDescriptor(c.prototype,k);return [k,[typeof d.value,d.value?.length??null,d.get?.length??null,d.set?.length??null,d.enumerable,d.configurable,d.writable??null]];}));
function debugLoad(){
 const registry=new Map(),ctx={console:{info(){}},window:{},HTMLElement:class{attachShadow(){this.shadowRoot={};}},customElements:{get:k=>registry.get(k),define:(k,v)=>{assert(!registry.has(k));registry.set(k,v);}},Date,Intl,URL};
 vm.createContext(ctx);const bytes=read('dist/ha-energy-topology-card.debug.js');vm.runInContext(bytes.toString(),ctx);assert(!Object.hasOwn(ctx,'testing'));
 const cls=registry.get('ha-energy-topology-card');assert.equal(registry.size,2);assert(registry.get("ha-energy-topology-card-editor"));
 vm.runInContext(bytes.toString(),ctx);assert.equal(registry.get('ha-energy-topology-card'),cls);assert.equal(ctx.window.customCards.length,1);
 const hc=vm.createContext({Date,Intl,URL});vm.runInContext(read('test-support/test-helpers.debug.js').toString(),hc);
 return {cls,helpers:hc.testing,metadata:ctx.window.customCards[0]};
}
async function main(){
 const artifact=fs.readFileSync(file),before=Object.fromEntries(artifacts.map(n=>[n,hash(read(n))])),{testing,registry,context}=load();
 assert.equal(registry.size,2);assert(registry.get("ha-energy-topology-card-editor"));assert.equal(context.window.customCards.length,1);
 const metadata=context.window.customCards[0];
 assert.equal(metadata.type,'ha-energy-topology-card');assert.equal(metadata.name,'Energy Topology Card');assert.equal(metadata.preview,false);
 const original=registry.get('ha-energy-topology-card');
 vm.runInContext(artifact.toString(),context);
 assert.equal(registry.get('ha-energy-topology-card'),original);assert.equal(context.window.customCards.length,1);assert(!Object.hasOwn(context,'testing'));
 assert(new original() instanceof original);
 const debug=debugLoad();assert.deepEqual(plain(debug.metadata),plain(metadata));assert(new debug.cls() instanceof debug.cls);
 const nativeRegistry=new Map();
 globalThis.HTMLElement=class{attachShadow(){this.shadowRoot={};}};
 globalThis.customElements={get:k=>nativeRegistry.get(k),define:(k,v)=>nativeRegistry.set(k,v)};
 globalThis.window={};await import('../src/index.mjs');
 assert.equal(nativeRegistry.size,2);assert(nativeRegistry.get("ha-energy-topology-card-editor"));const native=nativeRegistry.get('ha-energy-topology-card');
 assert(!Object.hasOwn(globalThis,'testing'));await import('../src/test-entry.mjs');assert.equal(nativeRegistry.size,2);assert(nativeRegistry.get("ha-energy-topology-card-editor"));
 assert.deepEqual(signatures(original),signatures(native));assert.deepEqual(signatures(debug.cls),signatures(native));
 assert.deepEqual(Object.keys(globalThis.testing).sort(),Object.keys(testing).filter(k=>k!=='EnergyTopologyCard').sort());
 assert.deepEqual(Object.keys(debug.helpers).sort(),Object.keys(globalThis.testing).sort());
 for(const k of Object.keys(globalThis.testing)){
  const x=globalThis.testing[k];
  for(const y of [testing[k],debug.helpers[k]]){if(typeof x==='function'){assert.equal(typeof y,'function',k);assert.equal(x.length,y.length,k);assert.equal(x.name,y.name,k);}else assert.deepEqual(plain(x),plain(y),k);}
 }
 for(const cfg of [{entities:{grid_power:'sensor.grid',house_load:'sensor.home'}},{predbat:true,octopus:true,entities:{grid_power:'sensor.grid',house_load:'sensor.home',pv1:'sensor.pv',battery_power:'sensor.battery',battery_soc:'sensor.soc'}}]){
  for(const h of [testing,debug.helpers]){assert.deepEqual(plain(globalThis.testing.normalizeConfig(cfg)),plain(h.normalizeConfig(cfg)));assert.deepEqual(plain(globalThis.testing.capabilities(globalThis.testing.normalizeConfig(cfg))),plain(h.capabilities(h.normalizeConfig(cfg))));}
 }
 delete globalThis.testing;
 assert(read('dist/ha-energy-topology-card.js').equals(artifact));assert(read('dist/ha-energy-topology-card.debug.js').length>artifact.length);
 const originalPath="M9.41 3.07 A9.15 9.15 0 1 0 20.93 14.59 A8.8 8.8 0 0 1 9.41 3.07Z";
 assert(!fs.existsSync(path.join(root,'MDI-SOLAR-NIGHT-LICENSE.txt')));
 for(const n of artifacts){const js=read(n).toString();assert(js.includes(originalPath),n+' original crescent absent');assert(!js.includes('M18.97,15.95C19.8,15.87'),n+' obsolete derived path');assert(!js.includes('Artwork notice for the embedded Solar night crescent only:'),n+' obsolete notice');}
 cp.execFileSync(process.execPath,[path.join(root,'scripts/build.cjs')],{cwd:root});
 for(const n of artifacts)assert.equal(hash(read(n)),before[n],n+' repeated build changed artifact');
 console.log(cp.execFileSync(process.execPath,[path.join(root,'scripts/verify-foundation.cjs')],{cwd:root,encoding:'utf8'}).trim());
 console.log('PASS: native/minified/debug registration and API signatures, helper values and signatures, config parity, artwork, standalone release, test isolation, repeat-build byte parity.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
