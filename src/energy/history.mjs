import { DAILY_KEYS, PV_KEYS } from "../core/constants.mjs";
import { energyRead, read } from "../core/entities.mjs";
import { sameReading } from "../core/numbers.mjs";
import { dailyHardwareKeys } from "./daily.mjs";
import { calculate, readings } from "./live.mjs";

// Recorder responses may contain out-of-order or abbreviated records. Apply
 // units in chronological order; last_updated identifies attribute/unit changes
 // even if the raw state's last_changed timestamp did not change. A malformed
 // timestamp invalidates that entity's series, not the other entities. Conflicting
 // readings at one instant are unknown until the next unambiguous reading.
function recordedPoints(series,id,end,decode){
  const rows=[];
  for(const group of Array.isArray(series)?series:[]){
   if(!Array.isArray(group)||group[0]?.entity_id!==id)continue;
   for(const r of group){
    if(!r||r.entity_id&&r.entity_id!==id)return null;
    const t=Date.parse(r.last_updated??r.last_changed);
    if(!Number.isFinite(t))return null;
    if(t<=end)rows.push({t,r});
   }
  }
  rows.sort((a,b)=>a.t-b.t);let attrs={};const points=[];
  for(const {t,r} of rows){
   attrs=r.attributes??attrs;const n=decode({state:r.state,attributes:attrs});
   const v=Number.isFinite(n)?n:null,last=points.at(-1);
   if(last?.t===t){if(!sameReading(last.n,v))last.n=null;}
   else points.push({t,n:v});
  }
  return points;
 }

// Cumulative counters are non-resetting energy sensors. A missing midnight
 // baseline, explicit gap or any observed decrease invalidates the delta.
 function counterTotals(series,c,start,end){
  const result={};if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return result;
  for(const k of dailyHardwareKeys(c)){
   const id=c.cumulative_entities?.[k];if(!id)continue;
   const points=recordedPoints(series,id,end,state=>energyRead({states:{[id]:state}},id));
   if(!points)continue;const baseline=points.findLast(p=>p.t<=start);if(!baseline||baseline.n==null)continue;
   let last=baseline.n,valid=true;for(const p of points){if(p.t<=start)continue;if(p.n==null||p.n<last&&!sameReading(p.n,last)){valid=false;break;}last=Math.max(last,p.n);}
   if(valid)result[k]=last-baseline.n;
  }return result;
 }

// A recorded-power total is already an estimate. Retain the integral of the
// observed intervals for tiny gaps only: >=99% covered AND <=60 seconds
// missing in total, independently per channel. Never fill, extrapolate or
// scale unknown intervals. Counter and Dashboard-statistic rules are separate.
const MAX_POWER_GAP_MS=60000,MIN_POWER_COVERAGE_PERCENT=99;
function historyTotals(series,c,start,end){
 const keys=DAILY_KEYS,duration=end-start;
 if(!Number.isFinite(start)||!Number.isFinite(end)||duration<=0)return {total:Object.fromEntries(keys.map(k=>[k,null])),coverage:Object.fromEntries(keys.map(k=>[k,0])),duration,counters:{}};
 const ids=[...new Set(Object.keys(c.entities).filter(k=>k!=='battery_soc').map(k=>c.entities[k]).filter(Boolean))];
 const events=[];for(const id of ids){const points=recordedPoints(series,id,end,state=>read({states:{[id]:state}},id));if(!points)continue;for(const p of points)events.push({id,t:p.t,state:{state:p.n==null?'unavailable':String(p.n),attributes:{unit_of_measurement:'W'}}});}
 events.sort((a,b)=>a.t-b.t);const states={},total={},coverage={};for(const k of keys){total[k]=0;coverage[k]=0;}let t=start,i=0;while(i<events.length&&events[i].t<=start){const e=events[i++];states[e.id]=e.state;}
 function add(k,n,ms){if(Number.isFinite(n)&&n>=0){total[k]+=n*(ms/3.6e9);coverage[k]+=ms;}}
 while(t<end){const next=i<events.length?Math.min(end,events[i].t):end;const ms=next-t;if(ms>0){const v=readings({states},c),d=calculate(v);for(const k of [...PV_KEYS,'load_l1','load_l2','load_l3'])add(k,v[k],ms);add('solar',d.solar,ms);add('home',d.home,ms);if(v.grid_power!=null){add('grid_import',Math.max(0,v.grid_power),ms);add('grid_export',Math.max(0,-v.grid_power),ms);}if(v.battery_power!=null){add('battery_charge',Math.max(0,v.battery_power),ms);add('battery_discharge',Math.max(0,-v.battery_power),ms);}}
 t=next;while(i<events.length&&events[i].t<=t){const e=events[i++];states[e.id]=e.state;}}
 for(const k of Object.keys(total))if(coverage[k]<=0||duration-coverage[k]>MAX_POWER_GAP_MS||coverage[k]*100<duration*MIN_POWER_COVERAGE_PERCENT||!Number.isFinite(total[k]))total[k]=null;return {total,coverage,duration,counters:counterTotals(series,c,start,end)};
}

export { recordedPoints, counterTotals, historyTotals };
