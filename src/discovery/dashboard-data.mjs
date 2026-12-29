// Optional read-only dashboard data. The original Live resolver remains the gate;
// statistics are not entity IDs, raw counter values are not daily consumption.
import { filterDashboard } from './overrides.mjs';
import { decodeSources } from './energy-dashboard.mjs';
import { costCurrency,costRateFactor,moneyFactor } from '../costs/currency.mjs';
import { midnight } from '../core/time-format.mjs';

const FIVE=300000,HOUR=3600000,DEADLINE=10000;
const isObject=x=>x!=null&&typeof x==='object'&&!Array.isArray(x);
const own=(o,k)=>o!=null&&Object.hasOwn(o,k);
const statId=v=>typeof v==='string'&&/^[a-z0-9_]+[.:][a-z0-9_]+$/.test(v);
const sensorId=v=>typeof v==='string'&&/^sensor\.[a-z0-9_]+$/.test(v);
const energyFactor=u=>({wh:.001,kwh:1,mwh:1000})[String(u??'').trim().toLowerCase()]??null;
const zoneOf=h=>h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone;
const currencyOf=h=>h?.config?.currency?costCurrency(h):null;
const finite=Number.isFinite;
const iso=t=>new Date(t).toISOString();
const unique=a=>[...new Set(a)];

function dashboardSources(prefs,h,info=null){
 const r=decodeSources(prefs),energy={},costs={},config={},currency=currencyOf(h);
 if(!r.ok)return {energy,costs,config};
 const one=role=>r.grouped[role].length===1?r.grouped[role][0]:null;
 const g=one('grid'),b=one('battery'),s=one('solar'),home=one('home');
 function put(key,value){if(statId(value))energy[key]=[value];}
 put('grid_import',g?.stat_energy_from);put('grid_export',g?.stat_energy_to);
 put('home',home?.stat_energy_to);put('solar',s?.stat_energy_from);
 const chargeKeys=['stat_energy_from_grid','stat_energy_from_solar'],dischargeKeys=['stat_energy_to_home','stat_energy_to_grid'],directionKeys=[...chargeKeys,...dischargeKeys];
 if(b){
  const hasDirections=directionKeys.some(k=>b[k]!=null);
  if(!hasDirections){put('battery_charge',b.stat_energy_to);put('battery_discharge',b.stat_energy_from);}
  else if(b.stat_energy_to==null&&b.stat_energy_from==null){
   const charge=chargeKeys.filter(k=>b[k]!=null).map(k=>b[k]),discharge=dischargeKeys.filter(k=>b[k]!=null).map(k=>b[k]);
   if(charge.length&&discharge.length&&[...charge,...discharge].every(statId)){
    energy.battery_charge=charge;energy.battery_discharge=discharge;
   }
  }
  const capacity=b.capacity,entity=b.entity_capacity;
  if(entity==null&&finite(capacity)&&capacity>0)config.battery={capacity_kwh:capacity};
  else if(capacity==null&&sensorId(entity)&&energyFactor(h?.states?.[entity]?.attributes?.unit_of_measurement)!=null&&(h.states[entity].attributes.device_class==null||['energy','energy_storage'].includes(h.states[entity].attributes.device_class)))config.battery={capacity_entity:entity};
 }
 // A statistic may not be counted in multiple roles (or twice within one role).
 const counts=new Map();for(const id of Object.values(energy).flat())counts.set(id,(counts.get(id)||0)+1);
 for(const k of Object.keys(energy))if(energy[k].some(id=>counts.get(id)>1))delete energy[k];
 if(g&&currency){
  const rate=(key,field,fixedField)=>{
   const id=g[field],fixed=g[fixedField];
   if(id!=null&&fixed!=null)return;
   if(id!=null){
    const a=h?.states?.[id]?.attributes;
    if(sensorId(id)&&a&&costRateFactor(a.unit_of_measurement,currency)!=null)(config.cost_entities??={})[key+'_rate']=id;
   }else if(finite(fixed))(config.tariffs??={})[key]={fixed_rate:fixed,unit:currency+'/kWh'};
  };
  rate('import','entity_energy_price','number_energy_price');rate('export','entity_energy_price_export','number_energy_price_export');
  const mapped=(key,energyKey,field)=>{
   const e=energy[energyKey]?.[0];if(!e)return;
   const explicit=g[field];
   const generated=isObject(info?.cost_sensors)&&own(info.cost_sensors,e)?info.cost_sensors[e]:null;
   const id=explicit!=null?explicit:generated;
   if(statId(id)&&!counts.has(id))costs[key]=id;
  };
  mapped('import_cost','grid_import','stat_cost');mapped('export_credit','grid_export','stat_compensation');
  if(costs.import_cost&&costs.import_cost===costs.export_credit){delete costs.import_cost;delete costs.export_credit;}
 }
 return {energy,costs,config};
}

