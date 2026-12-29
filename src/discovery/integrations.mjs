// Editor-only, read-only convenience discovery. Runtime adapters remain the
// authority for data interpretation; suggestions never infer a tariff format,
// alter hardware mappings, or enable an integration without confirmation.
import {AUTO,setupMode,resolveSetup,filterDashboard,mergeDashboardConfig} from './overrides.mjs';
import {decodeSources} from './energy-dashboard.mjs';
import {dashboardSources} from './dashboard-data.mjs';
import {normalizeConfig} from '../core/config.mjs';
import {costCurrency,costRateFactor,moneyFactor} from '../costs/currency.mjs';
import {octopusAdapter,octopusRateId,octopusSchedule} from '../providers/octopus.mjs';
import {normalizedRates} from '../costs/tariffs.mjs';
import {PREDBAT} from '../providers/predbat-defaults.mjs';
import {editField} from '../editor/model.mjs';

const directions=['import','export'];
const labels={import_rate:'Import current rate',next_rate:'Next import rate',standing:'Standing charge',yesterday:'Yesterday import rates',today:'Today import rates',tomorrow:'Tomorrow import rates',export_rate:'Export current rate',export_yesterday:'Yesterday export rates',export_today:'Today export rates',export_tomorrow:'Tomorrow export rates'};
const unit=(states,id)=>states[id]?.attributes?.unit_of_measurement;
const rateOK=(states,id)=>!!states[id]&&costRateFactor(unit(states,id),'GBP')!=null;
const supplied=(o,k)=>Object.hasOwn(o||{},k);
function octopusProposal(raw,prefs,h,info){
 const out={message:'',directions:[],fields:[],pins:{}};
 if(raw.octopus===true)return {...out,message:'Already enabled'};
 if(costCurrency(h)!=='GBP')return {...out,message:'Octopus UK discovery requires GBP. Other tariffs remain manual.'};
 const states=h?.states||{},auto=setupMode(raw)===AUTO;
 let effective=raw,grid=null,blocked=false;
 try{
  if(auto){
   const r=resolveSetup(raw,prefs,h);
   if(!r.ok)return {...out,message:'Complete Energy Dashboard setup first.'};
   effective=mergeDashboardConfig(r.config,filterDashboard(dashboardSources(prefs,h,info),r.policy).config);
   blocked=r.policy?.blocked?.includes('grid');
   const decoded=decodeSources(prefs);
   grid=decoded.ok&&decoded.grouped.grid.length===1?decoded.grouped.grid[0]:null;
   blocked=blocked||!grid;
  }
  effective=normalizeConfig(effective);
 }catch{return {...out,message:'Complete the card configuration first.'};}
 const e=effective.cost_entities||{},adapter=octopusAdapter(h,{...effective,octopus:true});
 let unsafe=false;
 for(const dir of directions){
  const rateKey=dir+'_rate',chosen=adapter[rateKey],anchor=e[rateKey];
  const manualKeys=dir==='import'?['next_rate','yesterday','today','tomorrow']:['export_yesterday','export_today','export_tomorrow'];
  const configured=!!effective.tariffs?.[dir]||!!anchor||manualKeys.some(k=>e[k]);
  const candidates=Object.keys(states).filter(id=>octopusRateId(id,dir)).sort();
  const priceField=dir==='import'?'entity_energy_price':'entity_energy_price_export',fixedField=dir==='import'?'number_energy_price':'number_energy_price_export';
  // If Dashboard has an unusable price reference, or its grid scope was
  // explicitly rejected, do not silently discover an unrelated supply.
  const dashboardUnusable=auto&&!configured&&(blocked||grid?.[priceField]!=null||grid?.[fixedField]!=null);
  if(dashboardUnusable){
   out.directions.push({dir,message:'Grid scope or Dashboard tariff needs review in Costs.'});
   if(chosen)unsafe=true;
   continue;
  }
  if(!chosen){
   out.directions.push({dir,message:configured?'Existing tariff retained.':candidates.length>1?'Multiple supplies — select the rate in Costs.':'No compatible current-rate entity found.'});
   continue;
  }
  if(!rateOK(states,chosen)){
   unsafe=true;out.directions.push({dir,message:'Current-rate entity is missing or has incompatible units.'});continue;
  }
  // Preserve an authored or Dashboard anchor. Pin only an otherwise unbound
  // reviewed current rate, so a later added meter cannot silently replace it.
  if(!anchor){if(supplied(raw.cost_entities,rateKey)){unsafe=true;out.directions.push({dir,message:'Existing rate setting needs review in Costs.'});continue;}out.pins[rateKey]=chosen;}
  out.directions.push({dir,message:anchor?'Existing rate anchor retained.':'Review detected supply.',id:chosen});
  const keys=dir==='import'?['import_rate','next_rate','standing','yesterday','today','tomorrow']:['export_rate','export_yesterday','export_today','export_tomorrow'];
  for(const key of keys){
   if(key==='standing'&&e.standing&&e.standing!==adapter[key])continue;
   const id=adapter[key],s=states[id];if(!s)continue;
   const schedule=id.startsWith('event.');
   if(schedule&&!Array.isArray(s.attributes?.rates))continue;
   if(!schedule&&(key==='standing'?moneyFactor(unit(states,id),'GBP')==null:!rateOK(states,id)))continue;
   const note=s.state==='unavailable'||s.state==='unknown'?' · currently unavailable':schedule&&!normalizedRates(h,[octopusSchedule(id)],dir,'GBP').intervals.length?' · no usable published rates':'';
   out.fields.push({key,label:labels[key],id,note});
  }
 }
 out.ready=!unsafe&&out.directions.some(d=>d.id);
 out.message=unsafe?'Resolve incompatible rate or grid scope in Costs before enabling.':out.ready?'Review the detected tariff entities before enabling.':'No additional compatible tariff detected.';
 return out;
}

