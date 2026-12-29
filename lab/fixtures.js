/* Synthetic fixtures only. No network or live Home Assistant calls. */
(function(){
const D=86400000,S=300000,DAY=Date.parse('2026-06-15T00:00:00Z'),iso=t=>new Date(t).toISOString(),round=v=>Math.round(v*100000)/100000;
// Synthetic local amounts: these are independent market examples, never FX conversions.
const steps={GBP:.05,EUR:.05,USD:.025,CAD:.025,AUD:.05,NZD:.05,CHF:.05,SEK:.5,NOK:.25,DKK:.25,PLN:.25,CZK:1.25,JPY:5,INR:2};
const fixtureCurrency=o=>(o.integrationCase||'').startsWith('generic-')&&Object.hasOwn(steps,o.currency)?o.currency:'GBP';
const fixtureStep=o=>steps[fixtureCurrency(o)];
const fixtureFactor=o=>fixtureStep(o)/.05;
const foreignCurrency=o=>fixtureCurrency(o)==='EUR'?'GBP':'EUR';
const intervalModes=new Set(['generic-export-quarter-hour','generic-export-mixed','generic-quarter-hour','generic-hourly','generic-mixed-intervals','generic-interval-conflicts','generic-dst-spring','generic-dst-autumn','generic-dst-autumn-late','generic-dst-half-hour','generic-offset']);
function calendar(o){
 const mode=o.integrationCase||'normal',dates={
 'generic-dst-spring':['Europe/London','2026-03-28T00:00Z','2026-03-29T00:00Z','2026-03-29T23:00Z','2026-03-30T23:00Z'],
 'generic-dst-autumn':['Europe/London','2026-10-23T23:00Z','2026-10-24T23:00Z','2026-10-26T00:00Z','2026-10-27T00:00Z'],
 'generic-dst-half-hour':['Australia/Lord_Howe','2026-10-02T13:30Z','2026-10-03T13:30Z','2026-10-04T13:00Z','2026-10-05T13:00Z'],
 'generic-offset':['Asia/Kathmandu','2026-06-13T18:15Z','2026-06-14T18:15Z','2026-06-15T18:15Z','2026-06-16T18:15Z']
 };const d=dates[mode==='generic-dst-autumn-late'?'generic-dst-autumn':mode],want=o.time||'13:30',[h,m]=want.split(':').map(Number);
 if(!d)return {zone:'UTC',prev:DAY-D,day:DAY,end:DAY+D,nextEnd:DAY+2*D,now:DAY+(h*60+m)*60000,clock:want};
 const [zone,...bounds]=d,[prev,day,end,nextEnd]=bounds.map(Date.parse),fmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),matches=[];let fallback=null;
 for(let t=day;t<end;t+=S){const v=fmt.format(t);if(v===want)matches.push(t);if(v>=want&&fallback===null)fallback=t;}
 const now=(mode==='generic-dst-autumn-late'?matches.at(-1):matches[0])??fallback??end-S;
 return {zone,prev,day,end,nextEnd,now,clock:fmt.format(now)};
}
function merge(a,b){if(!b||typeof b!=='object'||Array.isArray(b))return b;const o={...(a||{})};for(const [k,v] of Object.entries(b)){if(['__proto__','constructor','prototype'].includes(k))continue;if(v===null)delete o[k];else o[k]=typeof v==='object'&&!Array.isArray(v)?merge(o[k],v):v;}return o;}
function monitored(o){const n=+o.phase;if(n<2)return [];return o.phaseMonitoring==='none'?[]:o.phaseMonitoring==='first'?[1]:o.phaseMonitoring==='second'?[2]:o.phaseMonitoring==='last'?[n]:o.phaseMonitoring==='firsttwo'?[1,2]:o.phaseMonitoring==='lasttwo'?[n-1,n]:o.phaseMonitoring==='outer'?(n===3?[1,3]:[1,2]):Array.from({length:n},(_,i)=>i+1);}
function manualConfig(o){const entities={grid_power:'sensor.demo_grid_power',house_load:'sensor.demo_house_load'};for(let i=1;i<=+o.pv;i++)entities['pv'+i]='sensor.demo_pv'+i;if(o.solar)entities.solar_power='sensor.demo_solar_power';if(o.battery){entities.battery_power='sensor.demo_battery_power';if(o.soc!==false)entities.battery_soc='sensor.demo_battery_soc';}for(const i of monitored(o)){if(o.phaseMode==='direct')entities['load_l'+i]='sensor.demo_load_l'+i;else {entities['grid_l'+i]='sensor.demo_grid_l'+i;entities['inverter_l'+i]='sensor.demo_inverter_l'+i;}}const daily_entities={home:'sensor.demo_home_daily',grid_import:'sensor.demo_import_daily'};if(+o.pv||o.solar||o.battery)daily_entities.grid_export='sensor.demo_export_daily';if(+o.pv||o.solar)daily_entities.solar='sensor.demo_solar_daily';for(let i=1;i<=+o.pv;i++)daily_entities['pv'+i]='sensor.demo_pv'+i+'_daily';if(o.battery)Object.assign(daily_entities,{battery_charge:'sensor.demo_charge_daily',battery_discharge:'sensor.demo_discharge_daily'});for(const i of monitored(o))daily_entities['load_l'+i]='sensor.demo_l'+i+'_daily';let c={type:'custom:ha-energy-topology-card',entities,phase_load_mode:o.phaseMode,grid_positive_is:o.gridSign,battery_positive_is:o.batSign,animate:o.animate,show_inactive_connections:o.inactive,predbat:o.predbat,octopus:o.octopus};c.phases=+o.phase;if(o.phaseNaming&&o.phaseNaming!=='iec')c.phase_naming=o.phaseNaming;if(+o.phase>1&&o.phaseColours&&o.phaseColours!=='brown_black_grey')c.phase_colours=o.phaseColours;const cumulative_entities=Object.fromEntries(Object.entries(daily_entities).map(([k,id])=>[k,id.replace(/_daily$/,'_total')]));
if(o.daily==='native'||o.daily==='both')c.daily_entities=daily_entities;
if(o.daily==='cumulative'||o.daily==='both')c.cumulative_entities=cumulative_entities;
if(o.daily==='mixed'){
 const native=['home','pv1','battery_discharge','load_l1'],cumulative=['grid_import','solar','pv2','battery_charge','load_l2'];
 c.daily_entities=Object.fromEntries(Object.entries(daily_entities).filter(([k])=>native.includes(k)));
 c.cumulative_entities=Object.fromEntries(Object.entries(cumulative_entities).filter(([k])=>cumulative.includes(k)));
}if(o.battery&&o.batteryCase&&o.batteryCase!=='existing'){
 c.battery=o.batteryCase==='fixed'?{capacity_kwh:10,reserve_percent:20}:o.batteryCase==='missing-reserve'?{capacity_entity:'sensor.demo_battery_capacity'}:{capacity_entity:'sensor.demo_battery_capacity',reserve_entity:'sensor.demo_battery_reserve'};
}if(o.costs){c.cost_entities={import_cost:'sensor.demo_import_daily_cost',import_energy:'sensor.demo_import_daily'};if(+o.pv||o.solar||o.battery)c.cost_entities.export_credit='sensor.demo_export_daily_compensation';}if(o.integrationCase==='import-cost-only'&&c.cost_entities)delete c.cost_entities.export_credit;
if(o.integrationCase==='export-cost-only'&&c.cost_entities)delete c.cost_entities.import_cost;
if(+o.pv||o.solar)c.actual_entities={solar_hour:'sensor.demo_solar_hour'};
const mode=o.integrationCase||'normal',generic=mode.startsWith('generic-'),currency=fixtureCurrency(o),spec=(entity,attribute='rates',unit=currency+'/kWh')=>({entity,attribute,start_field:'from',end_field:'to',rate_field:'price',unit});
if(generic)c.octopus=false;
if(['generic-current','generic-current-unavailable'].includes(mode)){c.cost_entities={...c.cost_entities,import_rate:'sensor.demo_generic_import_rate',export_rate:'sensor.demo_generic_export_rate'};}
if(mode==='generic-fixed'){c.tariffs={import:{fixed_rate:.25*fixtureFactor(o),unit:currency+'/kWh'},export:{fixed_rate_entity:'sensor.demo_generic_export_rate'}};}
if(['generic-dynamic','generic-partial','generic-unsupported','generic-colour-range','generic-unit-mixed','generic-mixed-currency','generic-negative-credit','generic-negative-offset','generic-negative-incomplete'].includes(mode)||intervalModes.has(mode)){c.tariffs={import:{schedule:[spec('sensor.demo_generic_prices','today'),spec('sensor.demo_generic_prices','tomorrow')]},export:{schedule:[spec('sensor.demo_generic_export_prices')]}};if(mode==='generic-unsupported')c.tariffs.import.schedule[0].unit=foreignCurrency(o)+'/kWh';
 if(mode==='generic-unit-mixed'){c.tariffs.import.schedule[0].unit=currency+'/MWh';c.cost_entities={...c.cost_entities,import_rate:'sensor.demo_generic_import_rate'};}
 if(mode==='generic-mixed-currency')c.tariffs.export.schedule[0].unit=foreignCurrency(o)+'/kWh';}
if(mode==='generic-export-colour-range'||mode==='generic-export-only'||mode==='generic-export-quarter-hour'||mode==='generic-export-mixed'){
 c.tariffs={...(mode==='generic-export-only'?{}:{import:{schedule:[spec('sensor.demo_generic_prices','today'),spec('sensor.demo_generic_prices','tomorrow')]}}),export:{schedule:[spec('sensor.demo_generic_export_prices'),spec('sensor.demo_generic_export_prices','tomorrow')]}};
}
if(mode==='generic-cost-only')c.octopus=false;
if(mode==='octopus-fixed-export')c.tariffs={export:{fixed_rate:.12,unit:'GBP/kWh'}};
if(['pv-short-gap','pv-long-gap'].includes(o.historyCase))for(const group of ['daily_entities','cumulative_entities'])for(const k of ['pv1','pv2','pv3'])if(c[group])delete c[group][k];
return merge(c,o.overrides||{});}
// Targeted reproduction: preserve the state before and after the known
// interruption. Only the missing interval is absent, not the entire sample.
function injectPVGap(rows,day,now,mode){
 if(!['pv-short-gap','pv-long-gap'].includes(mode)||!rows?.length)return;
 const gap=mode==='pv-short-gap'?1802:60001;
 const choices=rows.map((r,i)=>({i,t:Date.parse(r.last_updated||r.last_changed),next:Date.parse(rows[i+1]?.last_updated||rows[i+1]?.last_changed)})).filter(r=>r.t>=day&&r.t+gap<=now&&r.next>r.t+gap);
 if(!choices.length)return;
 const {i,t}=choices[Math.floor(choices.length/2)],original=rows[i],stamp=iso(t+gap);
 rows.splice(i,1,{...original,state:'unavailable'},{...original,last_changed:stamp,last_updated:stamp});
}
function createManual(o){const cfg=manualConfig(o),cal=calendar(o),{day:DAY,prev:PREV,end:END,nextEnd:NEXT_END,zone,now}=cal,states={},history={},past={},requests=[];const put=(id,v,u,attrs={})=>states[id]={entity_id:id,state:String(v),attributes:{friendly_name:id.replace(/^(sensor|predbat|event)\./,'').replaceAll('_',' '),...(u?{unit_of_measurement:u}:{}),...attrs},last_changed:iso(now),last_updated:iso(now)};const sunStages={"day":["above_horizon",{"elevation":35,"rising":true}],"sunrise":["below_horizon",{"elevation":-3,"rising":true}],"sunset":["above_horizon",{"elevation":3,"rising":false}],"dusk":["below_horizon",{"elevation":-3,"rising":false}],"night":["below_horizon",{"elevation":-18,"rising":false}],"unknown-direction":["below_horizon",{"elevation":-3}],"unavailable":["unavailable",{"elevation":-18,"rising":false}]};const sun=Object.hasOwn(sunStages,o.sunStage)?sunStages[o.sunStage]:null;if(sun)put('sun.sun',sun[0],null,sun[1]);const pvs=+o.pv,solarInstalled=pvs>0||o.solar,battery=o.battery,sg=o.gridSign==='export'?-1:1,sb=o.batSign==='discharge'?-1:1;
function model(t,forecast=false){const hr=((t-DAY)/3600000%24+24)%24,light=Math.max(0,Math.sin((hr-5.5)/15*Math.PI))*(hr>=5.5&&hr<=20.5?1:0),wave=forecast?1:1+.10*Math.sin((t-DAY)/S*.37)+.045*Math.cos((t-DAY)/S*.13);let solar=solarInstalled?light*(o.scenario==='export'?5.4:2.8)*wave:0,home=(.70+.26*Math.sin(hr*.8)**2+(hr>=7&&hr<9?.65:0)+(hr>=17&&hr<20?1.15:0))*wave,charge=0;if(battery){if(hr>=2&&hr<4||hr>=15&&hr<15.5)charge=2.5;else if(hr>=17&&hr<19&&o.scenario==='export')charge=-1.2;else charge=-Math.min(.65,Math.max(0,home-solar)*.7);}if(t===now&&!forecast){if(o.scenario==='night'){solar=0;home=1.25;charge=battery?-.85:0;}if(o.scenario==='charge'){solar=0;home=.85;charge=battery?3.4:0;}if(o.scenario==='export'){solar=solarInstalled?4.5:0;home=1.2;charge=battery?-.4:0;}if(o.scenario==='idle'){charge=0;}if(o.scenario==='grid-idle'){if(solarInstalled){solar=home;charge=0;}else if(battery){solar=0;charge=-home;}else{solar=0;home=0;charge=0;}}if(o.scenario==='solarcharge'){solar=solarInstalled?3.5:0;home=1.2;charge=battery?1.5:0;}if(o.scenario==='day'){solar=solarInstalled?1.48:0;home=2.05;charge=battery?-.32:0;}}// East-west uses independent daylight curves, not a split of the same curve.
const profile=(start,end,peak)=>hr<=start||hr>=end?0:peak*Math.sin(Math.PI*(hr-start)/(end-start));
let pv=Array.from({length:pvs},()=>solar/Math.max(1,pvs));
if(o.scenario==='eastwest'){
 const east=profile(5.5,15.5,2.5)*wave,west=profile(9.5,20.5,2.5)*wave;
 pv=Array.from({length:pvs},(_,i)=>i===0?east:i===1?west:light*2.5*wave);
 solar=solarInstalled?(pvs?pv.reduce((a,b)=>a+b,0):east+west):0;
 if(battery&&!(hr>=2&&hr<4||hr>=15&&hr<15.5))charge=-Math.min(.65,Math.max(0,home-solar)*.7);
}
// Targeted export cases use a coherent curtailment profile, not falsified aggregate totals.
if(o.panelCase?.startsWith('grid-')&&!(o.panelCase==='grid-forecast'&&forecast&&t>=now)){
 const micro=o.panelCase==='grid-micro'&&!forecast&&t===now-S&&solarInstalled?.012:0;
 const ceiling=Math.max(0,home+charge+micro);
 if(solar>ceiling||micro>0){solar=ceiling;pv=Array.from({length:pvs},()=>solar/Math.max(1,pvs));}
}
const grid=home+charge-solar;return {solar,pv,home,charge,grid,soc:Math.max(10,Math.min(96,60+16*Math.sin((hr-3)/24*Math.PI*2))),parts: +o.phase===2?(o.scenario==='phase-balanced'?[.5,.5,0]:o.scenario==='phase-zero'?[1,0,0]:[.72,.28,0]):+o.phase===1?[1,0,0]:o.scenario==='phase-balanced'?[1/3,1/3,1/3]:o.scenario==='phase-unbalanced'?[.82,.13,.05]:o.scenario==='phase-zero'?[.7,0,.3]:[.46,.32,.22]};}
const power=(k,t,f=false)=>{const v=model(t,f);if(k==='grid_power')return v.grid*sg*1000;if(k==='house_load')return v.home*1000;if(k==='battery_power')return v.charge*sb*1000;if(k==='battery_soc')return v.soc;if(k==='solar_power')return v.solar*1000;if(/^pv[123]$/.test(k))return (v.pv[Number(k.at(-1))-1]||0)*1000;const i=Number(k.at(-1))-1;if(k.startsWith('load_l'))return v.home*v.parts[i]*1000;if(k.startsWith('grid_l'))return v.grid*v.parts[i]*sg*1000;if(k.startsWith('inverter_l'))return (v.home-v.grid)*v.parts[i]*1000;return 0;};
function baseRate(t,exp=false){const mode=o.integrationCase||'normal',hr=((t-DAY)/3600000%24+24)%24;if(mode==='generic-fixed')return exp?.12:.25;if(!exp&&mode.startsWith('generic-negative-'))return hr<13?.22:hr<17?-.08:mode==='generic-negative-offset'?.35:hr<22?-.06:.11;if(exp&&(['generic-export-colour-range','generic-export-only','generic-export-quarter-hour','generic-export-mixed','octopus-export-days'].includes(mode)))return [-.04,0,.025,.05,.075,.10,.125,.15,.175,.20,.225,.25,.30,.075,.10,.125,.15,.175,.20,.225,.25,.30,.05,.025][Math.floor(hr)];if(exp)return ['octopus-dynamic-export','generic-dynamic','generic-partial','generic-unsupported'].includes(mode)?(hr>=16&&hr<19?.28:hr>=10&&hr<14?-.03:.12):.12;return o.scenario==='negative'&&hr>=10&&hr<15?-.035:hr>=16&&hr<19?.43:hr>=1&&hr<5?.075:round(.20+.035*Math.sin(hr*1.8));}
const newIntervals=intervalModes.has(o.integrationCase);
function syntheticSeries(a,b,exp=false){
 const mode=o.integrationCase,pattern=exp?(mode==='generic-export-quarter-hour'?[15]:mode==='generic-export-mixed'?[15,30,60,15]:[60]):mode.startsWith('generic-export-')?[30]:mode==='generic-hourly'?[60]:mode==='generic-mixed-intervals'?[15,30,60,15]:[15],rows=[];
 for(let t=a,i=0;t<b;i++){const mins=Math.min(pattern[i%pattern.length],(b-t)/60000),u=t+mins*60000,price=round(baseRate(t,exp)*fixtureFactor(o));rows.push({from:iso(t),to:iso(u),price});t=u;}
 return rows;
}
const schedules=newIntervals?[false,true].map(exp=>[[PREV,DAY],[DAY,END],[END,NEXT_END]].flatMap(([a,b])=>syntheticSeries(a,b,exp))):null;
function rate(t,exp=false){
 if(schedules){const hit=schedules[exp?1:0].find(r=>Date.parse(r.from)<=t&&t<Date.parse(r.to));if(hit)return hit.price;}

 if(o.integrationCase==='generic-colour-range'&&!exp){
  // Exact thresholds, positives just above each threshold, negative, zero, and purple.
  const bands=[-1,0,.5,1,1.01,2,2.01,3,3.01,4,4.01,5,5.01,6,6.01,7,7.01,8,8.01,9,9.01,10,10.01,12];
  const hr=Math.floor(((t-DAY)/3600000%24+24)%24);
  return round(bands[hr]*fixtureStep(o));
 }
 return fixtureCurrency(o)==='GBP'?baseRate(t,exp):round(baseRate(t,exp)*fixtureFactor(o));
}
const eKeys=[...Array.from({length:pvs},(_,i)=>'pv'+(i+1)),'home','grid_import','grid_export','solar','battery_charge','battery_discharge','load_l1','load_l2','load_l3'];const inc=(k,t,f=false)=>{const v=model(t,f);return (/^pv[123]$/.test(k)?v.pv[Number(k.at(-1))-1]:({home:v.home,grid_import:Math.max(0,v.grid),grid_export:Math.max(0,-v.grid),solar:v.solar,battery_charge:Math.max(0,v.charge),battery_discharge:Math.max(0,-v.charge),load_l1:v.home*v.parts[0],load_l2:v.home*v.parts[1],load_l3:v.home*v.parts[2]})[k])/12;};
const dailyId={...Object.fromEntries(Array.from({length:pvs},(_,i)=>['pv'+(i+1),'sensor.demo_pv'+(i+1)+'_daily'])),home:'sensor.demo_home_daily',grid_import:'sensor.demo_import_daily',grid_export:'sensor.demo_export_daily',solar:'sensor.demo_solar_daily',battery_charge:'sensor.demo_charge_daily',battery_discharge:'sensor.demo_discharge_daily',load_l1:'sensor.demo_l1_daily',load_l2:'sensor.demo_l2_daily',load_l3:'sensor.demo_l3_daily'};
const histState=(id,v,t,attrs=states[id]?.attributes||{})=>({entity_id:id,state:String(round(v)),attributes:attrs,last_changed:iso(t),last_updated:iso(t)});
for(const [k,id] of Object.entries(config({...o,overrides:{}}).entities)){const u=k==='battery_soc'?'%':'W';put(id,round(power(k,now)),u);history[id]=Array.from({length:Math.floor((now-DAY)/S)+1},(_,i)=>histState(id,power(k,DAY+i*S),DAY+i*S));}
const totals={};for(const k of eKeys){const id=dailyId[k];let a=0,rows=[];put(id,0,'kWh',{device_class:'energy',state_class:'total_increasing'});for(let t=PREV;t<=now;t+=S){if(t===DAY)a=0;rows.push(histState(id,a,t));a+=inc(k,t);}totals[k]=Number(rows.at(-1).state);states[id].state=String(totals[k]);history[id]=rows;}
// Cumulative meters retain an independent lifetime baseline across midnight.
const cumulativeCfg=config({...o,overrides:{}}).cumulative_entities||{};
for(const [k,id] of Object.entries(cumulativeCfg)){
 let a=1000+eKeys.indexOf(k)*100,rows=[];
 put(id,a,'kWh',{device_class:'energy',state_class:'total_increasing'});
 for(let t=PREV;t<=now;t+=S){rows.push(histState(id,a,t));a+=inc(k,t);}
 states[id].state=rows.at(-1).state;history[id]=rows;
}
let impCost=0,expCost=0,hourEnergy=0;for(let t=DAY;t<now;t+=S){impCost+=inc('grid_import',t)*rate(t);expCost+=inc('grid_export',t)*rate(t,true);if(t>=DAY+Math.floor((now-DAY)/3600000)*3600000)hourEnergy+=inc('solar',t);}if(o.costs){put('sensor.demo_import_daily_cost',round(impCost),fixtureCurrency(o));put('sensor.demo_export_daily_compensation',round(expCost),o.integrationCase==='generic-mixed-currency'?foreignCurrency(o):fixtureCurrency(o));}put('sensor.demo_solar_hour',round(hourEnergy),'kWh');
if(o.octopusInstalled){const base='sensor.octopus_energy_electricity_demo_import',ev=base.replace('sensor.','event.'),ex='sensor.octopus_energy_electricity_demo_export';put(base+'_current_rate',rate(Math.floor(now/1800000)*1800000),'GBP/kWh');put(base+'_next_rate',rate(Math.floor(now/1800000)*1800000+1800000),'GBP/kWh');put(base+'_current_standing_charge',.52,'GBP');put(ex+'_current_rate',rate(Math.floor(now/1800000)*1800000,true),'GBP/kWh');for(const [suffix,day] of [['previous',PREV],['current',DAY],['next',END]]){put(ev+'_'+suffix+'_day_rates',iso(now),'',{rates:Array.from({length:48},(_,i)=>({start:iso(day+i*1800000),end:iso(day+(i+1)*1800000),value_inc_vat:rate(day+i*1800000)}))});}put(ex.replace('sensor.','event.')+'_current_day_rates',iso(now),'',{rates:Array.from({length:48},(_,i)=>({start:iso(DAY+i*1800000),end:iso(DAY+(i+1)*1800000),value_inc_vat:rate(DAY+i*1800000,true)}))});}
if(o.octopusInstalled&&o.integrationCase==='octopus-export-days')for(const [suffix,d] of [['previous',PREV],['next',END]])put('event.octopus_energy_electricity_demo_export_'+suffix+'_day_rates',iso(now),'',{rates:Array.from({length:48},(_,i)=>({start:iso(d+i*1800000),end:iso(d+(i+1)*1800000),value_inc_vat:rate(d+i*1800000,true)}))});
if(o.predbatInstalled){
put('select.predbat_mode',['export-mode','predbat-plan-blank'].includes(o.panelCase)?'Control charge':o.panelCase==='export-unknown'?'unavailable':'Control charge & discharge','');
put('switch.predbat_set_export_freeze_only',o.panelCase==='export-freeze'?'on':o.panelCase==='export-unknown'?'unavailable':'off','');
put('switch.predbat_set_read_only',o.panelCase==='export-readonly'?'on':'off','');
const cum=(k,start,end,base=0)=>{const r={};let a=base;for(let t=start;t<=end;t+=S){r[iso(t)]=round(a);a+=inc(k,t,true);}return r;};const snap=(id,attrs)=>({...states[id],attributes:{...states[id].attributes,...attrs},last_changed:iso(DAY+2000),last_updated:iso(DAY+2000)});for(const [id,k] of [['predbat.best_import_energy','grid_import'],['predbat.best_export_energy','grid_export'],['predbat.best_load_energy','home'],['predbat.best_pv_energy','solar']]){const orig=cum(k,DAY,NEXT_END),latest=cum(k,now,NEXT_END,totals[k]);put(id,latest[iso(END)],'kWh',{today:latest[iso(END)],results:latest});past[id]=[snap(id,{results:orig,today:orig[iso(END)]})];}const adjusted=cum('home',DAY,END);const adj=Object.fromEntries(Array.from({length:(END-DAY)/S},(_,i)=>[iso(DAY+i*S),adjusted[iso(DAY+(i+1)*S)]]));put('predbat.load_energy_adjusted',adjusted[iso(END)],'kWh',{results:adj});past['predbat.load_energy_adjusted']=[snap('predbat.load_energy_adjusted',{results:adj})];put('predbat.load_energy_predicted',round(adjusted[iso(END)]*.94),'kWh',{results:adj});past['predbat.best_load_energy']=[];
for(const [id,u,fn] of [['predbat.battery_power_best','kW',t=>-model(t,true).charge],['predbat.soc_kw_best','kWh',t=>model(t,true).soc*.1115]]){const seq=start=>Object.fromEntries(Array.from({length:(NEXT_END-start)/S+1},(_,i)=>[iso(start+i*S),round(fn(start+i*S))]));put(id,round(fn(now)),u,{results:seq(now)});past[id]=[snap(id,{results:seq(DAY)})];}put('sensor.predbat_soc_max_calculated',11.15,'kWh');put('predbat.soc_min_kwh',1.115,'kWh');put('predbat.soc_kw',round(model(now).soc*.1115),'kWh');put('predbat.best_battery_hours_left',6,'h');put('predbat.status',o.scenario==='charge'?'Charge':o.scenario==='export'?'Export':'Demand','',{error:false});const detail=Array.from({length:(END-DAY)/1800000},(_,i)=>({period_start:iso(DAY+i*1800000),pv_estimateCL:round(o.scenario==='eastwest'?Array.from({length:6},(_,j)=>model(DAY+i*1800000+j*S,true).solar).reduce((a,b)=>a+b,0)/6:model(DAY+i*1800000,true).solar)}));const total=detail.reduce((a,r)=>a+r.pv_estimateCL*.5,0),remaining=detail.reduce((a,r)=>a+r.pv_estimateCL*Math.max(0,Date.parse(r.period_start)+1800000-Math.max(now,Date.parse(r.period_start)))/3600000,0);put('sensor.predbat_pv_today',round(total),'kWh',{detailedForecast:detail,totalCL:round(total),remainingCL:round(remaining)});past['sensor.predbat_pv_today']=[snap('sensor.predbat_pv_today',{detailedForecast:detail,totalCL:round(total)})];put('sensor.predbat_pv_forecast_h0',round(model(now,true).solar),'kW');for(let i=1;i<=6;i++)put('sensor.predbat_pv_'+(i===1?'tomorrow':'d'+i),round(total*(.7+i*.07)),'kWh');const rows=[];for(let t=now;t<now+2*D;t=t===now?Math.floor(t/1800000)*1800000+1800000:t+1800000){const hr=new Date(t).getUTCHours(),state=hr===15&&new Date(t).getUTCMinutes()===0||hr>=2&&hr<4?'Chrg':hr===17?'Export':'Demand';rows.push({time:iso(t),state,state_text:state,slot_minute:0,import_rate:rate(t)*100,export_rate:12});}put('predbat.plan_html',o.panelCase==='predbat-plan-blank'?'':'ok','',{raw:{rows}});if(fixtureCurrency(o)==='GBP'){
 // The Lab deliberately retains an independent Predbat net forecast for regression cases.
 // Public demo scenarios instead model the same actual costs, remaining energy and published
 // half-hour tariff as the component forecasts; Predbat's metric includes standing charge.
 let netForecast=impCost-expCost+2;
 if(o.demoCostForecast){
  const expectedCost=(id,actual,exp)=>{
   const results=states[id].attributes.results;
   let cost=round(actual);
   for(let t=now;t<END;){
    const slot=Math.floor(t/1800000)*1800000,b=Math.min(END,slot+1800000);
    cost+=(results[iso(b)]-results[iso(t)])*rate(slot,exp);
    t=b;
   }
   return cost;
  };
  netForecast=expectedCost('predbat.best_import_energy',impCost,false)-expectedCost('predbat.best_export_energy',expCost,true);
 }
 const metric=round((netForecast+.52)*100);
 put('predbat.best_metric',metric,'p',{today:metric});for(const [id,ex] of [['predbat.rates',false],['predbat.rates_export',true]])put(id,rate(now,ex)*100,'p/kWh',{results:Object.fromEntries(newIntervals?[...schedules[ex?1:0].filter(r=>Date.parse(r.from)>=DAY).map(r=>[r.from,r.price*100]),[iso(NEXT_END),rate(NEXT_END,ex)*100]]:Array.from({length:97},(_,i)=>[iso(DAY+i*1800000),rate(DAY+i*1800000,ex)*100]))});}}
if(o.availability==='missing')delete states['sensor.demo_grid_power'];else if(o.availability==='unavailable')states['sensor.demo_grid_power'].state='unavailable';
// The independent fixtures use the existing aggregate node. The two-bank
// example represents an upstream capacity-weighted SOC and shared reserve.
if(o.battery&&o.batteryCase&&o.batteryCase!=='existing'){
 const bank=o.batteryCase==='aggregate',id='sensor.demo_battery_soc';
 put('sensor.demo_battery_capacity',bank?15000:10000,'Wh');
 put('sensor.demo_battery_reserve',bank?3000:20,bank?'Wh':'%');
 if(o.batteryCase==='invalid-reserve')put('sensor.demo_battery_reserve',110,'%');
 if(o.batteryCase==='capacity-unavailable')states['sensor.demo_battery_capacity'].state='unavailable';
 if(states[id]){const v=bank?40:o.batteryCase==='at-reserve'?20:o.batteryCase==='below-reserve'?10:60;states[id].state=String(v);if(history[id]?.length)history[id].at(-1).state=String(v);}
}
if(o.availability==='battery-unavailable'&&states['sensor.demo_battery_power'])states['sensor.demo_battery_power'].state='unavailable';if(o.availability==='soc-unavailable'&&states['sensor.demo_battery_soc'])states['sensor.demo_battery_soc'].state='unavailable';
if(['phase-unavailable','phase-missing'].includes(o.availability)){for(const id of ['sensor.demo_load_l2','sensor.demo_grid_l2','sensor.demo_inverter_l2','sensor.demo_l2_daily'])if(states[id]){if(o.availability==='phase-missing')delete states[id];else{states[id].state='unavailable';if(history[id]?.length)history[id].forEach(x=>x.state='unavailable');}}}
const faultMap={'solar-unavailable':['sensor.demo_solar_power','sensor.demo_solar_daily'],'pv-unavailable':['sensor.demo_pv1','sensor.demo_pv1_daily'],'home-unavailable':['sensor.demo_house_load','sensor.demo_home_daily']};for(const id of faultMap[o.availability]||[])if(states[id]){states[id].state='unavailable';if(history[id])history[id].forEach(r=>r.state='unavailable');}
if(o.availability==='daily-unavailable')for(const id of Object.values(dailyId)){if(states[id])states[id].state='unavailable';}
if(o.availability==='cumulative-unavailable')for(const id of Object.values(cumulativeCfg)){if(states[id])states[id].state='unavailable';if(history[id]?.length)history[id].at(-1).state='unavailable';}
// Focused history faults affect Home independently of the other channels.
const historyCase=o.historyCase||'normal',homeCounter=cumulativeCfg.home,homePower='sensor.demo_house_load',homeDaily=dailyId.home;
if(['counter-reset','reset-and-gap'].includes(historyCase)&&homeCounter&&history[homeCounter]){
 const rows=history[homeCounter],first=rows.findIndex(r=>Date.parse(r.last_changed)>DAY),last=rows.length-1;
 if(first>=0&&first<last){const i=Math.floor((first+last)/2),base=Number(rows[i].state);for(let j=i;j<=last;j++)rows[j].state=String(round(Number(rows[j].state)-base));states[homeCounter].state=rows[last].state;}
}
if(historyCase==='missing-baseline'&&homeCounter&&history[homeCounter])history[homeCounter]=history[homeCounter].filter(r=>Date.parse(r.last_changed)>DAY);
if(['power-gap','reset-and-gap'].includes(historyCase)&&history[homePower]?.length>=3){const rows=history[homePower];rows[Math.floor(rows.length/2)].state='unavailable';}
if(['pv-short-gap','pv-long-gap'].includes(historyCase))for(let i=1;i<=3;i++)injectPVGap(history['sensor.demo_pv'+i],DAY,now,historyCase);
if(historyCase==='stale-native'&&states[homeDaily]){states[homeDaily].state='12.34';states[homeDaily].last_changed=states[homeDaily].last_updated=iso(DAY-60000);}
// Integration conditions change optional data only, not installed hardware,
// sign conventions or actual energy sensors. Preserve stale attributes on
// unavailable entities to verify the card does not treat them as fresh data.
const slot=newIntervals?now:Math.floor(now/1800000)*1800000,series=(d,exp=false)=>newIntervals?syntheticSeries(d,d===DAY?END:d===END?NEXT_END:DAY,exp):Array.from({length:48},(_,i)=>({from:iso(d+i*1800000),to:iso(d+(i+1)*1800000),price:rate(d+i*1800000,exp)}));
if((o.integrationCase||'').startsWith('generic-')){
 const currency=fixtureCurrency(o),minor=['GBP','EUR','USD','CAD','AUD','NZD','CHF'].includes(currency),unit=currency==='GBP'?'p/kWh':currency==='CHF'?'Rp/kWh':'c/kWh';
 put('sensor.demo_generic_import_rate',o.integrationCase==='generic-unit-mixed'?(minor?rate(slot)*100:rate(slot)*1000):rate(slot),o.integrationCase==='generic-unit-mixed'?(minor?unit:currency+'/MWh'):currency+'/kWh');
 put('sensor.demo_generic_export_rate',rate(slot,true),currency+'/kWh');if(o.integrationCase==='generic-current-unavailable')states['sensor.demo_generic_import_rate'].state='unavailable';
 const today=series(DAY);if(o.integrationCase==='generic-unit-mixed')for(const r of today)r.price=round(r.price*1000);if(o.integrationCase==='generic-partial'){today.splice(24,3);today.push({...today[4],price:9.99});today.push({from:'not a date',to:iso(DAY),price:9.99});}
 if(o.integrationCase==='generic-interval-conflicts'){const duplicate={...today[3]},overlap={from:today[10].from,to:today[13].to,price:round(today[10].price+fixtureStep(o)*3)};today.splice(20,1);today.push(duplicate,overlap);}
 put('sensor.demo_generic_prices',today.length,'',{today,tomorrow:series(END)});
 // Dedicated synthetic negative-rate forecast fixtures. These are deliberately
 // separate from hardware model fixtures and do not alter the live measurements.
 if(o.integrationCase.startsWith('generic-negative-')&&states['predbat.best_import_energy']){
  const id='predbat.best_import_energy',r={};let amount=totals.grid_import||0;
  for(let t=now;t<=NEXT_END;t+=S){
   if(o.integrationCase==='generic-negative-incomplete'&&t>=now+3600000)break;
   r[iso(t)]=round(amount);
   const negative=rate(t)<0;
   amount+=(o.integrationCase==='generic-negative-offset'?(negative?.05:.14):(negative?.12:.025));
  }
  put(id,r[iso(END)]??Object.values(r).at(-1),'kWh',{today:r[iso(END)],results:r});
 }
 const exported=series(DAY,true);put('sensor.demo_generic_export_prices',exported.length,'',{rates:exported,...(o.integrationCase?.startsWith('generic-export-')?{tomorrow:series(END,true)}:{})});
}
if(o.integrationCase==='octopus-ambiguous'&&o.octopusInstalled){
 for(const id of Object.keys(states).filter(id=>id.includes('octopus_energy_electricity_demo_import')))states[id.replace('_demo_import','_other_import')]={...states[id],entity_id:id.replace('_demo_import','_other_import'),state:id.endsWith('_current_rate')?'unavailable':states[id].state};
}
// Specific data outages leave actual measured energy and other forecasts intact.
if(o.panelCase==='solar-unknown')for(const id of ['sensor.predbat_pv_today','sensor.predbat_pv_forecast_h0','predbat.best_pv_energy']){if(states[id])states[id].state='unavailable';delete past[id];}
if(o.panelCase==='grid-unknown'){if(states['predbat.best_export_energy'])states['predbat.best_export_energy'].state='unavailable';delete past['predbat.best_export_energy'];}
if(o.panelCase==='period-variance'&&states['sensor.predbat_pv_today']&&states['sensor.demo_solar_daily']&&now>DAY&&now<END&&now%1800000===0){
 const id='sensor.predbat_pv_today',elapsed=(now-DAY)/3600000,future=(END-now)/3600000;
 const curve=(left,right)=>Array.from({length:(END-DAY)/1800000},(_,i)=>({period_start:iso(DAY+i*1800000),pv_estimateCL:DAY+i*1800000<now?left/elapsed:right/future}));
 const original={...states[id],state:'1.17',attributes:{...states[id].attributes,totalCL:1.17,remainingCL:1.17,detailedForecast:curve(.39,.78)},last_changed:iso(DAY+2000),last_updated:iso(DAY+2000)};
 past[id]=[original];states[id].state='1.27';Object.assign(states[id].attributes,{totalCL:1.27,remainingCL:.97,detailedForecast:curve(.30,.97)});states['sensor.demo_solar_daily'].state='0.3';for(const id of Object.keys(states).filter(id=>/^sensor\.demo_pv[1-3]_daily$/.test(id)))states[id].state=String(.3/Math.max(1,+o.pv));if(states['sensor.demo_solar_hour'])states['sensor.demo_solar_hour'].state='0.03';
}
if(o.panelCase==='schedule-dst-repeat'&&['generic-dst-autumn','generic-dst-autumn-late'].includes(o.integrationCase)&&states['predbat.plan_html']){
 // Two distinct 01:00–01:30 local charge windows, separated by demand.
 // Choose 00:30 local on the UK autumn fixture to see both in the timeline.
 const first=DAY+3600000,second=first+3600000;
 for(const r of states['predbat.plan_html'].attributes.raw.rows){
  const t=Date.parse(r.time),charge=t===first||t===second;
  r.state=r.state_text=charge?'Chrg':'Demand';
  r.import_rate=t===first?7.5:t===second?9.25:21;
  r.export_rate=12;
 }
}
if(['schedule-rates','schedule-rate-missing'].includes(o.panelCase)&&states['predbat.plan_html']){
 const rows=states['predbat.plan_html'].attributes.raw.rows,start=Math.floor(now/1800000)*1800000+1800000;
 // Deliberately different adjusted rates to demonstrate raw unit-rate selection.
 const plan=[['Chrg',7.5,12],['Chrg',9.25,12],['Demand',21,12],['Export',21,12],['Export',21,18],['Demand',21,12],['Chrg',-2.5,12],['Chrg',0,12],['Demand',21,12],['Chrg',8,12],['Demand',21,12]];
 for(const r of rows){const i=(Date.parse(r.time)-start)/1800000;if(i===-1||Date.parse(r.time)<start)r.state=r.state_text='Demand';if(!Number.isInteger(i)||i<0||i>=plan.length)continue;const [state,imp,exp]=plan[i];r.state=r.state_text=state;r.import_rate=imp;r.export_rate=exp;r.import_rate_adjusted=imp+2;r.export_rate_adjusted=exp-1;if(o.panelCase==='schedule-rate-missing'&&i===1)delete r.import_rate;}
}
// Raw Predbat plan begins partway through an active settlement slot. The
// schedule can recover the slot start, while the raw price verifies that slot.
if(['schedule-rate-active-charge','schedule-rate-active-export'].includes(o.panelCase)&&states['predbat.plan_html']){
 const rows=states['predbat.plan_html'].attributes.raw.rows,floor=Math.floor(now/1800000)*1800000,exp=o.panelCase==='schedule-rate-active-export';
 for(const r of rows){if(Date.parse(r.time)<floor+1800000){r.state=r.state_text=exp?'Export':'Chrg';r.slot_minute=(floor-DAY)/60000;r.import_rate=7.5;r.export_rate=12;r.import_rate_adjusted=9.5;r.export_rate_adjusted=11;}else if(Date.parse(r.time)===floor+1800000){r.state=r.state_text='Demand';}}
}
if(o.panelCase==='export-none')for(const r of states['predbat.plan_html']?.attributes.raw.rows||[])if(r.state==='Export'){r.state='Demand';r.state_text='Demand';}
const integrationCase=o.integrationCase||'normal';
if(integrationCase==='predbat-unavailable')for(const id of Object.keys(states))if(id.startsWith('predbat.')||id.startsWith('sensor.predbat_')||id.startsWith('select.predbat_')||id.startsWith('switch.predbat_')){states[id].state='unavailable';if(past[id])past[id]=past[id].map(r=>({...r,state:'unavailable'}));}
if(integrationCase==='predbat-partial')for(const id of ['predbat.best_load_energy','predbat.load_energy_adjusted','predbat.best_export_energy']){delete states[id];delete past[id];}
if(integrationCase==='octopus-unavailable')for(const id of Object.keys(states))if(id.includes('octopus_energy_electricity_'))states[id].state='unavailable';
if(integrationCase==='cost-unavailable')for(const id of ['sensor.demo_import_daily_cost','sensor.demo_export_daily_compensation'])if(states[id])states[id].state='unavailable';
if(integrationCase==='import-cost-only')delete states['sensor.demo_export_daily_compensation'];
if(integrationCase==='export-cost-only')delete states['sensor.demo_import_daily_cost'];
if(integrationCase==='no-published-rates')for(const id of Object.keys(states))if(id.startsWith('event.octopus_energy_electricity_'))delete states[id];
const hass={states,config:{time_zone:zone,currency:fixtureCurrency(o),unit_system:{length:'km'}},locale:{language:'en-GB',number_format:'language'},language:'en-GB',themes:{darkMode:o.theme==='dark'},callApi:async(method,path)=>{requests.push({kind:'REST',request:decodeURIComponent(path)});if(!o.recorder)throw Error('Recorder disabled by Lab');if(method!=='GET'||!path.startsWith('history/period/'))throw Error('Unsupported mock REST request');const url=new URL(path,'http://fixture/'),start=Date.parse(decodeURIComponent(url.pathname.split('/').at(-1))),end=Date.parse(url.searchParams.get('end_time'))||now,ids=(url.searchParams.get('filter_entity_id')||'').split(',');return ids.map(id=>{if(!states[id])return [];if(Object.hasOwn(past,id)&&end<=DAY+300000)return past[id];const r=history[id]||[];const prev=r.findLast(x=>Date.parse(x.last_changed)<start);return [...(prev?[prev]:[]),...r.filter(x=>Date.parse(x.last_changed)>=start&&Date.parse(x.last_changed)<=end)];});},callWS:async q=>{requests.push({kind:'WS',request:JSON.stringify(q)});if(!o.recorder)throw Error('Recorder disabled by Lab');if(q.type!=='recorder/statistics_during_period')throw Error('Unsupported mock WS request');return Object.fromEntries(q.statistic_ids.map(id=>[id,states[id]?Array.from({length:36},(_,i)=>({start:PREV+(i-35)*D,end:i===35?DAY:PREV+(i-34)*D,change:round((id.includes('compensation')?.13+.08*Math.sin(i):3.1+1.4*Math.sin(i*.77))*fixtureFactor(o)),mean:.52*fixtureFactor(o),min:.52*fixtureFactor(o),max:.52*fixtureFactor(o)})):[]]));}};return {cfg,states,hass,history,now,requests,day:DAY,calendar:cal};}
// Block YAML is deliberately readable and copyable into the HA editor.
function yaml(o,level=0){
 const scalar=v=>typeof v==='string'&&/^[a-zA-Z_][\w./:-]*$/.test(v)&&! /^(?:y|n|yes|no|on|off|true|false|null)$/i.test(v)?v:JSON.stringify(v);
 const lines=(v,n)=>{const pad='  '.repeat(n),complex=x=>x!==null&&typeof x==='object'&&Object.keys(x).length;
  if(Array.isArray(v))return v.map(x=>{if(!complex(x))return pad+'- '+scalar(x);const nested=lines(x,n+1).split('\n');return pad+'- '+nested[0].slice(pad.length+2)+(nested.length>1?'\n'+nested.slice(1).join('\n'):'');}).join('\n');
  return Object.entries(v).map(([k,x])=>pad+scalar(k)+':'+(complex(x)?'\n'+lines(x,n+1):' '+scalar(x))).join('\n');
 };return lines(o,level);
}

// Setup fixtures model aggregate Live, statistics and Costs discovery.
// Existing manual fixtures and all inherited controls stay intact.
function config(o){return o.setupMode==='discovery'?{type:'custom:ha-energy-topology-card'}:manualConfig(o);}
function createDiscovery(o,manualBase=null){
 const test=o.discoveryCase||'normal',inverted=test==='inverted-source';
 // In editor sessions, both setup modes share the same HA-like context.
 // A manual-start fixture retains its manual physical model and power signs;
 // automatic sources refer to that model, not a different simulation.
 const gridInverted=manualBase?o.gridSign==='export':inverted,batteryInverted=manualBase?o.batSign!=='discharge':inverted;
 const aggregate={...o,setupMode:'manual',pv:'0',solar:+o.pv>0||o.solar,phase:'1',phaseMonitoring:'none',phaseMode:'direct',gridSign:gridInverted?'export':'import',batSign:batteryInverted?'charge':'discharge',predbat:false,octopus:false,costs:true,batteryCase:'existing',integrationCase:test==='international-eur'?'generic-current':'normal',currency:test==='international-eur'?'EUR':o.currency,daily:'native',overrides:{}};
 const f=manualBase||createManual(aggregate);
 const states=f.states,manual=manualConfig(aggregate).entities;
 // PV-only manual setups still have a synthetic aggregate source available
 // to the Energy Dashboard. Derive it from exactly the same string readings.
 if(manualBase&&manual.solar_power&&!states[manual.solar_power]){
  const pvs=Array.from({length:+o.pv},(_,i)=>'sensor.demo_pv'+(i+1));
  const aggregateState=(rows)=>{const values=rows.map(r=>r?.state);return values.length&&values.every(v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v)))?String(round(values.reduce((a,v)=>a+Number(v),0))):'unavailable';};
  const source=states[pvs[0]],id=manual.solar_power,attributes={unit_of_measurement:'W',device_class:'power',state_class:'measurement'};
  states[id]={entity_id:id,state:aggregateState(pvs.map(k=>states[k])),attributes,last_changed:source?.last_changed||iso(f.now),last_updated:source?.last_updated||iso(f.now)};
  const histories=pvs.map(k=>f.history[k]||[]);
  f.history[id]=(histories[0]||[]).map((row,i)=>({...row,entity_id:id,attributes,state:aggregateState(histories.map(h=>h[i]))}));
 }
 for(const [k,entity] of Object.entries(manual)){if(!states[entity])continue;Object.assign(states[entity].attributes,{device_class:k==='battery_soc'?'battery':'power',state_class:'measurement'});}
 const power=(entity,reverse=false)=>reverse?{power_config:{stat_rate_inverted:entity}}:{stat_rate:entity};
 const sources=[{type:'grid',stat_energy_from:'sensor.demo_import_daily',stat_energy_to:'sensor.demo_export_daily',...power(manual.grid_power,gridInverted)},{type:'home',stat_energy_to:'sensor.demo_home_daily',stat_rate:manual.house_load}];
 if(manual.solar_power)sources.push({type:'solar',stat_energy_from:'sensor.demo_solar_daily',stat_rate:manual.solar_power});
 if(manual.battery_power)sources.push({type:'battery',stat_energy_from:'sensor.demo_discharge_daily',stat_energy_to:'sensor.demo_charge_daily',...power(manual.battery_power,batteryInverted),stat_soc:manual.battery_soc,capacity:11.6});
 let prefs={energy_sources:sources};
 const g=sources[0],home=sources[1],solar=sources.find(s=>s.type==='solar'),bat=sources.find(s=>s.type==='battery');
 const currency=f.hass.config.currency,put=(id,value,unit,attrs={})=>states[id]={entity_id:id,state:String(value),attributes:{unit_of_measurement:unit,...attrs},last_changed:iso(f.now),last_updated:iso(f.now)};
 const importRate='sensor.demo_discovery_import_rate',exportRate='sensor.demo_discovery_export_rate';
 put(importRate,test==='negative-rates'?-.042:.0779,currency+'/kWh');put(exportRate,test==='negative-rates'?0:.12,currency+'/kWh');
 g.entity_energy_price=importRate;if(solar||bat)g.entity_energy_price_export=exportRate;else delete g.stat_energy_to;
 if(test==='fixed-rates'){delete g.entity_energy_price;delete g.entity_energy_price_export;g.number_energy_price=.18;if(solar||bat)g.number_energy_price_export=0;}
 if(test==='no-capacity'&&bat)delete bat.capacity;
 if(test==='capacity-entity'&&bat){delete bat.capacity;bat.entity_capacity='sensor.demo_discovery_capacity';put(bat.entity_capacity,11600,'Wh',{device_class:'energy_storage'});}
 const importCost='sensor.demo_import_daily_cost',exportCost='sensor.demo_export_daily_compensation';
 const info={cost_sensors:{[g.stat_energy_from]:importCost,...(g.stat_energy_to?{[g.stat_energy_to]:exportCost}:{})},solar_forecast_domains:['forecast_solar']};
 if(test==='explicit-costs'){g.stat_cost=importCost;if(g.stat_energy_to)g.stat_compensation=exportCost;}
 // Synthetic statistics use a nonzero prior Recorder sum; today's energy is
 // growth, not the raw sum nor the raw entity state. Raw lifetime fixture
 // values intentionally differ from the daily deltas.
 const measurements=new Map();
 for(const source of sources)for(const key of ['stat_energy_from','stat_energy_to']){
  const id=source[key];if(!id||measurements.has(id))continue;
  measurements.set(id,{total:Number(states[id]?.state),unit:'kWh',energy:true});
 }
 measurements.set(importCost,{total:test==='negative-rates'?-.65:Number(states[importCost]?.state),unit:currency,energy:false});
 measurements.set(exportCost,{total:test==='negative-rates'?0:Number(states[exportCost]?.state),unit:currency,energy:false});
 if(test==='lifetime-counters')for(const [id,m] of measurements)if(states[id])states[id].state=String(1000+m.total);
 if(test==='external-statistics'){const id=home.stat_energy_to,m=measurements.get(id);home.stat_energy_to='demo:home_energy';measurements.delete(id);measurements.set(home.stat_energy_to,m);}
 if(test==='mixed-stat-units'){const id=g.stat_energy_from,m=measurements.get(id);m.unit='Wh';m.total*=1000;states[id].state=String(Number(states[id].state)*1000);states[id].attributes.unit_of_measurement='Wh';}
 if(test==='missing-statistics')measurements.delete(home.stat_energy_to);
 if(test==='missing-home')delete home.stat_rate;
 if(test==='missing-solar'){if(solar)delete solar.stat_rate;else sources.push({type:'solar',stat_energy_from:'sensor.demo_solar_daily'});}
 if(test==='missing-battery'){if(bat){delete bat.stat_rate;delete bat.power_config;}else sources.push({type:'battery',stat_energy_from:'sensor.demo_discharge_daily'});}
 if(test==='wrong-unit'&&states[manual.grid_power])states[manual.grid_power].attributes.unit_of_measurement='kWh';
 if(test==='ambiguous')sources.push({...g,stat_rate:'sensor.demo_second_meter'});
 if(test==='split-without-net'){delete g.stat_rate;g.power_config={stat_rate_from:'sensor.demo_grid_import_power',stat_rate_to:'sensor.demo_grid_export_power'};}
 if(test==='empty')prefs={energy_sources:[]};
 if(test==='unsupported')prefs={unexpected:[]};
 if(test==='resource-schema')prefs={sources:sources.map(({type,power_config,...rest})=>({resource:'electricity',type:({grid:'meter',solar:'production',battery:'storage',home:'home'})[type],...rest,...(power_config?{rate_config:power_config}:{})}))};
 const callWS=f.hass.callWS;
 f.hass.callWS=async q=>{
  if(!['energy/get_prefs','energy/info','recorder/get_statistics_metadata','recorder/list_statistic_ids','recorder/statistics_during_period'].includes(q.type))return callWS(q);
  f.requests.push({kind:'WS',request:JSON.stringify(q)});
  if(q.type==='energy/get_prefs'){
   if(test==='denied')throw Error('Simulated Energy Dashboard permission failure');
   if(test==='delayed')await new Promise(r=>setTimeout(r,800));
   return prefs;
  }
  if(q.type==='energy/info'){
   if(test==='no-cost-info'||test==='explicit-costs')throw Error('Simulated Energy info unavailable');
   return info;
  }
  if(!o.recorder)throw Error('Recorder disabled by Lab');
  if(q.type==='recorder/get_statistics_metadata'||q.type==='recorder/list_statistic_ids'){
   return [...measurements].filter(([id,m])=>(!q.statistic_ids||q.statistic_ids.includes(id))&&Number.isFinite(m.total)).map(([id,m])=>({statistic_id:id,has_sum:true,statistics_unit_of_measurement:m.unit,display_unit_of_measurement:m.unit,unit_class:m.energy?'energy':null,source:id.includes(':')?'demo':'recorder'}));
  }
  if(q.period==='day'){
   return Object.fromEntries(q.statistic_ids.map(id=>[id,measurements.has(id)?Array.from({length:36},(_,i)=>{const start=f.day;return {start:start-(36-i)*86400000,end:start-(35-i)*86400000,change:round((id===exportCost?.13+.08*Math.sin(i):3.1+1.4*Math.sin(i*.77))*fixtureFactor(o))};}):[]]));
  }
  const step=q.period==='hour'?3600000:300000,start=Date.parse(q.start_time),end=Date.parse(q.end_time);
  return Object.fromEntries(q.statistic_ids.map(id=>{
   const m=measurements.get(id);if(!m||!Number.isFinite(m.total))return [id,[]];
   const rows=[];for(let t=start;t+step<=end;t+=step){const fraction=Math.max(0,Math.min(1,(t+step-f.day)/Math.max(step,f.now-f.day)));
    // Signed sum growth and zero values are valid; broken coverage stays unknown.
    if(test==='partial-statistics'&&id===home.stat_energy_to&&t===f.day+step)continue;
    rows.push({start:t,end:t+step,sum:2000+m.total*fraction});
   }
   return [id,rows];
  }));
 };
 // When testing the visual editor, provide independently selectable PV and
 // phase sensors without changing the automatic aggregate mapping or baseline fixtures.
 if(o.editor){
  for(const mode of ['direct','calculated']){
   const extra=createManual({...o,setupMode:'manual',pv:String(+o.pv||3),solar:true,phase:'3',phaseMonitoring:'all',phaseMode:mode,battery:true,soc:true,gridSign:gridInverted?'export':'import',batSign:batteryInverted?'charge':'discharge',costs:false,predbat:false,octopus:false,overrides:{}});
   for(const [id,state] of Object.entries(extra.states))if(!Object.hasOwn(states,id)){states[id]=state;if(extra.history[id])f.history[id]=extra.history[id];}
  }
  put('sensor.demo_alternative_grid',Number(states[manual.grid_power]?.state)||0,'W',{device_class:'power'});
  put('sensor.demo_alternative_home',Number(states[manual.house_load]?.state)||0,'W',{device_class:'power'});
 }
 f.info=info;f.measurements=measurements;
 f.cfg=config(o);f.prefs=prefs;return f;
}
// Anonymized, synthetic reference profile; deliberately renamed entity IDs
// and stripped unique IDs from list response, mirroring the real registry.
function supplementFixture(f,o){
 const scenario=o.editor?(o.supplementCase||'none'):'none';
 const entries=[],devices=[];
 if(scenario!=='none'&&scenario!=='denied'){
  const device='demo-device',entry='demo-entry',prefix='reference_';
  devices.push({id:device,manufacturer:'SolaX Power',model:scenario==='unsupported'?'Unverified hybrid':'X3-Hybrid-8kW'});
  const add=(id,role,{disabled=null,uidPrefix=prefix,deviceId=device,entryId=entry}={})=>entries.push({entity_id:id,platform:'solax_modbus',device_id:deviceId,config_entry_id:entryId,unique_id:uidPrefix+role,disabled_by:disabled,translation_key:null});
  const put=(id,value,unit='W',deviceClass='power')=>f.states[id]={entity_id:id,state:String(value),attributes:{unit_of_measurement:unit,device_class:deviceClass,state_class:deviceClass==='energy'?'total_increasing':'measurement'},last_changed:iso(f.now),last_updated:iso(f.now)};
  const power=(id,role)=>{if(f.states[id]){Object.assign(f.states[id].attributes,{device_class:'power',state_class:'measurement'});add(id,role);}};
  const sources=f.prefs?.energy_sources||f.prefs?.sources||[],grid=sources.find(x=>x.type==='grid'||x.type==='meter');
  const pcKey=Object.hasOwn(f.prefs||{},'sources')?'rate_config':'power_config';
  const battery=sources.find(x=>x.type==='battery'||x.type==='storage');
  const gridInverted=grid?.[pcKey]?.stat_rate_inverted==='sensor.demo_grid_power';
  const gridValue=Number(f.states['sensor.demo_grid_power']?.state)||0,homeValue=Number(f.states['sensor.demo_house_load']?.state)||0,solarValue=Number(f.states['sensor.demo_solar_power']?.state)||0,netImport=gridInverted?-gridValue:gridValue;
  power('sensor.demo_house_load','house_load');power('sensor.demo_solar_power','pv_power_total');
  if(gridInverted)power('sensor.demo_grid_power','measured_power');
  else if(grid){
   grid[pcKey]={stat_rate_from:'sensor.demo_solax_import',stat_rate_to:'sensor.demo_solax_export'};
   grid.stat_rate='sensor.demo_grid_power';
   put('sensor.demo_solax_import',Math.max(0,netImport));put('sensor.demo_solax_export',Math.max(0,-netImport));
   add('sensor.demo_solax_import','grid_import');add('sensor.demo_solax_export','grid_export');
  }
  if(battery&&f.states['sensor.demo_battery_power']){
   if(battery[pcKey]?.stat_rate_inverted==='sensor.demo_battery_power')power('sensor.demo_battery_power','battery_power_charge');
   else{put('sensor.demo_native_battery_charge',-Number(f.states['sensor.demo_battery_power'].state));add('sensor.demo_native_battery_charge','battery_power_charge');battery[pcKey]={stat_rate_inverted:'sensor.demo_native_battery_charge'};battery.stat_rate='sensor.demo_battery_power';}
  }
  // Explicit duplicate aggregate meter entities; never selected as supplement.
  put('sensor.demo_primary_grid',-netImport);add('sensor.demo_primary_grid','measured_power',{uidPrefix:gridInverted?'alternate_':prefix});
  put('sensor.demo_secondary_grid',-netImport);add('sensor.demo_secondary_grid','measured_power',{uidPrefix:'reference_meter_1_'});
  add('sensor.demo_disabled_meter','measured_power',{disabled:'integration',uidPrefix:'reference_meter_2_'});
  for(let i=1;i<=2;i++){
   const id='sensor.demo_discovered_string_'+i;
   put(id,scenario==='zero-channel'?(i===1?solarValue:0):solarValue/2);add(id,'pv_power_'+i);
   if(['pv-short-gap','pv-long-gap'].includes(o.historyCase)&&f.history['sensor.demo_solar_power']){
    f.history[id]=f.history['sensor.demo_solar_power'].map(r=>({...r,entity_id:id,state:Number.isFinite(Number(r.state))?String(scenario==='zero-channel'?(i===1?Number(r.state):0):Number(r.state)/2):r.state}));
    injectPVGap(f.history[id],f.day,f.now,o.historyCase);
   }
  }
  add('sensor.demo_disabled_string_3','pv_power_3',{disabled:'integration'});
  for(const [i,part] of [.3,.5,.2].entries()){
   const n=i+1,gridId='sensor.demo_discovered_grid_'+n,invId='sensor.demo_discovered_inverter_'+n;
   put(gridId,-netImport*part);put(invId,(homeValue-netImport)*part);
   add(gridId,'measured_power_l'+n,{disabled:scenario==='partial'&&n===2?'integration':null});
   add(invId,'inverter_power_l'+n);
   add('sensor.demo_disabled_meter_phase_'+n,'measured_power_l'+n,{disabled:'integration',uidPrefix:'reference_meter_2_'});
  }
  if(scenario==='ambiguous'){
   put('sensor.demo_duplicate_string',solarValue/2);add('sensor.demo_duplicate_string','pv_power_1');
   put('sensor.demo_duplicate_phase',-netImport*.3);add('sensor.demo_duplicate_phase','measured_power_l1');
  }
  if(scenario==='multiple'){
   devices.push({id:'demo-other-device',manufacturer:'SolaX Power',model:'X3-Hybrid-8kW'});
   put('sensor.demo_other_string',200);add('sensor.demo_other_string','pv_power_1',{deviceId:'demo-other-device',entryId:'demo-other-entry',uidPrefix:'other_'});
  }
  if(scenario==='wrong-scope'){
   const r=entries.find(r=>r.entity_id==='sensor.demo_house_load');if(r){devices.push({id:'other-device',manufacturer:'SolaX Power',model:'X3-Hybrid-8kW'});r.device_id='other-device';r.config_entry_id='other-entry';r.unique_id='other_house_load';}
  }
  for(const [id,role] of [['sensor.demo_import_daily','today_s_import_energy'],['sensor.demo_export_daily','today_s_export_energy'],['sensor.demo_solar_daily','today_s_solar_energy'],['sensor.demo_charge_daily','battery_input_energy_today'],['sensor.demo_discharge_daily','battery_output_energy_today']]){
   if(f.states[id]){Object.assign(f.states[id].attributes,{device_class:'energy',state_class:'total_increasing'});add(id,role);}
  }
  if(scenario==='missing-daily'&&grid){delete grid.stat_energy_from;}
 }
 const original=f.hass.callWS;
 f.hass.callWS=async q=>{
  if(!['config/entity_registry/list','config/device_registry/list','config/entity_registry/get_entries','config/entity_registry/get'].includes(q.type))return original(q);
  f.requests.push({kind:'WS',request:JSON.stringify(q)});
  if(scenario==='denied')throw Error('Simulated registry permission denied');
  if(q.type==='config/device_registry/list')return devices;
  if(q.type==='config/entity_registry/list')return entries.map(({unique_id,...r})=>r);
  if(q.type==='config/entity_registry/get')return entries.find(e=>e.entity_id===q.entity_id);
  return Object.fromEntries(q.entity_ids.map(id=>[id,entries.find(e=>e.entity_id===id)||null]));
 };
 f.registry={entries,devices};return f;
}
// Independent editor-only tariff / Predbat discovery scenarios. Keep all
// existing non-editor and deterministic fixtures byte-for-byte equivalent.
function integrationDiscoveryFixture(f,o){
 const mode=o.integrationDiscoveryCase;
 if(!o.editor||!mode||mode==='existing')return f;
 const states=f.states,grid=f.prefs?.energy_sources?.find(s=>s.type==='grid');
 const imp='sensor.octopus_energy_electricity_demo_import_current_rate',exp='sensor.octopus_energy_electricity_demo_export_current_rate';
 if(grid&&(o.discoveryCase||'normal')==='normal'&&o.octopusInstalled){
  if(['anchored','multiple-anchored','custom-prefix','multiple-prefix','no-schedules'].includes(mode)){
   if(states[imp])grid.entity_energy_price=imp;
   if(states[exp]&&grid.stat_energy_to)grid.entity_energy_price_export=exp;
  }else if(['unanchored','multiple-unanchored'].includes(mode)){
   delete grid.entity_energy_price;delete grid.entity_energy_price_export;
  }
 }
 if(mode.startsWith('multiple-')&&mode.endsWith('anchored')&&states[imp]){
  const other=imp.replace('_demo_import','_other_import');states[other]={...states[imp],entity_id:other};
 }
 if(mode==='no-schedules')for(const id of Object.keys(states))if(id.startsWith('event.octopus_energy_electricity_'))delete states[id];
 if(['custom-prefix','multiple-prefix'].includes(mode))for(const id of Object.keys(states)){
  if(!/^(predbat\.|sensor\.predbat_|select\.predbat_|switch\.predbat_)/.test(id))continue;
  const alias=id.replace('predbat','demo_predbat');states[alias]={...states[id],entity_id:alias};
  if(mode==='custom-prefix')delete states[id];
 }
 return f;
}
function create(o){
 if(o.setupMode==='discovery')return integrationDiscoveryFixture(supplementFixture(createDiscovery(o),o),o);
 if(o.editor)return integrationDiscoveryFixture(supplementFixture(createDiscovery(o,createManual({...o,costs:true})),o),o);
 return createManual(o);
}
window.LabFixtures={config,create,yaml,calendar};})();
