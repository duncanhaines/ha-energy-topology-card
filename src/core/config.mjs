import { PV_KEYS, PHASES, PHASE_NAMES, DEFAULT_PHASE_COLOURS, PHASE_COLOURS, DAILY_KEYS } from './constants.mjs';
import { PREDBAT } from '../providers/predbat-defaults.mjs';

const hasEntity=(c,k)=>typeof c.entities?.[k]==='string'&&!!c.entities[k].trim();
const phaseMapped=(c,k)=>hasEntity(c,'load_'+k)||(c.phase_load_mode==='calculated'&&hasEntity(c,'inverter_'+k)&&hasEntity(c,'grid_'+k));
const phaseMentioned=c=>PHASES.some(k=>['load_','inverter_','grid_'].some(prefix=>hasEntity(c,prefix+k)));
const supplyCount=c=>c.phases??1;
const isMinimal=c=>!PV_KEYS.some(k=>hasEntity(c,k))&&!['solar_power','battery_power','battery_soc'].some(k=>hasEntity(c,k));
// Configuration capabilities are based on configured equipment, not transient sensor states.
function capabilities(c){const has=k=>hasEntity(c,k),pv=PV_KEYS.filter(has),phaseCount=supplyCount(c),phaseSlots=PHASES.slice(0,phaseCount),monitored=phaseSlots.filter(k=>phaseMapped(c,k));return Object.freeze({pv:Object.freeze(pv),solar:pv.length>0||has('solar_power'),battery:has('battery_power')||has('battery_soc'),phaseCount,phaseSlots:Object.freeze(phaseSlots),monitoredPhases:Object.freeze(monitored),threePhase:phaseCount===3&&monitored.length===3,predbat:c.predbat===true,octopus:c.octopus===true});}
// Optional independent inputs for the existing aggregate Battery node.
// Numeric config is explicitly kWh or percent. Entity inputs follow their units.
const ENTITY_KEYS=[...PV_KEYS,'solar_power','grid_power','house_load','battery_power','battery_soc',...PHASES.flatMap(k=>['load_'+k,'inverter_'+k,'grid_'+k])];
const COST_KEYS=['import_rate','next_rate','standing','export_rate','export_today','export_yesterday','export_tomorrow','yesterday','today','tomorrow','import_cost','export_credit','import_energy','export_energy'];
const OBSOLETE_FORECAST=new Set(["battery_stored", "charge_enabled", "charge_start", "charge_end", "charge_limit", "export_start", "export_end", "battery_runtime", "home_prediction", "solar_today", "solar_remaining", "solar_now", "solar_hour", "solar_hour_remaining", "solar_next_hour", "solar_hour_actual"]);
const configError=message=>{throw Error('Energy Topology: '+message);};
function mapping(name,input,keys,keepEmpty=false){
 if(input===undefined||input===null)return {};
 if(typeof input!=='object'||Array.isArray(input)||Object.prototype.toString.call(input)!=='[object Object]')configError(name+' must be a mapping.');
 const output={};
 for(const [k,v] of Object.entries(input)){
  if(!keys.includes(k)){
   if(name==='forecast_entities'&&OBSOLETE_FORECAST.has(k))configError('obsolete forecast_entities.'+k+(k==='solar_hour_actual'?'; use actual_entities.solar_hour.':'; remove this mapping (v0.7.2d migration).'));
   configError('unknown '+name+' mapping: '+k+'.');
  }
  if(v==null||typeof v==='string'&&!v.trim()){if(keepEmpty)output[k]=null;continue;}
  if(typeof v!=='string')configError(name+'.'+k+' must be an entity ID.');
  output[k]=v.trim();
 }
 return output;
}
function normalizeConfig(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||!input.entities)configError('entities must be a mapping.');
 for(const k of ['title','show_flow_values','forecast_battery_positive_is'])if(Object.hasOwn(input,k))configError('obsolete setting '+k+'; remove it (v0.7.2d migration).');
 const c={phases:1,phase_load_mode:'direct',phase_naming:'iec',phase_colours:DEFAULT_PHASE_COLOURS,grid_positive_is:'import',battery_positive_is:'charge',animate:true,show_inactive_connections:true,predbat:false,octopus:false,...Object.fromEntries(Object.entries(input).filter(([,v])=>v!==undefined))};
 for(const k of ['predbat','octopus','animate','show_inactive_connections'])if(typeof c[k]!=='boolean')configError(k+' must be true or false.');
 if(![1,2,3].includes(c.phases))configError('phases must be 1, 2 or 3.');
 if(!Object.hasOwn(PHASE_NAMES,c.phase_naming))configError('invalid phase_naming preset.');
 if(typeof c.phase_colours!=='string'||!Object.hasOwn(PHASE_COLOURS,c.phase_colours))configError('invalid phase_colours preset.');
 if(!['direct','calculated'].includes(c.phase_load_mode))configError('invalid phase_load_mode.');
 if(!['import','export'].includes(c.grid_positive_is)||!['charge','discharge'].includes(c.battery_positive_is)||c.phase_grid_positive_is!==undefined&&!['import','export'].includes(c.phase_grid_positive_is))configError('invalid power sign convention.');
 for(const k of ['deadband_w','stale_after_seconds'])if(c[k]!==undefined&&(!Number.isFinite(c[k])||c[k]<0))configError(k+' must be a non-negative number.');
 if(c.predbat_prefix!==undefined&&(typeof c.predbat_prefix!=='string'||!c.predbat_prefix.trim()))configError('predbat_prefix must be a non-empty string.');
 c.entities=mapping('entities',input.entities,ENTITY_KEYS);
 if(phaseMentioned(c)&&input.phases===undefined)configError('individual phase mappings require explicit phases: 2 or 3.');
 for(const [i,k] of PHASES.entries()){
  const direct=hasEntity(c,'load_'+k),inv=hasEntity(c,'inverter_'+k),grid=hasEntity(c,'grid_'+k);
  if(!(direct||inv||grid))continue;
  if(c.phases===1)configError('single-phase supply uses house_load, not individual phase mappings.');
  if(i>=c.phases)configError(k.toUpperCase()+' mapping requires a three-phase supply.');
  if(inv!==grid)configError(k.toUpperCase()+' requires both inverter and grid phase mappings.');
  if(inv&&c.phase_load_mode!=='calculated')configError(k.toUpperCase()+' inverter/grid mappings require phase_load_mode: calculated.');
 }
 if(!hasEntity(c,'grid_power'))configError('missing required entity: grid_power.');
 if(!hasEntity(c,'house_load')&&!(c.phases>1&&PHASES.slice(0,c.phases).every(k=>hasEntity(c,'load_'+k))))configError('missing required entity: house_load (or complete direct phase load mappings).');
 if(hasEntity(c,'battery_soc')&&!hasEntity(c,'battery_power'))configError('missing required entity: battery_power.');
 for(const k of ['daily_entities','cumulative_entities'])c[k]=mapping(k,c[k],DAILY_KEYS);
 c.cost_entities=mapping('cost_entities',c.cost_entities,COST_KEYS);
 c.tariffs=validateTariffs(c.tariffs,c.cost_entities);
 for(const k of ['tariff_colour_step','export_tariff_colour_step'])if(c[k]!==undefined&&(!Number.isFinite(c[k])||c[k]<=0||!Number.isFinite(c[k]*10)))configError(k+' must be a positive finite number in major currency/kWh.');
 c.actual_entities=mapping('actual_entities',c.actual_entities,['solar_hour']);
 const overrides=mapping('forecast_entities',c.forecast_entities,Object.keys(PREDBAT),true);
 c.forecast_entities=c.predbat?{...Object.fromEntries(Object.entries(PREDBAT).map(([k,v])=>[k,v.replace('predbat',c.predbat_prefix?.trim()||'predbat')])),...overrides}:{};
 for(const k of Object.keys(c.forecast_entities))if(!c.forecast_entities[k])delete c.forecast_entities[k];
 const battery=validateBatteryConfig(c.battery);if(battery)c.battery=battery;else delete c.battery;
 return c;
}
// Explicit fixed or published-schedule inputs; scalar manual rates stay in cost_entities.
function validateTariffs(value,ids){
 if(value==null)return {};
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.prototype.toString.call(v)==='[object Object]';
 const str=v=>typeof v==='string'&&!!v.trim()&&!['__proto__','constructor','prototype'].includes(v.trim());
 const keys=(obj,allowed,label)=>{if(!object(obj))configError(label+' must be a mapping.');for(const k of Object.keys(obj))if(!allowed.includes(k))configError('unknown '+label+' setting: '+k+'.');};
 keys(value,['import','export'],'tariffs');
 const out={};
 for(const [direction,t] of Object.entries(value)){
  const label='tariffs.'+direction;
  keys(t,['fixed_rate','fixed_rate_entity','unit','schedule'],label);
  const fixed=Object.hasOwn(t,'fixed_rate'),fixedEntity=Object.hasOwn(t,'fixed_rate_entity'),schedule=Object.hasOwn(t,'schedule');
  if(+fixed + +fixedEntity + +schedule!==1)configError(label+' requires exactly one fixed_rate, fixed_rate_entity or schedule.');
  const legacy=direction==='import'?['yesterday','today','tomorrow']:['export_yesterday','export_today','export_tomorrow'],scalar=direction==='import'?['import_rate','next_rate']:['export_rate'];
  if(legacy.some(k=>ids[k])||!schedule&&scalar.some(k=>ids[k]))configError(label+' conflicts with cost_entities tariff mappings.');
  if(fixed){if(typeof t.fixed_rate!=='number'||!Number.isFinite(t.fixed_rate)||!str(t.unit))configError(label+' fixed_rate requires a finite number and unit.');out[direction]={fixed_rate:t.fixed_rate,unit:t.unit.trim()};}
  if(fixedEntity){if(!str(t.fixed_rate_entity)||Object.hasOwn(t,'unit'))configError(label+' fixed_rate_entity must be an entity ID (unit read from entity).');out[direction]={fixed_rate_entity:t.fixed_rate_entity.trim()};}
  if(schedule){
   if(Object.hasOwn(t,'unit')||!Array.isArray(t.schedule)||!t.schedule.length)configError(label+' schedule must be a non-empty list with units on each entry.');
   out[direction]={schedule:t.schedule.map((entry,i)=>{const path=label+'.schedule['+i+']',names=['entity','attribute','start_field','end_field','rate_field','unit'];keys(entry,names,path);for(const k of names)if(!str(entry[k]))configError(path+'.'+k+' is required.');return Object.fromEntries(names.map(k=>[k,entry[k].trim()]));})};
  }
 }
 return out;
}
function validateBatteryConfig(b){
 if(b==null)return null;
 if(typeof b!=='object'||Array.isArray(b))throw Error('Energy Topology: battery must be a mapping.');
 const capacities=['capacity_kwh','capacity_entity'].filter(k=>Object.hasOwn(b,k)),reserves=['reserve_kwh','reserve_percent','reserve_entity'].filter(k=>Object.hasOwn(b,k));
 if(capacities.length>1||reserves.length>1)throw Error('Energy Topology: battery capacity and reserve each allow one source.');
 for(const k of [...capacities,...reserves]){
  const v=b[k],entity=k.endsWith('_entity');
  if(entity?typeof v!=='string'||!v.trim():!Number.isFinite(v)||v<0||k==='capacity_kwh'&&v===0||k==='reserve_percent'&&v>100)throw Error('Energy Topology: invalid battery '+k+'.');
 }
 if(Object.hasOwn(b,'capacity_kwh')&&Object.hasOwn(b,'reserve_kwh')&&b.reserve_kwh>b.capacity_kwh)throw Error('Energy Topology: battery reserve exceeds capacity.');
 // Empty map is equivalent to absent; reject mistyped keys rather than ignoring them.
 if(Object.keys(b).some(k=>![...capacities,...reserves].includes(k)))throw Error('Energy Topology: unknown battery setting.');
 return capacities.length||reserves.length?{...b}:null;
}

export { hasEntity, phaseMapped, phaseMentioned, supplyCount, isMinimal, capabilities, ENTITY_KEYS, COST_KEYS, OBSOLETE_FORECAST, configError, mapping, normalizeConfig, validateTariffs, validateBatteryConfig };
