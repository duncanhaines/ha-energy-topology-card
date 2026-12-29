// Editor-only discovery framework. Registry data is ephemeral; providers propose
// existing canonical mappings, never change HA or the running card.
import {resolveSetup,setupMode,AUTO} from './overrides.mjs';
import {decodeSources} from './energy-dashboard.mjs';
import {normalizeConfig} from '../core/config.mjs';
import {editField} from '../editor/model.mjs';
import {discoverSolax,solaxModel} from '../providers/solax-discovery.mjs';

const isSensor=id=>typeof id==='string'&&/^sensor\.[a-z0-9_]+$/.test(id);
const validList=v=>Array.isArray(v);
const adapters=[{platform:'solax_modbus',supports:solaxModel,propose:discoverSolax}];

async function readSupplementary(h,active=()=>true){
 if(typeof h?.callWS!=='function')throw Error('Registry discovery unavailable');
 const [entities,devices]=await Promise.all([
  h.callWS({type:'config/entity_registry/list'}),
  h.callWS({type:'config/device_registry/list'})
 ]);
 if(!active())return null;
 if(!validList(entities)||!validList(devices))throw Error('Registry response unavailable');
 const supported=new Set(devices.filter(d=>adapters.some(a=>a.supports(d))).map(d=>d.id));
 // Registry list may omit unique_id; request full entries only for known
 // installed profiles, relevant enabled sensor measurements. No name matching.
 const rows=entities.filter(e=>isSensor(e?.entity_id)&&e.disabled_by==null&&e.device_id&&e.config_entry_id&&supported.has(e.device_id)&&adapters.some(a=>a.platform===e.platform)&&measurement(h,e.entity_id));
 if(rows.length>240)throw Error('Too many candidate sensors');
 const details=[];
 for(let i=0;i<rows.length;i+=40){
  if(!active())return null;
  const batch=rows.slice(i,i+40);
  let found;
  try{found=await h.callWS({type:'config/entity_registry/get_entries',entity_ids:batch.map(e=>e.entity_id)});}
  catch{
   if(!active())return null;
   // Compatibility with HA exposing the singular read command.
   found=Object.fromEntries(await Promise.all(batch.map(async e=>[e.entity_id,await h.callWS({type:'config/entity_registry/get',entity_id:e.entity_id})])));
  }
  if(!active())return null;
  if(!found||typeof found!=='object'||Array.isArray(found))throw Error('Registry detail unavailable');
  for(const e of batch){
   const r=found[e.entity_id];
   if(r&&r.entity_id===e.entity_id&&r.platform===e.platform&&r.device_id===e.device_id&&r.config_entry_id===e.config_entry_id&&r.disabled_by==null&&typeof r.unique_id==='string')details.push(r);
  }
 }
 return {entries:details,devices,hasIntegration:entities.some(e=>adapters.some(a=>a.platform===e.platform))};
}
function measurement(h,id){
 const a=h?.states?.[id]?.attributes;
 if(!a)return false;
 const u=String(a.unit_of_measurement??'').toLowerCase();
 return ['w','kw'].includes(u)&&a.device_class==='power'&&a.state_class==='measurement'||
  ['wh','kwh','mwh'].includes(u)&&a.device_class==='energy'&&a.state_class==='total_increasing';
}
function supplementalContext(raw,prefs,h,refs){
 try{
  const auto=setupMode(raw)===AUTO;
  const result=auto?resolveSetup(raw,prefs,h):{ok:true,config:raw,policy:{blocked:[]}};
  if(!result.ok)return null;
  const effective=normalizeConfig(result.config);
  const decoded=decodeSources(prefs);
  return {raw,effective,auto,grouped:decoded.ok&&auto?decoded.grouped:{},modern:decoded.modern,inspected:result.inspected,blocked:new Set(result.policy?.blocked||[]),energy:refs?.energy||{}};
 }catch{return null;}
}
function supplementaryProposal(raw,prefs,h,refs,snapshot){
 const context=supplementalContext(raw,prefs,h,refs);
 if(!context)return {title:'SolaX Modbus',message:'Complete the aggregate Grid & Home setup first.',groups:[]};
 if(!snapshot)return {title:'SolaX Modbus',message:'Discover additional equipment to review.',groups:[]};
 return adapters[0].propose(context,h,snapshot);
}
// Apply only reviewed additions. Never use an effective/discovered config as
// YAML; never overwrite a user-authored member, even when it is invalid.
function applySupplementary(raw,prefs,h,refs,snapshot,selected,expected){
 const proposal=supplementaryProposal(raw,prefs,h,refs,snapshot);
 if(JSON.stringify(proposal.groups)!==expected)return null;
 let c=raw;
 for(const g of proposal.groups)if(selected.has(g.key)){
  for(const [key,value] of Object.entries(g.settings||{})){
   if(Object.hasOwn(c,key)&&c[key]!==value)return null;
   if(!Object.hasOwn(c,key))c=editField(c,key,value);
  }
  for(const [group,items] of Object.entries(g.mappings||{}))for(const [key,value] of Object.entries(items)){
   if(Object.hasOwn(c[group]||{},key))return null;
   c=editField(c,key,value,group);
  }
 }
 if(c===raw)return null;
 try{
  if(setupMode(c)===AUTO){if(!resolveSetup(c,prefs,h).ok)return null;}
  else normalizeConfig(c);
  return c;
 }catch{return null;}
}
export {readSupplementary,supplementaryProposal,applySupplementary};
