// Predbat plan parsing, availability, state, schedule and assumed-rate model. No provider network calls or rendering.
import { entityStatus } from "../core/entities.mjs";
import { costCurrency, costRateFactor, costUnit, scaledCost } from "../costs/currency.mjs";
import { costTimestamp } from "../costs/tariffs.mjs";

// Predbat's plan is stored in attributes.raw, not its primary state.
function predbatPlanRows(raw){
 let plan=raw;
 try{if(typeof raw==='string')plan=JSON.parse(raw);}catch{return [];}
 return Array.isArray(plan?.rows)?plan.rows.filter(row=>row&&typeof row==='object'&&!Array.isArray(row)):[];
}

const LEGACY_PREDBAT_SLOT=1800000;

// Only forecast calculations may use Predbat's assumed tariffs; published charts stay unchanged.
function modelCostAssumedData(key){
 const currency=costCurrency(this.h),s=this.fcState(key),u=costUnit(s?.attributes?.unit_of_measurement),factor=currency==='GBP'&&u==='p'?.01:costRateFactor(u,currency);
 const pts=factor==null?[]:Object.entries(s?.attributes?.results||{}).map(([k,v])=>[costTimestamp(k),scaledCost(v,factor)]).filter(([k])=>Number.isFinite(k)).sort((a,b)=>a[0]-b[0]);
 // Raw Predbat rows retain the known legacy UK half-hour contract; do not
 // reinterpret this provider-specific format as generic settlement rates.
 let rows=[];if(currency==='GBP'&&!(s&&u&&factor==null)){
  const planRows=predbatPlanRows(this.fcState('cost_plan')?.attributes?.raw);
  const field=key==='cost_import_rates'?'import_rate':'export_rate',points=planRows.map(r=>({a:costTimestamp(r.time),rate:scaledCost(r[field],.01)})).filter(r=>Number.isFinite(r.a)).sort((a,b)=>a.a-b.a);
  rows=points.map((r,i)=>({...r,b:Math.min(points[i+1]?.a??Infinity,Math.floor(r.a/LEGACY_PREDBAT_SLOT)*LEGACY_PREDBAT_SLOT+LEGACY_PREDBAT_SLOT)})).filter(r=>r.a<r.b);
 }
 const boundaries=[...pts.map(v=>v[0]),...rows.flatMap(r=>[r.a,r.b])];
 const rate=(a,b=a)=>{if(pts.length&&a>=pts[0][0]&&b<=pts.at(-1)[0])return pts.findLast(p=>p[0]<=a)?.[1]??null;return rows.find(r=>r.a<=a&&a<r.b&&b<=r.b)?.rate??null;};
 return {boundaries,rate};
}

function modelForecastStatus(k){
 if(k==='solar_hour_actual')return entityStatus(this.h,this.cfg.actual_entities?.solar_hour);
 if(!this.capabilities.predbat)return 'disabled';
 const id=this.cfg.forecast_entities?.[k],status=entityStatus(this.h,id);
 // Predbat v10.0.3 can publish a current structured plan with a blank state.
 // Only this mapped attribute-based entity is exempt; never accept explicitly
 // unknown/unavailable or missing entities just because stale attributes exist.
 if(k==='cost_plan'&&status==='unavailable'){
  const entity=this.h?.states?.[id];
  if(typeof entity?.state==='string'&&entity.state.trim()===''&&predbatPlanRows(entity.attributes?.raw).some(row=>Number.isFinite(Date.parse(row.time))))return 'present';
 }
 return status;
}

function modelFcState(k){if(this.forecastStatus(k)!=='present')return null;return this.h.states[k==='solar_hour_actual'?this.cfg.actual_entities.solar_hour:this.cfg.forecast_entities[k]];}

function modelFcNum(k,attr){const s=this.fcState(k),v=attr?s?.attributes?.[attr]:s?.state;if(v==null||String(v).trim()===''||!Number.isFinite(Number(v)))return null;return Number(v);}

function modelFcEnergy(k,attr){const n=this.fcNum(k,attr),u=String(this.fcState(k)?.attributes?.unit_of_measurement||'').toLowerCase();return n!=null&&n>=0?(u==='kwh'?n:u==='wh'?n/1000:null):null;}

