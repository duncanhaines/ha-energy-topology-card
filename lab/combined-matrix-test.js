/* Real production logic + real deterministic fixtures across the hardware matrix.
   DOM doubles exercise node update paths; this does not claim browser rendering. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
global.window={};require('./fixtures.js');const {cases,representative,monitoring}=require('./matrix-cases.js');
const source=fs.readFileSync(path.join(__dirname,'ha-energy-topology-card.js'),'utf8');
const ctx=require('./test-support/test-loader.cjs').load();
const {readings,calculate,historyTotals,EnergyTopologyCard,fmt,efmt}=ctx.testing;
const plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,tol=.001)=>assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,`${a} differs from ${b}`);
const names={iec:['L1','L2','L3'],abc:['A','B','C'],rst:['R','S','T'],ryb:['R','Y','B'],numeric:['1','2','3']};
class Element{
 constructor(id=''){this.dataset={node:id};this.hidden=false;this.attrs={};this.children={};this.classes=new Set();this.style={setProperty:(k,v)=>this.attrs[k]=v,removeProperty:k=>delete this.attrs[k]};this.classList={contains:k=>this.classes.has(k),add:k=>this.classes.add(k),toggle:(k,b)=>b?this.classes.add(k):this.classes.delete(k)};this.textContent='';this.title='';}
 querySelector(k){return this.children[k]??=new Element();}
 setAttribute(k,v){this.attrs[k]=String(v);}
 getAttribute(k){return this.attrs[k];}
}
function newCard(){
 const card=new EnergyTopologyCard();
 for(const k of ['restore','updateHomeColor','layoutTopology','syncMotion','paintPredbatStatus','fitValues','forecastDetails','liveSolarForecast','transform','ensureMinimalHistory','refreshHistory','captureGridPlan'])card[k]=()=>{};
 card.paintGauge=(el,a)=>el.gauge=a;card.paintMix=(mix,d)=>{card.lastMix=mix;card.lastData=d;};
 card.build=function(){this.nodes=Object.fromEntries(Object.keys(this._topologyLayout.nodes).map(k=>[k,new Element(k)]));for(const [k,e] of Object.entries(this.nodes))if(k.startsWith('load_')&&!this.capabilities.monitoredPhases.includes(k.slice(5)))e.classes.add('phase-unconfigured');this.other={};this.shadowRoot.querySelectorAll=k=>k==='[data-node]'?Object.values(this.nodes):[];};
 card.q=function(k){const m=k.match(/^\[data-node=["']?([\w_]+)["']?\]$/);return m?this.nodes[m[1]]:(this.other[k]??=new Element());};
 return card;
}
const actual=(f,k)=>Number(f.states[{home:'sensor.demo_home_daily',solar:'sensor.demo_solar_daily',grid_import:'sensor.demo_import_daily',grid_export:'sensor.demo_export_daily',battery_charge:'sensor.demo_charge_daily',battery_discharge:'sensor.demo_discharge_daily',load_l1:'sensor.demo_l1_daily',load_l2:'sensor.demo_l2_daily',load_l3:'sensor.demo_l3_daily',pv1:'sensor.demo_pv1_daily',pv2:'sensor.demo_pv2_daily',pv3:'sensor.demo_pv3_daily'}[k]]?.state);
const text=(card,id)=>card.nodes[id].querySelector('.power').textContent;
const small=(card,id)=>card.nodes[id].querySelector('small').textContent;
const part=(card,id)=>card.q('[data-flow="'+id+'"]').querySelector('.particle').style.display;
function geometry(card,o,monitored){
 const l=card._topologyLayout,pv=+o.pv,phase=+o.phase,showPhase=phase>1&&monitored.length>0,solar=pv>0||o.solar;
 const pvCount=pv>1?pv:0;
 const expected=['grid_import','home',...(solar?['solar']:[]),...(o.battery?['battery']:[]),...Array.from({length:pvCount},(_,i)=>'pv'+(i+1)),...(showPhase?Array.from({length:phase},(_,i)=>'load_l'+(i+1)):[])];
 assert.deepEqual(Object.keys(card.nodes).sort(),expected.sort());
 assert.equal(l.nodes.home[0],180);
 assert.equal(l.nodes.grid_import[0],solar||o.battery?55:180);
 if(solar)assert.equal(l.nodes.solar[0],180);
 if(o.battery)assert.equal(l.nodes.battery[0],305);
 assert.equal(!!l.pvJunction,pvCount>0);
 assert.equal(!!l.phase,showPhase);
 if(pvCount)assert.equal(l.pvJunction.trunk,'M180 150 V190');
 if(showPhase)for(let i=1;i<=phase;i++){
  assert.equal(l.nodes['load_l'+i][0],(phase===2?[115,245]:[55,180,305])[i-1]);
  assert.equal(l.nodes['load_l'+i][2],names[o.phaseNaming][i-1]);
 }
 // Check circles in *final* layout coordinates.
 const shapes=Object.entries(l.nodes).map(([id,[x,y]])=>({id,x,y,r:id==='home'?100:50}));
 for(const a of shapes){assert(a.x-a.r>=0&&a.x+a.r<=360&&a.y-a.r>=0&&a.y+a.r<=l.height,`outside: ${a.id}`);for(const b of shapes)if(a.id<b.id)assert(Math.hypot(a.x-b.x,a.y-b.y)>=a.r+b.r,`overlapping ${a.id} and ${b.id}`);}
 for(const [id,,p] of l.flows)assert(typeof p==='string'&&p.startsWith('M')&&!/NaN|undefined/.test(p),`bad path ${id}`);
}
function live(card,f,o,monitored){
 const pv=+o.pv,phase=+o.phase,solar=pv>0||o.solar;
 const v=readings(f.hass,card.cfg),d=calculate(v);
 near(d.home,Number(f.states['sensor.demo_house_load'].state));
 near(d.residual,0,.03);assert.equal(text(card,'home'),fmt(d.home));
 if(solar)assert.equal(text(card,'solar'),fmt(d.solar));else assert.equal(d.solar,0);
 assert.equal(text(card,'grid_import'),(v.grid_power>0?'↓ ':v.grid_power<0?'↑ ':'')+fmt(v.grid_power));
 if(o.battery){assert.equal(text(card,'battery'),(v.battery_power<0?'↓ ':v.battery_power>0?'↑ ':'')+fmt(v.battery_power));assert.equal(small(card,'battery'),o.soc?Math.round(v.battery_soc)+'%':'');}else near(v.battery_power,0);
 if(pv>1)for(let i=1;i<=pv;i++)assert.equal(text(card,'pv'+i),fmt(v['pv'+i]));
 if(card._topologyLayout.phase){
  let sum=0;
  for(let i=1;i<=phase;i++){
   const k='load_l'+i;
   if(monitored.includes(i)){assert(v[k]!=null);assert.equal(text(card,k),fmt(v[k]));if(monitored.length===phase)sum+=parseInt(small(card,k),10);else assert.equal(small(card,k),'');}
   else{assert.equal(v[k],null);assert.equal(text(card,k),'N/A');assert.equal(part(card,k),'none');}
  }
  if(monitored.length===phase&&d.home>0)assert.equal(sum,100);
 }
 if(card.lastMix)assert.equal(card.lastMix.pct.reduce((a,b)=>a+b,0),100);
 const spec=card.powerSpec('home');assert.deepEqual(plain(spec.ids),[card.cfg.entities.house_load]);
 if(solar)assert.deepEqual(plain(card.powerSpec('solar').ids),o.solar?[card.cfg.entities.solar_power]:Array.from({length:pv},(_,i)=>card.cfg.entities['pv'+(i+1)]));
 if(o.battery)assert.equal(card.powerSpec('battery').soc,o.soc);
 assert(!card.liveDiagnostics.some(s=>s.startsWith('Power balance:')),card.liveDiagnostics.join(';'));
}
function today(card,f,o,monitored,history){
 const {phase,pv}=o,solar=+pv>0||o.solar;
 card.view='today';card.update();
 const expected=(id)=>history?card.history.total[id]:actual(f,id),e=(id)=>efmt(expected(id),history);
 assert.equal(text(card,'home'),e('home'));
 if(solar)assert.equal(text(card,'solar'),e('solar'));
 if(+pv>1)for(let i=1;i<=+pv;i++)assert.equal(text(card,'pv'+i),e('pv'+i));
 assert.equal(text(card,'grid_import'),'↓ '+e('grid_import'));
 if(o.battery){assert.equal(text(card,'battery'),'↓ '+e('battery_discharge'));assert.equal(small(card,'battery'),'↑ '+e('battery_charge'));}
 for(const [id] of card._topologyLayout.flows)assert.equal(part(card,id),'none');
 if(card._topologyLayout.pvJunction)assert.equal(card.q('#pv-particle').style.display,'none');
 if(card._topologyLayout.phase){
  let totalPct=0;
  for(let i=1;i<=+phase;i++){const id='load_l'+i;if(monitored.includes(i)){assert.equal(text(card,id),e(id));if(monitored.length===+phase)totalPct+=parseInt(small(card,id),10);else assert.equal(small(card,id),'');}else assert.equal(text(card,id),'N/A');}
  if(monitored.length===+phase)assert.equal(totalPct,100);
 }
 if(!solar)assert.equal(card.lastData.f.solar,0);
 if(!o.battery)assert.equal(card.lastData.f.battery_discharge,0);
 if(card.lastMix)assert.equal(card.lastMix.pct.reduce((a,b)=>a+b,0),100);
}
async function historyData(card,f){
 const ids=[...new Set([...Object.values(card.cfg.entities),...Object.values(card.cfg.cumulative_entities||{})])],path=`history/period/${encodeURIComponent(new Date(f.day).toISOString())}?filter_entity_id=${encodeURIComponent(ids.join(','))}&end_time=${encodeURIComponent(new Date(f.now).toISOString())}`;
 const rows=await f.hass.callApi('GET',path);
 return {start:f.day,end:f.now,...historyTotals(rows,card.cfg,f.day,f.now)};
}
async function run(){
 assert.equal(cases.length,552);assert.equal(new Set(cases.map(c=>c.id)).size,552);
 const card=newCard(),oldNow=Date.now;let baseline=0,scenarioCount=0,faultCount=0,integrationCount=0,recorderCount=0;
 try{
 for(const {id,options:o,monitored} of cases){
  try{
   const f=window.LabFixtures.create(o);Date.now=()=>f.now;
   card.h=null;card.setConfig(f.cfg);card.hass=f.hass;
   assert.equal(card.cfg.phases,+o.phase);
   geometry(card,o,monitored);live(card,f,o,monitored);today(card,f,o,monitored,false);
   const cfg=window.LabFixtures.config({...o,daily:'history'});
   card.h=null;card.setConfig(cfg);card.hass=f.hass;
   const hist=await historyData(card,f);card.history=hist;card.historyDay=f.day;
   for(const k of ['home','solar','grid_import','grid_export','battery_charge','battery_discharge',...Array.from({length:+o.pv},(_,i)=>'pv'+(i+1)),...monitored.map(i=>'load_l'+i)])near(hist.total[k],actual(f,k),.0001);
   for(let i=1;i<=3;i++)if(!monitored.includes(i))assert.equal(hist.total['load_l'+i],null);
   today(card,f,o,monitored,true);baseline++;
  }catch(err){throw Error(id+': '+err.message,{cause:err});}
  if(baseline%100===0)console.log('Matrix progress:',baseline,'/ 552');
 }
 console.log('PASS:',baseline,'explicit hardware/monitoring cases, Live + native Today + history Today; no overlaps; energy history agreement.');
 // Additional operating and sign variants across representative topologies.
 for(const {id,options:base} of representative){
  const monitored=monitoring[base.phase][base.phaseMonitoring];
  for(const [scenario,time] of [['night','21:30'],['charge','03:00'],['export','12:00'],['eastwest','09:30'],['phase-zero','13:30'],['idle','13:30']]){
   for(const [gridSign,batSign] of [['import','charge'],['export','discharge']]){
    const o={...base,scenario,time,gridSign,batSign};const f=window.LabFixtures.create(o);Date.now=()=>f.now;
    card.h=null;card.setConfig(f.cfg);card.hass=f.hass;geometry(card,o,monitored);live(card,f,o,monitored);scenarioCount++;
   }
  }
 }
 console.log('PASS:',scenarioCount,'representative Live scenarios and sign variants (including reference full).');
 // Fault tests: each actual mapped sensor can fail without disappearing from layout.
 const base=representative.find(c=>c.id==='three-pv-hybrid').options;
 for(const availability of ['unavailable','missing','battery-unavailable','soc-unavailable','phase-unavailable','phase-missing','pv-unavailable','solar-unavailable','home-unavailable']){
   const o={...base,availability},f=window.LabFixtures.create(o);Date.now=()=>f.now;
   card.h=null;card.setConfig(f.cfg);card.hass=f.hass;geometry(card,o,[1,2,3]);
   const id={unavailable:'grid_import',missing:'grid_import','battery-unavailable':'battery','phase-unavailable':'load_l2','phase-missing':'load_l2','pv-unavailable':'pv1','solar-unavailable':'solar','home-unavailable':'home'}[availability];
   if(id)assert.equal(text(card,id),'—');else assert.equal(small(card,'battery'),'—');
   if(id==='load_l2'){assert.equal(small(card,'load_l1'),'');assert.equal(part(card,'load_l2'),'none');}
   if(id==='pv1'){assert.equal(part(card,'pv1'),'none');assert.notEqual(text(card,'solar'),'—');}
   if(id==='solar')assert.notEqual(text(card,'pv1'),'—');
   faultCount++;
 }
 // Inactive readings match the equipment idle colour, including independent Today directions.
 {
  const {C}=ctx.testing,base=representative.find(c=>c.id==='reference-full').options;
  const f=window.LabFixtures.create({...base,scenario:'night',time:'21:30',phaseMonitoring:'outer'});
  Date.now=()=>f.now;
  const card=newCard();card.setConfig(f.cfg);card.hass=f.hass;
  const reading=(id)=>card.nodes[id].attrs['--reading-color'];
  const secondary=(id)=>card.nodes[id].attrs['--daily-secondary'];
  const state=(id,value)=>{f.states[id].state=String(value);};
  for(const id of ['pv1','pv2','solar','load_l2'])assert.equal(reading(id),C.idle,id);
  assert.equal(reading('grid_import'),C.import);assert.equal(reading('battery'),C.discharge);assert.equal(reading('home'),C.home);
  state('sensor.demo_grid_power',0);state('sensor.demo_battery_power',0);state('sensor.demo_load_l1',0);state('sensor.demo_pv1','unavailable');card.update();
  for(const id of ['grid_import','battery','load_l1','pv1'])assert.equal(reading(id),C.idle,id);
  assert.equal(text(card,'pv1'),'—');assert.equal(text(card,'load_l2'),'N/A');
  for(const [id,value] of Object.entries({import:4,export:0,charge:0,discharge:2,pv1:0,pv2:0,solar:0,l1:0}))state('sensor.demo_'+id+'_daily',value);
  card.view='today';card.update();
  for(const id of ['pv1','pv2','solar','load_l1','load_l2'])assert.equal(reading(id),C.idle,id);
  assert.equal(reading('home'),C.home);
  assert.equal(reading('grid_import'),C.import);assert.equal(secondary('grid_import'),C.idle);assert.equal(small(card,'grid_import'),'↑ 0.00 kWh');
  assert.equal(reading('battery'),C.discharge);assert.equal(secondary('battery'),C.idle);
  for(const [id,value] of Object.entries({import:0,export:3,charge:5,discharge:0}))state('sensor.demo_'+id+'_daily',value);
  card.update();
  assert.equal(reading('grid_import'),C.idle);assert.equal(secondary('grid_import'),C.export);
  assert.equal(reading('battery'),C.idle);assert.equal(secondary('battery'),C.charge);
  state('sensor.demo_export_daily',0);state('sensor.demo_charge_daily',0);card.update();
  for(const id of ['grid_import','battery']){assert.equal(reading(id),C.idle);assert.equal(secondary(id),C.idle);assert.equal(card.nodes[id].attrs['--circle-quality'],C.idle);}
  state('sensor.demo_grid_power',500);state('sensor.demo_battery_power',-500);card.view='live';card.update();
  assert.equal(reading('grid_import'),C.import);assert.equal(reading('battery'),C.discharge);
  console.log('PASS: idle reading colours, independent Today import/export and charge/discharge, and Live view restoration.');
 }
 // Integration switches independent of actual hardware. Data availability is deliberate.
 for(const {options:base} of representative){
  for(const predbat of [false,true])for(const octopus of [false,true])for(const installed of [false,true]){
   const o={...base,predbat,octopus,predbatInstalled:installed,octopusInstalled:installed,costs:false},f=window.LabFixtures.create(o);Date.now=()=>f.now;
   card.h=null;card.setConfig(f.cfg);card.hass=f.hass;
   assert.equal(card.capabilities.predbat,predbat);assert.equal(card.capabilities.octopus,octopus);
   if(!predbat)assert.equal(Object.keys(card.cfg.forecast_entities||{}).length,0);
   const ids=card.costIds();assert.equal(!!ids.import_rate,octopus&&installed);
   assert.equal(card.q('[data-view=costs]').hidden,!(octopus&&installed));
   integrationCount++;
  }
 }
 console.log('PASS:',faultCount,'fault cases;',integrationCount,'integration availability/toggle cases.'); 
 // Native counters remain authoritative without Recorder; history-only cannot
 // invent Today totals when Recorder rejects requests. Exercise actual refresh.
 for(const {options:base} of representative){
  for(const daily of ['native','history']){
   const o={...base,daily,recorder:false},f=window.LabFixtures.create(o);Date.now=()=>f.now;
   const real=newCard();
   for(const k of ['ensureMinimalHistory','refreshHistory'])real[k]=EnergyTopologyCard.prototype[k];
   real.setConfig(f.cfg);real.hass=f.hass;real.view='today';real.update();
   for(let i=0;i<100&&real.historyRequest;i++)await new Promise(r=>setTimeout(r,1));
   assert(!real.historyRequest,'history request still pending');
   if(daily==='native'){
    assert.equal(text(real,'home'),efmt(actual(f,'home')));
    assert.equal(f.requests.length,0,'unnecessary Recorder request with complete native counters');
   }else{
    assert.equal(text(real,'home'),'—');assert(real.historyError.includes('History unavailable'));
    assert(f.requests.some(r=>r.kind==='REST'));
    assert(!real.lastMix,'missing history must not yield a source-mix value');
   }
   recorderCount++;
  }
 }
 console.log('PASS:',recorderCount,'Recorder-disabled native/history cases.');

 }finally{Date.now=oldNow;}
 console.log('TOTAL:',JSON.stringify({baseline,scenarioCount,faultCount,integrationCount,recorderCount,viewChecks:baseline*3+scenarioCount+faultCount+integrationCount+recorderCount}));
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});else module.exports={newCard,geometry,live,today,historyData,actual,text,small,near,efmt,cases,representative,monitoring,EnergyTopologyCard,production:ctx.testing};
