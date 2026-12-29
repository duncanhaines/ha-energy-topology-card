/* v0.7.4h: real production summary and palette methods, deterministic fixture/DOM doubles. */
'use strict';
const assert=require('node:assert/strict');
const {newCard,EnergyTopologyCard,representative,production,near}=require('./combined-matrix-test.js');
const P=EnergyTopologyCard.prototype,tests=[],test=(n,f)=>tests.push([n,f]);
const full={...representative.find(x=>x.id==='reference-full').options,predbat:true,predbatInstalled:true,recorder:true,time:'13:30'};
const create=(opts={},cfg={})=>{const f=window.LabFixtures.create({...full,...opts}),c=newCard();Date.now=()=>f.now;c.setConfig({...f.cfg,...cfg});c.hass=f.hass;c.powerDetails=()=>{};c.scheduleTimeline=()=>{};c.updateBatteryHeading=()=>{};const panel=c.q('.details'),query=panel.querySelector.bind(panel);panel.querySelector=k=>['.power-detail','.schedule-timeline'].includes(k)?null:query(k);return {c,f};};
const render=(c,id,d=c.fcData())=>{c.selected=id;P.forecastDetails.call(c,d);return c.q('.details').innerHTML;};
const metric=(v,t='')=>'<small>Variance</small><b class="'+t+'">'+v+'</b>';
const section=(html,name)=>html.split('<section class="fcsection">').find(s=>s.includes('>'+name+'</strong>'))?.split('</section>')[0]||'';
for(const [e,b,p,v,t] of [[1.27,1.17,true,'+0.10 kWh','fcgood'],[1.17,1.27,true,'−0.10 kWh','fcbad'],[1.27,1.17,false,'+0.10 kWh','fcbad'],[1.17,1.27,false,'−0.10 kWh','fcgood'],[0,0,true,'0.00 kWh',''],[1.004,1,true,'0.00 kWh',''],[1,1.004,false,'0.00 kWh',''],[0,1,false,'−1.00 kWh','fcgood'],[1,0,true,'+1.00 kWh','fcgood'],[null,1,true,'—',''],[1,null,true,'—',''],[NaN,1,true,'—',''],[1,Infinity,false,'—','']]){
 test('variance '+String(e)+' / '+String(b)+' favourable positive='+p,()=>assert(P.fcVariance.call(P,e,b,p).includes(metric(v,t))));
}
test('exact owner solar example through Recorder and real production summary',async()=>{
 const {c,f}=create({panelCase:'period-variance'});c.selected='solar';P.captureGridPlan.call(c);await new Promise(r=>setTimeout(r,0));
 const d=c.fcData();near(d.actual,.3);near(d.remaining,.97);near(d.solar,1.27);near(c.benchmark('solar_daily',f.day+86400000),1.17);near(c.benchmark('solar_daily',f.now),.39);
 const h=render(c,'solar'),today=section(h,'Today');assert(today.includes(metric('+0.10 kWh','fcgood')),today);assert(today.includes('>26%<'));assert(today.includes('>1.17 kWh<'));assert(!today.includes('−0.09 kWh'));assert(f.requests.some(r=>r.kind==='REST'));assert(!h.includes('Variance so far'));
});
test('solar current hour uses full hour original plan',()=>{const {c,f}=create();const hour=f.day+Math.floor((f.now-f.day)/3600000)*3600000;c.solarDetailed=(a,b,orig)=>orig?(b-a===3600000?.4:1.17):.7;c.solarRemaining=(a,b)=>a===f.now?.3:.2;c.fcEnergy=(k)=>k==='solar_hour_actual'?.2:k==='solar_daily'?1.17:null;c.benchmark=()=>1.17;const h=render(c,'solar',{actual:.3,remaining:.97,solar:1.27,solarBenchmark:1.17});assert(section(h,'Current hour').includes(metric('+0.10 kWh','fcgood')));});
test('grid import and export full day variance, no elapsed comparison',()=>{const {c,f}=create(),end=f.day+86400000,called=[];c.benchmark=(key,b)=>{called.push([key,b]);return key==='grid_import'?6:2;};c.forecastEnergyBetween=(key,a,b)=>{assert.equal(a,f.now);assert.equal(b,end);return key==='grid_import'?3:2;};const h=render(c,'grid_import',{ia:2,ea:1});assert(section(h,'Grid import').includes(metric('−1.00 kWh','fcgood')));assert(section(h,'Grid export').includes(metric('+1.00 kWh','fcgood')));assert.equal(called.length,2);assert(called.every(x=>x[1]===end));});
test('home uses expected total and original forecast only',()=>{const {c,f}=create();c.benchmark=(k,t)=>{assert.equal(k,'home_power_forecast');assert.equal(t,f.day+86400000);return 10;};const h=render(c,'home',{home:9,ha:3,hr:6});assert(h.includes(metric('−1.00 kWh','fcgood')));assert(!h.includes('Variance so far'));assert(!h.includes('Expected daily variance'));});
test('summary forecast and achieved unchanged',()=>{const {c}=create(),h=c.fcProgress('Today',1.27,.3,.97,'orange',1.17,true);assert(h.includes('>1.17 kWh<'));assert(h.includes('>26%<'));assert(h.includes(metric('+0.10 kWh','fcgood')));});
test('missing forecast stays neutral, actual remains available',()=>{const {c}=create(),h=c.fcProgress('Today',1.27,.3,.97,'orange',null,true);assert(h.includes(metric('—')));assert(h.includes('>0.30 kWh<'));});
test('missing expected total stays neutral',()=>{const {c}=create();assert(c.fcProgress('Today',null,.3,null,'orange',1.17,true).includes(metric('—')));});
const A=Date.parse('2026-06-15T14:00:00Z'),S=1800000,rows=(kind,values)=>values.map((v,i)=>({time:new Date(A+i*S).toISOString(),state:kind==='charge'?'Chrg':'Export',import_rate:kind==='charge'?v:99,export_rate:kind==='export'?v:99}));
const colours=h=>Array.from(h.matchAll(/style="color:([^"]+)"/g),m=>m[1]);
const plain=h=>h.replace(/<[^>]*>/g,'');
for(const [kind,vals,expected,opts] of [
 ['charge',[7.5,18.5],'7.50–18.50p/kWh',{}],['charge',[7.5],'7.50p/kWh',{}],['charge',[-2.5,0],'-2.50–0.00p/kWh',{}],['charge',[0],'0.00p/kWh',{}],
 ['export',[12,18],'12.00–18.00p/kWh',{}],['export',[12],'12.00p/kWh',{}],['export',[-1,0],'-1.00–0.00p/kWh',{}],['export',[0],'0.00p/kWh',{}],
 ['charge',[7.5,18.5],'7.50–18.50p/kWh',{tariff_colour_step:.1,export_tariff_colour_step:.01}],['export',[12,18],'12.00–18.00p/kWh',{tariff_colour_step:.01,export_tariff_colour_step:.1}],
 ['charge',[7.5,9.25],'7.50–9.25p/kWh',{export_tariff_colour_step:.01}],['export',[12,18],'12.00–18.00p/kWh',{tariff_colour_step:.01}],
 ['charge',[5,5],'5.00p/kWh',{}],['export',[12,12],'12.00p/kWh',{}]
]){
 test(kind+' palette '+vals+' '+JSON.stringify(opts),()=>{const {c}=create({},opts);const w={kind,a:A,b:A+S*vals.length},r=rows(kind,vals),h=c.scheduleUnitRate(w,r,true),palette=kind==='charge'?production.costColor:production.exportCostColor,step=(kind==='charge'?opts.tariff_colour_step:opts.export_tariff_colour_step)??production.COST_COLOUR_STEPS.GBP;assert.equal(plain(h),expected);assert.deepEqual(colours(h),[...new Set(vals)].map(v=>palette(v/100,step)));assert.equal(c.scheduleUnitRate(w,r),expected);});
}
test('raw values crossing colour boundary survive display rounding',()=>{const {c}=create(),h=c.scheduleUnitRate({kind:'charge',a:A,b:A+2*S},rows('charge',[4.999,5.001]),true);assert.equal(plain(h),'4.999–5.001p/kWh');assert.notEqual(colours(h)[0],colours(h)[1]);});
test('incomplete window is uncoloured dash',()=>{const {c}=create();assert.equal(c.scheduleUnitRate({kind:'charge',a:A,b:A+2*S},rows('charge',[7.5,null]),true),'—');});
test('non-GBP raw plan remains unverified and uncoloured',()=>{const {c}=create();c.h.config.currency='USD';assert.equal(c.scheduleUnitRate({kind:'charge',a:A,b:A+S},rows('charge',[7.5]),true),'—');});
(async()=>{const old=Date.now;let pass=0,fail=0;for(const [n,f] of tests){try{await f();pass++;console.log('PASS '+n);}catch(e){fail++;console.error('FAIL '+n,e.stack);}finally{Date.now=old;}}console.log('Summary variance and schedule colours:',pass,'passed,',fail,'failed.');if(fail)process.exitCode=1;})();
