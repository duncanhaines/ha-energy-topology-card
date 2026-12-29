/* Real production panel markup and runtime history. No browser rendering claimed. */
'use strict';
const assert=require('node:assert/strict');
const {newCard,EnergyTopologyCard,near}=require('./combined-matrix-test.js');
const T=Date.parse('2026-06-15T13:30:00Z'),M=60000,H=60*M,iso=t=>new Date(t).toISOString();
const base={phases:1,entities:{house_load:'sensor.h',grid_power:'sensor.g',battery_power:'sensor.b',battery_soc:'sensor.soc'},predbat:false,octopus:false};
const state=(v,u,t=T)=>({state:String(v),attributes:{unit_of_measurement:u},last_changed:iso(t),last_updated:iso(t)});
const make=(opts={},states={})=>{const c=newCard();c.setConfig({...base,...opts});c.hass={config:{time_zone:'UTC'},states:{'sensor.h':state(500,'W'),'sensor.g':state(500,'W'),'sensor.b':state(0,'W'),'sensor.soc':state(60,'%'),...states}};return c;};
const panel=c=>{c.selected='battery';const p={dataset:{},querySelector:k=>k==='[data-close]'?{}:null};c.q=k=>k==='.details'?p:null;c.powerDetails=()=>{};c.updateBatteryHeading=()=>{};c.scheduleTimeline=()=>{};EnergyTopologyCard.prototype.forecastDetails.call(c,c.fcData());return p._summaryHtml;};
const load=c=>{c.runtimeLoad=()=>.5;return panel(c);};
const metric=(html,label,value)=>{assert(html.includes(label),label+' missing');assert(new RegExp(label+'<\\/(?:small|span)>[^<]*<b(?: [^>]*)?>'+value.replace(/[.*+?^$${}()|[\]\\]/g,'\\$&')+'<\\/b>').test(html),label+' expected '+value);};
const energy={capacity_kwh:10,reserve_percent:20};
const pred={'sensor.predbat_soc_max_calculated':state(10,'kWh'),'predbat.soc_min_kwh':state(2,'kWh')};
let pass=0,fail=0;const original=Date.now;Date.now=()=>T;
const test=(n,fn)=>{try{fn();pass++;}catch(e){fail++;console.log('FAIL '+n+': '+e.message);}};
test('Predbat legacy capacity, existing 30-minute runtime display',()=>{const h=load(make({predbat:true},pred));metric(h,'Available energy','4.00 kWh');metric(h,'Battery-only runtime','8h 0m');});
test('Predbat disabled, absent independent config compact',()=>{const h=load(make({},pred));assert(!h.includes('Available energy'));assert(!h.includes('Predicted empty'));assert(!h.includes('Predbat schedule'));});
test('independent numeric capacity and percent reserve',()=>{const h=load(make({battery:energy}));metric(h,'Available energy','4.00 kWh');metric(h,'Battery-only runtime','8h 0m');assert(!h.includes('Predicted empty'));assert(!h.includes('Predbat schedule'));});
test('independent capacity and reserve energy sensors, mixed units',()=>{const h=load(make({battery:{capacity_entity:'sensor.cap',reserve_entity:'sensor.r'}},{'sensor.cap':state(10000,'Wh'),'sensor.r':state(.002,'MWh')}));metric(h,'Available energy','4.00 kWh');});
test('independent percentage reserve sensor',()=>{const h=load(make({battery:{capacity_entity:'sensor.cap',reserve_entity:'sensor.r'}},{'sensor.cap':state(10,'kWh'),'sensor.r':state(20,'%')}));metric(h,'Available energy','4.00 kWh');});
test('explicit independent source wins over disagreeing Predbat',()=>{const h=load(make({predbat:true,battery:{capacity_kwh:20,reserve_kwh:2}},pred));metric(h,'Available energy','10.00 kWh');metric(h,'Battery-only runtime','20h 0m');});
test('invalid independent sensor never falls back to Predbat',()=>{const h=load(make({predbat:true,battery:{capacity_entity:'sensor.cap',reserve_kwh:2}},pred));assert(!h.includes('Available energy'));});
test('independent missing reserve does not assume zero',()=>{const h=load(make({battery:{capacity_kwh:10}}));metric(h,'Capacity','10.00 kWh');assert(!h.includes('Available energy'));});
test('known zero reserve is distinct from missing',()=>{const h=load(make({battery:{capacity_kwh:10,reserve_kwh:0}}));metric(h,'Available energy','6.00 kWh');});
test('below reserve, no negative available energy',()=>{const h=load(make({battery:energy},{'sensor.soc':state(10,'%')}));metric(h,'Available energy','0.00 kWh');metric(h,'Battery-only runtime','0m');});
test('unsupported SOC, usable unknown',()=>{const h=load(make({battery:energy},{'sensor.soc':state(101,'%')}));assert(!h.includes('Available energy'));metric(h,'Capacity','10.00 kWh');});
test('Predbat reserve greater than capacity never claims valid bar',()=>{const h=load(make({predbat:true},{...pred,'predbat.soc_min_kwh':state(12,'kWh')}));assert(!h.includes('Capacity breakdown unavailable')&&!h.includes('Available energy'));});
test('Predbat capacity zero is unavailable',()=>{const h=load(make({predbat:true},{...pred,'sensor.predbat_soc_max_calculated':state(0,'kWh')}));assert(!h.includes('Available energy'));assert(!h.includes('Capacity</span><b class="">0.00'));});
test('weighted aggregate input for two unequal-capacity batteries',()=>{const h=load(make({battery:{capacity_kwh:15,reserve_kwh:3}},{'sensor.soc':state(40,'%')}));metric(h,'Available energy','3.00 kWh');metric(h,'Battery-only runtime','6h 0m');});
test('zero house load not infinite runtime',()=>{const c=make({predbat:true},pred);c.runtimeLoad=()=>0;metric(panel(c),'Battery-only runtime','—');});
test('runtime overflow unavailable',()=>{const c=make({predbat:true},pred);c.runtimeLoad=()=>1e-310;metric(panel(c),'Battery-only runtime','—');});
test('no history request when capacity/reserve missing',()=>{const c=make({predbat:true},{...pred,'predbat.soc_min_kwh':state('unknown','kWh')});c.runtimeLoad=()=>{throw Error('unnecessary history request');};panel(c);});
test('no history request when already at reserve',()=>{const c=make({predbat:true},{...pred,'sensor.soc':state(20,'%')});c.runtimeLoad=()=>{throw Error('unnecessary history request');};metric(panel(c),'Battery-only runtime','0m');});
const runtime=(pts,opts={})=>{const c=make({},opts.states);const cache={day:T-30*M,at:T,until:opts.until??T,points:new Map([['sensor.h',pts]]),error:opts.error??false};c.powerHistory=()=>cache;return c.runtimeLoad();};
test('constant home load averaged',()=>near(runtime([[T-30*M,1]]),1,1e-10));
test('weighted 10 min 1 kW and 20 min 2 kW',()=>near(runtime([[T-30*M,1],[T-20*M,2]]),5/3,1e-10));
test('gap refused',()=>assert.equal(runtime([[T-30*M,1],[T-20*M,null],[T-10*M,2]]),null));
test('no baseline refused',()=>assert.equal(runtime([[T-30*M+1,1]]),null));
test('failed Recorder unavailable',()=>assert.equal(runtime([[T-30*M,1]],{error:true}),null));
test('stale cache refused',()=>assert.equal(runtime([[T-30*M,1]],{until:T-5*M}),null));
test('future cache refused',()=>assert.equal(runtime([[T-30*M,1]],{until:T+M}),null));
test('known live unknown state before cache tail is not extrapolated',()=>assert.equal(runtime([[T-30*M,1]],{until:T-M,states:{'sensor.h':state('unavailable','W',T-2*M)}}),null));
test('conflicting duplicate at latest cache boundary not guessed',()=>assert.equal(runtime([[T-30*M,1],[T-M,1]],{until:T-M,states:{'sensor.h':state(2000,'W',T-M)}}),null));
test('runtime overflow refused',()=>assert.equal(runtime([[T-30*M,1e308]],{states:{'sensor.h':state(1,'kW',T)}}),null));
for(const invalid of [{capacity_kwh:0},{capacity_kwh:-1},{capacity_kwh:'10'},{capacity_entity:' '},{capacity_kwh:10,capacity_entity:'sensor.cap'},{reserve_kwh:-1},{reserve_percent:101},{reserve_kwh:1,reserve_percent:20},{reserve_entity:5},{capacity_kwh:10,reserve_kwh:11},[],true])test('reject malformed battery config '+JSON.stringify(invalid),()=>assert.throws(()=>make({battery:invalid}),/battery/i));

