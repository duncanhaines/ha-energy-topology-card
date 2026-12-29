/* Real card methods + representative HA fixtures. DOM doubles, NOT browser rendering. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {newCard,representative,monitoring,geometry,live,today,production}=require('./combined-matrix-test.js');
const {profiles,currencies,calendars,both}=require('./combined-integration-cases.js');
const {costWithin,costPeriod,costComplete,costPresentation,COST_COLOUR_STEPS:steps,midnight}=production;
const oldNow=Date.now,H=3600000,Q=900000,D=24*H,iso=t=>new Date(t).toISOString(),plain=x=>JSON.parse(JSON.stringify(x));
const full=representative.find(x=>x.id==='reference-full').options;
const near=(a,b,tol=1e-8)=>assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,`${a} != ${b}`);
const cases=[],test=(id,fn)=>cases.push([id,fn]);
const has=(s,...v)=>v.forEach(w=>assert(s.includes(w),`missing ${w}`)),not=(s,...v)=>v.forEach(w=>assert(!s.includes(w),`unexpected ${w}`));
const isPresent=s=>s&& !['unavailable','unknown',''].includes(s.state);
const state=(v,u,attrs={},t=Date.now())=>({state:String(v),attributes:{unit_of_measurement:u,...attrs},last_changed:iso(t),last_updated:iso(t)});
const money=(v,c)=>new Intl.NumberFormat('en-GB',{style:'currency',currency:c}).format(Math.abs(v));
const signedMoney=(v,c)=>(v<0?'−':'')+money(v,c);
function cardFor(f,cfg=f.cfg){
 Date.now=()=>f.now;const c=newCard();c.setConfig(cfg);c.hass=f.hass;
 const panel=c.q('.costs');panel.querySelectorAll=()=>[];panel.clientWidth=380;
 return {c,panel,f};
}
async function settle(c){
 for(let i=0;i<100&&(c._costStatsToken||c._costRawToken||c._costExportRawToken||c._midnightCache?.pending);i++)await new Promise(r=>setTimeout(r,1));
 assert(!c._costStatsToken&&!c._costRawToken&&!c._costExportRawToken&&!c._midnightCache?.pending,'pending request');
}
async function costs(x){
 // setConfig rebuilds the DOM; attach the double to the new panel too.
 x.panel=x.c.q('.costs');x.panel.querySelectorAll=()=>[];x.panel.clientWidth=380;
 x.c.view='costs';x.c.update();x.c.updateCosts();await settle(x.c);x.c.updateCosts();return x.panel.innerHTML;
}
const visible=x=>!x.c.q('[data-view=costs]').hidden;
const monitored=o=>monitoring[o.phase][o.phaseMonitoring];
const checkTopology=(x,o)=>{
 x.c.view='live';x.c.update();geometry(x.c,o,monitored(o));live(x.c,x.f,o,monitored(o));
 today(x.c,x.f,o,monitored(o));x.c.view='live';x.c.update();
};
function validIntervals(rows){
 for(let i=0;i<rows.length;i++){const r=rows[i];assert(Number.isFinite(r.rate)&&r.a<r.b);if(i)assert(rows[i-1].b<=r.a,'overlap left after normalization');}
}
function expectedActual(o,f,direction){
 const imp=direction==='import',exportHardware=+o.pv>0||o.solar||o.battery;
 if(!o.costs||(!imp&&!exportHardware)||(!imp&&o.integrationCase==='generic-mixed-currency'))return null;
 const s=f.states[imp?'sensor.demo_import_daily_cost':'sensor.demo_export_daily_compensation'];
 return isPresent(s)?Number(s.state):null;
}
function assertNullable(a,b){if(b===null)assert.equal(a,null);else near(a,b);}
function expectedVisibility(profile,o){
 if(profile.visible===false)return false;
 if(profile.exportOnly&&!(+o.pv||o.solar||o.battery))return false;
 return true;
}
async function cross(hardware,profile){
 const o={...hardware.options,...profile.options},f=window.LabFixtures.create(o),x=cardFor(f),m=x.c.costModel(),currency=f.hass.config.currency;
 checkTopology(x,o);
 assert.equal(m.currency,currency);
 assert.equal(m.import.intervals.length,profile.counts[0]);
 assert.equal(m.export.intervals.length,profile.counts[1]);
 validIntervals(m.import.intervals);validIntervals(m.export.intervals);
 assertNullable(m.actual.import,expectedActual(o,f,'import'));
 assertNullable(m.actual.export,expectedActual(o,f,'export'));
 assert.equal(m.availability.visible,expectedVisibility(profile,o));
 assert.equal(visible(x),m.availability.visible);
 const pred=!!o.predbat&&!!o.predbatInstalled&&o.integrationCase!=='predbat-unavailable';
 assert.equal(x.c.costForecast('grid_import').length>1,pred);
 assert.equal(x.c.costForecast('grid_export').length>1,pred&&o.integrationCase!=='predbat-partial');
 const h=await costs(x);
 if(!m.availability.visible){assert.equal(h,'');assert.equal(f.requests.length,0);assert.equal(x.c.view,'live');}
 else {
  const todayRates=costWithin(m.import.intervals,f.calendar.day,f.calendar.end);
  assert.equal(h.includes('data-chart="tariff"'),todayRates.length>0);
  if(m.actual.import!=null)has(h,signedMoney(m.actual.import,currency));
  if(m.actual.export!=null&&m.availability.hasExport)has(h,signedMoney(-m.actual.export,currency));
  if(!pred)not(h,'Expected net cost',' expected');
  if(profile.id==='fixed'){has(h,'Fixed rate');not(h,'Next import','data-chart="tariff"');}
  if(profile.id==='current-only')not(h,'Fixed rate','data-chart="tariff"');
  if(profile.id==='partial'||profile.id==='conflicts')assert(m.import.conflicts.length>0);
  if(profile.id==='incompatible-import')assert.equal(todayRates.length,0);
  if(profile.id==='incompatible-export')assert.equal(m.actual.export,null);
  if(profile.id==='octopus-ambiguous')assert.equal(m.ids.import_rate,null);
  if(profile.id==='installed-but-disabled')assert.equal(m.ids.import_rate,null);
  if(profile.id==='tariff-only-generic')not(h,'Last 30 days');
  if(!o.octopus||o.integrationCase?.startsWith('generic-'))assert(!Object.values(m.ids).some(v=>String(v).includes('octopus_energy')));
  not(h,'NaN kWh','NaNp','undefined/kWh');
  // Only mapped, compatible monetary statistics/actual import energy may be read by Costs.
  const monetary=new Set([m.ids.import_cost,m.availability.exportActual?m.ids.export_credit:null,m.ids.standing].filter(Boolean));
  for(const req of f.requests.filter(r=>r.kind==='WS')){
   const q=JSON.parse(req.request);assert.equal(q.type,'recorder/statistics_during_period');
   for(const id of q.statistic_ids){assert(monetary.has(id),'unrelated statistics '+id);assert(x.c.costStatFactor(id)!=null,'incompatible statistic '+id);}
  }
 }
 checkTopology(x,o); // Returning from Costs must not change topology or native totals.
}
for(const hardware of representative)for(const profile of profiles)test('matrix '+hardware.id+' / '+profile.id,()=>cross(hardware,profile));

for(const currency of currencies)for(const [hardware,mode] of [[representative[0],'generic-quarter-hour'],[representative.at(-1),'generic-mixed-intervals']])test('currency '+currency+' / '+hardware.id+' / '+mode,async()=>{
 const o={...hardware.options,...both,integrationCase:mode,currency,scenario:'negative'},f=window.LabFixtures.create(o),x=cardFor(f),m=x.c.costModel();
 assert.equal(m.currency,currency);assert(m.import.intervals.some(r=>r.rate<0));assert(m.import.intervals.some(r=>r.rate>0));
 assertNullable(m.actual.import,expectedActual(o,f,'import'));assertNullable(m.actual.export,expectedActual(o,f,'export'));
 const h=await costs(x);has(h,'data-chart="tariff"','#285b9e',signedMoney(m.actual.import,currency));
 if(currency!=='GBP')not(h,'£');
 if(currency==='INR')has(h,'fill="currentColor"');else assert(steps[currency]>0);
 checkTopology(x,o);
});
for(const cal of calendars)for(const hardware of [representative[0],representative.at(-1)])test('calendar '+cal.id+' / '+hardware.id,async()=>{
 const o={...hardware.options,...both,integrationCase:cal.mode,currency:'DKK',time:cal.time},f=window.LabFixtures.create(o),x=cardFor(f),m=x.c.costModel(),b=f.calendar;
 assert.equal(b.zone,cal.zone);assert.equal(b.end-b.day,cal.hours*H);assert.equal(midnight(f.now,b.zone),b.day);
 const ir=costWithin(m.import.intervals,b.day,b.end),er=costWithin(m.export.intervals,b.day,b.end);
 assert.equal(ir.length,cal.today);assert.equal(er.length,cal.export);assert(costComplete(ir,b.day,b.end));assert(costComplete(er,b.day,b.end));
 const h=await costs(x);has(h,'data-count="'+cal.today+'"');
 const q=f.requests.filter(r=>r.kind==='WS').map(r=>JSON.parse(r.request));assert(q.length);assert(q.every(v=>Date.parse(v.end_time)===b.day));
 checkTopology(x,o);
});

// Controlled amounts, durations and counter slopes, with hand-calculated expectations.
const schedule=(id,unit)=>({schedule:[{entity:id,attribute:'rates',start_field:'from',end_field:'to',rate_field:'price',unit}]});
const row=(a,b,p)=>({from:iso(a),to:iso(b),price:p});
const makeCustom=(currency='GBP',hardware=representative.at(-1),zone='UTC',now=Date.parse('2026-06-15T22:00Z'))=>{
 const o={...hardware.options,costs:true,predbat:true,predbatInstalled:false},f=window.LabFixtures.create(o);f.now=now;f.hass.config.currency=currency;f.hass.config.time_zone=zone;
 const end=midnight(midnight(now,zone)+30*H,zone);
 f.cfg={...f.cfg,predbat:true,octopus:false,cost_entities:{import_cost:'sensor.i',export_credit:'sensor.e',standing:'sensor.s'},tariffs:{import:schedule('sensor.ir',currency+'/kWh'),export:schedule('sensor.er',currency+'/kWh')}};
 Object.assign(f.states,{'sensor.i':state(2,currency,{},now),'sensor.e':state(1,currency,{},now),'sensor.s':state(.5,currency,{},now),
 'predbat.best_import_energy':state(2,'kWh',{results:{[iso(now)]:0,[iso(end)]:2}},now),
 'predbat.best_export_energy':state(1,'kWh',{results:{[iso(now)]:0,[iso(end)]:1}},now)});
 f.hass.callWS=async()=>({});return {f,now,end};
};
for(const currency of ['GBP','EUR','DKK','JPY'])test('hand-calculated expected costs independent 15/30/60 and signed credits '+currency,async()=>{
 const {f,now,end}=makeCustom(currency);assert.equal(end-now,2*H);
 // 2kWh import at 1kW: .25h*(-.4)+.5h*0+1h*.6+.25h*.2 = .55.
 // 1kWh export at .5kW: 1h*.4*.5 + 1h*(-.2)*.5 = .10 credit.
 f.states['sensor.ir']=state(4,'',{rates:[row(now,now+Q,-.4),row(now+Q,now+3*Q,0),row(now+3*Q,now+7*Q,.6),row(now+7*Q,end,.2)]},now);
 f.states['sensor.er']=state(2,'',{rates:[row(now,now+H,.4),row(now+H,end,-.2)]},now);
 const x=cardFor(f),h=await costs(x);has(h,signedMoney(2.55,currency)+' expected',signedMoney(-1.10,currency)+' expected','Expected net cost',signedMoney(1.45,currency),'Excludes daily standing charge of '+money(.5,currency));
});
test('generic import and independent Octopus export, explicit source precedence through outage/recovery',async()=>{
 const o={...full,...both,integrationCase:'normal'},f=window.LabFixtures.create(o),now=f.now;
 f.cfg={...f.cfg,tariffs:{import:{fixed_rate:.27,unit:'GBP/kWh'}}};
 const x=cardFor(f);let m=x.c.costModel(),h=await costs(x);
 assert.equal(m.import.fixed,.27);assert.equal(m.ids.import_rate,null);assert(m.ids.export_rate.includes('octopus_energy'));has(h,'27.00p','12.00p');
 const id=m.ids.export_rate,event=m.ids.export_today,s=f.states[id],e=f.states[event];
 f.states[id]={...s,state:'unavailable'};f.states[event]={...e,state:'unavailable'};
 x.c.hass=f.hass;m=x.c.costModel();assert.equal(m.export.current,null);assert.equal(m.export.intervals.length,0);assert.equal(m.import.fixed,.27);has(await costs(x),'27.00p','Export tariff unavailable');
 f.states[id]=s;f.states[event]=e;x.c.hass=f.hass;m=x.c.costModel();assert.equal(m.export.current,.12);has(await costs(x),'12.00p');checkTopology(x,o);
});
test('same card: generic import tariff missing/unavailable, forecast drops independently and all recover',async()=>{
 const o={...full,...both,integrationCase:'generic-mixed-intervals',currency:'EUR'},f=window.LabFixtures.create(o),x=cardFor(f);const supplier=f.states['sensor.demo_generic_prices'],forecast=f.states['predbat.best_import_energy'];has(await costs(x),'data-chart="tariff"');const actual=x.c.costModel().actual.import;
 delete f.states['sensor.demo_generic_prices'];f.states['predbat.best_import_energy']={...forecast,state:'unavailable'};x.c.hass=f.hass;
 let m=x.c.costModel();assert.equal(m.import.intervals.length,0);assert(m.export.intervals.length);near(m.actual.import,actual);assert.equal(x.c.costForecast('grid_import').length,0);not(await costs(x),'data-chart="tariff"');has(x.panel.innerHTML,'Last 30 days');
 f.states['sensor.demo_generic_prices']={...supplier,state:'unavailable'};x.c.hass=f.hass;assert.equal(x.c.costModel().import.intervals.length,0);
 f.states['sensor.demo_generic_prices']=supplier;f.states['predbat.best_import_energy']=forecast;x.c.hass=f.hass;assert.equal(x.c.costModel().import.intervals.length,96);has(await costs(x),'data-chart="tariff"');assert(x.c.costForecast('grid_import').length>1);checkTopology(x,o);
});
test('Recorder disabled gives tariff/current data, then retries after interval without reload',async()=>{
 const o={...full,...both,integrationCase:'generic-mixed-intervals',currency:'DKK',recorder:false},f=window.LabFixtures.create(o),x=cardFor(f);
 let h=await costs(x);has(h,'data-chart="tariff"','Historical cost statistics unavailable');not(h,'data-chart="history"');
 const fresh=window.LabFixtures.create({...o,recorder:true});x.c.hass={...f.hass,callApi:fresh.hass.callApi,callWS:fresh.hass.callWS};Date.now=()=>f.now+301000;
 h=await costs(x);has(h,'data-chart="tariff"','data-chart="history"');not(h,'Historical cost statistics unavailable');checkTopology(x,o);
});
test('same card midnight rollover invalidates daily Recorder cache and selects new current day',async()=>{
 const o={...full,...both,integrationCase:'generic-mixed-intervals',currency:'DKK',time:'23:55'},f=window.LabFixtures.create(o),x=cardFor(f),before=f.calendar.day;
 await costs(x);const oldKey=x.c._costKey,oldTime=x.c._costSlotTime;
 Date.now=()=>f.calendar.end+Q;x.c.updateCosts();await settle(x.c);x.c.updateCosts();assert.notEqual(x.c._costKey,oldKey);assert(x.c._costSlotTime>=f.calendar.end);assert.notEqual(x.c._costSlotTime,oldTime);
 const stats=f.requests.filter(r=>r.kind==='WS').map(r=>JSON.parse(r.request));assert(stats.some(q=>Date.parse(q.end_time)===before));assert(stats.some(q=>Date.parse(q.end_time)===f.calendar.end));
});
test('two live cards with independent provider/currency/directions and reconfiguration',async()=>{
 const a=window.LabFixtures.create({...full,...both,integrationCase:'normal'}),b=window.LabFixtures.create({...representative[1].options,...both,integrationCase:'generic-fixed',currency:'JPY'}),x=cardFor(a),y=cardFor(b);
 const h1=await costs(x),h2=await costs(y);has(h1,'£','data-chart="tariff"');has(h2,'¥','Fixed rate');not(h2,'£','data-chart="tariff"');
 const empty=window.LabFixtures.create(representative[0].options);x.c.setConfig(empty.cfg);x.c.hass=empty.hass;assert.equal(await costs(x),'');assert.equal(y.c.costModel().currency,'JPY');assert.equal(await costs(y),h2);
});
test('explicit time-of-use import and fixed zero export with actuals and standing charge',async()=>{
 const {f,now,end}=makeCustom('EUR');f.cfg.tariffs.export={fixed_rate:0,unit:'EUR/kWh'};
 // Two known 60-minute periods, not a fabricated schedule from a scalar.
 f.states['sensor.ir']=state(2,'',{rates:[row(now,now+H,.1),row(now+H,end,.4)]},now);
 const x=cardFor(f);const h=await costs(x);has(h,'€2.50 expected','−€1.00 expected','Expected net cost','€1.50','Excludes daily standing charge of €0.50','0.00€c');
});
test('current-only import/export cannot extrapolate through a future forecast',async()=>{
 const {f,now}=makeCustom('GBP');delete f.cfg.tariffs;f.cfg.cost_entities={...f.cfg.cost_entities,import_rate:'sensor.ir',export_rate:'sensor.er'};
 f.states['sensor.ir']=state(.2,'GBP/kWh',{},now);f.states['sensor.er']=state(.1,'GBP/kWh',{},now);
 const x=cardFor(f),h=await costs(x);has(h,'20.00p','10.00p','£1.00');not(h,'Expected net cost',' expected','data-chart="tariff"','Fixed rate');
});
test('export-only generic tariff is permitted even on Grid/Home, without phantom export hardware',async()=>{
 const o={...representative[0].options,predbat:true,predbatInstalled:true},f=window.LabFixtures.create(o);
 f.cfg.tariffs={export:{fixed_rate:-.05,unit:'GBP/kWh'}};
 const x=cardFor(f),m=x.c.costModel();assert(!m.availability.exportActual);assert(m.availability.exportRates);
 const h=await costs(x);has(h,'-5.00p','Fixed rate');not(h,'Current import','data-chart="tariff"','Expected net cost');
 assert(!Object.keys(x.c.nodes).includes('grid_export'));checkTopology(x,o);
});
test('foreign installation does not activate discovered GBP Octopus on explicit generic tariff',async()=>{
 const o={...full,...both,integrationCase:'generic-current',currency:'USD'},f=window.LabFixtures.create(o);f.cfg.octopus=true;
 const x=cardFor(f),m=x.c.costModel();assert.equal(m.currency,'USD');assert.equal(m.ids.standing,null);assert(!Object.values(m.ids).some(v=>String(v).includes('octopus_energy')));has(await costs(x),'Current import');not(x.panel.innerHTML,'£','data-chart="tariff"');
});
test('zero actual and negative export credit remain signed; unavailable direction is not zero',async()=>{
 const {f,now}=makeCustom('EUR');f.cfg.predbat=false;delete f.cfg.tariffs;
 f.states['sensor.i']=state(0,'EUR',{},now);f.states['sensor.e']=state(-.5,'EUR',{},now);
 const x=cardFor(f);let h=await costs(x);has(h,'Net cost so far','€0.00','€0.50');assert.equal(x.c.costModel().actual.export,-.5);
 f.states['sensor.e']=state('unavailable','EUR',{},now);x.c.hass=f.hass;assert.equal(x.c.costModel().actual.export,null);h=await costs(x);has(h,'Net cost so far','>—</b>','€0.00');not(h,'€0.50</b>');
});
(async()=>{let passed=0,failed=0;try{for(const [n,fn] of cases){try{await fn();passed++;console.log('PASS '+n);}catch(e){failed++;console.error('FAIL '+n+': '+e.stack);}}}finally{Date.now=oldNow;}console.log('MATRIX '+representative.length+' hardware × '+profiles.length+' profiles = '+representative.length*profiles.length+'; '+currencies.length*2+' currency combinations; '+calendars.length*2+' calendar combinations; '+(cases.length-representative.length*profiles.length-currencies.length*2-calendars.length*2)+' focused interactions.');console.log('Combined integrations: '+passed+' passed, '+failed+' failed.');if(failed)process.exitCode=1;})();
