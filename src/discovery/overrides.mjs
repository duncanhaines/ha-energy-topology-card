// User-authored config is deliberately separate from ephemeral discovery.
// A live meter override is NOT permission to combine it with a different
// meter's statistics, costs or capacity. Scope must be confirmed explicitly.
import { normalizeConfig, mapping, ENTITY_KEYS } from '../core/config.mjs';
import { PHASES, PV_KEYS } from '../core/constants.mjs';
import { inspectDashboard, isTypeOnlyConfig, resolveEnergyDashboard } from './energy-dashboard.mjs';
const AUTO='energy_dashboard',MANUAL='manual';
const roleKeys={grid:'grid_power',home:'house_load',solar:'solar_power',battery:'battery_power'};
const energyKeys={grid:['grid_import','grid_export'],home:['home'],solar:['solar'],battery:['battery_charge','battery_discharge']};
const optional=['solar','battery'];
const own=(o,k)=>Object.hasOwn(o||{},k);
const has=(o,k)=>typeof o?.[k]==='string'&&!!o[k].trim();
const object=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const clone=o=>JSON.parse(JSON.stringify(o));
function setupMode(raw){return isTypeOnlyConfig(raw)||raw?.setup_mode===AUTO?AUTO:MANUAL;}
function validateSetupMode(raw){
 if(own(raw,'setup_mode')&&![AUTO,MANUAL].includes(raw.setup_mode))throw Error('Energy Topology: invalid setup_mode.');
 if(setupMode(raw)===MANUAL&&(own(raw,'exclude_equipment')||own(raw,'dashboard_totals')))throw Error('Energy Topology: discovery controls require Energy Dashboard mode.');
}
function validateDiscoverySettings(raw){
 const excluded=raw.exclude_equipment??[],scope=raw.dashboard_totals??{};
 if(!Array.isArray(excluded)||excluded.some(k=>!optional.includes(k))||new Set(excluded).size!==excluded.length)throw Error('Energy Topology: exclude_equipment must contain solar and/or battery.');
 if(!object(scope)||Object.entries(scope).some(([k,v])=>!own(roleKeys,k)||typeof v!=='boolean'))throw Error('Energy Topology: dashboard_totals must map equipment roles to true or false.');
 return {excluded,scope};
}
function explicitMeasurement(h,id,key){
 const a=h?.states?.[id]?.attributes;
 if(!a)return false;
 const unit=String(a.unit_of_measurement??'').trim().toLowerCase();
 return key==='battery_soc'?unit==='%':['w','kw'].includes(unit);
}
function stripKeys(o,keys){const v={...(o||{})};for(const k of keys)delete v[k];return v;}
function resolveSetup(raw,prefs,h){
 const inspected=inspectDashboard(prefs,h);
 try{
  validateSetupMode(raw);
  if(isTypeOnlyConfig(raw)){
   const result=resolveEnergyDashboard(prefs,h);
   return result.ok?{...result,config:{...raw,...result.config},inspected,policy:{blocked:[],excluded:[],raw:{}}}:{...result,inspected};
  }
  const {excluded,scope}=validateDiscoverySettings(raw);
  const explicit=mapping('entities',raw.entities,ENTITY_KEYS);
  const entities={...inspected.entities,...explicit};
  const blocked=[];
  for(const [role,key] of Object.entries(roleKeys)){
   if(excluded.includes(role)){
    for(const k of role==='solar'?['solar_power',...PV_KEYS]:['battery_power','battery_soc'])delete entities[k];
    blocked.push(role);continue;
   }
   const completePhases=raw.phases>1&&PHASES.slice(0,raw.phases).every(k=>has(explicit,'load_'+k));
   const repaired=has(explicit,key)||role==='solar'&&PV_KEYS.some(k=>has(explicit,k))||role==='home'&&completePhases;
   if(inspected.issues[role]&&!repaired)return {ok:false,message:inspected.issues[role],inspected};
   // Same aggregate power entity and same sign is not a source change.
   const signKey=role+'_positive_is',changedSign=(role==='grid'||role==='battery')&&own(raw,signKey)&&raw[signKey]!==inspected.signs[signKey];
   const changed=has(explicit,key)&&explicit[key]!==inspected.entities[key]||changedSign||role==='solar'&&!inspected.entities.solar_power&&PV_KEYS.some(k=>has(explicit,k))||role==='home'&&!inspected.entities.house_load&&completePhases;
   if(scope[role]===false||changed&&scope[role]!==true)blocked.push(role);
   // Do not inherit battery SOC from a different battery without scope confirmation.
   if(role==='battery'&&changed&&scope.battery!==true&&!has(explicit,'battery_soc'))delete entities.battery_soc;
  }
  for(const [k,id] of Object.entries(explicit)){
   if(entities[k]!==id)continue;
   if(!explicitMeasurement(h,id,k))return {ok:false,message:'Select a compatible '+(k==='battery_soc'?'percentage':'power (W or kW)')+' entity for '+k+'.',inspected};
  }
  const ids=Object.values(entities);
  if(new Set(ids).size!==ids.length)return {ok:false,message:'Power mappings overlap. Select distinct sensors for each role.',inspected};
  const cfg={...raw,entities};
  for(const [role,defaultSign] of [['grid','import'],['battery','charge']]){
   const key=role+'_positive_is',power=roleKeys[role];
   cfg[key]=raw[key]??(has(explicit,power)&&explicit[power]!==inspected.entities[power]?defaultSign:inspected.signs[key]);
  }
  // Dormant raw mappings survive toggling an optional equipment exclusion.
  for(const k of ['daily_entities','cumulative_entities']){
   if(raw[k]){
    const keys=excluded.flatMap(r=>[...energyKeys[r],...(r==='solar'?PV_KEYS:[])]);
    cfg[k]=stripKeys(raw[k],keys);
   }
  }
  if(excluded.includes('battery'))delete cfg.battery;
  if(excluded.includes('solar'))delete cfg.actual_entities;
  // Normalize after merge, not before: manual supplements can repair incomplete setup.
  normalizeConfig(cfg);
  return {ok:true,config:cfg,inspected,policy:{blocked,excluded,raw}};
 }catch(e){return {ok:false,message:String(e.message||e),inspected};}
}
// Apply the same policy both before and after energy/info/statistics resolution.
function filterDashboard(refs,policy){
 const {blocked=[],excluded=[],raw={}}=policy||{};
 const energy={...refs.energy},costs={...refs.costs},config=clone(refs.config);
 for(const role of blocked)for(const key of energyKeys[role])delete energy[key];
 for(const key of Object.keys(energy))if(has(raw.daily_entities,key)||has(raw.cumulative_entities,key))delete energy[key];
 if(blocked.includes('grid')){for(const k of Object.keys(costs))delete costs[k];delete config.cost_entities;delete config.tariffs;}
 if(blocked.includes('battery'))delete config.battery;
 // Replacing a directional energy source invalidates that direction's auto cost.
 for(const [key,e] of [['import_cost','grid_import'],['export_credit','grid_export']])if(!energy[e]||has(raw.cost_entities,key)||has(raw.cost_entities,e==='grid_import'?'import_energy':'export_energy'))delete costs[key];
 // Avoid conflicts between an explicit tariff source and a discovered scalar/fixed source.
 for(const direction of ['import','export']){
  const keys=direction==='import'?['import_rate','next_rate','today','tomorrow','yesterday']:['export_rate','export_today','export_tomorrow','export_yesterday'];
  if(raw.tariffs?.[direction]||keys.some(k=>has(raw.cost_entities,k))){
   if(config.tariffs)delete config.tariffs[direction];
   if(config.cost_entities)for(const k of keys)delete config.cost_entities[k];
  }
 }
 return {energy,costs,config};
}
function mergeDashboardConfig(effective,supplemental){
 const out={...supplemental,...effective};
 for(const k of ['cost_entities','tariffs','battery']){
  if(supplemental[k]||effective[k])out[k]={...supplemental[k],...effective[k]};
 }
 if(effective.battery&&(own(effective.battery,'capacity_entity')||own(effective.battery,'capacity_kwh'))){
  if(!own(effective.battery,'capacity_entity'))delete out.battery.capacity_entity;
  if(!own(effective.battery,'capacity_kwh'))delete out.battery.capacity_kwh;
 }
 return out;
}
export { AUTO, MANUAL, roleKeys, energyKeys, setupMode, validateSetupMode, resolveSetup, filterDashboard, mergeDashboardConfig, explicitMeasurement };
