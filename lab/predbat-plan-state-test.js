/* Reproduction of owner-reported Predbat v10.0.3 blank plan state.
   User supplied first 3 / final rows, intermediate rows are synthetic.
   Production methods + deterministic DOM doubles, not a real browser. */
'use strict';
const assert=require('node:assert/strict');
const {newCard,EnergyTopologyCard,representative}=require('./combined-matrix-test.js'),P=EnergyTopologyCard.prototype;
const OLD_NOW=Date.now, NOW=Date.parse('2026-12-19T22:27:11.514Z'), MIN=60000, H=3600000;
const at=s=>Date.parse(s),first=at('2026-12-19T22:25:00Z'),charge=at('2026-12-19T22:30:00Z'),end=at('2026-12-19T23:00:00Z');
const iso=t=>new Date(t).toISOString(),predtime=t=>iso(t).replace('.000Z','+0000');
const state=(v,attrs={})=>({state:v,attributes:attrs,last_changed:iso(NOW),last_updated:iso(NOW)});
const rows=[{time:predtime(first),slot_minute:1320,state:'Demand',state_mixed:null,import_rate:25.66,export_rate:12,soc_percent:10},...Array.from({length:48},(_,i)=>({time:predtime(charge+i*30*MIN),slot_minute:1350+i*30,state:i===0?'Chrg':i===1?'FrzChrg':i===12||i===16||i===19?'Chrg':'Demand',state_mixed:null,import_rate:i===0?24.02:i===1?26.66:i===47?26.86:25,export_rate:12,soc_percent:i===1?31:10}))];
const cfg={predbat:true,entities:{grid_power:'sensor.g',house_load:'sensor.h',battery_power:'sensor.b',battery_soc:'sensor.soc'},daily_entities:{home:'sensor.hd',grid_import:'sensor.gi',grid_export:'sensor.ge',battery_charge:'sensor.bc',battery_discharge:'sensor.bd'}};
const base={'sensor.g':state('250',{unit_of_measurement:'W'}),'sensor.h':state('500',{unit_of_measurement:'W'}),'sensor.b':state('-250',{unit_of_measurement:'W'}),'sensor.soc':state('10',{unit_of_measurement:'%'}),'sensor.hd':state('10',{unit_of_measurement:'kWh'}),'sensor.gi':state('12',{unit_of_measurement:'kWh'}),'sensor.ge':state('1',{unit_of_measurement:'kWh'}),'sensor.bc':state('16.5',{unit_of_measurement:'kWh'}),'sensor.bd':state('16.2',{unit_of_measurement:'kWh'}),'select.predbat_mode':state('Control charge'),'switch.predbat_set_export_freeze_only':state('off')};
function create(plan=state('',{raw:{rows}}),over={},extra={}){
 Date.now=()=>NOW;
 const c=newCard();c.setConfig({...cfg,...over});
 c.hass={states:{...base,...(plan===null?{}:{'predbat.plan_html':plan}),...extra},config:{time_zone:'Europe/London',currency:'GBP'}};
 c.powerDetails=()=>{};c.scheduleTimeline=()=>{};c.updateBatteryHeading=()=>{};
 const panel=c.q('.details'),query=panel.querySelector.bind(panel);
 panel.querySelector=k=>k==='.power-detail'||k==='.schedule-timeline'?null:query(k);
 return c;
}
const show=c=>{c.selected='battery';P.forecastDetails.call(c,c.fcData());return c.q('.details').innerHTML;};
const windows=c=>JSON.parse(JSON.stringify(c.scheduleWindows('charge')));
const section=h=>h.includes('Predbat schedule'),next=h=>h.includes('Next scheduled charge'),exportRow=h=>h.includes('Next planned export');
const test=(name,f)=>{try{f();console.log('PASS '+name);pass++;}catch(e){console.error('FAIL '+name,e.stack);fail++;}finally{Date.now=OLD_NOW;}};
let pass=0,fail=0;
function timeline(c){
 const marker={setAttribute(){}},chart={querySelector:()=>marker,removeAttribute(){}},inspect={},host={clientWidth:380,querySelector:k=>k==='svg'?chart:inspect},panel={querySelector:()=>host,querySelectorAll:()=>[]};
 P.scheduleTimeline.call(c,panel);return {host,chart,inspect};
}
test('owner v10.0.3 blank plan state, 49 rows, +0000 timestamps, control charge',()=>{
 assert.equal(rows.length,49);assert.equal(rows.at(-1).time,'2026-12-20T22:00:00+0000');
 const c=create(),h=show(c),w=windows(c);
 assert.equal(c.forecastStatus('cost_plan'),'present');assert(c.fcState('cost_plan'));assert.deepEqual(w[0],{a:charge,b:end});assert(w.length>1);
 assert(section(h)&&next(h));assert(h.includes('22:30'));assert(h.includes('23:00'));assert(!exportRow(h));assert.equal(c.scheduleWindows('export'),null);
 const {host,inspect}=timeline(c);assert(host.innerHTML.includes('schedule-chart'));assert(inspect.innerHTML.includes('Charge'));assert(!host.innerHTML.includes('#8359bb'));
});
for(const [label,plan] of [['legacy nonblank state',state('ok',{raw:{rows}})],['blank JSON string',state('',{raw:JSON.stringify({rows})})],['whitespace state',state('  ',{raw:{rows}})]]){
 test(label,()=>{const c=create(plan);assert.equal(c.forecastStatus('cost_plan'),'present');assert.deepEqual(windows(c)[0],{a:charge,b:end});assert(section(show(c)));});
}
for(const status of ['unknown','unavailable',' Unknown ','UNAVAILABLE',null,undefined]){
 test('explicit unavailable state stays unavailable despite retained raw: '+String(status),()=>{const c=create(state(status,{raw:{rows}}));assert.equal(c.forecastStatus('cost_plan'),'unavailable');assert.equal(c.fcState('cost_plan'),null);assert.equal(c.scheduleWindows('charge'),null);assert(!section(show(c)));});
}
test('missing entity and disabled Predbat remain distinct',()=>{
 const missing=create(null);assert.equal(missing.forecastStatus('cost_plan'),'missing');assert(!section(show(missing)));
 const disabled=create(state('',{raw:{rows}}),{predbat:false});assert.equal(disabled.forecastStatus('cost_plan'),'disabled');assert.equal(disabled.scheduleWindows('charge'),null);assert(!section(show(disabled)));
});
for(const [name,raw] of [['no raw',undefined],['null',null],['empty object',{}],['empty rows',{rows:[]}],['malformed JSON','{oops'],['invalid row shape',{rows:[null,5,'bad']}],['invalid times',{rows:[{state:'Chrg',time:'bad'}]}],['wrong rows type',{rows:{}}]]){
 test('blank state with '+name+' never manufactures a charge or plan',()=>{const c=create(state('',{raw}));assert.equal(c.forecastStatus('cost_plan'),'unavailable');assert.equal(c.scheduleWindows('charge'),null);assert(!section(show(c)));});
}
test('stale plan, future-only plan still rejected by schedule coverage checks',()=>{
 for(const shift of [-48*H,48*H]){
  const shifted=rows.map(r=>({...r,time:predtime(at(r.time)+shift)}));const c=create(state('',{raw:{rows:shifted}}));assert.equal(c.forecastStatus('cost_plan'),'present');assert.equal(c.scheduleWindows('charge'),null);assert(!section(show(c)));
 }
});
test('valid no-charge plan is Not scheduled, not absent',()=>{
 const c=create(state('',{raw:{rows:rows.map(r=>({...r,state:'Demand'}))}}));assert.deepEqual(windows(c),[]);const h=show(c);assert(section(h)&&next(h)&&h.includes('Not scheduled'));
});
test('raw null/nonobject rows skipped defensively; valid rows preserved',()=>{
 const c=create(state('',{raw:{rows:[null,...rows,4,'invalid']}}));assert.deepEqual(windows(c)[0],{a:charge,b:end});assert(section(show(c)));
});
test('control charge with actual export unchanged; mode updates expose future export only when enabled',()=>{
 const altered=rows.map((r,i)=>({...r,state:i===4?'Exp':r.state})),c=create(state('',{raw:{rows:altered}}));
 assert(!exportRow(show(c)));assert.equal(c.scheduleWindows('export'),null);assert.equal(c.fcActual('grid_export'),1);
 c.h.states['select.predbat_mode']=state('Control charge & discharge');assert(exportRow(show(c)));assert(c.scheduleWindows('export').length);
 c.h.states['switch.predbat_set_export_freeze_only']=state('on');assert(!exportRow(show(c)));assert.equal(c.scheduleWindows('export'),null);assert(windows(c).length);
});
test('blank-state fix respects alternate configured prefix and explicit mapping',()=>{
 const c=create(null,{predbat_prefix:'other'},{'other.plan_html':state('',{raw:{rows}}),'select.other_mode':state('Control charge')});assert(section(show(c)));assert.deepEqual(windows(c)[0],{a:charge,b:end});
 const mapped=create(null,{forecast_entities:{cost_plan:'sensor.custom_plan'}},{'sensor.custom_plan':state('',{raw:{rows}})});assert(section(show(mapped)));assert.deepEqual(windows(mapped)[0],{a:charge,b:end});
});
test('restores same-card plan when data returns and hides when explicitly unavailable',()=>{
 const c=create(null);assert(!section(show(c)));c.h.states['predbat.plan_html']=state('',{raw:{rows}});assert(section(show(c)));c.h.states['predbat.plan_html'].state='unavailable';assert(!section(show(c)));c.h.states['predbat.plan_html'].state='';assert(section(show(c)));
});
test('other blank numeric forecasts remain unavailable even with retained attributes',()=>{
 const c=create(state('',{raw:{rows}}),{}, {'predbat.soc_kw_best':state('',{unit_of_measurement:'kWh',results:{[iso(NOW)]:1}}),'sensor.predbat_soc_max_calculated':state('',{unit_of_measurement:'kWh',raw:{rows}}),'predbat.best_import_energy':state('',{unit_of_measurement:'kWh',results:{[iso(NOW)]:1}})});
 for(const key of ['battery_soc_forecast','battery_capacity','grid_import']){assert.equal(c.forecastStatus(key),'unavailable');assert.equal(c.fcState(key),null);}
});
test('Predbat assumed rate fallback restored for blank raw plan only, explicit unavailable still rejected',()=>{
 const c=create();assert.equal(c.costAssumedRate('cost_import_rates',charge),.2402);assert.equal(c.costAssumedRate('cost_export_rates',charge),.12);
 c.h.states['predbat.plan_html'].state='unavailable';assert.equal(c.costAssumedRate('cost_import_rates',charge),null);
});
test('real Lab optional-data case models blank plan plus Control charge',()=>{
 const options={...representative.find(x=>x.id==='reference-full').options,predbat:true,predbatInstalled:true,panelCase:'predbat-plan-blank',time:'13:30'};
 const f=window.LabFixtures.create(options);assert.equal(f.states['predbat.plan_html'].state,'');assert.equal(f.states['select.predbat_mode'].state,'Control charge');assert(f.states['predbat.plan_html'].attributes.raw.rows.length);Date.now=()=>f.now;
 const c=newCard();c.setConfig(f.cfg);c.hass=f.hass;c.powerDetails=()=>{};c.scheduleTimeline=()=>{};c.updateBatteryHeading=()=>{};
 const panel=c.q('.details'),q=panel.querySelector.bind(panel);panel.querySelector=k=>k==='.power-detail'||k==='.schedule-timeline'?null:q(k);
 assert(section(show(c)));assert(!exportRow(show(c)));
});
console.log('Predbat plan state: '+pass+' passed, '+fail+' failed.');if(fail)process.exitCode=1;