// Without a validated display unit and a recorded sum, no statistic is usable.
// HA returns statistics in the display unit when no conversion is requested.
function dashboardMetadata(rows,refs,h){
 const map=new Map(),all=Object.values(refs.energy).flat(),costIds=Object.values(refs.costs),currency=currencyOf(h);
 if(!Array.isArray(rows))return map;
 const wanted=new Set([...all,...costIds]),seen=new Set();
 for(const row of rows){
  const id=row?.statistic_id;if(!wanted.has(id))continue;
  if(seen.has(id)){map.delete(id);continue;}seen.add(id);
  if(row.has_sum!==true)continue;
  const unit=row.display_unit_of_measurement??row.unit_of_measurement??row.statistics_unit_of_measurement;
  const stored=row.statistics_unit_of_measurement??row.unit_of_measurement??unit,energy=all.includes(id);
  let factor=energy?energyFactor(unit):moneyFactor(unit,currency);
  const storageFactor=energy?energyFactor(stored):moneyFactor(stored,currency);
  if(factor==null||storageFactor==null||energy&&row.unit_class!=null&&row.unit_class!=='energy')continue;
  // The unit class controls HA's automatic energy conversion. Currency statistics
  // with inconsistent display/storage units have no safe conversion.
  if(factor!==storageFactor&&(!energy||row.unit_class!=='energy'))continue;
  map.set(id,{factor,energy,period:id.includes(':')?'hour':'5minute'});
 }
 return map;
}

// HA's sum is reset-aware (as opposed to raw sensor state). Require an actual
// adjacent baseline bucket ending exactly at local midnight, contiguous buckets,
// and sufficiently recent completed data. Never treat missing rows or null as zero.
// Signed money delta is intentional; directional energy must be non-negative.
function dashboardStatistic(rows,meta,day,now,period=meta?.period){
 const step=period==='hour'?HOUR:FIVE;
 if(!meta||!Array.isArray(rows)||day%step!==0)return null;
 const bounded=rows.filter(r=>r&&finite(r.start)&&finite(r.end)&&r.start>=day-step&&r.end<=now).sort((a,b)=>a.start-b.start);
 if(bounded.length<2||bounded[0].start!==day-step||bounded[0].end!==day||!finite(bounded[0].sum))return null;
 let prev=bounded[0],sum=0;
 for(let i=1;i<bounded.length;i++){
  const r=bounded[i];
  if(r.start!==prev.end||r.end!==r.start+step||!finite(r.sum))return null;
  const delta=r.sum-prev.sum;
  if(!finite(delta)||meta.energy&&delta< -1e-8)return null;
  sum+=meta.energy?Math.max(0,delta):delta;prev=r;
 }
 const value=sum*meta.factor;
 return finite(value)&&now-prev.end<=step*3?{value,end:prev.end}:null;
}
function dashboardValues(data,day,now){
 const empty={values:{},ends:{},costs:{}};
 if(!data||data.zone!==zoneOf(data.h)||data.result?.day!==day||data.result.at>now)return empty;
 const {records}=data.result;
 const fresh=id=>{
  const r=records.get(id),meta=data.meta?.get(id);
  return r&&meta&&r.end<=now&&now-r.end<=(meta.period==='hour'?HOUR:FIVE)*3?r:null;
 };
 const out=empty;
 for(const [key,ids] of Object.entries(data.refs.energy)){
  const rows=ids.map(fresh);
  // An explicitly directional battery aggregate requires all channels for exactly
  // the same interval. Never combine different cut-offs or use a partial sum.
  if(rows.every(r=>r&&r.end===rows[0].end)){
   out.values[key]=rows.reduce((s,r)=>s+r.value,0);out.ends[key]=rows[0].end;
  }
 }
 for(const [key,id] of Object.entries(data.refs.costs)){
  const r=fresh(id);if(r)out.costs[key]=r;
 }
 return out;
}

