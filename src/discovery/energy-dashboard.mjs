// Read-only role resolution from HA Energy preferences, not name heuristics.
// Legacy schema observed on owner's HA 2026.12.2; resource schema documented in frontend dev.
// https://www.home-assistant.io/docs/energy/faq/#power-measurement-sign-conventions
import { read } from '../core/entities.mjs';

const roles=['grid','home','solar','battery'];
const labels={grid:'Grid',home:'Home',solar:'Solar',battery:'Battery'};
const legacy={grid:'grid',home:'home',solar:'solar',battery:'battery'};
const current={meter:'grid',home:'home',production:'solar',storage:'battery'};
const ignoredResources=new Set(['gas','water','heat']);
const directional=['stat_rate_from_grid','stat_rate_from_solar','stat_rate_to_home','stat_rate_to_grid'];
const formatError=(message)=>({ok:false,message});
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&/^sensor\.[a-z0-9_]+$/.test(v);
const has=(o,k)=>Object.hasOwn(o,k);
const unit=s=>String(s?.attributes?.unit_of_measurement??'').trim().toLowerCase();
const available=s=>s&&typeof s.state==='string'&&!['','unknown','unavailable'].includes(s.state.trim().toLowerCase());
function validMeasurement(h,entity,role){
 if(!id(entity)||!has(h?.states||{},entity))return false;
 const s=h.states[entity],a=s?.attributes;
 if(!a)return false;
 // Dashboard supplies semantic role. Unit/class/state_class corroborate it;
 // missing optional classes on a compatible explicitly selected sensor are OK.
 const soc=role==='soc';
 if(soc?unit(s)!=='%':!['w','kw'].includes(unit(s)))return false;
 if(a.device_class!=null&&a.device_class!==(soc?'battery':'power'))return false;
 if(a.state_class!=null&&a.state_class!=='measurement')return false;
 if(!available(s))return ['unknown','unavailable',''].includes(String(s.state??'').trim().toLowerCase());
 const n=read(h,entity,soc);
 return n!=null&&(!['solar','home'].includes(role)||n>=0);
}
function decodeSources(prefs){
 if(!object(prefs))return formatError('Energy Dashboard preferences are unavailable.');
 const modern=has(prefs,'sources');
 const sources=modern?prefs.sources:prefs.energy_sources;
 if(!Array.isArray(sources))return formatError('Energy Dashboard configuration format is not supported.');
 const grouped=Object.fromEntries(roles.map(k=>[k,[]]));
 for(const s of sources){
  if(!object(s)||typeof s.type!=='string')return formatError('Energy Dashboard configuration format is not supported.');
  if(modern){
   if(ignoredResources.has(s.resource))continue;
   if(s.resource!=='electricity'||!has(current,s.type))return formatError('Energy Dashboard configuration format is not supported.');
  }else if(ignoredResources.has(s.type))continue;
  else if(!has(legacy,s.type))return formatError('Energy Dashboard configuration format is not supported.');
  grouped[(modern?current:legacy)[s.type]].push(s);
 }
 return {ok:true,grouped,modern};
}
function signedPower(s,modern,role){
 const normalized=s.stat_rate,pc=s[modern?'rate_config':'power_config'];
 const directSign=role==='grid'?'import':'discharge';
 if(pc==null)return id(normalized)?{entity:normalized,sign:directSign}:null;
 if(!object(pc))return null;
 const keys=Object.keys(pc).filter(k=>pc[k]!=null);
 const shape=keys.every(k=>['stat_rate','stat_rate_inverted','stat_rate_from','stat_rate_to',...directional].includes(k)&&id(pc[k]));
 if(!keys.length||!shape)return null;
 if(has(pc,'stat_rate')&&pc.stat_rate!=null){
  if(keys.length!==1||normalized!=null&&normalized!==pc.stat_rate)return null;
  return {entity:pc.stat_rate,sign:directSign};
 }
 if(has(pc,'stat_rate_inverted')&&pc.stat_rate_inverted!=null){
  if(keys.length!==1)return null;
  if(normalized==null)return {entity:pc.stat_rate_inverted,sign:role==='grid'?'export':'charge'};
  // Top-level HA net helper is already normalized; never invert it again.
  return id(normalized)&&normalized!==pc.stat_rate_inverted?{entity:normalized,sign:directSign}:null;
 }
 const split=keys.length===2&&keys.includes('stat_rate_from')&&keys.includes('stat_rate_to')&&pc.stat_rate_from!==pc.stat_rate_to;
 const batteryDirections=role==='battery'&&keys.every(k=>directional.includes(k));
 if(!split&&!batteryDirections)return null;
 // No synthesis of two directional channels in a. Require HA's own net entity.
 return id(normalized)&&!keys.some(k=>pc[k]===normalized)?{entity:normalized,sign:directSign}:null;
}
// Inspect each independent role, so explicit mappings can repair a missing or
// ambiguous discovery without accepting an invalid inferred meter.
function inspectDashboard(prefs,h){
 const decoded=decodeSources(prefs),entities={},signs={grid_positive_is:'import',battery_positive_is:'discharge'},issues={},present={};
 if(!decoded.ok)return {entities,signs,issues,present,error:decoded.message};
 const {grouped,modern}=decoded;
 for(const role of roles){
  const sources=grouped[role],required=role==='grid'||role==='home',label=labels[role];
  present[role]=sources.length>0;
  if(!sources.length){if(required)issues[role]=label+' power is not configured in the Energy Dashboard.';continue;}
  if(sources.length!==1){issues[role]='Multiple '+label.toLowerCase()+' sources are configured in the Energy Dashboard. Select an aggregate power sensor manually.';continue;}
  const source=sources[0],signed=role==='grid'||role==='battery';
  const measurement=signed?signedPower(source,modern,role):{entity:source.stat_rate};
  if(!measurement||!validMeasurement(h,measurement.entity,role)){issues[role]=label+' power is not mapped to a compatible live sensor in the Energy Dashboard.';continue;}
  const key=({grid:'grid_power',home:'house_load',solar:'solar_power',battery:'battery_power'})[role];
  entities[key]=measurement.entity;
  if(signed)signs[role+'_positive_is']=measurement.sign;
  if(role==='battery'&&validMeasurement(h,source.stat_soc,'soc'))entities.battery_soc=source.stat_soc;
 }
 return {entities,signs,issues,present};
}
function resolveEnergyDashboard(prefs,h){
 const d=inspectDashboard(prefs,h);
 if(d.error)return formatError(d.error);
 for(const role of roles)if(d.issues[role])return formatError(d.issues[role]);
 const ids=Object.values(d.entities);
 if(new Set(ids).size!==ids.length)return formatError('Energy Dashboard power mappings overlap. Select distinct whole-home sensors manually.');
 return {ok:true,config:{entities:d.entities,...d.signs}};
}
const benign=new Set(['type','visibility','view_layout','layout_options','grid_options']);
function isTypeOnlyConfig(c){return object(c)&&c.type==='custom:ha-energy-topology-card'&&Object.keys(c).every(k=>benign.has(k));}
export {decodeSources,resolveEnergyDashboard,isTypeOnlyConfig,inspectDashboard};
