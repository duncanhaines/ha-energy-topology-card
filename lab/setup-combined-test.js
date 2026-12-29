'use strict';
const assert=require('node:assert/strict');
const {load}=require('./test-support/test-loader.cjs');
global.window={};require('./fixtures.js');
const F=window.LabFixtures,{representative}=require('./matrix-cases.js');
const plain=x=>JSON.parse(JSON.stringify(x));
const raw={type:'custom:ha-energy-topology-card'},hybrid={...raw,setup_mode:'energy_dashboard'};
const make=(options={})=>F.create({...representative[0].options,solar:true,battery:true,soc:true,setupMode:'discovery',editor:true,...options});
const flush=async()=>{for(let i=0;i<25;i++)await Promise.resolve();};
let checks=0;
const test=(name,fn)=>{fn();console.log('PASS '+name);checks++;};
const timers=new Map();let timerId=0;
class Node{
 constructor(tag='element'){this.tagName=tag.toUpperCase();this.children=[];this.listeners={};this.classList={toggle(){}};this.attributes={};this.textContent='';}
 attachShadow(){return this.shadowRoot=new Node('shadow');}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(k,v){this.attributes[k]=v;}
 getAttribute(k){return this.attributes[k];}

 addEventListener(k,fn){(this.listeners[k]??=[]).push(fn);}
 dispatchEvent(e){for(const fn of this.listeners[e.type]||[])fn(e);return true;}
 find(fn){if(fn(this))return this;for(const n of this.children){const r=n.find?.(fn);if(r)return r;}}
 all(fn){return [...(fn(this)?[this]:[]),...this.children.flatMap(n=>n.all?.(fn)||[])];}
}
class CE{constructor(type,attrs={}){this.type=type;Object.assign(this,attrs);}}
let ctx;
const document={createElement(tag){const c=ctx?.registry.get(tag);return c?new c():new Node(tag);}};
ctx=load({HTMLElement:Node,document,CustomEvent:CE,window:{addEventListener(){},removeEventListener(){}},setTimeout(fn){timers.set(++timerId,fn);return timerId;},clearTimeout(id){timers.delete(id);},setInterval(){return ++timerId;},clearInterval(){},requestAnimationFrame(){return ++timerId;},cancelAnimationFrame(){}});
const {integrationSuggestions,integrationFingerprint,applyIntegrationSuggestion,readings,calculate,setupMode,EnergyTopologyCard:Card}=ctx.testing;

