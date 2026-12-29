'use strict';
const assert=require('node:assert/strict');
const {load}=require('./test-support/test-loader.cjs');
global.window={};require('./fixtures.js');
const fixtures=global.window.LabFixtures;
const {representative}=require('./matrix-cases.js');
const plain=x=>JSON.parse(JSON.stringify(x));
let checks=0;
const test=(name,fn)=>{fn();checks++;console.log('PASS '+name);};
const timers=new Map();let timerId=0;
const ctx=load({window:{addEventListener(){},removeEventListener(){}},setTimeout(fn){timers.set(++timerId,fn);return timerId;},clearTimeout(id){timers.delete(id);},setInterval(){return ++timerId;},clearInterval(){},requestAnimationFrame(){return ++timerId;},cancelAnimationFrame(){}});
const {resolveEnergyDashboard:resolve,isTypeOnlyConfig,normalizeConfig,readings,calculate,EnergyTopologyCard:Card}=ctx.testing;
const raw={type:'custom:ha-energy-topology-card'};
const make=(opts={})=>fixtures.create({...representative[0].options,solar:true,battery:true,soc:true,setupMode:'discovery',...opts});
const fixture=make(),good=fixture.prefs;
const get=(f=fixture,p=f.prefs)=>resolve(p,f.hass);
const ok=(f=fixture,p=f.prefs)=>{const r=get(f,p);assert.equal(r.ok,true,r.message);return plain(r.config);};
const bad=(f,p=f.prefs,part='')=>{const r=get(f,p);assert.equal(r.ok,false);assert(r.message.includes(part),r.message);};
const role=(f,role)=>f.prefs.energy_sources.find(x=>x.type===role);
const cfg=ok(),e=cfg.entities;
test('corrected owner-shaped net grid, inverted battery helper, solar, home, SOC',()=>{
 const f=make(),g=role(f,'grid'),b=role(f,'battery');
 g.power_config={stat_rate_from:'sensor.raw_import',stat_rate_to:'sensor.raw_export'};
 b.power_config={stat_rate_inverted:'sensor.raw_charge'};
 const before=JSON.stringify(f.prefs);
 const c=ok(f);assert.equal(c.grid_positive_is,'import');assert.equal(c.battery_positive_is,'discharge');
 assert.deepEqual(Object.keys(c.entities).sort(),['battery_power','battery_soc','grid_power','house_load','solar_power']);
 assert.equal(JSON.stringify(f.prefs),before);
 assert.deepEqual(Object.keys(c).sort(),['battery_positive_is','entities','grid_positive_is']);
});
test('all four aggregate hardware scenarios, actual sign and topology calculation',()=>{
 for(const solar of [false,true])for(const battery of [false,true]){
  const f=make({solar,battery,soc:battery}),c=normalizeConfig(ok(f)),v=readings(f.hass,c),d=calculate(v);
  assert.equal(!!c.entities.solar_power,solar);assert.equal(!!c.entities.battery_power,battery);assert.equal(!!c.entities.battery_soc,battery);
  assert.equal(c.phases,1);assert.equal(c.predbat,false);assert.equal(c.octopus,false);assert.deepEqual(plain(c.daily_entities),{});
  assert(Math.abs(d.residual)<.03,'unbalanced fixture');
  assert.equal(d.home,Number(f.states[c.entities.house_load].state));
 }
});
test('resource schema and raw inverted signs',()=>{
 const resource=make({discoveryCase:'resource-schema'});assert.deepEqual(ok(resource),cfg);
 const inverse=make({discoveryCase:'inverted-source'}),c=ok(inverse);assert.equal(c.grid_positive_is,'export');assert.equal(c.battery_positive_is,'charge');
 assert(Math.abs(calculate(readings(inverse.hass,normalizeConfig(c))).residual)<.03);
});
test('known zero/unavailable values, missing SOC does not block',()=>{
 for(const state of ['0','unknown','unavailable','']){
  const f=make();f.states[e.battery_power].state=state;f.states[e.grid_power].state=state;
  assert.equal(ok(f).entities.battery_power,e.battery_power);
 }
 const f=make();delete f.states[e.battery_soc];assert.equal(ok(f).entities.battery_soc,undefined);
});
test('unsupported, missing and ambiguous role fixtures',()=>{
 for(const [discoveryCase,message] of [['missing-home','Home'],['missing-solar','Solar'],['missing-battery','Battery'],['wrong-unit','Grid'],['ambiguous','Multiple grid'],['split-without-net','Grid'],['empty','Grid'],['unsupported','format']])bad(make({discoveryCase}),undefined,message);
});
test('bad sensor metadata, non-sensor, negative production/home, duplicate role, overlapping inputs',()=>{
 for(const attr of [{unit_of_measurement:'kWh'},{device_class:'energy'},{state_class:'total_increasing'}]){const f=make();Object.assign(f.states[e.grid_power].attributes,attr);bad(f,undefined,'Grid');}
 for(const state of ['Infinity','NaN','bad','-8']){const f=make();f.states[e.house_load].state=state;bad(f,undefined,'Home');}
 const f=make();role(f,'grid').stat_rate='number.fake';bad(f,undefined,'Grid');
 const f2=make();f2.prefs.energy_sources.push({...role(f2,'battery')});bad(f2,undefined,'Multiple battery');
 const f3=make();role(f3,'home').stat_rate=e.grid_power;bad(f3,undefined,'overlap');
 const f4=make();role(f4,'battery').power_config={stat_rate_inverted:e.battery_power};bad(f4,undefined,'Battery');
 const f5=make();role(f5,'grid').power_config={stat_rate_from:'sensor.from',stat_rate_to:'sensor.to'};role(f5,'grid').stat_rate='sensor.from';bad(f5,undefined,'Grid');
});
test('gas/water ignored; unknown schema not guessed; explicit config remains strict',()=>{
 const f=make();f.prefs.energy_sources.push({type:'gas'},{type:'water'});assert.deepEqual(ok(f),cfg);
 for(const p of [null,{},[],{energy_sources:[null]},{energy_sources:[{type:'unknown'}]},{sources:[{resource:'unknown',type:'home'}]}])bad(f,p);
 assert(isTypeOnlyConfig(raw));assert(isTypeOnlyConfig({...raw,grid_options:{rows:'auto'}}));assert(!isTypeOnlyConfig({...raw,entities:{}}));assert(!isTypeOnlyConfig({...raw,predbat:true}));assert.throws(()=>normalizeConfig(raw));
});
function card(){
 const c=new Card(),root=c.shadowRoot;let html='',retry;
 Object.defineProperty(root,'innerHTML',{get:()=>html,set:x=>{html=x;retry=x.includes('data-discovery-retry')?{}:null;}});
 root.querySelector=k=>k==='[data-discovery-retry]'?retry:null;
 c.build=function(){this.builds=(this.builds||0)+1;root.innerHTML='rendered';};
 c.update=function(){this.updates=(this.updates||0)+1;};
 c.restore=function(){this.restores=(this.restores||0)+1;};
 return c;
}
const flush=()=>new Promise(setImmediate);
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const mock=(f=make(),fn=()=>Promise.resolve(f.prefs))=>{const calls=[],supplemental=[];return {h:{...f.hass,callWS:q=>{if(q.type==='energy/get_prefs'){calls.push(plain(q));return fn(q);}supplemental.push(plain(q));return f.hass.callWS(q);}},calls,supplemental};};
const assertOnlyRead=x=>{assert(x.calls.every(q=>JSON.stringify(q)===JSON.stringify({type:'energy/get_prefs'})));assert(x.supplemental.every(q=>['energy/info','recorder/get_statistics_metadata','recorder/list_statistic_ids'].includes(q.type)));};
async function lifecycle(){
 const x=mock(),c=card();c.setConfig(raw);assert.equal(c.getCardSize(),2);assert.match(c.shadowRoot.innerHTML,/Reading Energy Dashboard/);
 c.hass=x.h;assert.equal(x.calls.length,0);c.connectedCallback();await flush();
 assert.equal(c._setupState,'ready');assert.equal(c.getCardSize(),7);assert.equal(c.builds,1);assert.equal(c.restores,undefined);assert.equal(c.cfg.entities.house_load,e.house_load);
 for(let i=0;i<8;i++){c.hass=x.h;c.setConfig({...raw});}
 await flush();assert.equal(x.calls.length,1);assertOnlyRead(x);assert.deepEqual(raw,{type:'custom:ha-energy-topology-card'});
 c.disconnectedCallback();c.connectedCallback();await flush();assert.equal(x.calls.length,2);assert.equal(c.builds,2);c.disconnectedCallback();
 console.log('PASS lifecycle: loading, connected discovery, no duplicate, reconnect, compact to full card');checks++;
 const y=mock(),m=card();m.hass=y.h;m.connectedCallback();m.setConfig({...raw,...cfg});await flush();assert.equal(y.calls.length,0);assert.equal(y.supplemental.length,0);assert.equal(m.restores,1);assert.throws(()=>m.setConfig({...raw,entities:{}}));m.disconnectedCallback();
 console.log('PASS lifecycle: explicit manual never accesses preferences');checks++;
 const d=deferred(),z=mock(make(),()=>d.promise),sw=card();sw.connectedCallback();sw.hass=z.h;sw.setConfig(raw);await flush();assert.equal(z.calls.length,1);sw.setConfig({...raw,...cfg});d.resolve(good);await flush();assert.equal(sw.builds,1);assert(!sw._setupMode);sw.disconnectedCallback();
 console.log('PASS lifecycle: late response cannot overwrite manual config');checks++;
 const a=deferred(),b=deferred();let n=0;const w=mock(make(),()=>++n===1?a.promise:b.promise),re=card();re.hass=w.h;re.setConfig(raw);re.connectedCallback();await flush();re.disconnectedCallback();a.resolve(good);await flush();assert.equal(re.builds,undefined);re.connectedCallback();await flush();b.resolve(good);await flush();assert.equal(re.builds,1);assert.equal(w.calls.length,2);re.disconnectedCallback();
 console.log('PASS lifecycle: disconnect invalidates pending response; reconnect starts new request');checks++;
 let attempt=0;const f=mock(make(),()=>++attempt===1?Promise.reject(Error('permission denied')):Promise.resolve(good)),retry=card();retry.hass=f.h;retry.connectedCallback();retry.setConfig(raw);await flush();assert.equal(retry._setupState,'error');assert.match(retry.shadowRoot.innerHTML,/Configuration required/);assert(!retry.shadowRoot.innerHTML.includes('permission denied'));retry.hass=f.h;await flush();assert.equal(f.calls.length,1);retry.shadowRoot.querySelector('[data-discovery-retry]').onclick();await flush();assert.equal(retry._setupState,'ready');assert.equal(f.calls.length,2);retry.disconnectedCallback();
 console.log('PASS lifecycle: denied endpoint, compact error, explicit retry');checks++;
 const no=card();no.connectedCallback();no.setConfig(raw);assert.equal(no._setupState,'waiting');const tick=timers.get(no._setupTimer);assert(tick);tick();assert.equal(no._setupState,'error');assert.match(no.shadowRoot.innerHTML,/context is unavailable/);no.disconnectedCallback();
 const pending=deferred(),t=mock(make(),()=>pending.promise),tc=card();tc.hass=t.h;tc.setConfig(raw);tc.connectedCallback();await flush();timers.get(tc._setupTimer)();assert.equal(tc._setupState,'error');pending.resolve(good);await flush();assert.equal(tc.builds,undefined);tc.disconnectedCallback();
 const nw=card();nw.hass={states:{}};nw.connectedCallback();nw.setConfig(raw);assert.equal(nw._setupState,'error');nw.disconnectedCallback();assert.equal(timers.size,0);
 console.log('PASS lifecycle: missing context, no WS, deadline and late result');checks++;
 console.log('PASS '+checks+' discovery groups; production class with DOM/timer doubles, no browser claim.');
}
lifecycle().catch(e=>{console.error(e);process.exitCode=1;});
