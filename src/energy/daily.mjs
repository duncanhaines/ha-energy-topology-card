import { capabilities, hasEntity } from "../core/config.mjs";
import { DAILY_KEYS, PV_KEYS } from "../core/constants.mjs";
import { energyRead } from "../core/entities.mjs";
import { sum } from "../core/time-format.mjs";

const DAILY_SOURCE={native:'Daily energy counter',counter:'Cumulative energy history',statistics:'Energy Dashboard statistics',estimate:'Recorded power estimate',missing:'History unavailable',absent:'Hardware not configured'};

function dailyHardwareKeys(c){
 const cap=capabilities(c),pv=cap.pv;
 return ['home','grid_import','grid_export',...(cap.solar?['solar',...pv]:[]),...(cap.battery?['battery_charge','battery_discharge']:[]),...(cap.phaseCount>1?cap.monitoredPhases.map(k=>'load_'+k):[])];
}

// The same source selection is used by Today and detail panels, independent
// of Predbat. An absent component is zero for the incoming source mix, but an
// unavailable configured component or unmonitored phase is never zero-filled.
function resolveDailyEnergy(h,c,hist,day=null,now=Date.now()){
 const active=new Set(dailyHardwareKeys(c)),values={},sources={},native={};
 const valid=n=>Number.isFinite(n)&&n>=0;
 const rank=src=>[DAILY_SOURCE.native,DAILY_SOURCE.counter,DAILY_SOURCE.estimate,DAILY_SOURCE.missing].indexOf(src);
 for(const k of DAILY_KEYS){
  if(!active.has(k)){
   const phase=k.startsWith('load_');
   values[k]=phase?null:0;sources[k]=DAILY_SOURCE.absent;native[k]=!phase;continue;
  }
  const n=nativeDailyEnergy(h,c.daily_entities?.[k],day,now),counter=hist?.counters?.[k],estimate=hist?.total?.[k];
  const src=n!=null?DAILY_SOURCE.native:valid(counter)?DAILY_SOURCE.counter:valid(estimate)?DAILY_SOURCE.estimate:DAILY_SOURCE.missing;
  sources[k]=src;values[k]=src===DAILY_SOURCE.native?n:src===DAILY_SOURCE.counter?counter:src===DAILY_SOURCE.estimate?estimate:null;
  native[k]=src===DAILY_SOURCE.native;
 }
 // In a strings-only installation, a complete sum of higher-quality string
 // readings may supply the aggregate. An independent total-power mapping is
 // authoritative; no partial sum or implicit residual is substituted for it.
 const pv=PV_KEYS.filter(k=>active.has(k));
 if(active.has('solar')&&!hasEntity(c,'solar_power')&&pv.length&&pv.every(k=>valid(values[k]))){
  const worst=pv.reduce((a,k)=>rank(sources[k])>rank(a)?sources[k]:a,DAILY_SOURCE.native);
  if(rank(worst)<rank(sources.solar)){
   values.solar=sum(pv.map(k=>values[k]));sources.solar=worst;native.solar=worst===DAILY_SOURCE.native;
  }
 }
 return {values,sources,native};
}

// Native daily counters should reset at local midnight. A known positive
 // value unchanged since the preceding day is not evidence of today's energy.
 // A persistent zero can be legitimate (e.g. overnight solar); historic
 // configs/fixtures without a timestamp remain supported.
 function nativeDailyEnergy(h,id,day,now){
  const n=energyRead(h,id);if(n==null)return null;
  const s=h.states[id],changed=Date.parse(s.last_changed),updated=Date.parse(s.last_updated),stamp=Number.isFinite(changed)?changed:updated;
  if(!Number.isFinite(stamp)&&(s.last_changed!=null||s.last_updated!=null))return null;
  if((Number.isFinite(changed)&&changed>now)||(Number.isFinite(updated)&&updated>now))return null;
  if(n>0&&Number.isFinite(day)&&Number.isFinite(stamp)&&stamp<day)return null;
  return n;
 }

export { DAILY_SOURCE, dailyHardwareKeys, resolveDailyEnergy, nativeDailyEnergy };
