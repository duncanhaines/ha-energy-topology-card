// Exact uninstrumented distribution class + explicit test-only helper exports.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
function load(overrides={}){
 if(process.env.HA_ENERGY_NATIVE_SOURCE)return require('./native-loader.cjs').loadNative(process.env.HA_ENERGY_NATIVE_SOURCE,overrides);
 const registry=new Map(),context={console:{info(){}},window:{},HTMLElement:class{attachShadow(){this.shadowRoot={};}},customElements:{get:k=>registry.get(k),define:(k,v)=>{assert(!registry.has(k),'duplicate custom-element registration');registry.set(k,v);}},Date,Intl,URL,...overrides};
 vm.createContext(context);
 const release=path.resolve(__dirname,'../ha-energy-topology-card.js');
 vm.runInContext(fs.readFileSync(release,'utf8'),context,{filename:release});
 assert(!Object.hasOwn(context,'testing'),'production exposes test globals');
 const EnergyTopologyCard=registry.get('ha-energy-topology-card');
 assert.equal(typeof EnergyTopologyCard,'function','production class must register');
 const helpers={...context,window:{},customElements:{get:()=>undefined,define:()=>{throw Error('test helper entry must not register card');}}};
 vm.createContext(helpers);
 const helperPath=path.resolve(__dirname,'test-helpers.js');
 vm.runInContext(fs.readFileSync(helperPath,'utf8'),helpers,{filename:helperPath});
 assert(helpers.testing,'missing explicit helper exports');
 return {testing:{...helpers.testing,EnergyTopologyCard},registry,context};
}
module.exports={load};
