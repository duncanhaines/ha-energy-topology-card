/* Numerical acceptance tests, independent expected totals and UTC day boundaries.
   Runs production functions and actual request paths with DOM doubles. */
'use strict';
const assert=require('node:assert/strict');
const {newCard,EnergyTopologyCard,production:P,near}=require('./combined-matrix-test.js');
const H=3600000,M=60000,D=24*H,T=Date.parse('2026-06-15T00:00:00Z'),iso=t=>new Date(t).toISOString();
const cfg={phases:1,entities:{house_load:'sensor.h',grid_power:'sensor.g'},cumulative_entities:{home:'sensor.hc',grid_import:'sensor.gc'},predbat:false,octopus:false};
const row=(id,t,v,u,changed=t)=>({entity_id:id,last_changed:iso(changed),last_updated:iso(t),state:String(v),...(u===undefined?{}:{attributes:{unit_of_measurement:u}})});
const home=(...xs)=>xs.map(([t,v,u,changed])=>row('sensor.h',t,v,u,changed));
const grid=(...xs)=>xs.map(([t,v,u])=>row('sensor.g',t,v,u));
const hc=(...xs)=>xs.map(([t,v,u,changed])=>row('sensor.hc',t,v,u,changed));
const counter=(rows,start=T,end=T+2*H)=>P.counterTotals([rows],cfg,start,end).home??null;
const result=(series,start=T,end=T+2*H,c=cfg)=>P.historyTotals(series,c,start,end);
const total=(rows,start=T,end=T+2*H)=>result([rows],start,end).total.home;
const state=(v,u,t)=>({state:String(v),attributes:{unit_of_measurement:u},...(t===undefined?{}:{last_changed:iso(t),last_updated:iso(t)})});
const wait=async (pred)=>{for(let i=0;i<200&&!pred();i++)await new Promise(r=>setTimeout(r,1));assert(pred(),'request did not settle');};
let pass=0,fail=0;const failures=[];
function test(name,fn){try{fn();pass++;}catch(e){fail++;failures.push(name+': '+e.message);}}
async function asyncTest(name,fn){try{await fn();pass++;}catch(e){fail++;failures.push(name+': '+e.message);}}
const dates=[
 ['UTC','2026-06-15T00:00:00Z','2026-06-16T00:00:00Z',24],
 ['Europe/London','2026-06-14T23:00:00Z','2026-06-15T23:00:00Z',24],
 ['Europe/London','2026-03-29T00:00:00Z','2026-03-29T23:00:00Z',23],
 ['Europe/London','2026-10-24T23:00:00Z','2026-10-26T00:00:00Z',25],
 ['America/New_York','2026-03-08T05:00:00Z','2026-03-09T04:00:00Z',23],
 ['America/New_York','2026-11-01T04:00:00Z','2026-11-02T05:00:00Z',25],
 ['Australia/Lord_Howe','2026-04-04T13:00:00Z','2026-04-05T13:30:00Z',24.5],
 ['Australia/Lord_Howe','2026-10-03T13:30:00Z','2026-10-04T13:00:00Z',23.5],
 ['Asia/Kathmandu','2026-06-14T18:15:00Z','2026-06-15T18:15:00Z',24],
 ['Pacific/Auckland','2026-04-04T11:00:00Z','2026-04-05T12:00:00Z',25],
 ['Europe/Helsinki','2026-10-24T21:00:00Z','2026-10-25T22:00:00Z',25],
 ['America/St_Johns','2026-06-15T02:30:00Z','2026-06-16T02:30:00Z',24],
 ['America/Havana','2026-03-08T05:00:00Z','2026-03-09T04:00:00Z',23,true],
 ['America/Havana','2026-11-01T04:00:00Z','2026-11-02T05:00:00Z',25],
 ['Africa/Cairo','2026-04-23T22:00:00Z','2026-04-24T21:00:00Z',23,true],
 ['Africa/Cairo','2026-10-28T21:00:00Z','2026-10-29T22:00:00Z',25]
];
for(const [zone,a,b,hours,skippedMidnight] of dates){
 const start=Date.parse(a),end=Date.parse(b),label=zone+' '+a;
 test(label+' local day boundaries',()=>{
  for(const now of [start,start+1,start+H,end-1])assert.equal(P.midnight(now,zone),start);
  assert.equal(P.midnight(end,zone),end);
  assert.equal(P.midnight(start+30*H,zone),end);assert.equal((end-start)/H,hours);
  assert(P.midnight(start-1,zone)<start);
 });
 test(label+' constant 1kW elapsed hours',()=>{
  const h=result([home([start-5*M,1000,'W']),grid([start,1,'kW'])],start,end);
  near(h.total.home,hours,1e-10);near(h.total.grid_import,hours,1e-10);assert.equal(h.total.grid_export,0);
  assert.equal(counter(hc([start,100,'kWh'],[end,100+hours]),start,end),hours);
 });
 test(label+' three-hour local axis (wide)',()=>{
  const tm=t=>new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:zone}).format(t);
  const labels=[...P.timeAxis(start,end,36,692,127,tm).matchAll(/>(\d\d:00)<\/text>/g)].map(x=>x[1]);
  assert.deepEqual(labels,[...(skippedMidnight?[]:['00:00']),'03:00','06:00','09:00','12:00','15:00','18:00','21:00']);
 });
}
test('piecewise exact power integral with sign changes',()=>{
 const series=[home([T-H,1000,'W'],[T+H,3,'kW'],[T+2*H,9000,'W']),grid([T,2000,'W'],[T+H,-500,'W'])];
 const x=result(series).total;assert.equal(x.home,4);assert.equal(x.grid_import,2);assert.equal(x.grid_export,.5);
 const rev={...cfg,grid_positive_is:'export'};const y=result(series,T,T+2*H,rev).total;assert.equal(y.grid_import,.5);assert.equal(y.grid_export,2);
});
test('battery charge/discharge sign and mixed units',()=>{
 const c={...cfg,entities:{...cfg.entities,battery_power:'sensor.b'},battery_positive_is:'discharge'};
 const x=result([home([T,2000,'W']),grid([T,1,'kW']),[row('sensor.b',T,1,'kW'),row('sensor.b',T+H,-500,'W')]],T,T+2*H,c).total;
 assert.equal(x.battery_discharge,1);assert.equal(x.battery_charge,.5);
});
test('no changes is valid held power; zero is valid',()=>{assert.equal(total(home([T-H,1000,'W'])),2);assert.equal(total(home([T-H,0,'W'])),0);});
test('missing baseline beyond tolerated 60 seconds still rejected',()=>assert.equal(total(home([T+M+1,1000,'W'])),null));
test('tiny missing midnight baseline integrates observed time only',()=>{
 const x=result([home([T+1,1000,'W'])]);near(x.total.home,(2*H-1)/H,1e-12);assert.equal(x.coverage.home,2*H-1);
});
test('excessive explicit unavailable gap invalidates affected channel only',()=>{
 const x=result([home([T,1000,'W'],[T+M,'unavailable'],[T+2*M+1,1000]),grid([T,500,'W'])]).total;
 assert.equal(x.home,null);near(x.grid_import,1,1e-12);assert.equal(x.grid_export,0);
});
for(const bad of ['unknown','unavailable','',-10,'not a value'])test('invalid/negative home power '+JSON.stringify(bad),()=>assert.equal(total(home([T,1000,'W'],[T+M,bad], [T+2*M+1,1000])),null));
test('wrong unit invalidates interval',()=>assert.equal(total(home([T,1000,'W'],[T+M,1,'kWh'],[T+2*M+1,1000,'W'])),null));
// Both bounds are inclusive, measured over elapsed time and cumulatively
// per channel, including a missing start or end. Never scale observed energy.
const gapRows=(ms,end=2*H,gapStart=1000)=>home([T,1000,'W'],[T+gapStart,'unavailable'],[T+gapStart+ms,1000]);
test('exact 99% early-day boundary, no 1ms rounding allowance',()=>{
 const span=100000;
 const good=result([gapRows(1000)],T,T+span);near(good.total.home,(span-1000)/H,1e-12);assert.equal(good.coverage.home,99000);
 const bad=result([gapRows(1001)],T,T+span);assert.equal(bad.total.home,null);assert.equal(bad.coverage.home,98999);
});
test('exact 60-second total limit; 60.001 seconds rejected even on a long day',()=>{
 const span=12*H;
 near(result([gapRows(60000)],T,T+span).total.home,(span-60000)/H,1e-12);
 assert.equal(result([gapRows(60001)],T,T+span).total.home,null);
});
test('simultaneous percent/absolute boundary is inclusive',()=>{
 const span=6000000;near(result([gapRows(60000)],T,T+span).total.home,(span-60000)/H,1e-12);
 assert.equal(result([gapRows(60001)],T,T+span).total.home,null);
});
test('several gaps are counted together, not each allowed a separate minute',()=>{
 const rows=home([T,1000,'W'],[T+M,'unavailable'],[T+M+20000,1000],[T+3*M,'unknown'],[T+3*M+40000,1000]);
 const x=result([rows]);near(x.total.home,(2*H-60000)/H,1e-12);assert.equal(x.coverage.home,2*H-60000);
 rows.at(-1).last_changed=rows.at(-1).last_updated=iso(T+3*M+40001);assert.equal(result([rows]).total.home,null);
});
test('short trailing interruption omits unknown time; no coverage never becomes zero',()=>{
 const x=result([home([T,1000,'W'],[T+2*H-1802,'unavailable'])]);near(x.total.home,(2*H-1802)/H,1e-12);assert.equal(x.coverage.home,2*H-1802);
 assert.equal(result([home([T,'unavailable','W'])]).total.home,null);
 assert.equal(result([home([T,0,'W'],[T+M,'unavailable'],[T+M+1802,0])]).total.home,0);
});
test('owner-reported 62,714,330ms span / 1,802ms PV gap, aggregate and other channels independent',()=>{
 const span=62714330,missing=1802,observed=span-missing,when=T+H;
 const c={...cfg,phases:3,phase_load_mode:'calculated',phase_grid_positive_is:'export',entities:{...cfg.entities,pv1:'sensor.p1',pv2:'sensor.p2',pv3:'sensor.p3',solar_power:'sensor.s',battery_power:'sensor.b',load_l1:'sensor.l1',inverter_l2:'sensor.i2',grid_l2:'sensor.g2',load_l3:'sensor.l3'}};
 const channels={'sensor.h':1000,'sensor.g':700,'sensor.p1':1000,'sensor.p2':500,'sensor.p3':200,'sensor.b':300,'sensor.l1':400,'sensor.i2':500,'sensor.g2':200,'sensor.l3':300};
 const series=Object.entries(channels).map(([id,v])=>[row(id,T,v,'W'),row(id,when,'unavailable','W'),row(id,when+missing,v,'W')]);series.push([row('sensor.s',T,1700,'W')]);
 const x=result(series,T,T+span,c);for(const [k,w] of Object.entries({home:1000,grid_import:700,grid_export:0,pv1:1000,pv2:500,pv3:200,battery_charge:300,battery_discharge:0,load_l1:400,load_l2:300,load_l3:300})){
  assert.equal(x.coverage[k],observed,k);near(x.total[k],w*observed/3.6e9,1e-10);
 }
 assert.equal(x.coverage.solar,span);near(x.total.solar,1700*span/3.6e9,1e-10);
 const d=P.resolveDailyEnergy({states:{}},c,x,T,T+span);for(const k of ['pv1','pv2','pv3','load_l2']){assert.equal(d.sources[k],'Recorded power estimate');assert.equal(d.values[k],x.total[k]);}
});
test('sign changes across a short gap keep both directional integrals separate',()=>{
 const c={...cfg,entities:{...cfg.entities,battery_power:'sensor.b'}},when=T+H,missing=1802;
 const x=result([grid([T,1000,'W'],[when,'unknown'],[when+missing,-1000]),[row('sensor.b',T,-2000,'W'),row('sensor.b',when,'unavailable','W'),row('sensor.b',when+missing,1000,'W')]],T,T+2*H,c);
 near(x.total.grid_import,1);near(x.total.grid_export,(H-missing)/H,1e-12);near(x.total.battery_discharge,2);near(x.total.battery_charge,(H-missing)/H,1e-12);
});
test('brief invalid reading is omitted, not interpolated or held',()=>{
 const r=result([home([T,1000,'W'],[T+M,-10,'W'],[T+M+1802,2500,'W'])]);
 near(r.total.home,M/H+2.5*(2*H-M-1802)/H,1e-12);
 assert.equal(r.coverage.home,2*H-1802);
});
test('counter validation remains strict for a 1.802s gap and missing baseline',()=>{
 assert.equal(counter(hc([T,100,'kWh'],[T+M,'unavailable'],[T+M+1802,101],[T+2*H,102])),null);
 assert.equal(counter(hc([T+1802,100,'kWh'],[T+2*H,102])),null);
 const h={states:{'sensor.hd':state(4,'kWh',T)}},c={...cfg,daily_entities:{home:'sensor.hd'}},hist=result([home([T,1000,'W'],[T+M,'unavailable'],[T+M+1802,1000]),hc([T,100,'kWh'],[T+2*H,103])],T,T+2*H,c);
 assert.equal(P.resolveDailyEnergy(h,c,hist,T,T+2*H).values.home,4);
 assert.equal(P.resolveDailyEnergy({states:{}},c,hist,T,T+2*H).values.home,3);
});
test('zero length and reversed window do not invent zero',()=>{assert.equal(total(home([T,1000,'W']),T,T),null);assert.equal(total(home([T,1000,'W']),T,T-1),null);});
test('future readings ignored',()=>assert.equal(total(home([T,1000,'W'],[T+3*H,'unavailable'])),2));
test('last_updated reflects a unit change, not earlier last_changed',()=>near(total(home([T,1,'kW'],[T+H,1,'W',T])),1.001,1e-10));
test('out-of-order records inherit units chronologically',()=>assert.equal(total(home([T+H,2000],[T,1000,'W'])),3));
test('malformed timestamp invalidates affected series, other series survives',()=>{
 const rows=home([T,1000,'W'],[T+H,2000]);rows[1].last_updated='bad';rows[1].last_changed='bad';
 const x=result([rows,grid([T,500,'W'])]).total;assert.equal(x.home,null);assert.equal(x.grid_import,1);
});
test('duplicate same instant equivalent units valid',()=>assert.equal(total(home([T,1000,'W'],[T,1,'kW'])),2));
test('duplicate same instant conflicting values create a gap',()=>assert.equal(total(home([T,1000,'W'],[T,2000,'W'])),null));
test('counter delta across kWh/Wh/MWh',()=>near(counter(hc([T,100,'kWh'],[T+H,101000,'Wh'],[T+2*H,.102,'MWh'])),2,1e-9));
test('whole day unchanged counter stays zero',()=>assert.equal(counter(hc([T-H,100,'kWh'])),0));
test('counter baseline at exact midnight after reset valid',()=>assert.equal(counter(hc([T-M,100,'kWh'],[T,0],[T+2*H,3])),3));
test('counter reset after midnight never guessed, even if recovers above original',()=>assert.equal(counter(hc([T,100,'kWh'],[T+M,0],[T+2*H,200])),null));
test('missing counter baseline rejected',()=>assert.equal(counter(hc([T+M,100,'kWh'],[T+H,101])),null));
test('counter gap not interpolated',()=>assert.equal(counter(hc([T,100,'kWh'],[T+M,'unavailable'],[T+2*H,120])),null));
test('counter malformed timestamp invalidates, not silently omitted',()=>{
 const rows=hc([T,100,'kWh'],[T+H,0],[T+2*H,120]);rows[1].last_changed=rows[1].last_updated='bad';assert.equal(counter(rows),null);
});
test('counter conflicting duplicate at same timestamp invalidates',()=>assert.equal(counter(hc([T,100,'kWh'],[T+H,101],[T+H,102],[T+2*H,103])),null));
test('counter duplicate identical allowed',()=>assert.equal(counter(hc([T,100,'kWh'],[T+H,101],[T+H,101],[T+2*H,103])),3));
test('counter reset after end ignored',()=>assert.equal(counter(hc([T,100,'kWh'],[T+2*H,103],[T+3*H,0])),3));
test('counter negative or overflow rejected',()=>{assert.equal(counter(hc([T,100,'kWh'],[T+H,-1])),null);assert.equal(counter(hc([T,.1,'MWh'],[T+H,1e308])),null);});
test('counter and power fallback independent of grid and phase hardware',()=>{
 const x=result([hc([T,100,'kWh'],[T+M,0],[T+H,101]),home([T,1000,'W']),grid([T,1000,'W'])]);
 assert.equal(x.counters.home,undefined);assert.equal(x.total.home,2);
 const resolved=P.resolveDailyEnergy({states:{}},cfg,x,T);assert.equal(resolved.values.home,2);assert.equal(resolved.sources.home,'Recorded power estimate');
});
const nativeCfg={...cfg,daily_entities:{home:'sensor.hd',grid_import:'sensor.gd'}};
test('positive native daily from previous local day is not today',()=>{
 const h={states:{'sensor.hd':state(9,'kWh',T-M)}},x=P.resolveDailyEnergy(h,nativeCfg,{counters:{home:2},total:{home:3}},T);
 assert.equal(x.values.home,2);assert.equal(x.sources.home,'Cumulative energy history');
});
test('valid native zero may persist unchanged across midnight; missing timestamp compatibility',()=>{
 for(const st of [state(0,'kWh',T-M),state(0,'kWh'),state(5,'kWh',T+M)])assert.equal(P.resolveDailyEnergy({states:{'sensor.hd':st}},nativeCfg,{counters:{home:2}},T).values.home,+st.state);
});
test('future native state invalid; overflowing native unit falls back',()=>{
 for(const st of [state(5,'kWh',T+3*H),state(1e308,'MWh',T+M)]){
  const x=P.resolveDailyEnergy({states:{'sensor.hd':st}},nativeCfg,{counters:{home:2}},T,T+2*H);assert.equal(x.values.home,2);
 }
});
test('invalid nonfinite history period fails closed',()=>{for(const [a,b] of [[NaN,T+H],[T,NaN],[-Infinity,T],[T,Infinity]])assert.equal(total(home([T,1000,'W']),a,b),null);});
test('nonfinite converted power and nonnumeric live state rejected',()=>{
 for(const st of [state(1e308,'kW'),{state:true,attributes:{unit_of_measurement:'W'}}]){
  assert.equal(P.readings({states:{'sensor.h':st}},cfg).house_load,null);
 }
});
test('unsupported or malformed native timestamp falls back if explicitly bad',()=>{
 const h={states:{'sensor.hd':{...state(9,'kWh'),last_changed:'bad',last_updated:'bad'}}};
 assert.equal(P.resolveDailyEnergy(h,nativeCfg,{counters:{home:2}},T,T+H).values.home,2);
 h.states['sensor.hd']={...state(9,'kWh',T-M),last_changed:'bad'};
 assert.equal(P.resolveDailyEnergy(h,nativeCfg,{counters:{home:2}},T,T+H).values.home,2);
});
test('attribute refresh is not proof that a previous-day native positive changed',()=>{
 const h={states:{'sensor.hd':{...state(9,'kWh',T-M),last_updated:iso(T+M)}}};
 assert.equal(P.resolveDailyEnergy(h,nativeCfg,{counters:{home:2}},T,T+H).values.home,2);
});
test('same physical counter reading with different units is not a reset',()=>{
 const a=1.003,b=.001003;near(counter(hc([T,b,'MWh'],[T+H,a,'kWh'],[T+2*H,2.003,'kWh'])),1,1e-10);
});
// Deterministic irregular segments; expected energies are derived from explicit
// segment lengths and signed kW before constructing history records.
let seed=732;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
for(let trial=0;trial<100;trial++)test('analytic irregular power profile '+trial,()=>{
 const c={...cfg,entities:{...cfg.entities,battery_power:'sensor.b'},grid_positive_is:trial%2?'export':'import',battery_positive_is:trial%3?'charge':'discharge'};
 let t=T,expected={home:0,grid_import:0,grid_export:0,battery_charge:0,battery_discharge:0},h=[],g=[],b=[];
 for(let j=0;j<15;j++){
  const hm=(rng()%5000)/1000,gr=((rng()%8001)-4000)/1000,bt=((rng()%6001)-3000)/1000,ms=(rng()%2000000)+1,hr=ms/H;
  expected.home+=hm*hr;expected.grid_import+=Math.max(gr,0)*hr;expected.grid_export+=Math.max(-gr,0)*hr;expected.battery_charge+=Math.max(bt,0)*hr;expected.battery_discharge+=Math.max(-bt,0)*hr;
  const u=j%2?'kW':'W',factor=j%2?1:1000;
  h.push(row('sensor.h',t,hm*factor,u));g.push(row('sensor.g',t,gr*factor*(c.grid_positive_is==='export'?-1:1),u));b.push(row('sensor.b',t,bt*factor*(c.battery_positive_is==='discharge'?-1:1),u));t+=ms;
 }
 const x=result([h,g,b],T,t,c).total;for(const k of Object.keys(expected))near(x[k],expected[k],1e-8);
});
async function run(){
 const oldNow=Date.now;let now=T+2*H;Date.now=()=>now;
 try{
  const f=(start,end)=>[home([start,1000,'W']),grid([start,1000,'W']),hc([start,100,'kWh'],[end,100+(end-start)/H])];
  const build=(conf=cfg,zone='UTC',api)=>{const c=newCard();for(const k of ['refreshHistory','ensureMinimalHistory'])c[k]=EnergyTopologyCard.prototype[k];c.setConfig(conf);c.hass={states:{'sensor.h':state(1000,'W'),'sensor.g':state(1000,'W')},config:{time_zone:zone},callApi:api};c.view='today';c.update();return c;};
  const unpack=path=>{const url=new URL(path,'https://fixture.invalid');return [Date.parse(decodeURIComponent(url.pathname.split('/').at(-1))),Date.parse(url.searchParams.get('end_time'))];};
  for(const [zone,a,b,hours] of dates)await asyncTest(zone+' actual request starts at HA local midnight',async()=>{
   const day=Date.parse(a);now=Date.parse(b)-M;let req;
   const c=build(cfg,zone,async(method,path)=>{req=unpack(path);return f(...req);});
   await wait(()=>!c.historyRequest);assert.deepEqual(req,[day,now]);near(c.fcActual('home'),hours-1/60);assert.equal(c.dailySnapshot().sources.home,'Cumulative energy history');
  });
  await asyncTest('midnight rollover ignores in-flight previous-day response',async()=>{
   now=T+D-M;const pending=[];const c=build(cfg,'UTC',(m,p)=>new Promise(resolve=>pending.push({resolve,bounds:unpack(p)})));
   await wait(()=>pending.length===1);const before=pending[0];now=T+D+M;c.update();await wait(()=>pending.length===2);
   assert.equal(c.fcActual('home'),null);before.resolve(f(...before.bounds));await Promise.resolve();await Promise.resolve();assert.equal(c.fcActual('home'),null);
   pending[1].resolve(f(...pending[1].bounds));await wait(()=>!c.historyRequest);near(c.fcActual('home'),1/60);
  });
  await asyncTest('failed refresh discards stale history and native recovery clears error',async()=>{
   now=T+H;let reject=false;const c=build(nativeCfg,'UTC',async(m,p)=>{if(reject)throw Error('Recorder offline');return f(...unpack(p));});
   await wait(()=>!c.historyRequest);assert.equal(c.fcActual('home'),1);reject=true;now+=3*M;c.update();await wait(()=>!c.historyRequest);
   assert.equal(c.fcActual('home'),null);assert.match(c.historyError,/History unavailable/);
   c.h.states['sensor.hd']=state(1.25,'kWh',now);c.h.states['sensor.gd']=state(1.25,'kWh',now);c.update();
   assert.equal(c.fcActual('home'),1.25);assert.equal(c.historyError,null);assert(!c.dailyDiagnostics.some(v=>v.includes('History unavailable')));
  });
  await asyncTest('stale pending history cannot masquerade as current',async()=>{
   now=T+H;let hold=false,finish;const c=build(cfg,'UTC',async(m,p)=>{const bounds=unpack(p);return hold?new Promise(r=>{finish=()=>r(f(...bounds));}):f(...bounds);});
   await wait(()=>!c.historyRequest);assert.equal(c.fcActual('home'),1);hold=true;now+=6*M;c.update();await wait(()=>!!finish);assert.equal(c.fcActual('home'),null);finish();await wait(()=>!c.historyRequest);near(c.fcActual('home'),1.1);
  });
  await asyncTest('backward clock correction clears future cache and request throttle',async()=>{
   now=T+3*H;let req;const c=build(cfg,'UTC',async(m,p)=>{req=unpack(p);return f(...req);});
   await wait(()=>!c.historyRequest);assert.equal(c.fcActual('home'),3);
   now=T+H;c.update();await wait(()=>!c.historyRequest);assert.deepEqual(req,[T,now]);assert.equal(c.fcActual('home'),1);
  });
  await asyncTest('exact midnight without native daily counters does not fetch empty interval',async()=>{
   now=T;let calls=0;const c=build(cfg,'UTC',async(m,p)=>{calls++;return f(...unpack(p));});await wait(()=>!c.historyRequest);assert.equal(calls,0);assert.equal(c.fcActual('home'),null);
   now=T+M;c.update();await wait(()=>!c.historyRequest);near(c.fcActual('home'),1/60);
  });
  await asyncTest('chart history normalises time and wrong units, preserving known gaps',async()=>{
   now=T+2*H;const c=newCard();c.setConfig(cfg);c.hass={states:{'sensor.h':state(1,'kW')},config:{time_zone:'UTC'},callApi:async()=>[home([T,1,'kW'],[T+H,1,'W',T],[T+H+M,80,'%'],[T+H+2*M,1,'kW'])]};
   const chart=c.powerHistory(c.powerSpec('home'),T,now);await wait(()=>!chart.pending);
   assert.deepEqual(JSON.parse(JSON.stringify(chart.points.get('sensor.h'))),[[T,1],[T+H,.001],[T+H+M,null],[T+H+2*M,1]]);
  });
  await asyncTest('incremental chart request without coverage does not hold old power across missing tail',async()=>{
   now=T+H;let missing=false;const c=newCard();c.setConfig(cfg);c.hass={states:{'sensor.h':state(1,'kW')},callApi:async()=>missing?[]:[home([T,1,'kW'])]};
   const chart=c.powerHistory(c.powerSpec('home'),T,now);await wait(()=>!chart.pending);missing=true;now+=3*M;
   const again=c.powerHistory(c.powerSpec('home'),T,now);await wait(()=>!again.pending);
   assert.deepEqual(JSON.parse(JSON.stringify(again.points.get('sensor.h'))),[[T,1],[T+H-5*M,null]]);
  });
  await asyncTest('timezone change during pending local-day request invalidates old snapshot',async()=>{
   now=T+2*H;const pending=[];const c=build(cfg,'UTC',(m,p)=>new Promise(resolve=>pending.push({resolve,bounds:unpack(p)})));
   await wait(()=>pending.length===1);c.h.config.time_zone='America/New_York';c.update();await wait(()=>pending.length===2);
   assert.equal(pending[1].bounds[0],T-20*H);
   pending[0].resolve(f(...pending[0].bounds));await Promise.resolve();await Promise.resolve();assert.equal(c.fcActual('home'),null);
   pending[1].resolve(f(...pending[1].bounds));await wait(()=>!c.historyRequest);assert.equal(c.fcActual('home'),22);
  });
  await asyncTest('negative Home history is an invalid gap rather than averaged away',async()=>{
   now=T+H;const c=newCard();c.setConfig(cfg);c.hass={states:{'sensor.h':state(1,'kW')},callApi:async()=>[home([T,1,'kW'],[T+M,-1,'kW'],[T+2*M,1,'kW'])]};
   const chart=c.powerHistory(c.powerSpec('home'),T,now);await wait(()=>!chart.pending);
   assert.deepEqual(JSON.parse(JSON.stringify(chart.points.get('sensor.h'))),[[T,1],[T+M,null],[T+2*M,1]]);
  });
  // Real Lab options, real async Recorder and Today/node source parity.
  const {representative,actual}=require('./combined-matrix-test.js');
  const base=representative.find(x=>x.id==='grid-only').options;
  for(const [historyCase,daily,expected] of [
   ['counter-reset','cumulative','Recorded power estimate'],
   ['missing-baseline','cumulative','Recorded power estimate'],
   ['power-gap','history','History unavailable'],
   ['power-gap','cumulative','Cumulative energy history'],
   ['reset-and-gap','cumulative','History unavailable'],
   ['stale-native','both','Cumulative energy history'],
   ['stale-native','native','Recorded power estimate']
  ])await asyncTest('Lab '+historyCase+'/'+daily,async()=>{
   const f=window.LabFixtures.create({...base,daily,historyCase});now=f.now;
   const reference=window.LabFixtures.create({...base,daily:'native'});
   const c=newCard();for(const k of ['ensureMinimalHistory','refreshHistory'])c[k]=EnergyTopologyCard.prototype[k];c.setConfig(f.cfg);c.hass=f.hass;c.view='today';c.update();
   await wait(()=>!c.historyRequest);const snap=c.dailySnapshot();assert.equal(snap.sources.home,expected);
   if(expected==='History unavailable')assert.equal(c.fcActual('home'),null);else near(c.fcActual('home'),actual(reference,'home'),.0001);
   assert.notEqual(snap.values.grid_import,null);assert.equal(c.actualLabel('home',snap.values.home),c.nodes.home.querySelector('.power').textContent);
  });
  // The owner's manual configuration used native aggregate Solar, with
  // individual strings supplied only as recorded power. Test the actual
  // history request and Today node, including the existing ≈ label.
  for(const [historyCase,gap,accepted] of [['pv-short-gap',1802,true],['pv-long-gap',60001,false]])await asyncTest('Lab manual PV '+historyCase,async()=>{
   const options={...representative.find(x=>x.id==='reference-full').options,setupMode:'manual',pv:'2',solar:true,daily:'native',historyCase},f=window.LabFixtures.create(options);now=f.now;
   const c=newCard();for(const k of ['ensureMinimalHistory','refreshHistory'])c[k]=EnergyTopologyCard.prototype[k];c.setConfig(f.cfg);c.hass=f.hass;c.view='today';c.update();
   await wait(()=>!c.historyRequest);const snap=c.dailySnapshot();assert.equal(snap.sources.solar,'Daily energy counter');near(snap.values.solar,actual(f,'solar'),.0001);
   for(const k of ['pv1','pv2']){
    assert.equal(c.history.duration-c.history.coverage[k],gap);assert.equal(snap.sources[k],accepted?'Recorded power estimate':'History unavailable');
    if(accepted){assert(snap.values[k]>0);assert.match(c.nodes[k].querySelector('.power').textContent,/≈/);assert(snap.values[k]<actual(f,k)+.0001);}
    else{assert.equal(snap.values[k],null);assert.equal(c.nodes[k].querySelector('.power').textContent,'—');}
   }
   assert.equal(c.historyError,null);
  });
 }finally{Date.now=oldNow;}
 console.log('History robustness:',pass,'passed,',fail,'failed.');
 for(const e of failures)console.log('FAIL:',e);
 if(fail)process.exitCode=1;
}
run().catch(e=>{console.error(e);process.exitCode=1;});
