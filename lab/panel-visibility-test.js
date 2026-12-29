/* v0.7.4a: production markup, real resolver and timeline logic; not browser rendering. */
'use strict';
const assert=require('node:assert/strict');
const {newCard,EnergyTopologyCard,representative}=require('./combined-matrix-test.js');
const P=EnergyTopologyCard.prototype, oldNow=Date.now;
const DAY=Date.parse('2026-06-15T00:00Z'),H=3600000,S=300000;
let now=DAY+13.5*H,pass=0,fail=0;
Date.now=()=>now;
const iso=t=>new Date(t).toISOString(),state=(v,u='',attrs={})=>({state:String(v),attributes:{...(u?{unit_of_measurement:u}:{}),...attrs},last_changed:iso(now),last_updated:iso(now)});
const cfg={phases:1,predbat:true,entities:{grid_power:'sensor.g',house_load:'sensor.h',solar_power:'sensor.s',battery_power:'sensor.b',battery_soc:'sensor.soc'},daily_entities:{home:'sensor.hd',grid_import:'sensor.gi',grid_export:'sensor.ge',solar:'sensor.sd',battery_charge:'sensor.bc',battery_discharge:'sensor.bd'},actual_entities:{solar_hour:'sensor.sh'}};
const forecast=(rate=0,end=DAY+24*H)=>state(0,'kWh',{results:Object.fromEntries(Array.from({length:(end-now)/S+1},(_,i)=>[iso(now+i*S),i*rate/12]))});
const plan=(exp=true)=>state('ok','',{raw:{rows:[{time:iso(now),state:'Demand'},{time:iso(now+H/2),state:'Chrg'},{time:iso(now+H),state:exp?'Export':'Demand'},{time:iso(now+H*1.5),state:'Demand'}]}});
const create=(over={},states={},hass=null)=>{
 const c=newCard();c.setConfig({...cfg,...over});
 c.hass=hass||{states:{'sensor.g':state(100,'W'),'sensor.h':state(500,'W'),'sensor.s':state(400,'W'),'sensor.b':state(0,'W'),'sensor.soc':state(60,'%'),'sensor.hd':state(1,'kWh'),'sensor.gi':state(.5,'kWh'),'sensor.ge':state(0,'kWh'),'sensor.sd':state(.5,'kWh'),'sensor.bc':state(0,'kWh'),'sensor.bd':state(0,'kWh'),'sensor.sh':state(0,'kWh'),...states},config:{time_zone:'UTC',currency:'GBP'}};
 c.powerDetails=()=>{};c.scheduleTimeline=()=>{};c.updateBatteryHeading=()=>{};
 const panel=c.q('.details'),query=panel.querySelector.bind(panel);
 panel.querySelector=k=>k==='.power-detail'||k==='.schedule-timeline'?null:query(k);
 return c;
};
const show=(c,id)=>{c.selected=id;P.forecastDetails.call(c,c.fcData());return c.q('.details').innerHTML;};
const hourly=h=>h.includes('Current hour')||h.includes('Generation this hour');
const exportSummary=h=>h.includes('>Grid export<')||h.includes('Grid export today');
const exportRow=h=>h.includes('Next planned export');
const test=(n,fn)=>{now=DAY+13.5*H;try{fn();++pass;}catch(e){++fail;console.error('FAIL '+n+': '+e.stack);}};
const solarDetail=(a,b)=>state(a+b,'kWh',{remainingCL:b,detailedForecast:[{period_start:iso(now-H/2),pv_estimateCL:a},{period_start:iso(now),pv_estimateCL:b},{period_start:iso(now+H/2),pv_estimateCL:0},{period_start:iso(now+H),pv_estimateCL:0}]});
for(const [actual,full,remaining,visible] of [[0,0,0,false],[0,.2,0,true],[0,0,.2,true],[0,.2,.2,true],[.0001,0,0,true],['unavailable',0,0,true]])test('solar actual='+actual+' half-hour forecast '+full+'/'+remaining,()=>{
 const c=create({}, {'sensor.sh':state(actual,'kWh'),'sensor.predbat_pv_today':solarDetail(full,remaining)});
 assert.equal(hourly(show(c,'solar')),visible);assert(show(c,'solar').includes('Next hour forecast'));
});
for(const pred of [true,false])test('zero actual with missing/disabled forecast stays visible '+pred,()=>{
 const c=create({predbat:pred},{'sensor.predbat_pv_today':state('unavailable','kWh')});
 assert(show(c,'solar').includes('Generation this hour'));
});
test('solar zero hourly sensor with no complete forecast is valid evidence',()=>{const c=create({}, {'sensor.predbat_pv_forecast_h0':state(0,'kWh')});assert(!hourly(show(c,'solar')));});
test('solar wrong-unit forecast is unknown, not zero',()=>{const c=create({}, {'sensor.predbat_pv_forecast_h0':state(0,'kW')});assert(hourly(show(c,'solar')));});
test('solar hourly zero forecast alone retains missing actual indication',()=>{const c=create({}, {'sensor.sh':state('unavailable','kWh'),'sensor.predbat_pv_forecast_h0':state(0,'kWh')});assert(hourly(show(c,'solar')));});
test('current hour reappears on actual or forecast change',()=>{const c=create({}, {'sensor.predbat_pv_today':solarDetail(0,0)});assert(!hourly(show(c,'solar')));c.h.states['sensor.sh']=state(.001,'kWh');assert(hourly(show(c,'solar')));c.h.states['sensor.sh']=state(0,'kWh');c.h.states['sensor.predbat_pv_today']=solarDetail(0,1);assert(hourly(show(c,'solar')));});
for(const [actual,rate,visible] of [[0,0,false],[.00001,0,true],[0,.001,true],[1,0,true],['unavailable',0,true],[0,null,true],[0,'unavailable',true]])test('grid actual='+actual+' forecast='+rate,()=>{
 const c=create({}, {'sensor.ge':state(actual,'kWh'),...(rate==null?{}:{'predbat.best_export_energy':rate==='unavailable'?state('unavailable','kWh'):forecast(rate)})});
 const h=show(c,'grid_import');assert.equal(exportSummary(h),visible);assert(h.includes('Grid import'));assert(c.gridExportEnabled());assert(c.powerSpec('grid_import').labels.includes('Export'));
});
test('grid disabled Predbat remains actual-only rather than treating missing forecast as zero',()=>{const c=create({predbat:false},{'predbat.best_export_energy':forecast(0)});assert(exportSummary(show(c,'grid_import')));});
test('positive original midnight forecast remains available for comparison',()=>{const c=create({}, {'predbat.best_export_energy':forecast(0)});c.gridPlanDay=DAY;c._midnightCache={day:DAY,states:{'predbat.best_export_energy':state(1,'kWh',{results:{[iso(DAY)]:0,[iso(DAY+24*H)]:1}})}};c._midnightCache.states['predbat.best_export_energy'].attributes.results=Object.fromEntries(Array.from({length:289},(_,i)=>[iso(DAY+i*S),i/288]));assert(exportSummary(show(c,'grid_import')));});
test('micro export stays visible after correction and hides on next local day',()=>{
 const c=create({}, {'predbat.best_export_energy':forecast(0)});assert(!exportSummary(show(c,'grid_import')));
 c.h.states['sensor.ge']=state(.001,'kWh');assert(exportSummary(show(c,'grid_import')));
 c.h.states['sensor.ge']=state(0,'kWh');assert(exportSummary(show(c,'grid_import')));
 now+=24*H;c.h.states['sensor.ge']=state(0,'kWh');c.h.states['predbat.best_export_energy']=forecast(0,DAY+48*H);assert(!exportSummary(show(c,'grid_import')));
});
test('day latch is card-specific and resets on reconfiguration',()=>{const c=create({}, {'sensor.ge':state(.001,'kWh'),'predbat.best_export_energy':forecast(0)});assert(exportSummary(show(c,'grid_import')));c.h.states['sensor.ge']=state(0,'kWh');assert(exportSummary(show(c,'grid_import')));assert(!exportSummary(show(create({}, {'predbat.best_export_energy':forecast(0)}),'grid_import')));c.setConfig(cfg);assert.equal(c._gridExportSummaryDay,null);assert(!c.gridExportSummaryVisible(c.fcActual('grid_export'),0,null,DAY));});
test('micro export discovered in Today snapshot survives opening Grid after counter correction',()=>{const c=create({}, {'sensor.ge':state(.000001,'kWh'),'predbat.best_export_energy':forecast(0)});assert.equal(c.dailySnapshot().values.grid_export,.000001);c.h.states['sensor.ge']=state(0,'kWh');assert(exportSummary(show(c,'grid_import')));});
test('grid-only without export capability stays import-only',()=>{const c=create({predbat:false,entities:{grid_power:'sensor.g',house_load:'sensor.h'},daily_entities:{grid_import:'sensor.gi'}});assert(!exportSummary(show(c,'grid_import')));});
const mode='select.predbat_mode',freeze='switch.predbat_set_export_freeze_only';
for(const [m,f,visible] of [['Monitor','off',false],['Control SoC only','off',false],['Control charge','off',false],['Control charge & discharge','off',true],['Control charge & discharge','on',false],['unknown','off',true],['unknown','on',false],['unavailable','unavailable',true],['Control charge','unavailable',false],['future mode','off',true],[null,null,true]])test('Predbat mode '+m+' freeze '+f,()=>{
 const c=create({}, {'predbat.plan_html':plan(),...(m==null?{}:{[mode]:state(m)}),...(f==null?{}:{[freeze]:state(f)})});
 const h=show(c,'battery');assert.equal(exportRow(h),visible);assert(h.includes('Next scheduled charge'));assert.equal(!!c.scheduleWindows('export')?.length,visible);
});
test('enabled with no export windows retains Not scheduled',()=>{const c=create({}, {[mode]:state('Control charge & discharge'),[freeze]:state('off'),'predbat.plan_html':plan(false)});const h=show(c,'battery');assert(exportRow(h)&&h.includes('Not scheduled'));});
test('read-only still shows plan',()=>{const c=create({}, {[mode]:state('Control charge & discharge'),[freeze]:state('off'),'switch.predbat_set_read_only':state('on'),'predbat.plan_html':plan()});assert(exportRow(show(c,'battery')));});
test('nondefault configured prefix uses matching mode and switch (not unrelated default)',()=>{const c=create({predbat_prefix:'other'}, {'predbat.plan_html':plan(),'other.plan_html':plan(),'select.other_mode':state('Control charge'),[mode]:state('Control charge & discharge')});assert(!exportRow(show(c,'battery')));});
test('disabled forced export does not suppress actual grid export or change direction',()=>{const c=create({}, {[mode]:state('Control charge'),'predbat.plan_html':plan(),'sensor.ge':state(1,'kWh'),'predbat.best_export_energy':forecast(.5)});assert(!exportRow(show(c,'battery')));assert(exportSummary(show(c,'grid_import')));assert.equal(c.fcActual('grid_export'),1);});
test('settings update while Battery details open',()=>{const c=create({}, {'predbat.plan_html':plan(),[mode]:state('Control charge & discharge'),[freeze]:state('off')});assert(exportRow(show(c,'battery')));c.h.states[freeze]=state('on');assert(!exportRow(show(c,'battery')));c.h.states[freeze]=state('off');assert(exportRow(show(c,'battery')));});
function timeline(c){
 const marker={setAttribute(){}},chart={querySelector:()=>marker,removeAttribute(){}},inspect={},host={clientWidth:380,querySelector:k=>k==='svg'?chart:inspect},panel={querySelector:()=>host,querySelectorAll:()=>[]};
 P.scheduleTimeline.call(c,panel);
 return {host,chart,inspect};
}
test('real schedule timeline method renders Charge and Export, keyboard can inspect both',()=>{const c=create({}, {'predbat.plan_html':plan()});const {host,chart,inspect}=timeline(c);assert(host.innerHTML.includes('schedule-chart'));assert(inspect.innerHTML.includes('Charge'));chart.onkeydown({key:'ArrowRight',preventDefault(){}});assert(inspect.innerHTML.includes('Export'));});
test('schedule timeline hides forced export window while retaining charge and inspection',()=>{const c=create({}, {[freeze]:state('on'),'predbat.plan_html':plan()});const {host,chart,inspect}=timeline(c);assert(host.innerHTML.includes('schedule-chart'));assert(!host.innerHTML.includes('#8359bb'));assert(inspect.innerHTML.includes('Charge'));chart.onkeydown({key:'ArrowRight',preventDefault(){}});assert(inspect.innerHTML.includes('Charge'));});
const full={...representative.find(x=>x.id==='reference-full').options,predbat:true,predbatInstalled:true,octopus:true,octopusInstalled:true,costs:true};
for(const [pc,id,visible] of [['solar-zero','solar',false],['solar-unknown','solar',true],['grid-zero','grid_import',false],['grid-micro','grid_import',true],['grid-forecast','grid_import',true],['grid-unknown','grid_import',true],['export-mode','battery',false],['export-freeze','battery',false],['export-none','battery',true],['export-unknown','battery',true],['export-readonly','battery',true]])test('Lab '+pc,()=>{
 const f=window.LabFixtures.create({...full,panelCase:pc,...(pc.startsWith('solar-')?{scenario:'night',time:'21:30'}:{})});now=f.now;
 const c=create(f.cfg,{},f.hass);const h=show(c,id),check=id==='solar'?hourly:id==='grid_import'?exportSummary:exportRow;
 assert.equal(check(h),visible);
 if(pc==='grid-micro')assert(Math.abs(c.fcActual('grid_export')-.001)<1e-10);
 if(pc==='grid-zero')assert.equal(c.fcActual('grid_export'),0);
});
Date.now=oldNow;
console.log('Panel visibility: '+pass+' passed, '+fail+' failed.');
if(fail)process.exitCode=1;
