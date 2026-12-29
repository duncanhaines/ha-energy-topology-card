// Verified X3-Hybrid-8kW reference profile, SolaX Modbus 2026.12.02.
// No entity name or live value matching. A role suffix is meaningful only
// within the same device, config entry and exact native UID prefix as its
// semantic aggregate anchor. Other models remain manually configurable.
import {PHASES,PV_KEYS} from '../core/constants.mjs';
const own=(o,k)=>Object.hasOwn(o||{},k);
const solaxModel=d=>String(d?.manufacturer??'').toLowerCase()==='solax power'&&String(d?.model??'').toLowerCase()==='x3-hybrid-8kw';
const nativePrefix=(e,role)=>{
 const uid=e?.unique_id;
 if(typeof uid!=='string'||!uid.toLowerCase().endsWith(role))return null;
 const prefix=uid.slice(0,-role.length);
 // The owner redacted the prefix, including any separator. Preserve it
 // exactly: corroborated aggregate anchors and exact prefix+role matching
 // are the boundary, not an assumed delimiter.
 return prefix;
};
const power=(h,id)=>{
 const a=h?.states?.[id]?.attributes;
 return !!a&&['w','kw'].includes(String(a.unit_of_measurement??'').toLowerCase())&&a.device_class==='power'&&a.state_class==='measurement';
};
const energy=(h,id)=>{
 const a=h?.states?.[id]?.attributes;
 return !!a&&['wh','kwh','mwh'].includes(String(a.unit_of_measurement??'').toLowerCase())&&a.device_class==='energy'&&a.state_class==='total_increasing';
};
const prefixKey=(e,prefix)=>JSON.stringify([e.device_id,e.config_entry_id,prefix]);
function discoverSolax(context,h,snapshot){
 const {raw,effective,auto,grouped,modern,inspected,blocked}=context,e=effective.entities||{};
 const entries=snapshot.entries.filter(r=>r.platform==='solax_modbus'&&r.disabled_by==null&&r.device_id&&r.config_entry_id&&snapshot.devices.some(d=>d.id===r.device_id&&solaxModel(d)));
 const status=message=>({title:'SolaX Modbus',message,groups:[]});
 if(!snapshot.hasIntegration)return status('SolaX Modbus not detected.');
 if(!entries.length)return status('No verified X3-Hybrid-8kW sensor profile available. Use manual mappings.');
 const row=id=>entries.find(r=>r.entity_id===id);
 const exact=(id,role)=>{const r=row(id),prefix=nativePrefix(r,role);return r&&prefix!==null&&power(h,id)?{r,prefix,key:prefixKey(r,prefix)}:null;};
 const anchors={};
 if(!blocked.has('solar'))anchors.solar=exact(e.solar_power,'pv_power_total');
 if(!blocked.has('home'))anchors.home=exact(e.house_load,'house_load');
 // For a normalized HA net helper, follow only the explicitly configured raw
 // source(s) in the matching preference. Never infer its boundary from name.
 const source=(role)=>auto&&grouped[role]?.length===1&&e[role==='grid'?'grid_power':'battery_power']===inspected?.entities?.[role==='grid'?'grid_power':'battery_power']?grouped[role][0]:null;
 const nativeSigned=(role,measurement,sign)=>{
  if(blocked.has(role))return null;
  const key=role==='grid'?'grid_power':'battery_power',expected=role==='grid'?'export':'charge';
  if(sign===expected){const x=exact(e[key],measurement);if(x)return x;}
  const s=source(role),pc=s?.[modern?'rate_config':'power_config'];
  if(!s||!pc||s.stat_rate!==e[key]||sign!==(role==='grid'?'import':'discharge'))return null;
  const keys=Object.keys(pc).filter(k=>pc[k]!=null);
  if(keys.length===1&&keys[0]==='stat_rate_inverted')return exact(pc.stat_rate_inverted,measurement);
  if(role==='grid'&&keys.length===2&&keys.includes('stat_rate_from')&&keys.includes('stat_rate_to')){
   const a=exact(pc.stat_rate_from,'grid_import'),b=exact(pc.stat_rate_to,'grid_export');
   if(a&&b&&a.key===b.key)return a;
  }
  return null;
 };
 anchors.grid=nativeSigned('grid','measured_power',effective.grid_positive_is);
 anchors.battery=nativeSigned('battery','battery_power_charge',effective.battery_positive_is);
 const keys=[...new Set(Object.values(anchors).filter(Boolean).map(a=>a.key))];
 if(keys.length!==1)return status(keys.length?'Multiple native meter/device scopes detected. Use manual mappings.':'No verified inverter associated with the configured aggregate sensors. Use manual mappings.');
 const anchor=Object.values(anchors).find(a=>a);
 const same=entries.filter(r=>r.device_id===anchor.r.device_id&&r.config_entry_id===anchor.r.config_entry_id);
 const used=new Set(Object.values(e));
 const ambiguous=[];
 function candidate(role,kind='power'){
  // Exact prefix + role. Do not accept meter_1_/meter_2_ variants as primary.
  const matches=same.filter(r=>r.unique_id.toLowerCase()===(anchor.prefix+role).toLowerCase()&&(kind==='power'?power(h,r.entity_id):energy(h,r.entity_id)));
  if(matches.length>1){if(!ambiguous.includes(role))ambiguous.push(role);return null;}
  if(!matches.length)return null;
  const id=matches[0].entity_id;
  return id;
 }
 const groups=[];
 const add=(key,label,mappings,settings={})=>groups.push({key,label,mappings,settings});
 if(anchors.solar&&!raw.exclude_equipment?.includes('solar')){
  for(const [i,k] of PV_KEYS.entries()){
   if(own(raw.entities,k))continue;
   const id=candidate('pv_power_'+(i+1));if(id&&!used.has(id)){add(k,'PV string '+(i+1),{entities:{[k]:id}});used.add(id);}
  }
 }
 // User must explicitly confirm physical three-phase supply. Preserve any
 // authored supply/mode/sign choice; never change the sign of existing pairs.
 const phaseExplicit=PHASES.some(k=>own(raw.entities,'inverter_'+k)||own(raw.entities,'grid_'+k));
 const phaseCompatible=anchors.home&&anchors.grid&&(!own(raw,'phases')||raw.phases===3)&&(!own(raw,'phase_load_mode')||raw.phase_load_mode==='calculated')&&(!own(raw,'phase_grid_positive_is')||raw.phase_grid_positive_is==='export')&&(!phaseExplicit||(effective.phase_grid_positive_is??effective.grid_positive_is)==='export');
 if(phaseCompatible){
  const pairs={};
  for(const k of PHASES){
   // A direct helper takes precedence; don't add redundant computations for it.
   if(own(raw.entities,'load_'+k)||own(raw.entities,'inverter_'+k)||own(raw.entities,'grid_'+k))continue;
   const inv=candidate('inverter_power_'+k),grid=candidate('measured_power_'+k);
   if(inv&&grid&&inv!==grid&&!used.has(inv)&&!used.has(grid)){pairs['inverter_'+k]=inv;pairs['grid_'+k]=grid;used.add(inv);used.add(grid);}
  }
  if(Object.keys(pairs).length){
   const count=Object.keys(pairs).length/2;
   add('phases','Three-phase supply · calculated readings ('+count+' of 3 phases)',{entities:pairs},{phases:3,phase_load_mode:'calculated',phase_grid_positive_is:'export'});
  }
 }
 // Verified daily counters are optional only if both configured stats and
 // authored counters are absent, and their native aggregate scope is known.
 const dailyRoles=[['grid_import','today_s_import_energy','grid'],['grid_export','today_s_export_energy','grid'],['solar','today_s_solar_energy','solar'],['battery_charge','battery_input_energy_today','battery'],['battery_discharge','battery_output_energy_today','battery']];
 const energyUsed=new Set([...Object.values(raw.daily_entities||{}),...Object.values(raw.cumulative_entities||{}),...Object.values(context.energy).flat()]);
 for(const [k,role,scope] of dailyRoles){
  if(!anchors[scope]||own(raw.daily_entities,k)||own(raw.cumulative_entities,k)||context.energy[k]||raw.exclude_equipment?.includes(scope))continue;
  const id=candidate(role,'energy');if(id&&!energyUsed.has(id)){add('daily:'+k,({grid_import:'Grid import',grid_export:'Grid export',solar:'Solar generation',battery_charge:'Battery charge',battery_discharge:'Battery discharge'}[k])+' · daily energy',{daily_entities:{[k]:id}});energyUsed.add(id);}
 }
 const pvCount=groups.filter(g=>PV_KEYS.includes(g.key)).length,phase=groups.find(g=>g.key==='phases');
 const title='SolaX Modbus · X3-Hybrid-8kW';
 const message=groups.length?[pvCount?pvCount+' PV string'+(pvCount===1?'':'s'):null,phase?Object.keys(phase.mappings.entities).length/2+' phase readings':null,groups.some(g=>g.key.startsWith('daily:'))?'Daily counters':null].filter(Boolean).join(' · ')+' available for review.':'No additional unambiguous mappings. Existing configuration is retained.';
 return {title,message,groups,warning:ambiguous.length?'Ambiguous sensor roles skipped: '+ambiguous.join(', ')+'. Select these manually.':null};
}
export {solaxModel,discoverSolax};
