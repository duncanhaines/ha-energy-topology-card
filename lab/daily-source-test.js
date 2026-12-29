/* Production daily-source selection, actual REST path and display logic.
   Real Lab fixture + DOM doubles (not browser layout). */
'use strict';
const assert=require('node:assert/strict');
const {newCard,geometry,historyData,actual,text,small,near,efmt,cases,representative,monitoring,EnergyTopologyCard}=require('./combined-matrix-test.js');
const S={native:'Daily energy counter',counter:'Cumulative energy history',estimate:'Recorded power estimate',missing:'History unavailable',absent:'Hardware not configured'};
const all=['home','grid_import','grid_export','solar','pv1','pv2','pv3','battery_charge','battery_discharge','load_l1','load_l2','load_l3'];
const day=Date.parse('2026-06-15T00:00:00Z');
const output=(card,k)=>card.dailySnapshot().values[k];
const state=(n,unit='kWh')=>({state:String(n),attributes:{unit_of_measurement:unit}});
const iso=t=>new Date(t).toISOString();
const make=(opts)=>window.LabFixtures.create(opts);
function setup(f,real=false){
 const c=newCard();
 if(real)for(const k of ['ensureMinimalHistory','refreshHistory'])c[k]=EnergyTopologyCard.prototype[k];
 c.setConfig(f.cfg);c.hass=f.hass;c.view='today';c.update();return c;
}
const wait=async c=>{for(let i=0;i<300&&c.historyRequest;i++)await new Promise(r=>setTimeout(r,1));assert(!c.historyRequest,'history request never settled');};
const keySet=(f,o,mon)=>['home','grid_import',...(+o.pv||o.solar||o.battery?['grid_export']:[]),...(+o.pv||o.solar?['solar',...Array.from({length:+o.pv},(_,i)=>'pv'+(i+1))]:[]),...(o.battery?['battery_charge','battery_discharge']:[]),...mon.map(i=>'load_l'+i)];
function compareView(c,k,n,source){
 assert.equal(c.fcActual(k),n,k+' panel value');
 assert.equal(c.actualLabel(k,n),efmt(n,source===S.estimate),k+' estimate label');
 if(['grid_import','battery_discharge'].includes(k)){
  const id=k==='grid_import'?'grid_import':'battery';assert.equal(text(c,id),(n==null?'':'↓ ')+efmt(n,source===S.estimate),k+' node');
 }else if(['grid_export','battery_charge'].includes(k)){
  const id=k==='grid_export'?'grid_import':'battery';assert.equal(small(c,id),(n==null?'':'↑ ')+efmt(n,source===S.estimate),k+' secondary');
 }else if(c.nodes[k])assert.equal(text(c,k),efmt(n,source===S.estimate),k+' node');
}
async function run(){
 const realNow=Date.now;let count=0,repCount=0,assertions=0;
 try{
 // Every previously validated explicit hardware configuration: cumulative-only
 // counters (per installed channel), using actual history totals + displayed nodes.
 for(const {id,options:base,monitored} of (process.argv.includes("--representative-only")?[]:cases)){
  const o={...base,daily:'cumulative'},f=make(o);Date.now=()=>f.now;
  const c=setup(f);c.history=await historyData(c,f);c.historyDay=f.day;c.update();
  try{
   const snap=c.dailySnapshot();geometry(c,o,monitored);
   for(const k of keySet(f,o,monitored)){
    assert.equal(snap.sources[k],S.counter,k+' counter source');
    near(snap.values[k],actual(f,k),.0001);
    compareView(c,k,snap.values[k],S.counter);
   }
   assert.equal(c.lastData.estimated,false,'all measured incoming energy should not be labelled approximate');
   for(let i=1;i<=3;i++)if(!monitored.includes(i))assert.equal(snap.values['load_l'+i],null);
  }catch(e){throw Error(id+': '+e.message,{cause:e});}count++;
  if(count%100===0)console.log('Cumulative matrix',count,'/552');
 }
 console.log('PASS:',count,'cumulative-only hardware cases; all configured totals, exact source/provenance, node/detail equality, geometry and source mix.');
 // Real async request path for every representative including reference full; all five
 // Lab source modes plus two deliberate fallback faults.
 for(const {id,options:base} of representative){
  const mon=monitoring[base.phase][base.phaseMonitoring];
  for(const [daily,availability,recorder] of [
   ['native','normal',false],['both','normal',false],['cumulative','normal',true],
   ['mixed','normal',true],['history','normal',true],['both','daily-unavailable',true],
   ['cumulative','cumulative-unavailable',true],['cumulative','normal',false]
  ]){
   const o={...base,daily,availability,recorder},f=make(o);Date.now=()=>f.now;
   const reference=availability==='daily-unavailable'?make({...o,availability:'normal'}):f;const c=setup(f,true);await wait(c);c.update();
   try{
    const snap=c.dailySnapshot();
    for(const k of keySet(f,o,mon)){
     const native=f.cfg.daily_entities?.[k]&&availability!=='daily-unavailable';
     const cumulative=f.cfg.cumulative_entities?.[k]&&availability!=='cumulative-unavailable';
     const pvKeys=Array.from({length:+o.pv},(_,i)=>'pv'+(i+1));const summedNative=k==='solar'&&!o.solar&&pvKeys.length&&availability!=='daily-unavailable'&&pvKeys.every(k=>f.cfg.daily_entities?.[k]);
     const expected=native||summedNative?S.native:!recorder?S.missing:cumulative?S.counter:S.estimate;
     assert.equal(snap.sources[k],expected,k+' source');
     const n=snap.values[k];if(expected===S.missing)assert.equal(n,null);else{
      near(n,actual(reference,k),.0001);
     }
     compareView(c,k,n,expected);assertions++;
    }
    if(['native','both'].includes(daily)&&availability==='normal')assert.equal(f.requests.length,0,'complete native counters must not request history, including reference full');
    else{
     assert(f.requests.some(r=>r.kind==='REST'),'missing Recorder request');
     if(recorder)for(const id of Object.values(f.cfg.cumulative_entities||{}))assert(f.requests.some(r=>r.request.includes(id)),id+' omitted from request');
    }
    if(o.battery){
     const summary=c.batteryDailySummary();
     for(const k of ['battery_charge','battery_discharge'])assert(summary.includes(efmt(snap.values[k],snap.sources[k]===S.estimate)),k+' detail summary mismatch');
    }
   }catch(e){throw Error(id+'/'+daily+'/'+availability+'/'+recorder+': '+e.message,{cause:e});}repCount++;
  }
 }
 console.log('PASS:',repCount,'representative async source/fault/Recorder cases (including reference full),',assertions,'channel checks.');
 // Conflicting values prove priority rather than coincidental equality.
 const o={...representative.find(x=>x.id==='three-pv-hybrid').options,daily:'both'};
 const f=make(o);Date.now=()=>f.now;const c=setup(f);
 const hist=await historyData(c,f);c.history={...hist,start:f.day};c.historyDay=f.day;
 for(const k of all){
  assert(f.cfg.daily_entities[k]);const id=f.cfg.daily_entities[k];
  const original=f.states[id];f.states[id]=state(7000,'Wh');hist.counters[k]=8;hist.total[k]=9;
  c.update();assert.equal(output(c,k),7,k+' native wins');assert.equal(c.dailySnapshot().sources[k],S.native);
  f.states[id]=state('unavailable');c.update();assert.equal(output(c,k),8,k+' cumulative wins');assert.equal(c.dailySnapshot().sources[k],S.counter);compareView(c,k,8,S.counter);
  hist.counters[k]=null;c.update();assert.equal(output(c,k),9,k+' estimate fallback');compareView(c,k,9,S.estimate);
  hist.total[k]=null;c.update();assert.equal(output(c,k),null,k+' missing');compareView(c,k,null,S.missing);
  f.states[id]=state(0);assert.equal(output(c,k),0,k+' valid zero wins');
  f.states[id]=original;hist.counters[k]=8;hist.total[k]=9;
 }
 // No explicit solar power -> aggregate from complete higher-quality string
 // readings, not partial strings or a lower-quality total estimate.
 delete c.cfg.entities.solar_power;delete c.cfg.daily_entities.solar;delete c.cfg.cumulative_entities.solar;
 const d1=c.cfg.daily_entities.pv1,d2=c.cfg.daily_entities.pv2,d3=c.cfg.daily_entities.pv3;
 f.states[d1]=state(3);f.states[d2]=state('unavailable');f.states[d3]=state(4);hist.counters.pv2=2;hist.counters.solar=null;hist.total.solar=20;
 assert.equal(output(c,'solar'),9);assert.equal(c.dailySnapshot().sources.solar,S.counter);
 hist.counters.pv2=null;hist.total.pv2=null;assert.equal(output(c,'solar'),20);assert.equal(c.dailySnapshot().sources.solar,S.estimate);
 hist.total.solar=null;assert.equal(output(c,'solar'),null);
 // An explicit total-power mapping is authoritative even when strings are valid.
 c.cfg.entities.solar_power='sensor.demo_solar_power';assert.equal(output(c,'solar'),null);
 c.history={...c.history,start:f.day-86400000};assert.equal(output(c,'solar'),null,'previous-day history must not leak');
 // Grid-only configured cumulative export should reveal the export direction.
 const g=make({...representative[0].options,daily:'cumulative'});g.cfg.cumulative_entities.grid_export='sensor.export_total';
 const grid=setup(g);assert(grid.gridExportEnabled());assert(grid.reducedDailyKeys().includes('grid_export'));
 console.log('PASS: deliberately conflicting values for all 12 channels, native zero/Wh, mixed PV sum, explicit total precedence, previous-day rejection and cumulative export visibility.');
 }finally{Date.now=realNow;}
 console.log('TOTAL:',JSON.stringify({cumulativeMatrix:count,representative:repCount,representativeChannelChecks:assertions,priorityChannels:all.length}));
}
run().catch(e=>{console.error(e);process.exitCode=1;});
