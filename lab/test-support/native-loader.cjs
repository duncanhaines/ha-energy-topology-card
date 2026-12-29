// Opt-in development audit only: execute native ES modules to expose missing
// imports masked by an IIFE's flat lexical scope. Default tests still use the
// exact uninstrumented production artifact through test-loader.cjs.
'use strict';
const path=require('node:path'),assert=require('node:assert/strict');
let cached,sourceRoot;
// A fixture module can reset global.window while a nested suite shares the
// native module instance. Restore the minimal event surface only in this harness.
function eventSurface(){globalThis.window??={};globalThis.window.addEventListener??=()=>{};globalThis.window.removeEventListener??=()=>{};}
function loadNative(source,overrides={}){
 const root=path.resolve(source);
 if(cached){assert.equal(root,sourceRoot);Object.assign(globalThis,overrides);eventSurface();return cached;}
 sourceRoot=root;const registry=new Map();
 globalThis.window=globalThis.window||{};
 globalThis.HTMLElement=class{attachShadow(){this.shadowRoot={};}};
 globalThis.customElements={get:k=>registry.get(k),define:(k,v)=>{assert(!registry.has(k));registry.set(k,v);}};
 Object.assign(globalThis,overrides);eventSurface();
 // Node 24 supports synchronous require() of ESM without top-level await.
 require(path.join(root,'index.mjs'));
 const EnergyTopologyCard=registry.get('ha-energy-topology-card');
 assert.equal(typeof EnergyTopologyCard,'function');assert(!Object.hasOwn(globalThis,'testing'));
 require(path.join(root,'test-entry.mjs'));
 assert(globalThis.testing);assert.equal(registry.size,2);assert(registry.get("ha-energy-topology-card-editor"));
 const testing={...globalThis.testing,EnergyTopologyCard};
 delete globalThis.testing;
 cached={testing,registry,context:globalThis};return cached;
}
module.exports={loadNative};