// v0.8e: drive the accepted editor, runtime setup, and the read-only
// data adapters together. The DOM/HA doubles are deterministic, not a
// substitute for official hosted editor or browser layout validation.
const near=(a,b,label)=>assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<.002,label+': '+a+' vs '+b);
const ws=(x,type)=>x.requests.filter(r=>r.kind==='WS'&&JSON.parse(r.request).type===type);
const registry=x=>x.requests.filter(r=>r.kind==='WS'&&JSON.parse(r.request).type.startsWith('config/'));
const safeRequests=x=>assert(x.requests.every(r=>r.kind==='REST'?r.request.startsWith('history/period/'):['energy/get_prefs','energy/info','recorder/get_statistics_metadata','recorder/list_statistic_ids','recorder/statistics_during_period','config/entity_registry/list','config/device_registry/list','config/entity_registry/get_entries','config/entity_registry/get'].includes(JSON.parse(r.request).type)),'unexpected HA request');
const mount=async(c,x)=>{
 const card=new Card();card.shadowRoot.querySelector=()=>null;card.build=function(){this.builds=(this.builds||0)+1;};card.update=function(){};card.restore=()=>{};
 card.setConfig(c);card.hass=x.hass;card.connectedCallback();await flush();return card;
};
const ready=c=>{assert(c.cfg,'runtime config missing');if(c._setupMode){assert.equal(c._setupState,'ready');assert(c._dashboard.ready);}};
const today=async c=>{c.view='today';c.dailySnapshot();c.ensureMinimalHistory();await flush();return c.dailySnapshot();};
const editor=async(c,x,preview=null)=>{
 const e=Card.getConfigElement(),events=[];
 e.addEventListener('config-changed',v=>{const config=plain(v.detail.config);events.push(config);if(preview)preview.setConfig(config);});
 e.setConfig(c);e.hass=x.hass;e.connectedCallback();await flush();return [e,events];
};
const section=(e,id)=>{const n=e.shadowRoot.find(n=>n.attributes['data-section']===id);assert(n,'section '+id);return n;};
const field=(e,id)=>{const n=e.shadowRoot.find(n=>n.attributes['data-field']===id);assert(n,'field '+id);return n;};
const action=(e,name)=>{const n=e.shadowRoot.find(n=>n.attributes['data-action']===name);assert(n,'action '+name);assert(!n.disabled,'disabled action '+name);n.dispatchEvent({type:'click'});};
const control=(e,label,tag,value)=>{const l=e.shadowRoot.find(n=>n.tagName==='LABEL'&&n.textContent===label);assert(l,'label '+label);const n=e.shadowRoot.find(n=>n.tagName===tag&&n.id===l.htmlFor);assert(n,label);if(tag==='INPUT'&&n.type==='checkbox')n.checked=value;else n.value=value;n.dispatchEvent({type:'change'});};
const picker=(e,tag,id)=>{const b=field(e,tag),n=b.find(n=>n.tagName==='INPUT'&&n.attributes['data-picker']===tag);assert(n,'picker '+tag);n.value=id;n.dispatchEvent({type:'change'});const apply=b.find(n=>n.attributes['data-action']?.startsWith('Apply '));assert(apply);apply.dispatchEvent({type:'click'});};
const addEnergy=(e,key,group,id)=>{action(e,'Add energy override');control(e,'Measurement','SELECT',key);if(group)control(e,'Counter type','SELECT',group);picker(e,'energy:new',id);};
const selectMode=(e,value)=>{const n=section(e,'setup').find(n=>n.tagName==='SELECT');assert(n);n.value=value;n.dispatchEvent({type:'change'});};
const asHybrid=(manual,opts={})=>{
 const c={...raw,setup_mode:'energy_dashboard',entities:Object.fromEntries(Object.entries(manual.entities).filter(([k])=>/^pv[123]$|^(load|inverter|grid)_l[123]$/.test(k)))};
 for(const k of ['phases','phase_load_mode','phase_naming','phase_colours','phase_grid_positive_is','predbat','octopus','animate','show_inactive_connections','actual_entities','forecast_entities','predbat_prefix','tariffs','tariff_colour_step','export_tariff_colour_step'])if(Object.hasOwn(manual,k))c[k]=manual[k];
 for(const g of ['daily_entities','cumulative_entities']){
  const m=Object.fromEntries(Object.entries(manual[g]||{}).filter(([k])=>/^pv[123]$|^load_l[123]$/.test(k)));
  if(Object.keys(m).length)c[g]=m;
 }
 return {...c,...opts};
};
const powers=c=>calculate(readings(c.h,c.cfg));
const liveCompare=(a,b,label)=>{
 const x=powers(a),y=powers(b);
 for(const k of ['solar','home'])near(x[k],y[k],label+' '+k);
 for(const k of Object.keys(x.f)){if(x.f[k]==null||y.f[k]==null)assert.equal(x.f[k],y.f[k],label+' '+k);else near(x.f[k],y.f[k],label+' '+k);}
 assert.deepEqual(plain(a.capabilities),plain(b.capabilities),label+' capabilities');
 assert.deepEqual(Object.keys(a._topologyLayout.nodes),Object.keys(b._topologyLayout.nodes),label+' topology');
};
let pairs=0,channelChecks=0,journeys=0;
async function matrix(){
 // All nine representative topologies x all four aggregate sign combinations
 // x independent opt-in flag combinations. Use one HA fixture for each pair:
 // the same hardware, not equal-looking numbers from separate simulations.
 for(const {id,options} of representative)for(const gridSign of ['import','export'])for(const batSign of ['charge','discharge'])for(const predbat of [false,true])for(const octopus of [false,true]){
  const label=[id,gridSign,batSign,+predbat,+octopus].join('/');
  const x=F.create({...options,setupMode:'manual',editor:true,gridSign,batSign,predbat,octopus,predbatInstalled:true,octopusInstalled:true,costs:true,recorder:true,daily:'native',integrationDiscoveryCase:'anchored'});
  Date.now=()=>x.now;
  const original=plain(x.cfg),hybridConfig=asHybrid(original);
  const a=await mount(original,x);let b;
  try{
   ready(a);assert.equal(ws(x,'energy/get_prefs').length,0,label+' manual mode made automatic request');
   b=await mount(hybridConfig,x);ready(b);liveCompare(a,b,label);
   assert.equal(b.cfg.grid_positive_is,gridSign,label);if(options.battery)assert.equal(b.cfg.battery_positive_is,batSign,label);
   assert.equal(b.cfg.predbat,predbat);assert.equal(b.cfg.octopus,octopus);
   assert.equal(!!Object.keys(b.cfg.forecast_entities).length,predbat);
   const ma=await today(a),au=await today(b);
   for(const key of ['home','grid_import',...(options.battery||options.solar||+options.pv?['grid_export']:[]),'solar','battery_charge','battery_discharge',...b.capabilities.pv,...b.capabilities.monitoredPhases.map(k=>'load_'+k)]){
    // No hardware => the unchanged absence policy. Every populated channel
    // otherwise has identical numerical energy and intentionally distinct provenance.
    if(ma.values[key]==null||au.values[key]==null)assert.equal(ma.values[key],au.values[key],label+' '+key);
    else near(ma.values[key],au.values[key],label+' '+key);
    if(/^(pv[123]|load_l[123])$/.test(key))assert.equal(au.sources[key],'Daily energy counter',label+' '+key);
    channelChecks++;
   }
   const cm=a.costModel(),ca=b.costModel();near(cm.actual.import,ca.actual.import,label+' actual import');
   if(options.battery||options.solar||+options.pv)near(cm.actual.export,ca.actual.export,label+' actual export');
   if(octopus){near(cm.import.current,ca.import.current,label+' current import');if(b.capabilities.solar||b.capabilities.battery)near(cm.export.current,ca.export.current,label+' current export');}
   if(options.battery)assert.equal(b.batteryInputs().cap,11.6,label+' Dashboard capacity');
   assert.equal(ws(x,'energy/get_prefs').length,1,label+' repeated aggregate discovery');
   assert.equal(registry(x).length,0,label+' registry access without review');
   assert.deepEqual(plain(x.cfg),original,label+' fixture/config mutated');
   assert(!hybridConfig.entities.grid_power&&!hybridConfig.entities.house_load&&!hybridConfig.entities.battery_power&&!hybridConfig.entities.solar_power,label+' serialized aggregate discovery');
   safeRequests(x);pairs++;
  }catch(e){throw Error(label+': '+e.message,{cause:e});}finally{a.disconnectedCallback();b?.disconnectedCallback();}
  if(pairs%36===0)console.log('PASS '+pairs+' manual/automatic setup pairs; '+channelChecks+' Today channel comparisons');
 }
}
async function fullJourney(){
 const x=make({pv:'2',phase:'3',phaseMonitoring:'all',supplementCase:'reference',integrationDiscoveryCase:'multiple-anchored',predbatInstalled:true,octopusInstalled:true,historyCase:'pv-short-gap',costs:true});
 Date.now=()=>x.now;
 // Discovery fixtures expose daily phase sensors, but not lifetime sensors
 // unless the manual fixture explicitly requests cumulative mode. Supply an
 // independent lifetime counter for the user-authored override.
 const lifetime='sensor.demo_l2_total',native='sensor.demo_l2_daily';
 const rows=x.history[native],before=rows.filter(r=>Date.parse(r.last_changed)<x.day).at(-1);
 assert(before&&rows.length);
 x.history[lifetime]=rows.map(r=>({...r,entity_id:lifetime,state:String(1000+Number(r.state)+(Date.parse(r.last_changed)>=x.day?Number(before.state):0))}));
 x.states[lifetime]={...x.history[lifetime].at(-1)};
 const fresh={...raw,grid_options:{rows:'auto'},visibility:[{condition:'screen',media_query:'(min-width: 400px)'}]};
 const preview=await mount(fresh,x),[e,events]=await editor(fresh,x,preview);
 let reopened,restored;
 try{
  ready(preview);assert.equal(events.length,0);assert.equal(registry(x).length,0);
  const baseline=await today(preview),baseCost=preview.costModel().actual;
  assert.equal(preview.capabilities.pv.length,0);assert.equal(preview.capabilities.phaseCount,1);
  action(e,'Find additional equipment');await flush();control(e,'PV string 1','INPUT',true);control(e,'PV string 2','INPUT',true);control(e,'Three-phase supply · calculated readings (3 of 3 phases)','INPUT',true);
  assert.equal(events.length,0);action(e,'Cancel discovered equipment');assert.equal(events.length,0);
  action(e,'Find additional equipment');await flush();control(e,'PV string 1','INPUT',true);control(e,'PV string 2','INPUT',true);control(e,'Three-phase supply · calculated readings (3 of 3 phases)','INPUT',true);action(e,'Apply discovered equipment');await flush();
  assert.equal(events.length,1);assert.equal(preview.capabilities.pv.length,2);assert(preview.capabilities.threePhase);assert.equal(preview.cfg.phase_grid_positive_is,'export');assert.equal(preview.cfg.grid_positive_is,'import');
  const afterRegistry=registry(x).length;action(e,'Find available integrations');assert.equal(events.length,1);action(e,'Enable Octopus Energy');await flush();action(e,'Enable Predbat');await flush();
  assert.equal(events.length,3);assert.equal(registry(x).length,afterRegistry);assert(preview.cfg.predbat&&preview.cfg.octopus);
  action(e,'Show advanced settings');
  addEnergy(e,'load_l1','daily_entities','sensor.demo_l1_daily');await flush();
  addEnergy(e,'load_l2','cumulative_entities','sensor.demo_l2_total');await flush();
  addEnergy(e,'solar_hour',null,'sensor.demo_solar_hour');await flush();
  assert.equal(events.length,6);
  const saved=plain(events.at(-1));
  assert.equal(saved.setup_mode,'energy_dashboard');assert.equal(saved.entities.pv1,'sensor.demo_discovered_string_1');assert(!saved.entities.grid_power&&!saved.entities.house_load&&!saved.entities.solar_power&&!saved.entities.battery_power);
  assert.equal(saved.daily_entities.load_l1,'sensor.demo_l1_daily');assert.equal(saved.cumulative_entities.load_l2,'sensor.demo_l2_total');
  assert.equal(saved.actual_entities.solar_hour,'sensor.demo_solar_hour');assert(!saved.cost_entities&&!saved.forecast_entities);
  assert.deepEqual(saved.grid_options,fresh.grid_options);assert.deepEqual(saved.visibility,fresh.visibility);
  const d=await today(preview);for(const k of ['home','solar','grid_import','grid_export','battery_charge','battery_discharge'])near(baseline.values[k],d.values[k],'supplement '+k);
  for(const k of ['pv1','pv2']){assert(d.values[k]>0);assert.equal(d.sources[k],'Recorded power estimate');assert.equal(preview.history.duration-preview.history.coverage[k],1802);}
  assert.equal(d.sources.load_l1,'Daily energy counter');assert.equal(d.sources.load_l2,'Cumulative energy history');assert.equal(d.values.load_l3,null);
  near(preview.costModel().actual.import,baseCost.import,'actual cost retained');assert.equal(preview.costModel().ids.import_rate,'sensor.octopus_energy_electricity_demo_import_current_rate');
  assert(preview.costModel().import.intervals.length);assert.equal(preview.batteryInputs().cap,11.6);assert(preview.fcState('cost_plan')?.attributes.raw.rows.length);
  e.disconnectedCallback();restored=await mount(JSON.parse(JSON.stringify(saved)),x);const [next,none]=await editor(saved,x,restored);reopened=next;
  ready(restored);const d2=await today(restored);assert.deepEqual(plain(d2.values),plain(d.values));assert.deepEqual(plain(d2.sources),plain(d.sources));assert.equal(none.length,0);assert.deepEqual(plain(next._raw),saved);
  // Cancel a clean reset, then confirm. HA layout metadata survives and
  // all opt-in/card mapping settings disappear, including supplement keys.
  selectMode(next,'manual');await flush();assert.equal(none.length,1);assert.equal(setupMode(none[0]),'manual');assert.equal(none[0].entities.grid_power,'sensor.demo_grid_power');assert.equal(none[0].entities.pv1,saved.entities.pv1);assert(none[0].predbat&&none[0].octopus);
  assert.equal(restored._dashboard,null);
  selectMode(next,'energy_dashboard');action(next,'Cancel reset');assert.equal(none.length,1);
  selectMode(next,'energy_dashboard');action(next,'Confirm reset');await flush();assert.equal(none.length,2);assert.deepEqual(none[1],fresh);
  assert.equal(restored._setupState,'ready');assert.equal(restored.capabilities.pv.length,0);assert.equal(restored.capabilities.phaseCount,1);assert(!restored.capabilities.predbat&&!restored.capabilities.octopus);
  assert.equal(registry(x).length,afterRegistry);safeRequests(x);
 }finally{e.disconnectedCallback();reopened?.disconnectedCallback();preview.disconnectedCallback();restored?.disconnectedCallback();}
 journeys++;console.log('PASS complete type-only → equipment review/cancel/apply → provider opt-in → explicit energy/counter override → save/reopen → manual → cancel/reset lifecycle');
}
async function scopeJourney(){
 const x=make({costs:true,discoveryCase:'fixed-rates',integrationDiscoveryCase:'anchored',predbatInstalled:true,octopusInstalled:true});
 Date.now=()=>x.now;
 const c={...hybrid,tariffs:{import:{fixed_rate:.2,unit:'GBP/kWh'},export:{fixed_rate:0,unit:'GBP/kWh'}}};
 const preview=await mount(c,x),[e,events]=await editor(c,x,preview);
 try{
  ready(preview);const base=await today(preview),cost=preview.costModel().actual;
  action(e,'Edit Grid power');picker(e,'entities:grid_power','sensor.demo_alternative_grid');await flush();ready(preview);
  let d=await today(preview);for(const key of ['home','solar','battery_charge','battery_discharge'])near(d.values[key],base.values[key],key);
  assert.equal(preview.costModel().actual.import,null);assert.equal(preview.costModel().import.fixed,.2);assert.equal(preview.costModel().export.fixed,0);
  control(e,'Energy Dashboard totals for grid','SELECT','keep');await flush();
  d=await today(preview);near(d.values.grid_import,base.values.grid_import,'confirmed meter scope');near(preview.costModel().actual.import,cost.import,'confirmed cost scope');
  control(e,'Energy Dashboard totals for grid','SELECT','auto');await flush();assert.equal(preview.costModel().actual.import,null);
  action(e,'Restore automatic Grid power');await flush();await today(preview);near(preview.costModel().actual.import,cost.import,'restored scope');assert.deepEqual(events.at(-1).tariffs,c.tariffs);
  assert.equal(events.length,4);assert(!events.at(-1).entities?.grid_power);
  const calls=registry(x).length;action(e,'Find available integrations');const enable=e.shadowRoot.find(n=>n.attributes['data-action']==='Enable Octopus Energy');assert(!enable||enable.disabled);
  action(e,'Enable Predbat');await flush();assert(preview.cfg.predbat);assert(!preview.cfg.octopus);assert.deepEqual(events.at(-1).tariffs,c.tariffs);assert.equal(registry(x).length,calls);
  assert.equal(preview.costModel().import.fixed,.2);assert.equal(preview.costModel().export.fixed,0);safeRequests(x);
 }finally{e.disconnectedCallback();preview.disconnectedCallback();}
 journeys++;console.log('PASS explicit meter override, scope isolation/confirmation/restoration and fixed/zero tariffs retained during provider opt-in');
}
async function fallbackAndRace(){
 for(const discoveryCase of ['denied','unsupported','empty','missing-home','missing-solar','missing-battery','ambiguous','split-without-net']){
  const x=F.create({...representative[8].options,solar:true,setupMode:'manual',editor:true,discoveryCase,costs:true});
  Date.now=()=>x.now;
  const c=await mount(raw,x);
  try{
   assert.equal(c._setupState,'error',discoveryCase);
   const n=ws(x,'energy/get_prefs').length;c.setConfig(x.cfg);await flush();assert(!c._setupMode);assert.equal(c._dashboard,null);
   assert.equal(ws(x,'energy/get_prefs').length,n);assert(Number.isFinite(powers(c).home),discoveryCase);
   const d=await today(c);assert(d.values.home>0,discoveryCase);safeRequests(x);
  }finally{c.disconnectedCallback();}
 }
 journeys+=8;console.log('PASS eight unavailable/incomplete/ambiguous Dashboard configurations recover through explicit manual config');
 const a=F.create({...representative[0].options,setupMode:'manual',editor:true}),
 b=F.create({...representative[5].options,setupMode:'manual',editor:true,costs:true});
 Date.now=()=>a.now;let resume;
 const original=a.hass.callWS;
 a.hass.callWS=q=>q.type==='energy/get_prefs'?new Promise(resolve=>{resume=async()=>resolve(await original(q));}):original(q);
 const ca=await mount(raw,a),cb=await mount(asHybrid(b.cfg),b);
 try{
  assert.equal(ca._setupState,'loading');ready(cb);assert.equal(cb.capabilities.pv.length,3);
  const before=await today(cb);
  ca.setConfig(a.cfg);await flush();assert(!ca._setupMode);assert.equal(ca._dashboard,null);assert(resume);
  await resume();await flush();assert(!ca._setupMode);assert.equal(ca._dashboard,null);assert.equal(ca.capabilities.pv.length,0);
  const after=await today(cb);assert.deepEqual(plain(before.values),plain(after.values));assert.equal(cb.capabilities.pv.length,3);safeRequests(a);safeRequests(b);
 }finally{ca.disconnectedCallback();cb.disconnectedCallback();}
 journeys++;console.log('PASS two independent cards; late automatic response cannot overwrite manual mode or another card');
}