function predbatProposal(raw,h){
 if(raw.predbat===true)return {message:'Already enabled',prefixes:[]};
 if(raw.predbat_prefix!==undefined&&(typeof raw.predbat_prefix!=='string'||!raw.predbat_prefix.trim()))return {message:'Review the configured entity prefix.',prefixes:[]};
 const states=h?.states||{},explicit=raw.predbat_prefix?.trim();
 const markerKeys=['cost_plan','battery_soc_forecast','solar_power_forecast','home_power_forecast','grid_import','grid_export'];
 const matches=Object.keys(states).map(id=>id.match(/^([a-z0-9_]+)\.status$/)?.[1]).filter(Boolean).filter(p=>!explicit||p===explicit).sort();
 const prefixes=matches.filter(p=>markerKeys.some(k=>{
  const s=states[PREDBAT[k].replace('predbat',p)],a=s?.attributes;
  return k==='cost_plan'?Array.isArray(a?.raw?.rows):!!a?.results&&typeof a.results==='object';
 }));
 return {prefixes,message:prefixes.length>1?'Multiple Predbat prefixes detected — select your installation.':prefixes.length===1?'Predbat entities detected.':explicit?'The configured prefix could not be verified. Use manual configuration.':'No compatible Predbat installation detected.'};
}
function integrationSuggestions(raw,prefs,h,info){
 return {octopus:octopusProposal(raw,prefs,h,info),predbat:predbatProposal(raw,h)};
}
// The review is stale if the identities or safety of the selected proposal
// change. Ordinary state/price updates do not invalidate a reviewed source.
function integrationFingerprint(p,key){
 return JSON.stringify(key==='octopus'?{ready:!!p.ready,directions:p.directions.map(({dir,id,message})=>({dir,id,message})),pins:p.pins,fields:p.fields.map(({key,id})=>({key,id}))}:p.prefixes);
}
function applyIntegrationSuggestion(raw,prefs,h,info,key,prefix,fingerprint){
 if(!['octopus','predbat'].includes(key))return null;
 const p=integrationSuggestions(raw,prefs,h,info)[key];
 if(integrationFingerprint(p,key)!==fingerprint)return null;
 if(key==='octopus'){
  if(!p.ready||raw.octopus===true)return null;
  let c=editField(raw,'octopus',true);
  for(const [k,v] of Object.entries(p.pins)){
   if(supplied(raw.cost_entities,k))return null;
   c=editField(c,k,v,'cost_entities');
  }
  return c;
 }
 if(raw.predbat===true||!p.prefixes.includes(prefix))return null;
 let c=editField(raw,'predbat',true);
 if(!raw.predbat_prefix&&prefix!=='predbat')c=editField(c,'predbat_prefix',prefix);
 return c;
}
export {integrationSuggestions,integrationFingerprint,applyIntegrationSuggestion};
