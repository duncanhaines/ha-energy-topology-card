'use strict';
// Real card render/update paths against deterministic Lab fixtures and DOM doubles.
const assert=require('node:assert/strict');
const {newCard,EnergyTopologyCard,representative}=require('./combined-matrix-test.js');
const F=window.LabFixtures,P=EnergyTopologyCard.prototype,oldNow=Date.now;
const full=representative.find(r=>r.id==='reference-full').options,gridOnly=representative.find(r=>r.id==='grid-only').options;
let pass=0;
function test(name,fn){fn();pass++;console.log('PASS:',name);}
function mount(o=full,over={}){
 const f=F.create({...o,...over});Date.now=()=>f.now;const c=newCard();c.setConfig(f.cfg);c.hass=f.hass;return {c,f};
}
const name=(c,id)=>c.nodes[id].getAttribute('aria-label');
const matches=(c,id,regex)=>assert.match(name(c,id)||'',regex,id);
function detail(c,id){
 c.powerDetails=()=>{};c.scheduleTimeline=()=>{};c.updateBatteryHeading=()=>{};
 const panel=c.q('.details');if(!panel._testQuery){const q=panel.querySelector.bind(panel);panel.querySelector=k=>k==='.power-detail'||k==='.schedule-timeline'?null:q(k);panel._testQuery=true;}
 c.selected=id;P.forecastDetails.call(c,c.fcData());return panel.innerHTML;
}
try{
 test('Live readings, directional names, SOC, home mix, PV and phase graphic roles',()=>{
  const {c}=mount();
  matches(c,'grid_import',/^Grid, Importing 250 W, Open details$/);
  matches(c,'battery',/^Battery, Discharging 320 W, State of charge 66 percent, Open details$/);
  matches(c,'solar',/^Solar, Generation 1.48 kW, Open details$/);
  matches(c,'home',/^Home, Consumption 2.05 kW, Incoming source mix: Solar 72 percent, Grid 12 percent, Battery 16 percent, Open details$/);
  matches(c,'pv1',/^Solar string 1, Generation 740 W$/);
  matches(c,'load_l1',/^Phase L1, Load 943 W, 46 percent of phase total$/);
  for(const id of ['pv1','pv2','load_l1','load_l2','load_l3'])assert.equal(c.nodes[id].getAttribute('role'),'img');
  for(const id of ['home','grid_import','solar','battery'])assert.equal(c.nodes[id].getAttribute('role'),undefined);
 });
 test('Export and charging, zero vs unavailable, no misleading arrow-only names',()=>{
  let {c}=mount(full,{scenario:'export'});matches(c,'grid_import',/Exporting 3.7 kW/);matches(c,'battery',/Discharging 400 W/);
  ({c}=mount(full,{scenario:'charge'}));matches(c,'battery',/Charging 3.4 kW/);
  ({c}=mount(full,{scenario:'grid-idle'}));matches(c,'grid_import',/Idle, 0 W/);matches(c,'battery',/Idle, 0 W/);
  ({c}=mount(full,{availability:'unavailable'}));matches(c,'grid_import',/Power unavailable/);assert(!name(c,'grid_import').includes('0 W'));
  ({c}=mount(full,{availability:'battery-unavailable'}));matches(c,'battery',/Power unavailable, State of charge 66 percent/);
 });
 test('Unavailable vs unmonitored SOC/phases/PV and stale sensor warnings',()=>{
  let {c}=mount(full,{availability:'soc-unavailable'});matches(c,'battery',/State of charge unavailable/);
  ({c}=mount(full,{soc:false}));matches(c,'battery',/State of charge not monitored/);
  ({c}=mount(full,{phaseMonitoring:'outer'}));matches(c,'load_l2',/^Phase L2, Not monitored$/);assert.equal(c.nodes.load_l2.getAttribute('role'),'img');
  ({c}=mount(full,{availability:'phase-unavailable'}));matches(c,'load_l2',/Load unavailable/);assert(!name(c,'load_l2').includes('Not monitored'));
  ({c}=mount(full,{availability:'pv-unavailable'}));matches(c,'pv1',/Generation unavailable/);
  const {c:stale,f}=mount();const e=f.states[f.cfg.entities.grid_power];e.last_updated='2020-01-01T00:00:00Z';e.last_changed=e.last_updated;stale.update();matches(stale,'grid_import',/Possibly stale reading/);
 });
 test('Current tariff and Predbat status retain reading; badge update never erases accessibility name',()=>{
  const {c}=mount(full,{octopus:true,octopusInstalled:true,predbat:true,predbatInstalled:true});
  matches(c,'grid_import',/Importing 250 W, Current import rate .+p\/kWh/);
  matches(c,'battery',/Discharging 320 W, State of charge 66 percent, Predbat: Demand/);
  const before=name(c,'battery');P.paintPredbatStatus.call(c);assert.equal(name(c,'battery'),before);
  c.view='today';c.update();P.paintPredbatStatus.call(c);matches(c,'battery',/Discharged today .* kWh, Charged today .* kWh/);assert(!name(c,'battery').includes('Predbat:'));
 });
 test('Today independent directional energies, estimates, partial/unavailable values and current SOC',()=>{
  const {c}=mount();c.view='today';c.update();
  matches(c,'grid_import',/Imported today 7.82 kWh, Exported today 7.80 kWh/);
  matches(c,'battery',/Discharged today 2.73 kWh, Charged today 5.00 kWh, Current state of charge 66 percent/);
  matches(c,'solar',/Generation today 14.79 kWh/);matches(c,'home',/Consumption today 12.54 kWh/);
  const original=c.dailySnapshot.bind(c),snapshot=original();
  c.dailySnapshot=()=>({...snapshot,values:{...snapshot.values,grid_export:null,pv1:1.23,battery_charge:0},sources:{...snapshot.sources,pv1:'Recorded power estimate'}});
  c.update();matches(c,'grid_import',/Imported today 7.82 kWh, Exported today unavailable/);matches(c,'pv1',/Generation today estimated 1.23 kWh/);matches(c,'battery',/Charged today 0.00 kWh/);
  c.dailySnapshot=()=>({...snapshot,statisticEnds:{grid_import:Date.now(),grid_export:Date.now()-3600000}});c.update();
  matches(c,'grid_import',/Exchange share unavailable: readings have different recorded cut-offs/);
 });
 test('No unconfigured export announced; grid-only home has no fictitious source mix',()=>{
  const {c}=mount(gridOnly,{daily:'history',recorder:false});assert(!c.gridExportEnabled());c.view='today';c.update();matches(c,'grid_import',/Imported today unavailable/);assert(!name(c,'grid_import').includes('Exported today'));assert(!name(c,'home').includes('source mix'));
 });
 test('Stable accessible name is not rewritten on identical refresh; no live region added to nodes',()=>{
  const {c}=mount();let writes=0;for(const el of Object.values(c.nodes)){const set=el.setAttribute.bind(el);el.setAttribute=(k,v)=>{if(k==='aria-label')writes++;set(k,v);};}
  c.update();assert.equal(writes,0);c.view='today';c.update();assert.equal(writes,Object.keys(c.nodes).length);writes=0;c.update();assert.equal(writes,0);
  for(const el of Object.values(c.nodes))assert.equal(el.getAttribute('aria-live'),undefined);
 });
 test('Grid-only live Home warns for unavailable balance and clears on recovery',()=>{
  const {c,f}=mount(gridOnly,{availability:'unavailable'});assert(c.liveDiagnostics.includes('Power balance unavailable'));
  let h=detail(c,'home');assert(h.includes('class="fcsection grid-only-diagnostics"'));assert(h.includes('Power balance unavailable'));assert(!h.includes('Gross incoming'));
  assert(!detail(c,'grid_import').includes('grid-only-diagnostics'));
  f.states[f.cfg.entities.grid_power].state=f.states[f.cfg.entities.house_load].state;c.hass=f.hass;
  h=detail(c,'home');assert(!h.includes('grid-only-diagnostics'));
 });
 test('Grid-only Today loading, unavailable, waiting, partial, estimated and escaped history messages',()=>{
  const {c}=mount(gridOnly,{daily:'history',recorder:false});c.view='today';c.update();
  assert(detail(c,'home').includes('Waiting for recorded history'));
  c.historyRequest={};c.update();assert(detail(c,'home').includes('Loading history…'));
  c.historyRequest=null;c.historyError='History unavailable: <untrusted>';c.update();
  let h=detail(c,'home');assert(h.includes('History unavailable: &lt;untrusted&gt;'));assert(!h.includes('<untrusted>'));
  c.dailyDiagnostics=['Incomplete history — some totals unavailable','≈ Recorded power estimates','History cache stale'];h=detail(c,'home');for(const m of c.dailyDiagnostics)assert(h.includes(m));
  c.dailyDiagnostics=[];assert(!detail(c,'home').includes('grid-only-diagnostics'));
 });
 test('Hybrid Home keeps diagnostic text inside its existing incoming mix section',()=>{
  const {c}=mount(full,{availability:'unavailable'});const h=detail(c,'home');assert(h.includes('Incoming power now'));assert(h.includes('Power balance unavailable'));assert(!h.includes('grid-only-diagnostics'));
 });
}finally{Date.now=oldNow;}
console.log('TOTAL:',pass,'v0.9e final review checks.');