function deadline(p){
 let timer;return Promise.race([Promise.resolve(p),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Dashboard data timed out')),DEADLINE);})]).finally(()=>clearTimeout(timer));
}
// Optional setup: called only after Live resolution. Failed info/metadata may
// not replace the working diagram or block existing history fallbacks.
function initDashboard(card,prefs,policy){
 const references=filterDashboard(dashboardSources(prefs,card.h),policy);
 const data={prefs,policy,refs:references,meta:new Map(),h:card.h,zone:zoneOf(card.h),currency:currencyOf(card.h),ready:false,pending:false,attempt:null,result:null};
 card._dashboard=data;return references.config;
}
function clearDashboard(card){card._dashboard=null;}
function loadDashboard(card){
 const d=card._dashboard;if(!d||d.loading||d.ready)return;
 d.loading=true;
 const active=()=>card._dashboard===d&&card._setupMode&&card._setupConnected;
 const h=card.h,call=q=>deadline(Promise.resolve().then(()=>active()?h.callWS(q):null));
 // No generated sensor naming heuristics: only HA's actual energy/info map.
 const infoNeeded=Object.keys(d.refs.energy).some(k=>k==='grid_import'||k==='grid_export')&&!!currencyOf(h);
 (infoNeeded?call({type:'energy/info'}).catch(()=>null):Promise.resolve(null)).then(info=>{
  if(!active())return [];
  d.refs=filterDashboard(dashboardSources(d.prefs,card.h,info),d.policy);
  const ids=unique([...Object.values(d.refs.energy).flat(),...Object.values(d.refs.costs)]);
  if(!ids.length)return [];
  return call({type:'recorder/get_statistics_metadata',statistic_ids:ids}).catch(()=>active()?call({type:'recorder/list_statistic_ids',statistic_type:'sum'}).catch(()=>[]):[]);
 }).then(rows=>{
  if(!active())return;
  d.meta=dashboardMetadata(rows,d.refs,card.h);d.ready=true;
 }).catch(()=>{if(active())d.ready=true;}).finally(()=>{
  if(active()){d.loading=false;card.update();}
 });
}
function dashboardRefresh(card,now=Date.now()){
 const d=card._dashboard;if(!d||!d.ready||!card._setupConnected||!card.h?.callWS||!d.meta.size)return;
 // Time-zone/currency changes invalidate cached values, never mix units or days.
 if(d.zone!==zoneOf(card.h)||d.currency!==currencyOf(card.h))return;
 const day=midnight(now,d.zone);
 if(d.day!==day||d.attempt>now){d.day=day;d.pending=false;d.attempt=null;d.result=null;d.token=null;}
 if(d.pending||d.attempt!=null&&now-d.attempt<FIVE||now<day+FIVE)return;
 const token={};d.token=token;d.pending=true;d.attempt=now;
 const active=()=>card._dashboard===d&&d.token===token&&card._setupConnected&&midnight(Date.now(),d.zone)===day;
 const load=period=>{
  const step=period==='hour'?HOUR:FIVE,ids=[...d.meta].filter(([,m])=>m.period===period).map(([id])=>id);
  const end=Math.floor(now/step)*step;
  if(!ids.length||day%step!==0||end<=day)return Promise.resolve([]);
  return deadline(Promise.resolve().then(()=>active()?card.h.callWS({type:'recorder/statistics_during_period',start_time:iso(day-step),end_time:iso(end),statistic_ids:ids,period,types:['sum']}):null))
    .then(response=>ids.map(id=>[id,dashboardStatistic(response?.[id],d.meta.get(id),day,now,period)]))
    .catch(()=>[]);
 };
 Promise.all([load('5minute'),load('hour')]).then(results=>{
  if(!active())return;
  d.result={day,at:now,records:new Map(results.flat().filter(([,v])=>v!=null))};
 }).finally(()=>{
  if(active()){d.pending=false;card.update();}
 });
}
function dashboardSnapshot(card,day,now){const d=card._dashboard;if(!d||d.zone!==zoneOf(card.h)||d.currency!==currencyOf(card.h))return {values:{},ends:{},costs:{}};return dashboardValues(d,day,now);}
function dashboardCostFactor(card,id){const d=card._dashboard;return d&&d.zone===zoneOf(card.h)&&d.currency===currencyOf(card.h)?d.meta?.get(id)?.factor??null:null;}
function dashboardCostActual(card,key,now=Date.now()){
 const d=card._dashboard;if(!d||d.zone!==zoneOf(card.h)||d.currency!==currencyOf(card.h))return null;
 const day=midnight(now,d.zone);
 return dashboardSnapshot(card,day,now).costs[key]??null;
}
export {dashboardSources,dashboardMetadata,dashboardStatistic,dashboardValues,initDashboard,clearDashboard,loadDashboard,dashboardRefresh,dashboardSnapshot,dashboardCostFactor,dashboardCostActual};
