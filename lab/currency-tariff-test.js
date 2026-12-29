/* v0.7.3c: normalized units, currencies, palette, and real Cost rendering.
   DOM doubles; not browser assertions. */
'use strict';
const assert=require('node:assert/strict');
const {newCard,production,representative}=require('./combined-matrix-test.js');
const {normalizeConfig,costCurrency,moneyFactor,costRateFactor,scaledCost,costColor,costPresentation,COST_COLOUR_STEPS:steps}=production;
const day=Date.parse('2026-06-15T00:00Z'),now=day+13.5*3600000,slot=1800000,iso=t=>new Date(t).toISOString(),base={entities:{grid_power:'sensor.g',house_load:'sensor.h'}},hybrid={entities:{...base.entities,solar_power:'sensor.pv'}};
const state=(v,u,attrs={})=>({state:String(v),attributes:{unit_of_measurement:u,...attrs},last_updated:iso(now)});
const testCases=[],test=(n,f)=>testCases.push([n,f]),near=(a,b)=>assert(Math.abs(a-b)<1e-9,JSON.stringify([a,b]));
const palette=['#285b9e','#488fc2','#369b75','#65ad64','#a5bd52','#e0c545','#edb32c','#ef9900','#e97632','#df5555','#e35179','#df6498','#9264bf'];
const configCost={...hybrid,cost_entities:{import_cost:'sensor.i',export_credit:'sensor.e',standing:'sensor.s',import_rate:'sensor.r',export_rate:'sensor.x'}};
const series=(rate,start=day)=>Array.from({length:48},(_,i)=>({a:iso(start+i*slot),b:iso(start+(i+1)*slot),r:rate}));
const spec=(unit,id='sensor.series')=>({entity:id,attribute:'rates',start_field:'a',end_field:'b',rate_field:'r',unit});
const rows=(v)=>Array.from({length:36},(_,i)=>({start:day+(i-36)*86400000,change:v,mean:v,min:v,max:v}));
function make(cfg={},states={},currency='GBP',history={},hass){
 const c=newCard(),requests=[];c.setConfig({...base,...cfg});
 c.hass=hass||{states:{'sensor.g':state(500,'W'),'sensor.h':state(1000,'W'),'sensor.pv':state(500,'W'),...states},config:{time_zone:'UTC',currency},callApi:async(m,p)=>{requests.push(p);return [];},callWS:async q=>{requests.push(q);return history;}};
 const panel=c.q('.costs');panel.querySelectorAll=()=>[];panel.clientWidth=380;
 return {c,panel,requests};
}
const html=x=>{x.c.updateCosts();return x.panel.innerHTML;};
const has=(s,...v)=>v.forEach(x=>assert(s.includes(x),x+' absent')),not=(s,...v)=>v.forEach(x=>assert(!s.includes(x),x+' present'));
const settled=async c=>{for(let i=0;i<100&&(c._costStatsToken||c._costRawToken||c._costExportRawToken);i++)await new Promise(r=>setTimeout(r,1));assert(!c._costStatsToken&&!c._costRawToken&&!c._costExportRawToken);};
const statIds=x=>x.requests.filter(r=>r?.type==='recorder/statistics_during_period').map(r=>Array.from(r.statistic_ids));
for(const [code,step] of Object.entries(steps))test(code+' all 13 colours and every inclusive threshold',()=>{
 assert.equal(costColor(-step,step),palette[0]);assert.equal(costColor(0,step),palette[1]);
 assert.equal(costColor(step/2,step),palette[2]);
 for(let i=1;i<=10;i++){
  assert.equal(costColor(Number((i*step).toPrecision(12)),step),palette[i+1]);
  assert.equal(costColor((i+.0001)*step,step),palette[i+2]);
 }
 assert.equal(costColor(step*12,step),palette[12]);
 assert.notEqual(costColor(null,step),palette[1]);
});
test('palette no preset has neutral positives, negative/zero still distinct; custom preset enables full range',()=>{
 assert.equal(costColor(.2,undefined),'currentColor');assert.equal(costColor(-.2,undefined),palette[0]);assert.equal(costColor(0,undefined),palette[1]);
 assert.equal(costColor(.2,.25),palette[2]);assert.equal(costColor(1e9,1e-300),palette[12]);
 for(const bad of [0,-.2,NaN,Infinity,'0.1',null,1e308])assert.throws(()=>normalizeConfig({...base,tariff_colour_step:bad}),/tariff_colour_step/);
 assert.equal(normalizeConfig({...base,tariff_colour_step:.1}).tariff_colour_step,.1);
});
test('currency selection, invalid currency rejected rather than relabelled, GBP if HA omits currency',()=>{
 assert.equal(costCurrency({config:{currency:'eur'}}),'EUR');assert.equal(costCurrency({config:{currency:'JPY'}}),'JPY');assert.equal(costCurrency({}),'GBP');assert.equal(costCurrency({config:{currency:'XXX'}}),null);assert.equal(costCurrency({config:{currency:'<x>'}}),null);
});
for(const [label,unit,currency,factor] of [
 ['GBP major','GBP/kWh','GBP',1],['GBP symbol','£/kWh','GBP',1],['pence','p/kWh','GBP',.01],['pence name','pence/kWh','GBP',.01],
 ['euro cents','EUR cents/kWh','EUR',.01],['euro cents shorthand','€c/kWh','EUR',.01],['US cent','US¢/kWh','USD',.01],['AU local cent','c/kWh','AUD',.01],
 ['Canadian cent','CAD c/kWh','CAD',.01],['NZ cents','cents/kWh','NZD',.01],['CHF rappen','Rp/kWh','CHF',.01],
 ['NOK øre','NOK øre/kWh','NOK',.01],['SEK öre','SEK öre/kWh','SEK',.01],['Danish krone','DKK/kWh','DKK',1],['Japanese yen','JPY/kWh','JPY',1],
 ['MWh','EUR/MWh','EUR',.001],['Wh','USD/Wh','USD',1000],['minor per MWh','p/MWh','GBP',.00001],['case and spaces',' EUR / MWh ','EUR',.001]
])test('unit normalization: '+label,()=>near(costRateFactor(unit,currency),factor));
test('reject ambiguous or foreign units and invalid input; preserve true zero',()=>{
 for(const u of ['GBP/kWh','£/kWh','p/kWh','USD cents/kWh','CAD/kWh','$/kWh','¥/kWh','EUR/kW','EUR','EUR/kVAh',''])assert.equal(costRateFactor(u,'EUR'),null,u);
 assert.equal(costRateFactor('c/kWh','JPY'),null);assert.equal(moneyFactor('AUD','USD'),null);
 assert.equal(scaledCost('',1),null);assert.equal(scaledCost('unknown',1),null);assert.equal(scaledCost(1e308,1000),null);assert.equal(scaledCost(0,1),0);assert.equal(scaledCost(-10,.01),-.1);
});
test('EUR daily amounts, net, standing, rates and history share currency',async()=>{
 const x=make(configCost,{'sensor.i':state(5,'EUR'),'sensor.e':state(1.25,'EUR'),'sensor.s':state(.52,'EUR'),'sensor.r':state(25,'EUR cents/kWh'),'sensor.x':state(120,'EUR/MWh')},'EUR',{'sensor.i':rows(5),'sensor.e':rows(1.25),'sensor.s':rows(.52)});
 let h=html(x);has(h,'€3.75','€5.00','−€1.25','€0.52','25.00€c','12.00€c');not(h,'£');
 await settled(x.c);h=html(x);has(h,'€112.50','€150.00','−€37.50','€15.60','data-chart="history"');assert.deepEqual(statIds(x),[['sensor.i','sensor.e','sensor.s']]);not(h,'£');
});
test('minor-unit monetary actual/history use the same conversion and sign',async()=>{
 const x=make(configCost,{'sensor.i':state(500,'USD cents'),'sensor.e':state(100,'USD cents'),'sensor.s':state(52,'USD cents'),'sensor.r':state(15,'US¢/kWh'),'sensor.x':state(0,'USD/kWh')},'USD',{'sensor.i':rows(500),'sensor.e':rows(100),'sensor.s':rows(52)});
 has(html(x),'US$4.00','15.00US¢','0.00US¢');await settled(x.c);const h=html(x);has(h,'US$120.00','−US$30.00','US$15.60');not(h,'£');
});
test('foreign actual and rate excluded independently, no fabricated net, no foreign stat query',async()=>{
 const x=make({...configCost,predbat:true},{'sensor.i':state(5,'EUR'),'sensor.e':state(1,'GBP'),'sensor.s':state(.52,'EUR'),'sensor.r':state(20,'EUR cents/kWh'),'sensor.x':state(.1,'GBP/kWh'),'predbat.best_metric':state(100,'p',{today:100})},'EUR',{'sensor.i':rows(5),'sensor.e':rows(1),'sensor.s':rows(.52)});
 const m=x.c.costModel();assert.equal(m.actual.export,null);assert.equal(m.export.current,null);assert.equal(m.actual.import,5);
 has(html(x),'€5.00','20.00€c','Export tariff unavailable');not(html(x),'Expected net cost','£');await settled(x.c);assert.deepEqual(statIds(x),[['sensor.i','sensor.s']]);const h=html(x);has(h,'€150.00');not(h,'−€30.00','€120.00','£');
});
test('currency and source unit changes invalidate old statistics and block late responses',async()=>{
 const x=make({cost_entities:{import_cost:'sensor.i'}},{'sensor.i':state(3,'GBP')},'GBP',{'sensor.i':rows(3)});
 html(x);await settled(x.c);has(html(x),'£90.00');x.c.h.config.currency='EUR';x.c.h.states['sensor.i']=state(3,'GBP');not(html(x),'£90.00','€90.00','data-chart="history"');
 x.c.h.states['sensor.i']=state(300,'EUR cents');x.c.h.callWS=async()=>({'sensor.i':rows(300)});html(x);await settled(x.c);has(html(x),'€90.00');x.c.h.states['sensor.i']=state(3,'EUR');x.c.h.callWS=async()=>({'sensor.i':rows(3)});not(html(x),'€90.00');await settled(x.c);has(html(x),'€90.00');
});
test('in-flight GBP history cannot contaminate new EUR currency even with the same meter ID',async()=>{
 const x=make({cost_entities:{import_cost:'sensor.i'}},{'sensor.i':state(3,'GBP')},'GBP');let finish;
 x.c.h.callWS=()=>new Promise(r=>finish=r);html(x);await Promise.resolve();assert(finish);
 x.c.h.config.currency='EUR';x.c.h.states['sensor.i']=state(7,'EUR');x.c.h.callWS=async()=>({'sensor.i':rows(7)});html(x);await settled(x.c);finish({'sensor.i':rows(3)});await new Promise(r=>setTimeout(r,5));has(html(x),'€210.00');not(html(x),'€90.00','£');
});
test('mixed unit schedule coalesces equivalent normalized values, rejects incompatible duplicates',()=>{
 const x=make({tariffs:{import:{schedule:[spec('EUR/MWh'),spec('EUR cents/kWh','sensor.second'),spec('GBP/kWh','sensor.foreign')]}}},{'sensor.series':state(48,'',{rates:series(250)}),'sensor.second':state(48,'',{rates:series(25)}),'sensor.foreign':state(48,'',{rates:series(9)})},'EUR');
 let m=x.c.costModel();assert.equal(m.import.intervals.length,48);assert.equal(m.import.intervals[0].currency,'EUR');near(m.import.intervals[0].rate,.25);has(html(x),'25.00€c','data-chart="tariff"');
 x.c.h.states['sensor.second'].attributes.rates[2].r=26;m=x.c.costModel();assert.equal(m.import.intervals.length,47);has(html(x),'gaps in published rates');
});
test('explicit fixed rate uses correct normalized units and recovers negative/zero',()=>{
 const x=make({tariffs:{import:{fixed_rate:250,unit:'EUR/MWh'},export:{fixed_rate_entity:'sensor.x'}}},{'sensor.x':state(-5,'EUR cents/kWh')},'EUR');
 let m=x.c.costModel();near(m.import.fixed,.25);near(m.export.fixed,-.05);has(html(x),'25.00€c','-5.00€c','Fixed rate');x.c.h.states['sensor.x']=state(0,'EUR/kWh');has(html(x),'0.00€c');
});
test('Octopus auto-discovery and legacy explicit events never become another currency',()=>{
 const id='sensor.octopus_energy_electricity_meter_import_current_rate',event='event.octopus_energy_electricity_meter_import_current_day_rates';
 const st={[id]:state(.2,'GBP/kWh'),[event]:state(iso(now),'',{rates:[{start:iso(now),end:iso(now+slot),value_inc_vat:.2}]})};
 const auto=make({octopus:true},st,'EUR');assert.equal(auto.c.costModel().ids.import_rate,null);const manual=make({cost_entities:{today:event}},st,'EUR');assert.equal(manual.c.costModel().import.intervals.length,0);not(html(manual),'data-chart="tariff"');
});
test('Predbat currency tagged rates normalized, raw legacy pence plan refused outside GBP',()=>{
 const x=make({predbat:true},{'predbat.rates':state(12,'p/kWh',{results:{[iso(now)]:12}}),'predbat.plan_html':state('ok','',{raw:{rows:[{time:iso(now),import_rate:12}]}}),'predbat.best_metric':state(100,'p',{today:100})},'EUR');
 assert.equal(x.c.costAssumedRate('cost_import_rates',now),null);assert.equal(x.c.costExpectedNet(.5),null);
 x.c.h.states['predbat.rates']=state(200,'EUR/MWh',{results:{[iso(now)]:200}});near(x.c.costAssumedRate('cost_import_rates',now),.2);
 x.c.h.states['predbat.best_metric']=state(1,'EUR',{today:1});near(x.c.costExpectedNet(.5),.5);
 x.c.h.config.currency='GBP';delete x.c.h.states['predbat.rates'];near(x.c.costAssumedRate('cost_import_rates',now),.12);
});
test('JPY money has no false decimal cents, rates preserve fractional yen; unknown scale positive neutral',()=>{
 const y=costPresentation('JPY',5);assert.equal(y.money(31.4),'JP¥31');assert.equal(y.rate(31.4),'¥31.40');assert.equal(y.color(0),palette[1]);
 const z=costPresentation('INR');assert(z.money(12.5).includes('12.50'));assert.equal(z.rate(12.5),'12.50 INR');assert.equal(z.color(12.5),'currentColor');
 const x=make({tariffs:{import:{fixed_rate:6,unit:'INR/kWh'}}},{},'INR');has(html(x),'6.00 INR','style="color:currentColor"');x.c.setConfig({...base,tariff_colour_step:2,tariffs:{import:{fixed_rate:6,unit:'INR/kWh'}}});x.panel=x.c.q('.costs');x.panel.querySelectorAll=()=>[];x.panel.clientWidth=380;has(html(x),'#a5bd52');
});
test('tiny negative or positive prices do not visibly round to zero',()=>{
 const p=costPresentation('GBP',.05);assert.equal(p.rate(0),'0.00p');assert.equal(p.rate(-.000001),'-0.0001p');assert.equal(p.rate(.000001),'0.0001p');
});
const full={...representative.find(x=>x.id==='reference-full').options,predbat:true,predbatInstalled:true,octopus:true,octopusInstalled:true,costs:true};
for(const code of Object.keys(steps))test('Lab '+code+' full actual, history, and every palette colour',async()=>{
 const f=window.LabFixtures.create({...full,integrationCase:'generic-colour-range',currency:code}),x=make(f.cfg,{},code,{},f.hass);
 let h=html(x);has(h,'Today','Tariffs','data-chart="tariff"');for(const col of palette)has(h,col);if(code!=='GBP')not(h,'£');
 await settled(x.c);h=html(x);has(h,'data-chart="history"');assert.equal(x.c.costModel().currency,code);assert.equal(x.c.costModel().import.intervals.length,96);assert(Number.isFinite(x.c.costModel().actual.import));
});
test('EUR chart tick labels and hovered tariff slot, actual/forecast cost inspector use native currency',()=>{
 const f=window.LabFixtures.create({...full,integrationCase:'generic-colour-range',currency:'EUR'}),x=make(f.cfg,{},'EUR',{},f.hass);
 const h=html(x),svg=h.match(/<svg class="cost-chart" data-chart="tariff"[\s\S]*?<\/svg>/)[0];has(svg,'€c','#285b9e','#488fc2');not(svg,'£');
 const slot=x.panel.querySelector('[data-inspect="tariff"]').innerHTML;has(slot,'Unit rate','€c','Import','kWh','Cost','€');not(slot,'£');
});
test('custom steps affect only the specific card, not the price or the chart scale',()=>{
 const cfg={tariffs:{import:{schedule:[spec('USD/kWh')]}}},states={'sensor.series':state(48,'',{rates:series(.2)})};
 const a=make(cfg,states,'USD'),b=make({...cfg,tariff_colour_step:.1},states,'USD');
 const aHtml=html(a),bHtml=html(b);has(aHtml,'20.00US¢','#df5555');has(bHtml,'20.00US¢','#65ad64');
 const axis=x=>x.match(/<path d="M[\s\S]*?data-count/)||x.match(/<svg class="cost-chart"[^>]+>/)[0];
 assert.equal(axis(aHtml),axis(bHtml));near(a.c.costModel().import.intervals[0].rate,b.c.costModel().import.intervals[0].rate);
});
test('Lab EUR mixed units and foreign export are independently exercised',()=>{
 for(const mode of ['generic-unit-mixed','generic-mixed-currency','generic-unsupported']){
  const f=window.LabFixtures.create({...full,integrationCase:mode,currency:'EUR'}),x=make(f.cfg,{},'EUR',{},f.hass),m=x.c.costModel();
  if(mode==='generic-unit-mixed'){assert.equal(m.import.intervals.length,96);near(m.import.current,m.import.intervals.find(r=>r.a===now).rate);}
  if(mode==='generic-mixed-currency'){assert.equal(m.export.intervals.length,0);assert.equal(m.actual.export,null);has(html(x),'Export tariff unavailable');}
  if(mode==='generic-unsupported'){assert.equal(m.import.intervals.length,48);not(html(x),'data-chart="tariff"');}
 }
});
const real=Date.now;Date.now=()=>now;
(async()=>{let pass=0,fail=0;try{for(const [n,f] of testCases){try{await f();pass++;console.log('PASS',n);}catch(e){fail++;console.error('FAIL',n,e.stack);}}}finally{Date.now=real;}console.log('Currency and tariff scale:',pass,'passed,',fail,'failed.');if(fail)process.exitCode=1;})();