function modelFcText(k){const v=this.fcState(k)?.state;return v==null||['unknown','unavailable',''].includes(v)?null:String(v);}

function modelPredbatStatus(){const s=this.fcState('status'),v=this.fcText('status');if(!v)return null;const t=v.toLowerCase();let icon='mdi:help-circle-outline',color='#888888';if(s.attributes?.error===true||/error|fault/.test(t)){icon='mdi:alert';color='#e05252';}else if(/freeze.*export|export.*freeze/.test(t)){icon='mdi:snowflake';color='#9264bf';}else if(/freeze.*charg|charg.*freeze/.test(t)){icon='mdi:snowflake';color='#488fc2';}else if(/export/.test(t)){icon='mdi:arrow-top-right';color='#9264bf';}else if(/charg/.test(t)&&!/discharg/.test(t)){icon='mdi:flash';color='#df6498';}else if(/demand|discharg/.test(t)){icon='mdi:home';color='#4db6ac';}else if(/eco/.test(t)){icon='mdi:leaf';color='#43a047';}return {text:v,icon,color};}

function modelPredbatPlannedExportEnabled(){
 if(!this.capabilities.predbat)return false;
 // Missing/unknown settings are not evidence that scheduled battery export is disabled.
 const prefix=this.cfg.predbat_prefix?.trim()||'predbat',get=id=>entityStatus(this.h,id)==='present'?String(this.h.states[id].state).trim().toLowerCase():null;
 const mode=get('select.'+prefix+'_mode'),freeze=get('switch.'+prefix+'_set_export_freeze_only');
 return freeze!=='on'&&!['monitor','control soc only','control charge'].includes(mode);
}

function modelScheduleWindows(kind){if(kind==='export'&&!this.predbatPlannedExportEnabled())return null;const rows=predbatPlanRows(this.fcState('cost_plan')?.attributes?.raw);if(!rows.length)return null;const now=Date.now(),points=rows.map(r=>({t:Date.parse(r.time),slot:r.slot_minute==null?null:Number(r.slot_minute),state:String(r.state||'').trim().toLowerCase(),mixed:r.state_mixed})).filter(r=>Number.isFinite(r.t)).sort((a,b)=>a.t-b.t),windows=[];if(!points.length||points[0].t>now+600000||points.at(-1).t<now)return null;const active=s=>kind==='charge'?/^(chrg|charge|charging)$/.test(s):/^(exp|exprt|export|exporting|dischrg|discharge|discharging)$/.test(s);const limits=this.fcState(kind==='charge'?'planned_charge':'planned_export')?.attributes?.results;const transitions=Object.entries(limits||{}).map(([t,v])=>[Date.parse(t),Number(v)]).filter(([t,v])=>Number.isFinite(t)&&Number.isFinite(v)).sort((a,b)=>a[0]-b[0]);let uncertain=false;for(let i=0;i<points.length;i++){const p=points[i],next=points[i+1]?.t;const boundary=Math.floor(p.t/1800000)*1800000+1800000,end=Math.min(next??boundary,boundary);if(end<=now)continue;if(p.mixed){uncertain=true;continue;}if(!active(p.state))continue;let start=p.t;if(i===0&&p.t<=now){const floor=Math.floor(p.t/1800000)*1800000;const prior=transitions.findLast(([t])=>t<=p.t);if(prior&&prior[0]>=floor&&(kind==='charge'?prior[1]>0:prior[1]<100))start=prior[0];else if(Number.isFinite(p.slot)&&p.slot%30===0&&p.slot!==0)start=floor;}const last=windows.at(-1);if(last&&last.b===start)last.b=end;else if(end>start)windows.push({a:start,b:end});}return windows.length||!uncertain?windows:null;}

export { predbatPlanRows, LEGACY_PREDBAT_SLOT, modelCostAssumedData, modelForecastStatus, modelFcState, modelFcNum, modelFcEnergy, modelFcText, modelPredbatStatus, modelPredbatPlannedExportEnabled, modelScheduleWindows };