// Numerical grid of aggregate capacity/SOC/reserve combinations: hand-derived
// independent integer Wh outcomes, including known zero and below minimum.
for(const cap of [5,10,15,23.5])for(const soc of [0,10,20,60,100])for(const reserve of [0,20,100])test(`capacity ${cap}, SOC ${soc}, reserve ${reserve}`,()=>{
 const c=make({battery:{capacity_kwh:cap,reserve_percent:reserve}},{'sensor.soc':state(soc,'%')});
 const h=load(c),stored=cap*1000*soc/100,protectedWh=cap*1000*reserve/100,usable=Math.max(0,stored-protectedWh);
 metric(h,'Available energy',(usable/1000).toFixed(2)+' kWh');
 assert(h.includes('Stored · '+(stored/1000).toFixed(2)+' kWh'));
 assert(h.includes('Capacity · '+cap.toFixed(2)+' kWh'));
 const values=[...h.matchAll(/<style.*?>|style="flex:([0-9.e+-]+) 1 0px/g)].filter(x=>x[1]).map(x=>Number(x[1]));
 near(values.reduce((a,b)=>a+b,0),cap,1e-10);
 assert(!/NaN|Infinity|undefined/.test(h));
});
for(const [value,unit,expected] of [[10000,'Wh',10],[.01,'MWh',10],[10,' kWh ',10],[0,'kWh',null],[-2,'kWh',null],[10,'kW',null],['unknown','kWh',null],[1e308,'MWh',null]])test('independent capacity '+value+' '+unit,()=>{
 const c=make({battery:{capacity_entity:'sensor.cap',reserve_kwh:2}},{'sensor.cap':state(value,unit)});
 assert.equal(c.batteryInputs().cap,expected);
});
for(const [value,unit,expected] of [[2000,'Wh',2],[.002,'MWh',2],[20,'%',2],[0,'%',0],[100,'%',10],[101,'%',null],[-1,'%',null],[11,'kWh',null],[2,'kW',null],['unavailable','kWh',null],['','%',null]])test('independent reserve '+value+' '+unit,()=>{
 const c=make({battery:{capacity_kwh:10,reserve_entity:'sensor.r'}},{'sensor.r':state(value,unit)});
 assert.equal(c.batteryInputs().reserve,expected);
});
test('empty mapping retains legacy Predbat inputs',()=>metric(load(make({predbat:true,battery:{}},pred)),'Available energy','4.00 kWh'));
test('partial independent mapping never mixes with Predbat reserve',()=>{const c=make({predbat:true,battery:{capacity_kwh:20}},pred);assert.equal(c.batteryInputs().reserve,null);});
test('config copied separately from caller',()=>{const b={capacity_kwh:10,reserve_kwh:2},c=make({battery:b});b.capacity_kwh=30;assert.equal(c.batteryInputs().cap,10);});
test('no battery capability from independent settings alone',()=>{const c=make({battery:energy,entities:{grid_power:'sensor.g',house_load:'sensor.h'}});assert.equal(c.capabilities.battery,false);assert(!c.nodes.battery);});
test('no SOC mapping, capacity only',()=>{const c=make({entities:{...base.entities,battery_soc:undefined},battery:energy});const h=load(c);assert(!h.includes('Available energy'));metric(h,'Capacity','10.00 kWh');});
test('forecast mappings without master enable remain disabled',()=>{const c=make({predbat:undefined,forecast_entities:{battery_capacity:'sensor.predbat_soc_max_calculated',battery_reserve:'predbat.soc_min_kwh'}},pred);assert.equal(c.capabilities.predbat,false);assert(!load(c).includes('Available energy'));});
test('Predbat state and independent capacity not mixed in forecast',()=>{
 const c=make({predbat:true,battery:{capacity_kwh:20,reserve_kwh:8}},pred);
 c.h.states['predbat.soc_kw_best']={...state(6,'kWh'),attributes:{unit_of_measurement:'kWh',results:{[iso(T)]:6,[iso(T+H)]:2,[iso(T+2*H)]:2}}};
 assert.equal(c.predictedEmpty(),'14:30 today');metric(load(c),'Available energy','4.00 kWh');
});
function forecast(points,u='kWh',cfg={},extra={}){
 const c=make({predbat:true,...cfg}, {...pred,...extra});
 c.h.states['predbat.soc_kw_best']={...state(6,u),attributes:{unit_of_measurement:u,results:Object.fromEntries(points.map(([t,n])=>[typeof t==='number'?iso(t):t,n]))}};
 return c;
}
for(const [name,pts,u,exp] of [
 ['normal',[[T,6],[T+H,2]],'kWh','14:30 today'],
 ['at reserve',[[T,2],[T+H,2]],'kWh','Now'],
 ['below reserve',[[T,1],[T+H,2]],'kWh','Now'],
 ['no hit',[[T,6],[T+H,5]],'kWh','Not expected'],
 ['Wh',[[T,6000],[T+H,2000]],'Wh','14:30 today'],
 ['stale',[[T-11*M,6],[T+H,2]],'kWh','—'],
 ['expired',[[T-5*M,6],[T-M,2]],'kWh','—'],
 ['bad unit',[[T,6],[T+H,2]],'kW','—'],
 ['negative SOC energy',[[T,6],[T+H,-1]],'kWh','—'],
 ['SOC energy above capacity',[[T,11],[T+H,2]],'kWh','—'],
 ['rounding at full SOC',[[T,10.004],[T+H,2]],'kWh','14:30 today'],
 ['invalid value in middle',[[T,6],[T+M,'unavailable'],[T+H,2]],'kWh','—'],
 ['null in middle',[[T,6],[T+M,null],[T+H,2]],'kWh','—'],
 ['malformed time',[[T,6],['bad',5],[T+H,2]],'kWh','—'],
 ['same timestamp conflict',[[T,6],['2026-06-15T13:30:00+00:00',7],[T+H,2]],'kWh','—'],
 ['same timestamp duplicate',[[T,6],['2026-06-15T13:30:00+00:00',6],[T+H,2]],'kWh','14:30 today']
])test('Predbat forecast '+name,()=>assert.equal(forecast(pts,u).predictedEmpty(),exp));
test('Predbat forecast disabled even with valid input and independent settings',()=>{const c=forecast([[T,6],[T+H,2]],'kWh',{predbat:false,battery:energy});assert.equal(c.predictedEmpty(),'—');assert.equal(c.powerForecast('battery_soc_forecast','kwh').length,0);});
test('unavailable forecast state with retained results is rejected',()=>{const c=forecast([[T,6],[T+H,2]]);c.h.states['predbat.soc_kw_best'].state='unavailable';assert.equal(c.predictedEmpty(),'—');});
test('Predbat forecast invalid reserve',()=>assert.equal(forecast([[T,6],[T+H,2]],'kWh',{}, {'predbat.soc_min_kwh':state(12,'kWh')}).predictedEmpty(),'—'));
test('original forecast independent of new actual capacity',()=>{const c=forecast([[T,6],[T+H,2]],'kWh',{battery:{capacity_kwh:20,reserve_kwh:8}});const day=T-13.5*H;c.gridPlanDay=day;c._midnightCache={day,states:{'predbat.soc_kw_best':c.h.states['predbat.soc_kw_best']}};assert.equal(c.powerForecast('battery_soc_forecast','kwh',true)[0][1],6);});
test('runtime recent live tail change applied',()=>near(runtime([[T-30*M,1]],{until:T-2*M,states:{'sensor.h':state(2000,'W',T-M)}}),31/30,1e-10));
test('runtime retained known live reading supports late cache',()=>near(runtime([[T-30*M,1]],{until:T-2*M,states:{'sensor.h':state(1000,'W',T-10*M)}}),1,1e-10));
test('runtime current unknown at end does not invalidate earlier full coverage',()=>near(runtime([[T-30*M,1]],{states:{'sensor.h':state('unknown','W',T)}}),1,1e-10));
test('runtime future live timestamp refused with incomplete tail',()=>assert.equal(runtime([[T-30*M,1]],{until:T-M,states:{'sensor.h':state(1000,'W',T+M)}}),null));
test('runtime no live timestamp refused with incomplete tail',()=>assert.equal(runtime([[T-30*M,1]],{until:T-M,states:{'sensor.h':{state:'1000',attributes:{unit_of_measurement:'W'}}}}),null));
test('runtime negative power refused',()=>assert.equal(runtime([[T-30*M,-1]]),null));
test('runtime true zero load is valid',()=>assert.equal(runtime([[T-30*M,0]]),0));
const row=(id,t,n,u='W')=>({...state(n,u,t),entity_id:id});
const wait=async pred=>{for(let i=0;i<200&&!pred();i++)await new Promise(r=>setTimeout(r,1));assert(pred(),'request did not settle');};
async function asyncTest(name,fn){try{await fn();pass++;}catch(e){fail++;console.log('FAIL '+name+': '+e.message);}}
async function run(){
 try{
 for(const [name,rows,expected] of [
  ['independent 30-min load',[[0,500,'W'],[10,1,'kW']],5/6],
  ['unknown gap',[[0,500,'W'],[10,'unknown','W'],[20,1000,'W']],null],
  ['missing baseline',[[1,500,'W']],null],
  ['mixed units chronology',[[0,1,'kW'],[15,500,'W']],.75],
  ['same instant conflict',[[0,500,'W'],[10,1000,'W'],[10,2000,'W']],null]
 ])await asyncTest('Recorder '+name,async()=>{
  const now=Date.parse('2026-06-15T00:10:00Z'),start=now-30*M;Date.now=()=>now;
  const c=make({battery:energy});const paths=[];c.h.callApi=async(m,path)=>{paths.push(path);return [rows.map(([min,n,u])=>row('sensor.h',start+min*M,n,u))];};
  assert.equal(c.runtimeLoad(),null);await wait(()=>!c._powerCaches.get('runtime-home').pending);
  const result=c.runtimeLoad();if(expected==null)assert.equal(result,null);else near(result,expected,1e-10);
  const u=new URL(paths[0],'https://fixture.invalid');assert.equal(Date.parse(decodeURIComponent(u.pathname.split('/').at(-1))),start);assert.equal(Date.parse(u.searchParams.get('end_time')),now);assert.equal(u.searchParams.get('filter_entity_id'),'sensor.h');assert.equal(paths.length,1);
 });
 await asyncTest('battery chart SOC matches live unit and range validation',async()=>{
  Date.now=()=>T;const c=make({battery:energy});const start=T-30*M;
  c.h.callApi=async()=>[[row('sensor.b',start,0)],[row('sensor.soc',start,40,'%'),row('sensor.soc',start+5*M,50,''),row('sensor.soc',start+10*M,101,'%'),row('sensor.soc',start+15*M,50,'kWh'),row('sensor.soc',start+20*M,60,'%')]];
  const cache=c.powerHistory(c.powerSpec('battery'),start,T);await wait(()=>!cache.pending);
  assert.deepEqual(JSON.parse(JSON.stringify(cache.points.get('sensor.soc'))),[[start,40],[start+5*M,50],[start+10*M,null],[start+15*M,null],[start+20*M,60]]);
 });
 // The inherited aggregate-only hardware topology is retained; new independent
 // scenarios exercise both live values and detail markup in the actual Lab model.
 const representative=require('./matrix-cases.js').representative;
 const baseOptions=representative.find(x=>x.id==='three-pv-hybrid').options;
 for(const batCase of ['sensors','fixed','at-reserve','below-reserve','missing-reserve','invalid-reserve','capacity-unavailable','aggregate']){
  for(const predbat of [false,true])await asyncTest('Lab '+batCase+' Predbat '+predbat,async()=>{
   const f=window.LabFixtures.create({...baseOptions,batteryCase:batCase,predbat,predbatInstalled:true});
   Date.now=()=>f.now;const c=newCard();c.setConfig(f.cfg);c.hass=f.hass;
   const summary=panel(c),want={sensors:'4.00 kWh',fixed:'4.00 kWh','at-reserve':'0.00 kWh','below-reserve':'0.00 kWh',aggregate:'3.00 kWh'}[batCase];
   if(want!=null)metric(summary,'Available energy',want);else assert(!summary.includes('Available energy'));
   assert.equal(c.nodes.battery.querySelector('small').textContent,({aggregate:'40%','at-reserve':'20%','below-reserve':'10%'}[batCase]||'60%'));
   if(!predbat)assert(!summary.includes('Predbat schedule')&&!summary.includes('Predicted empty'));
   if(['sensors','fixed','aggregate'].includes(batCase)){
    await wait(()=>!c._powerCaches.get('runtime-home')?.pending);assert(c.runtimeLoad()>0);assert(!panel(c).includes('Battery-only runtime</small><b class="">—'));
   }else assert(!f.requests.some(r=>r.request.includes('sensor.demo_house_load')),'unexpected runtime request');
  });
 }
 await asyncTest('Recorder disabled, independent energy still shown',async()=>{
  const f=window.LabFixtures.create({...baseOptions,batteryCase:'sensors',predbat:false,recorder:false});Date.now=()=>f.now;
  const c=newCard();c.setConfig(f.cfg);c.hass=f.hass;metric(panel(c),'Available energy','4.00 kWh');
  await wait(()=>!c._powerCaches.get('runtime-home')?.pending);metric(panel(c),'Battery-only runtime','—');
 });
 await asyncTest('reuse complete Home cache for runtime',async()=>{
  Date.now=()=>T;const c=make({battery:energy});const cache={day:T-13.5*H,at:T,until:T,points:new Map([['sensor.h',[[T-13.5*H,1]]]])};
  c._powerCaches.set('home',cache);c.h.callApi=()=>{throw Error('extra request');};near(c.runtimeLoad(),1,1e-10);assert(!c._powerCaches.has('runtime-home'));
 });
 await asyncTest('canonical phase-only Home sums complete phase readings',async()=>{
  Date.now=()=>T;const ids=['sensor.l1','sensor.l2','sensor.l3'],e={...base.entities,pv1:'sensor.pv1',pv2:'sensor.pv2',load_l1:ids[0],load_l2:ids[1],load_l3:ids[2]};delete e.house_load;
  const c=make({phases:3,entities:e,battery:energy},Object.fromEntries(ids.map((id,i)=>[id,state((i+1)*100,'W')])));
  c.h.callApi=async()=>ids.map((id,i)=>[row(id,T-30*M,(i+1)*100)]);
  assert.equal(c.runtimeLoad(),null);await wait(()=>!c._powerCaches.get('runtime-home').pending);near(c.runtimeLoad(),.6,1e-10);
 });
 }finally{Date.now=original;}
 console.log('Battery audit: '+pass+' passed, '+fail+' failed');if(fail)process.exitCode=1;
}
run().catch(e=>{console.error(e);process.exitCode=1;});
