// Pure transformations of the user's YAML. Never serialize effective runtime
// config, normalized defaults or discovered Recorder statistic references.
import { AUTO, MANUAL, setupMode, roleKeys, resolveSetup, explicitMeasurement } from '../discovery/overrides.mjs';
import { PHASES, PV_KEYS } from '../core/constants.mjs';
import { isTypeOnlyConfig } from '../discovery/energy-dashboard.mjs';
const clone=o=>JSON.parse(JSON.stringify(o));
const liveKeys={solar:['solar_power',...PV_KEYS],battery:['battery_power','battery_soc']};
function editField(raw,key,value,group=null){
 const c=clone(raw),auto=setupMode(raw)===AUTO;
 if(group){
  const m={...(c[group]||{})};
  if(value===undefined||value==='')delete m[key];else m[key]=value;
  if(Object.keys(m).length||group==='entities'&&!auto)c[group]=m;else delete c[group];
 }else if(value===undefined||value==='')delete c[key];else c[key]=value;
 if(auto)c.setup_mode=AUTO;
 return c;
}
function switchMode(raw,mode,prefs,h){
 if(setupMode(raw)===mode)return clone(raw);
 const c=clone(raw);
 if(mode===AUTO){c.setup_mode=AUTO;return c;}
 // Only resolved Live entity IDs and signs can move to manual mode.
 // Other auto-only metadata and counters are intentionally not materialized.
 const result=resolveSetup(raw,prefs,h);
 if(result.ok){
  c.entities={...result.config.entities};
  for(const k of ['grid_positive_is','battery_positive_is'])c[k]=result.config[k];
 }else{
  c.entities={...result.inspected?.entities,...(raw.entities||{})};
  if(c.entities.battery_power!==result.inspected?.entities?.battery_power&&!raw.entities?.battery_soc&&raw.dashboard_totals?.battery!==true)delete c.entities.battery_soc;
  for(const [role,key] of [['grid','grid_power'],['battery','battery_power']])if(c.entities[key]&&c.entities[key]===result.inspected?.entities?.[key]&&!Object.hasOwn(c,role+'_positive_is'))c[role+'_positive_is']=result.inspected.signs[role+'_positive_is'];
  for(const role of (Array.isArray(raw.exclude_equipment)?raw.exclude_equipment:[]))for(const k of liveKeys[role]||[])delete c.entities[k];
 }
 delete c.setup_mode;delete c.exclude_equipment;delete c.dashboard_totals;
 return c;
}
function toggleExcluded(raw,role,excluded){
 const next=new Set(Array.isArray(raw.exclude_equipment)?raw.exclude_equipment:[]);
 if(excluded)next.add(role);else next.delete(role);
 return editField(raw,'exclude_equipment',next.size?[...next]:undefined);
}
function mappingRows(raw,inspected,h){
 const rows=[];
 const excluded=Array.isArray(raw.exclude_equipment)?raw.exclude_equipment:[];
 for(const [role,key] of Object.entries(roleKeys)){
  const entity=raw.entities?.[key]||inspected?.entities?.[key]||null;
  const manual=!!raw.entities?.[key];
  const state=entity?h?.states?.[entity]:null;
  const unavailable=entity&&(!state||['','unknown','unavailable'].includes(String(state.state??'').trim().toLowerCase()));
  const derived=!entity&&(role==='solar'&&PV_KEYS.some(k=>raw.entities?.[k])?'PV strings':role==='home'&&raw.phases>1&&PHASES.slice(0,raw.phases).every(k=>raw.entities?.['load_'+k])?'Phase sum':null);
  const status=excluded.includes(role)?'Not installed':derived?'Manual · '+derived:manual&&!explicitMeasurement(h,entity,key)?'Needs attention':manual?(unavailable?'Manual · unavailable':'Manual'):entity?(unavailable?'Discovered · unavailable':'Discovered'):inspected?.issues?.[role]?'Needs attention':'Not configured';
  rows.push({role,key,entity,status});
 }
 return rows;
}
// Atomic source-choice changes, preserving the other member of a battery map.
function replaceChoice(raw,group,keys,key,value){
 const c=clone(raw),m={...(c[group]||{})};
 for(const k of keys)delete m[k];
 if(key&&value!==undefined&&value!=='')m[key]=value;
 if(Object.keys(m).length)c[group]=m;else delete c[group];
 if(setupMode(raw)===AUTO)c.setup_mode=AUTO;
 return c;
}
// Explicit, confirmed UI reset only. Keep Home Assistant layout/visibility
// and unknown host keys; never reset any HA preferences or entity state.
const cardSettings=['setup_mode','exclude_equipment','dashboard_totals','entities','daily_entities','cumulative_entities','actual_entities','forecast_entities','tariffs','cost_entities','battery','phases','phase_load_mode','phase_naming','phase_colours','grid_positive_is','battery_positive_is','phase_grid_positive_is','predbat','predbat_prefix','octopus','animate','show_inactive_connections','tariff_colour_step','export_tariff_colour_step','deadband_w','stale_after_seconds','title','show_flow_values','forecast_battery_positive_is'];
function resetDashboardConfig(raw){
 const c=clone(raw);
 for(const k of cardSettings)delete c[k];
 if(!isTypeOnlyConfig(c))c.setup_mode=AUTO;
 return c;
}
function hasCardSettings(raw){return cardSettings.some(k=>k!=='setup_mode'&&Object.hasOwn(raw,k))||Object.hasOwn(raw,'setup_mode')&&!Object.hasOwn(resetDashboardConfig(raw),'setup_mode');}
export { editField,switchMode,toggleExcluded,mappingRows,replaceChoice,resetDashboardConfig,hasCardSettings };
