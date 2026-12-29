import { costCurrency } from "../costs/currency.mjs";

const OCTOPUS_PREFIX='sensor.octopus_energy_electricity_';

const octopusRateId=(id,direction)=>typeof id==='string'&&id.startsWith(OCTOPUS_PREFIX)&&id.endsWith('_current_rate')&&(direction==='export'?id.endsWith('_export_current_rate'):!id.endsWith('_export_current_rate'));

function octopusAdapter(h,c){
 const e=c.cost_entities||{},t=c.tariffs||{},states=h?.states||{},empty={import_rate:null,next_rate:null,standing:null,export_rate:null,export_today:null,export_yesterday:null,export_tomorrow:null,yesterday:null,today:null,tomorrow:null};
 if(!c.octopus||costCurrency(h)!=='GBP')return empty;
 const candidates=direction=>Object.keys(states).filter(id=>octopusRateId(id,direction));
 const select=(direction,manualKeys,rateKey)=>{
  if(t[direction])return null;
  if(e[rateKey]){
   if(!octopusRateId(e[rateKey],direction))return null;
   const base=e[rateKey].replace(/_current_rate$/,''),ev=base.replace(/^sensor\./,'event.');
   const expected=direction==='import'?{next_rate:base+'_next_rate',yesterday:ev+'_previous_day_rates',today:ev+'_current_day_rates',tomorrow:ev+'_next_day_rates'}:{export_today:ev+'_current_day_rates',export_yesterday:ev+'_previous_day_rates',export_tomorrow:ev+'_next_day_rates'};
   return manualKeys.some(k=>e[k]&&e[k]!==expected[k])?null:e[rateKey];
  }
  if(manualKeys.some(k=>e[k]))return null;
  const ids=candidates(direction);return ids.length===1?ids[0]:null;
 };
 const imp=select('import',['next_rate','yesterday','today','tomorrow'],'import_rate'),exp=select('export',['export_yesterday','export_today','export_tomorrow'],'export_rate');
 const base=imp?.replace(/_current_rate$/,''),exportBase=exp?.replace(/_current_rate$/,'');
 return {...empty,import_rate:imp,next_rate:base?base+'_next_rate':null,standing:base?base+'_current_standing_charge':null,
  yesterday:base?base.replace(/^sensor\./,'event.')+'_previous_day_rates':null,today:base?base.replace(/^sensor\./,'event.')+'_current_day_rates':null,tomorrow:base?base.replace(/^sensor\./,'event.')+'_next_day_rates':null,
  export_rate:exp,export_today:exportBase?exportBase.replace(/^sensor\./,'event.')+'_current_day_rates':null,export_yesterday:exportBase?exportBase.replace(/^sensor\./,'event.')+'_previous_day_rates':null,export_tomorrow:exportBase?exportBase.replace(/^sensor\./,'event.')+'_next_day_rates':null};
}

function resolveCostIds(h,c){
 const e=c.cost_entities||{},d=c.daily_entities||{};
 return {...octopusAdapter(h,c),import_cost:d.grid_import?d.grid_import+'_cost':null,export_credit:d.grid_export?d.grid_export+'_compensation':null,import_energy:d.grid_import||null,export_energy:d.grid_export||null,...e};
}

// The Octopus-specific field names belong only here; manually selected legacy events use this same adapter.
const octopusSchedule=id=>({entity:id,attribute:'rates',start_field:'start',end_field:'end',rate_field:'value_inc_vat',unit:'GBP/kWh',adapter:'octopus'});

export { OCTOPUS_PREFIX, octopusRateId, octopusAdapter, resolveCostIds, octopusSchedule };
