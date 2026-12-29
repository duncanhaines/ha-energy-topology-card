'use strict';
const assert=require('node:assert/strict');
const {load}=require('./test-support/test-loader.cjs');
global.window={};require('./fixtures.js');
const F=window.LabFixtures,{representative}=require('./matrix-cases.js');
const plain=x=>JSON.parse(JSON.stringify(x)),near=(a,b,tol=1e-7)=>assert(Number.isFinite(a)&&Math.abs(a-b)<tol,`${a} versus ${b}`);
let checks=0,timerId=0;const timers=new Map();
const ctx=load({window:{addEventListener(){},removeEventListener(){}},setTimeout(fn){timers.set(++timerId,fn);return timerId;},clearTimeout(id){timers.delete(id);},setInterval(){return ++timerId;},clearInterval(){},requestAnimationFrame(){return ++timerId;},cancelAnimationFrame(){}});
const {dashboardSources:sources,dashboardMetadata:metadata,dashboardStatistic:stat,dashboardValues:values,midnight,EnergyTopologyCard:Card}=ctx.testing;
function test(name,fn){fn();console.log('PASS '+name);checks++;}
const make=(options={})=>F.create({...representative[0].options,solar:true,battery:true,soc:true,setupMode:'discovery',...options});
const raw={type:'custom:ha-energy-topology-card'},f=make(),d=sources(f.prefs,f.hass,f.info),grid=x=>x.prefs.energy_sources[0],battery=x=>x.prefs.energy_sources.find(r=>r.type==='battery');
const day=f.day,step=300000,now=day+3*step;
const ref={factor:1,energy:true,period:'5minute'};
const rows=(sum=[100,102,103,103],start=day-step,interval=step)=>sum.map((n,i)=>({start:start+i*interval,end:start+(i+1)*interval,sum:n}));
test('anonymized owner-shaped preferences plus authoritative generated cost mapping',()=>{
 assert.deepEqual(Object.keys(d.energy).sort(),['battery_charge','battery_discharge','grid_export','grid_import','home','solar']);
 assert.equal(d.energy.battery_charge[0],'sensor.demo_charge_daily');assert.equal(d.energy.battery_discharge[0],'sensor.demo_discharge_daily');
 assert.equal(d.costs.import_cost,'sensor.demo_import_daily_cost');assert.equal(d.costs.export_credit,'sensor.demo_export_daily_compensation');
 assert.equal(d.config.battery.capacity_kwh,11.6);assert.equal(d.config.cost_entities.import_rate,'sensor.demo_discovery_import_rate');
 assert(!d.config.predbat&&!d.config.octopus&&!d.config.daily_entities&&!d.config.cumulative_entities);
 const before=JSON.stringify(f.prefs);sources(f.prefs,f.hass,f.info);assert.equal(JSON.stringify(f.prefs),before);
});
test('legacy and resource schema parity and absent hardware',()=>{
 const x=make({discoveryCase:'resource-schema'});assert.deepEqual(plain(sources(x.prefs,x.hass,x.info)),plain(d));
 for(const solar of [false,true])for(const battery of [false,true]){
  const q=make({solar,battery,soc:battery}),s=sources(q.prefs,q.hass,q.info);
  assert.equal(!!s.energy.solar,solar);assert.equal(!!s.energy.battery_charge,battery);assert.equal(!!s.config.battery,battery);
  assert.equal(!!s.energy.grid_export,solar||battery);
 }
});
test('explicit cost wins, no guessed suffix, reject duplicated and overlapping refs',()=>{
 const x=make();grid(x).stat_cost='demo:cost';let s=sources(x.prefs,x.hass,x.info);assert.equal(s.costs.import_cost,'demo:cost');
 s=sources(x.prefs,x.hass,null);assert.equal(s.costs.import_cost,'demo:cost');assert.equal(s.costs.export_credit,undefined);
 delete grid(x).stat_cost;s=sources(x.prefs,x.hass,null);assert.deepEqual(plain(s.costs),{});
 grid(x).stat_cost=grid(x).stat_energy_from;s=sources(x.prefs,x.hass,x.info);assert.equal(s.costs.import_cost,undefined);
 grid(x).stat_cost=grid(x).stat_compensation='demo:same_cost';s=sources(x.prefs,x.hass,x.info);assert.deepEqual(plain(s.costs),{});
 x.prefs.energy_sources.find(s=>s.type==='home').stat_energy_to=grid(x).stat_energy_from;
 s=sources(x.prefs,x.hass,x.info);assert.equal(s.energy.home,undefined);assert.equal(s.energy.grid_import,undefined);
});
test('directional battery complete sets only; repeated or incomplete directions rejected',()=>{
 const x=make(),b=battery(x);delete b.stat_energy_to;delete b.stat_energy_from;
 b.stat_energy_from_grid='sensor.from_grid';b.stat_energy_from_solar='sensor.from_solar';b.stat_energy_to_home='sensor.to_home';
 let s=sources(x.prefs,x.hass,x.info);assert.deepEqual(plain(s.energy.battery_charge),['sensor.from_grid','sensor.from_solar']);
 assert.deepEqual(plain(s.energy.battery_discharge),['sensor.to_home']);
 b.stat_energy_from_solar=b.stat_energy_from_grid;s=sources(x.prefs,x.hass,x.info);assert.equal(s.energy.battery_charge,undefined);
 delete b.stat_energy_to_home;s=sources(x.prefs,x.hass,x.info);assert.equal(s.energy.battery_charge,undefined);
});
test('fixed zero, negative current and native currency, conflicting/invalid prices rejected',()=>{
 const x=make({discoveryCase:'fixed-rates'}),s=sources(x.prefs,x.hass,x.info);assert.equal(s.config.tariffs.export.fixed_rate,0);assert.equal(s.config.tariffs.import.unit,'GBP/kWh');
 const eur=make({discoveryCase:'international-eur'});assert.equal(eur.hass.config.currency,'EUR');assert.equal(sources(eur.prefs,eur.hass,eur.info).config.cost_entities.import_rate,'sensor.demo_discovery_import_rate');
 const y=make();grid(y).number_energy_price=0;assert.equal(sources(y.prefs,y.hass,y.info).config.cost_entities.import_rate,undefined);
 delete grid(y).number_energy_price;y.states[grid(y).entity_energy_price].attributes.unit_of_measurement='USD/kWh';assert.equal(sources(y.prefs,y.hass,y.info).config.cost_entities.import_rate,undefined);
 y.hass.config.currency=undefined;assert.deepEqual(plain(sources(y.prefs,y.hass,y.info).costs),{});
});
test('configured capacity entity and no inferred reserve; missing capacity independent',()=>{
 const x=make({discoveryCase:'capacity-entity'}),s=sources(x.prefs,x.hass,x.info);assert.deepEqual(plain(s.config.battery),{capacity_entity:'sensor.demo_discovery_capacity'});
 const y=make({discoveryCase:'no-capacity'});assert.equal(sources(y.prefs,y.hass,y.info).config.battery,undefined);
 battery(y).capacity=-1;assert.equal(sources(y.prefs,y.hass,y.info).config.battery,undefined);
});
test('sum metadata, units, currency, external statistic IDs, duplicate invalid metadata',()=>{
 const id=d.energy.home[0],cost=d.costs.import_cost;
 const m=(id,unit,extra={})=>({statistic_id:id,has_sum:true,display_unit_of_measurement:unit,statistics_unit_of_measurement:unit,...extra});
 assert.equal(metadata([m(id,'Wh',{unit_class:'energy'})],d,f.hass).get(id).factor,.001);
 assert.equal(metadata([m(id,'MWh',{unit_class:'energy'})],d,f.hass).get(id).factor,1000);
 assert.equal(metadata([m(id,'W'),m(cost,'USD')],d,f.hass).size,0);
 assert.equal(metadata([m(id,'kWh',{has_sum:false})],d,f.hass).size,0);
 assert.equal(metadata([m(id,'kWh'),m(id,'kWh')],d,f.hass).size,0);
 assert.equal(metadata([m(id,'Wh',{unit_class:'energy',statistics_unit_of_measurement:'kWh'})],d,f.hass).get(id).factor,.001);
 assert.equal(metadata([m(cost,'p',{statistics_unit_of_measurement:'GBP'})],d,f.hass).size,0);
 const x=make({discoveryCase:'external-statistics'}),s=sources(x.prefs,x.hass,x.info);assert.equal(s.energy.home[0],'demo:home_energy');assert.equal(metadata([m('demo:home_energy','kWh')],s,x.hass).get('demo:home_energy').period,'hour');
});
test('reset-normalized sums, zero, signed money and incompatible energy decrease',()=>{
 near(stat(rows(),ref,day,now).value,3);
 near(stat(rows([100,100,100,100]),ref,day,now).value,0);
 near(stat(rows([200,199,198.5,199]),{...ref,energy:false},day,now).value,-1);
 assert.equal(stat(rows([100,101,99,100]),ref,day,now),null);
 near(stat(rows(),{...ref,factor:.001},day,now).value,.003);
});
test('no boundary, gap, stale, duplicate, missing sum or future-only record',()=>{
 assert.equal(stat(rows().slice(1),ref,day,now),null);
 assert.equal(stat(rows().filter((_,i)=>i!==2),ref,day,now),null);
 assert.equal(stat(rows(),ref,day,now+4*step),null);
 assert.equal(stat([...rows(),rows()[2]],ref,day,now),null);
 assert.equal(stat(rows([100,102,null,103]),ref,day,now),null);
 assert.equal(stat(rows(),ref,day,day),null);
});
test('DST and external-hour boundary validation',()=>{
 for(const t of ['2026-03-29T13:00:00Z','2026-10-25T13:00:00Z']){
  const d=midnight(Date.parse(t),'Europe/London');near(stat(rows([500,501,503,505],d-step),ref,d,d+3*step).value,5);
 }
 const h=3600000;
 near(stat(rows([900,901,902],day-h,h),{...ref,period:'hour'},day,day+2*h).value,2);
 assert.equal(stat(rows([900,901,902],day-h,h),{...ref,period:'hour'},day+step,day+2*h),null);
});
test('complete directional aggregate, cutoff coherence, expiry and day changes',()=>{
 const id1='sensor.a',id2='sensor.b';
 const meta=new Map([[id1,ref],[id2,ref]]),data={zone:f.hass.config.time_zone,h:f.hass,refs:{energy:{battery_charge:[id1,id2]},costs:{}},meta,result:{day,at:now,records:new Map([[id1,{value:1,end:now}],[id2,{value:2,end:now}]])}};
 assert.equal(values(data,day,now).values.battery_charge,3);
 data.result.records.get(id2).end-=step;assert.equal(values(data,day,now).values.battery_charge,undefined);
 assert.deepEqual(plain(values(data,day+86400000,now+86400000).values),{});
});
function card(){
 const c=new Card();c.shadowRoot.querySelector=()=>null;c.build=function(){this.builds=(this.builds||0)+1;};c.update=function(){this.updates=(this.updates||0)+1;};c.restore=()=>{};return c;
}
const flush=()=>new Promise(setImmediate);
async function settle(){for(let i=0;i<3;i++)await flush();}
const wsCalls=x=>x.requests.filter(r=>r.kind==='WS').map(r=>JSON.parse(r.request));
async function ready(x){
 Date.now=()=>x.now;const c=card();c.setConfig(raw);c.hass=x.hass;c.connectedCallback();await settle();
 assert.equal(c._setupState,'ready');assert(c._dashboard.ready);assert.equal(c.builds,1);return c;
}
async function today(c,x){c.view='today';c.dailySnapshot();await settle();return c.dailySnapshot();}
async function lifecycle(){
 const old=Date.now;
 try{
  for(const discoveryCase of ['normal','lifetime-counters','resource-schema','mixed-stat-units','fixed-rates','negative-rates','international-eur','explicit-costs','capacity-entity','no-capacity']){
   const x=make({discoveryCase}),c=await ready(x);
   assert.equal(wsCalls(x).filter(q=>q.type==='recorder/statistics_during_period').length,0);
   const t=await today(c,x);for(const [k,ids] of Object.entries(c._dashboard.refs.energy)){
    const m=x.measurements.get(ids[0]);near(t.values[k],m.total/(m.unit==='Wh'?1000:1));assert.equal(t.sources[k],'Energy Dashboard statistics');
   }
   assert.equal(c.fcActual('home'),t.values.home);
   const model=c.costModel();near(model.actual.import,x.measurements.get(model.ids.import_cost).total);near(model.actual.export,x.measurements.get(model.ids.export_credit).total);
   assert.equal(model.actual.standing,null);assert.equal(model.import.intervals.length,0);assert.equal(model.export.intervals.length,0);
   if(discoveryCase==='negative-rates'){near(model.actual.import,-.65);near(model.import.current,-.042);assert.equal(model.export.current,0);}
   if(discoveryCase==='fixed-rates'){assert(model.import.fixedConfigured);assert.equal(model.export.fixed,0);}
   assert.equal(c.batteryInputs().reserve,null);
   if(discoveryCase==='no-capacity')assert.equal(c.batteryInputs().cap,null);
   else {near(c.batteryInputs().cap,11.6);assert.match(c.batterySummary(66),/Configured usable capacity/);assert(!c.batterySummary(66).includes('Available energy'));}
   // Repeated hass/view updates do not repeat preference/info/metadata or statistics.
   for(let i=0;i<5;i++){c.hass=x.hass;c.dailySnapshot();}
   await settle();const calls=wsCalls(x);assert.equal(calls.filter(q=>q.type==='energy/get_prefs').length,1);assert.equal(calls.filter(q=>q.type==='recorder/statistics_during_period').length,1);
   assert(calls.every(q=>['energy/get_prefs','energy/info','recorder/get_statistics_metadata','recorder/list_statistic_ids','recorder/statistics_during_period'].includes(q.type)));
   c.disconnectedCallback();console.log('PASS lifecycle + actual calculation '+discoveryCase);checks++;
  }
  for(const discoveryCase of ['missing-statistics','partial-statistics','no-cost-info','external-statistics']){
   const x=make({discoveryCase}),c=await ready(x),t=await today(c,x);
   if(discoveryCase==='missing-statistics'||discoveryCase==='partial-statistics'){assert.equal(t.values.home,null);c.history={start:x.day,end:x.now,total:{home:8.1}};const fallback=c.dailySnapshot();near(fallback.values.home,8.1);assert.equal(fallback.sources.home,'Recorded power estimate');}
   if(discoveryCase==='no-cost-info'){assert.equal(c.costModel().actual.import,null);assert.equal(c.costAvailability().importTariff,true);}
   if(discoveryCase==='external-statistics'){assert(t.values.home>0);assert(t.statisticEnds.home<=x.now);assert(wsCalls(x).some(q=>q.period==='hour'));}
   assert(Number.isFinite(t.values.grid_import));c.disconnectedCallback();checks++;console.log('PASS optional data failure/coverage '+discoveryCase);
  }
  const x=make({recorder:false}),c=await ready(x);const t=await today(c,x);
  assert.equal(t.values.grid_import,null);assert.equal(c.costModel().actual.import,null);assert(c.costAvailability().importTariff);assert.equal(c._setupState,'ready');c.disconnectedCallback();
  // Late optional results cannot overwrite manual card. Actual lifecycle test
  // with a deliberately pending stats response.
  const p=make(),cc=await ready(p);let done;const pending=new Promise(r=>done=r),orig=p.hass.callWS;p.hass.callWS=q=>q.type==='recorder/statistics_during_period'?pending:orig(q);
  cc.view='today';cc.dailySnapshot();await settle();const oldConfig=cc.cfg;cc.setConfig({type:raw.type,entities:{grid_power:'sensor.demo_grid_power',house_load:'sensor.demo_house_load'}});done({});await settle();assert.equal(cc._dashboard,null);assert.notEqual(cc.cfg,oldConfig);assert.equal(cc.cfg.battery,undefined);cc.disconnectedCallback();
  console.log('PASS Recorder disabled and manual switch while optional data pending');checks++;
  // Real production renderer + DOM doubles from inherited hardware matrix. Use
  // the populated actual discovery state, not fabricated display values.
  const z=make(),real=await ready(z),snap=await today(real,z);
  const {newCard,text,EnergyTopologyCard}=require('./combined-matrix-test.js'),rendered=newCard();
  rendered.setConfig(real.cfg);rendered.hass=z.hass;rendered._dashboard=real._dashboard;rendered.view='today';rendered.update();
  assert(text(rendered,'solar').includes(snap.values.solar.toFixed(2)));assert(!text(rendered,'solar').includes('≈'));
  assert(text(rendered,'grid_import').includes(snap.values.grid_import.toFixed(2)));assert(text(rendered,'battery').includes(snap.values.battery_discharge.toFixed(2)));
  const panel=rendered.q('.costs');panel.querySelectorAll=()=>[];panel.clientWidth=380;rendered.view='costs';EnergyTopologyCard.prototype.updateCosts.call(rendered);await settle();EnergyTopologyCard.prototype.updateCosts.call(rendered);
  assert.match(panel.innerHTML,/Today's costs/);assert.match(panel.innerHTML,/Energy costs only/);assert(!panel.innerHTML.includes('Expected net cost'));assert.match(panel.innerHTML,/Current import/);
  assert.match(rendered.batteryDailySummary(),new RegExp(snap.values.battery_charge.toFixed(2).replace('.','\\.')));
  const importId=real._dashboard.refs.energy.grid_import[0];
  real._dashboard.result.records.get(importId).end-=step;
  rendered.view='today';rendered.update();assert.equal(rendered.lastMix,null);assert.match(rendered.nodes.grid_import.title,/Exchange share unavailable/);
  real.disconnectedCallback();console.log('PASS actual Today node, Battery detail and Costs panel rendering using DOM doubles; unequal cut-offs suppress mix');checks++;
  const y=make(),origWS=y.hass.callWS;let rejected=false;y.hass.callWS=q=>{if(q.type==='recorder/get_statistics_metadata'){rejected=true;return Promise.reject(Error('older HA'));}return origWS(q);};
  const older=await ready(y);assert(rejected);assert(wsCalls(y).some(q=>q.type==='recorder/list_statistic_ids'));assert(Number.isFinite((await today(older,y)).values.home));
  Date.now=()=>y.now+86400000;const next=older.dailySnapshot();assert.equal(next.values.home,null);older.disconnectedCallback();await settle();console.log('PASS metadata API fallback and midnight invalidation');checks++;

 }finally{Date.now=old;}
 console.log('PASS '+checks+' v0.8b discovery groups (exact production bundle, DOM/timer doubles).');
}
lifecycle().catch(e=>{console.error(e);process.exitCode=1;});
