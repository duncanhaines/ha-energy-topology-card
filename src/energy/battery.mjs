// Battery measurements, capacity/reserve validation and forecast model. Receiver-bound model methods use the existing card accessors.
import { energyRead, read } from "../core/entities.mjs";
import { costNumber, sameReading } from "../core/numbers.mjs";
import { costAt } from "../core/series.mjs";

function batteryCapacity(n){return Number.isFinite(n)&&n>0?n:null;}

function batteryReserve(n,cap){return Number.isFinite(n)&&n>=0&&(cap==null||n<=cap)?n:null;}

function batteryCapacityState(h,b){
 const cap=batteryCapacity(Object.hasOwn(b,'capacity_kwh')?b.capacity_kwh:b.capacity_entity?energyRead(h,b.capacity_entity):null);
 let r=null;
 if(Object.hasOwn(b,'reserve_kwh'))r=b.reserve_kwh;
 else if(Object.hasOwn(b,'reserve_percent'))r=cap==null?null:cap*(b.reserve_percent/100);
 else if(b.reserve_entity){
  const e=h?.states?.[b.reserve_entity],u=String(e?.attributes?.unit_of_measurement??'').trim().toLowerCase();
  if(u==='%'){const n=read(h,b.reserve_entity,true);r=cap==null||n==null?null:cap*(n/100);}
  else r=energyRead(h,b.reserve_entity);
 }
 return {cap,reserve:batteryReserve(r,cap)};
}

function batteryEnergy(cap,reserve,soc){
 const stored=cap!=null&&Number.isFinite(soc)&&soc>=0&&soc<=100?cap*(soc/100):null;
 const valid=stored!=null&&reserve!=null&&cap!=null&&reserve<=cap;
 const reserved=valid?Math.min(stored,reserve):null,usable=valid?Math.max(0,stored-reserve):null,uncharged=stored==null?null:Math.max(0,cap-stored);
 return {cap,reserve,stored,reserved,usable,uncharged,valid};
}

function batterySocPercent(n,cap){
 // Predbat values may be rounded to two decimals in kWh. Allow only this
 // rounding at capacity; never turn a genuinely invalid reading into 100%.
 return Number.isFinite(n)&&n>=0&&cap>0&&n<=cap+.005?Math.min(100,n/cap*100):null;
}

function batteryForecastPoints(s,cap){
 const u=String(s?.attributes?.unit_of_measurement??'').trim().toLowerCase(),factor=u==='kwh'?1:u==='wh'?.001:u==='mwh'?1000:null,r=s?.attributes?.results;
 if(factor==null||!r||typeof r!=='object'||Array.isArray(r)||!(cap>0))return [];
 const raw=typeof s.state==='number'||typeof s.state==='string'?costNumber(s.state):null;
 if(raw==null||batterySocPercent(raw*factor,cap)==null)return [];
 const pts=[];
 for(const [t,v] of Object.entries(r)){
  const a=Date.parse(t),raw=typeof v==='number'||typeof v==='string'?costNumber(v):null,n=raw==null?null:raw*factor;
  if(!Number.isFinite(a)||batterySocPercent(n,cap)==null)return [];
  pts.push([a,n]);
 }
 pts.sort((a,b)=>a[0]-b[0]);const out=[];
 for(const p of pts){const prev=out.at(-1);if(prev?.[0]===p[0]){if(!sameReading(prev[1],p[1]))return [];}else out.push(p);}
 return out;
}

function modelBatteryPredbatInputs(){const e=this.capabilities.predbat?this.cfg.forecast_entities:null,cap=batteryCapacity(e?.battery_capacity?energyRead(this.h,e.battery_capacity):null),reserve=batteryReserve(e?.battery_reserve?energyRead(this.h,e.battery_reserve):null,cap);return {cap,reserve};}

function modelBatteryInputs(){return this.cfg.battery?batteryCapacityState(this.h,this.cfg.battery):this.batteryPredbatInputs();}

function modelPredictedEmpty(){const {cap,reserve:r}=this.batteryPredbatInputs(),p=this.powerForecast('battery_soc_forecast','kwh'),now=Date.now();if(cap==null||r==null||r>cap||p.length<2||Math.abs(p[0][0]-now)>600000||p.at(-1)[0]<now)return '—';const current=costAt(p,Math.max(now,p[0][0]));if(current!=null&&current<=r+.005)return 'Now';const hit=p.find(([t,v])=>t>=now&&v<=r+.005);return hit?this.clockLabel(hit[0]):'Not expected';}

export { batteryCapacity, batteryReserve, batteryCapacityState, batteryEnergy, batterySocPercent, batteryForecastPoints, modelBatteryPredbatInputs, modelBatteryInputs, modelPredictedEmpty };
