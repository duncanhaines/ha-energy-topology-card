import { entityStatus } from "../core/entities.mjs";
import { costRateFactor, costState, scaledCost } from "./currency.mjs";
import { octopusSchedule } from "../providers/octopus.mjs";

// Provider adapters resolve HA data only. No supplier API calls or credentials.
// All monetary values are normalized to the HA installation's currency in major
// units; rate denominators are normalized to kWh. No FX or guessed $/yen units.
const COST_DURATIONS=new Set([900000,1800000,3600000]);

function costTimestamp(v){
 if(typeof v==='number'&&Number.isFinite(v))return v; // epoch milliseconds
 if(typeof v!=='string'||!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(v))return NaN;
 return Date.parse(v);
}

const sameCostRate=(a,b)=>Math.abs(a-b)<=Number.EPSILON*Math.max(Math.abs(a),Math.abs(b))*4;

const ratePart=(r,a,b)=>r.a===a&&r.b===b?r:{...r,a,b,sourceA:r.sourceA??r.a,sourceB:r.sourceB??r.b};

function normalizedRates(h,descriptors,direction,currency){
 const records=[];
 for(const d of descriptors){
  const factor=costRateFactor(d.unit,currency);if(factor==null||entityStatus(h,d.entity)!=='present')continue;
  const rows=h.states[d.entity].attributes?.[d.attribute];
  if(!Array.isArray(rows))continue;
  for(const v of rows){
   if(!v||typeof v!=='object')continue;
   const a=costTimestamp(v[d.start_field]),b=costTimestamp(v[d.end_field]),rate=scaledCost(v[d.rate_field],factor);
   // Exact elapsed durations; never snap a start to a UTC or local grid.
   if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||!Number.isFinite(new Date(a).getTime())||!Number.isFinite(new Date(b).getTime())||!COST_DURATIONS.has(b-a)||rate==null)continue;
   records.push({a,b,rate,currency,direction,kind:'published',basis:'retail',source:d.entity,adapter:d.adapter||'generic'});
  }
 }
 // Exact duplicate records represent the same settlement interval; adjacent
 // equal prices are NOT duplicates. Non-identical overlapping settlement
 // boundaries are ambiguous even when their prices agree.
 const unique=new Map(),events=new Map(),event=t=>{if(!events.has(t))events.set(t,{start:[],end:[]});return events.get(t);};
 for(const r of records){const k=r.a+':'+r.b,list=unique.get(k)||[];if(list.some(v=>sameCostRate(r.rate,v.rate)))continue;list.push(r);unique.set(k,list);event(r.a).start.push(r);event(r.b).end.push(r);}
 const edges=[...events.keys()].sort((a,b)=>a-b),active=new Set(),intervals=[],conflicts=[];
 for(let i=0;i<edges.length-1;i++){
  const a=edges[i],b=edges[i+1],e=events.get(a);for(const r of e.end)active.delete(r);for(const r of e.start)active.add(r);
  if(active.size===1)intervals.push(ratePart(active.values().next().value,a,b));
  else if(active.size>1)conflicts.push({a,b});
 }
 return {intervals,conflicts};
}

const costWithin=(rows,a,b)=>rows.filter(r=>r.a<b&&r.b>a).map(r=>ratePart(r,Math.max(a,r.a),Math.min(b,r.b)));

const costComplete=(rows,a,b)=>rows.length>0&&rows[0].a===a&&rows.at(-1).b===b&&rows.every((v,i)=>!i||v.a===rows[i-1].b);

const costPeriod=(rows,t)=>rows.find(r=>r.a<=t&&t<r.b);

const costOverlaps=(rows,a,b)=>rows.some(r=>r.a<b&&r.b>a);

// Preserve real boundaries. Only a missing span with an unambiguous uniform
// cadence is subdivided for inspection; it remains missing, not a tariff.
function costDayRows(rates,conflicts,a,b){
 const durations=new Set(rates.map(r=>(r.sourceB??r.b)-(r.sourceA??r.a))),cadence=durations.size===1?[...durations][0]:null;
 const parts=[...rates,...conflicts.map(r=>({...r,rate:null,conflict:true}))].sort((u,v)=>u.a-v.a),out=[];
 const gap=(x,y)=>{if(x>=y)return;if(cadence&&COST_DURATIONS.has(cadence)&&(y-x)%cadence===0){for(let t=x;t<y;t+=cadence)out.push({a:t,b:t+cadence,rate:null});}else out.push({a:x,b:y,rate:null});};
 let t=a;for(const r of parts){gap(t,r.a);out.push(r);t=r.b;}gap(t,b);return out;
}

function tariffModel(h,c,ids,direction,configured,currency){
 const t=c.tariffs?.[direction],imp=direction==='import',currentKey=imp?'import_rate':'export_rate',scheduleKeys=imp?['yesterday','today','tomorrow']:['export_yesterday','export_today','export_tomorrow'];
 const fixedConfigured=!!t&&!t.schedule;
 const fixed=fixedConfigured?(Object.hasOwn(t,'fixed_rate')?scaledCost(t.fixed_rate,costRateFactor(t.unit,currency)):costState(h,t.fixed_rate_entity,currency,true)):null;
 const descriptors=t?.schedule||(fixedConfigured?[]:scheduleKeys.filter(k=>configured(k)).map(k=>octopusSchedule(ids[k])));
 const current=costState(h,ids[currentKey],currency,true),next=imp?costState(h,ids.next_rate,currency,true):null,normalized=normalizedRates(h,descriptors,direction,currency);
 return {direction,currency,fixedConfigured,fixed,current,next,currentConfigured:configured(currentKey),nextConfigured:imp&&configured('next_rate'),scheduleConfigured:!!t?.schedule||scheduleKeys.some(configured),
  currentSource:ids[currentKey]||null,nextSource:imp?ids.next_rate||null:null,fixedSource:t?.fixed_rate_entity||null,...normalized};
}

export { COST_DURATIONS, costTimestamp, sameCostRate, ratePart, normalizedRates, costWithin, costComplete, costPeriod, costOverlaps, costDayRows, tariffModel };