async function international(){
 for(const [integrationCase,currency] of [['generic-dst-spring','EUR'],['generic-dst-autumn','DKK'],['generic-dst-half-hour','AUD']]){
  const x=F.create({...representative[8].options,solar:true,setupMode:'manual',editor:true,costs:true,integrationCase,currency});
  Date.now=()=>x.now;
  const manual=await mount(x.cfg,x),auto=await mount(asHybrid(x.cfg,{cost_entities:x.cfg.cost_entities}),x);
  try{
   ready(auto);liveCompare(manual,auto,integrationCase);
   const m=await today(manual),a=await today(auto);near(m.values.home,a.values.home,'civil day home');
   const cm=manual.costModel(),ca=auto.costModel();
   assert.equal(cm.currency,ca.currency);
   assert(cm.import.intervals.length);assert.deepEqual(plain(cm.import.intervals),plain(ca.import.intervals));near(cm.actual.import,ca.actual.import,'civil day cost');
   safeRequests(x);
  }finally{manual.disconnectedCallback();auto.disconnectedCallback();}
  journeys++;
 }
 console.log('PASS automatic and manual setup preserve generic tariff schedules across three currency and DST cases');
}
async function run(){const old=Date.now;try{if(!process.argv.includes("--journey-only"))await matrix();await fullJourney();await scopeJourney();await fallbackAndRace();await international();}finally{Date.now=old;}console.log('PASS combined setup: '+pairs+' pairs, '+channelChecks+' Today channels, '+journeys+' lifecycle journeys');}
run().catch(e=>{console.error(e);process.exitCode=1;});
