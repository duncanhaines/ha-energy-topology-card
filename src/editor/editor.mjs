// Native Lovelace config editor contract; authored config is never inferred from
// display-only rows. HA owns persistence and preview.
import { AUTO,MANUAL,setupMode,resolveSetup,explicitMeasurement,filterDashboard,mergeDashboardConfig } from '../discovery/overrides.mjs';
import {integrationSuggestions,integrationFingerprint,applyIntegrationSuggestion} from '../discovery/integrations.mjs';
import {readSupplementary,supplementaryProposal,applySupplementary} from '../discovery/supplementary.mjs';
import {dashboardSources} from '../discovery/dashboard-data.mjs';
import {inspectDashboard} from '../discovery/energy-dashboard.mjs';
import {normalizeConfig} from '../core/config.mjs';
import {PHASES,PHASE_NAMES,PHASE_COLOURS,DEFAULT_PHASE_COLOURS,PV_KEYS} from '../core/constants.mjs';
import {costCurrency,costRateFactor,moneyFactor,COST_MINOR_LABELS} from '../costs/currency.mjs';
import {COST_COLOUR_STEPS,COST_POSITIVE_COLOURS,EXPORT_POSITIVE_COLOURS,costColor,exportCostColor} from '../costs/presentation.mjs';
import {resolveCostIds} from '../providers/octopus.mjs';
import {editField,switchMode,toggleExcluded,replaceChoice,resetDashboardConfig,hasCardSettings} from './model.mjs';

const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const copy=c=>JSON.parse(JSON.stringify(c));
const own=(o,k)=>Object.hasOwn(o||{},k);
const ids=v=>Array.isArray(v)?v.join(' + '):String(v??'');
const excludes=(c,role)=>Array.isArray(c.exclude_equipment)&&c.exclude_equipment.includes(role);
const capacityKeys=['capacity_kwh','capacity_entity'],reserveKeys=['reserve_kwh','reserve_percent','reserve_entity'];
const energyLabels={home:'Home consumption',grid_import:'Grid import',grid_export:'Grid export',solar:'Solar generation',battery_charge:'Battery charge',battery_discharge:'Battery discharge',pv1:'PV string 1',pv2:'PV string 2',pv3:'PV string 3',load_l1:'L1 consumption',load_l2:'L2 consumption',load_l3:'L3 consumption'};
// Use Home Assistant's native icon component, with the approved outline
// style and sizing. No bundled icon set, additional dependency or licence.
const sectionIcons={system:['home','grid'],solar:['sun','solar'],battery:['battery','battery'],phases:['zap','phases'],integrations:['plug','neutral'],energy:['chart','neutral'],costs:['coins','costs'],appearance:['palette','neutral'],'power-settings':['settings','neutral']};
const advancedKeys=['energy','costs','appearance','power-settings'];
const editorIcons={home:'home-outline',sun:'white-balance-sunny',battery:'battery-charging-outline',zap:'flash-outline',plug:'power-plug-outline',chart:'chart-line',coins:'cash-multiple',palette:'palette-outline',settings:'cog-outline','chevron-down':'chevron-down','chevron-up':'chevron-up',pencil:'pencil-outline',plus:'plus',x:'close','rotate-ccw':'rotate-left',refresh:'refresh',check:'check-circle-outline',alert:'alert-circle-outline',warning:'alert-outline',clock:'clock-outline'};
const setOutlineIcon=(node,name)=>{node.setAttribute('data-icon',name);node.setAttribute('icon','mdi:'+editorIcons[name]);};
const outlineIcon=(name,cls='')=>{const n=el('ha-icon',null,cls);n.setAttribute('aria-hidden','true');setOutlineIcon(n,name);return n;};
const style=`
 [hidden]{display:none!important}
 :host{display:block;min-width:0;color:var(--et-text);font:14px Roboto,Arial,sans-serif;
  --et-bg:var(--card-background-color,light-dark(#fff,#202124));--et-text:var(--primary-text-color,light-dark(#242424,#e9e9e9));--et-muted:var(--secondary-text-color,light-dark(#64676a,#b4b6b8));--et-line:var(--divider-color,light-dark(#e1e3e5,#424549));--et-input:light-dark(#fafafa,#292b2d);--et-action:light-dark(#007da5,#70c5e8);--et-hover:light-dark(#f3f5f6,#303336);--et-green:light-dark(#23804a,#80cd9c);--et-red:light-dark(#bd3434,#ff9292);--et-amber:light-dark(#a96b0b,#ebbe68);--et-solar:light-dark(#dd9204,#ffbf52);--et-battery:light-dark(#288d83,#75c7be);--et-grid:light-dark(#387aa5,#88bddd);--et-purple:light-dark(#8059b3,#bba0ea);--et-phase:light-dark(#806650,#c6a98e)}
 *,*::before,*::after{box-sizing:border-box}
 .body{display:grid;gap:10px;max-width:486px;margin:0 auto;padding:4px 0 12px}
 .section,.setup{border:1px solid var(--et-line);background:var(--et-bg);min-width:0}
 .setup{border-radius:8px;padding:14px}
 .group-heading{font-weight:600;font-size:12px;color:var(--et-muted);margin:9px 2px 0;letter-spacing:.015em}
 .section{border-radius:7px;overflow:hidden}
 .section>summary{display:flex;align-items:center;min-height:47px;padding:12px 13px;gap:11px;font-size:14px;font-weight:600;line-height:1.4;cursor:pointer;outline-offset:-2px;list-style:none}
 .section>summary::-webkit-details-marker{display:none}
 .section>summary:hover{background:var(--et-hover)}
 .section-icon{display:flex;align-items:center;justify-content:center;flex:0 0 22px;color:var(--et-muted)}
 .section-icon ha-icon{--mdc-icon-size:19px;width:19px;height:19px}
 .section-icon.grid{color:var(--et-grid)}.section-icon.solar{color:var(--et-solar)}.section-icon.battery{color:var(--et-battery)}.section-icon.phases{color:var(--et-phase)}.section-icon.costs{color:var(--et-purple)}
 .section-chevron{--mdc-icon-size:15px;width:15px;height:15px;margin-left:auto;color:var(--et-muted);transition:transform .12s ease}
 .section[open]>summary .section-chevron{transform:rotate(180deg)}
 .section>.fields{padding:6px 14px 14px;border-top:1px solid var(--et-line);gap:12px}
 .fields{display:grid;gap:12px;min-width:0}
 h3{font-size:16px;margin:0 0 12px;font-weight:600}
 h4{font-size:13px;line-height:1.35;margin:0;font-weight:600}
 label,.label{font-size:13px;font-weight:600;display:block;margin:0 0 5px;line-height:1.4}
 .field{display:grid;gap:2px;min-width:0}
 small,.hint{font-size:12px;line-height:1.45;color:var(--et-muted);display:block;overflow-wrap:anywhere}
 select,input:not([type=checkbox]){width:100%;min-width:0;min-height:38px;font:inherit;background:var(--et-input);color:var(--et-text);border:1px solid var(--et-line);border-radius:5px;padding:9px 10px}
 input:focus,select:focus,button:focus-visible,summary:focus-visible{outline:2px solid var(--et-action);outline-offset:2px}
 ha-entity-picker{display:block;width:100%}
 button{padding:7px 9px;border:0;border-radius:5px;min-height:34px;background:transparent;color:var(--et-action);font:inherit;cursor:pointer}
 button:hover{background:var(--et-hover)}
 button.primary-action{background:var(--et-action);color:light-dark(#fff,#15252d);font-weight:600}
 .mapping-row{display:flex;align-items:center;gap:7px;min-height:45px;padding:9px 0;border-bottom:1px solid var(--et-line)}
 .mapping-row:last-child{border-bottom:0}
 .map-main{flex:1;min-width:0}.map-label{font-size:13px;font-weight:600;line-height:1.35}
 .map-value{font-size:13px;line-height:1.4;overflow-wrap:anywhere;margin-top:4px}
 .map-status{font-size:11.5px;color:var(--et-muted);margin-top:3px;line-height:1.4}
 .map-actions{display:flex;align-items:center;gap:0;flex-shrink:0}
 .icon-action{width:33px;min-height:33px;display:inline-flex;align-items:center;justify-content:center;border:0;padding:7px;color:var(--et-muted)}
 .icon-action:hover{color:var(--et-action)}
 .icon-action ha-icon,.text-action ha-icon,.add-action ha-icon,.status-icon{--mdc-icon-size:15px;width:15px;height:15px}
 ha-icon{display:block;flex-shrink:0}
 .add-action{display:inline-flex;align-items:center;gap:7px;min-height:34px;font-size:13px;font-weight:600;justify-self:start;padding:7px 2px;text-align:left}
 .edit-box{display:grid;gap:11px;border:1px solid var(--et-line);border-left:3px solid var(--et-action);padding:12px 10px;border-radius:5px;margin:3px 0}
 .edit-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
 .status-row{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:500;line-height:1.4;margin-top:12px;overflow-wrap:anywhere;color:var(--et-muted)}
 .status{min-width:0}
 .ready{color:var(--et-green)}.error{color:var(--et-red)}.warning{color:var(--et-amber)}
 .check{display:flex;align-items:center;gap:9px;min-height:32px;line-height:1.4;font-size:13px;font-weight:600}
 .check input{width:17px;height:17px;accent-color:var(--et-action);margin:0;flex-shrink:0}.check label{margin:0}
 .heading{display:flex;align-items:center;justify-content:space-between;gap:8px}
 .setup-card{display:block}
 .equipment-summary{margin-top:7px;font-size:13px;color:var(--et-muted);line-height:1.4}
 .actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end}
 .text-action{font-size:13px;font-weight:600;border:0;padding:6px 3px;text-align:left;justify-self:start;background:transparent;display:inline-flex;align-items:center;gap:7px;min-height:38px}
 .confirm-reset{display:grid;gap:9px;border-left:3px solid var(--et-amber);background:var(--et-input);border-radius:4px;padding:10px;margin-top:11px}
 .inner-group{display:grid;gap:12px;border-top:1px solid var(--et-line);padding-top:9px}
 .paired{display:flex;align-items:flex-start;gap:8px;flex-wrap:wrap}.paired>*{flex:1 1 135px;min-width:0}
 .field-label-row{display:flex;align-items:center;justify-content:space-between;gap:4px}.field-label-row label{margin:0}.field-label-row .icon-action{min-height:24px;width:26px;padding:4px}
 .supplement-choice{display:grid;gap:4px;padding:4px 0 8px;border-bottom:1px solid var(--et-line)}
 .supplement-choice small{padding-left:26px}
 .cost-direction{display:grid;gap:10px;min-width:0}
 .cost-direction+.cost-direction,.standing-section{border-top:1px solid var(--et-line);padding-top:13px}
 .cost-import{color:var(--et-grid)}.cost-export{color:var(--et-purple)}
 .energy-coverage{display:grid;gap:5px;padding:4px 0 8px;border-bottom:1px solid var(--et-line)}
 .colour-preview{display:grid;gap:5px;min-width:0;padding-top:2px}
 .colour-band{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:2px}
 .colour-cell{min-width:0;display:grid;gap:4px;text-align:center}
 .colour-swatch{height:15px;border-radius:2px}
 .colour-value{font-size:10px;line-height:1.2;color:var(--et-muted);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
 @media(max-width:400px){.section>.fields{padding-left:10px;padding-right:10px}.section>summary{padding-left:10px;padding-right:10px}}
 @media(pointer:coarse){.icon-action{min-width:40px;min-height:44px}button{min-height:44px}.check{min-height:44px}input:not([type=checkbox]),select{font-size:16px}}
`;
class EnergyTopologyEditor extends HTMLElement{
 constructor(){super();this.attachShadow({mode:'open'});this._raw=null;this._prefs=null;this._info=null;this._status='waiting';this._open=new Set();this._advanced=false;this._confirmReset=false;this._pickers=[];this._serial=0;this._controlId=0;this._editing=new Set();this._choices=new Map();this._equipmentDraft=new Set();this._pendingEquipment=null;this._drafts=new Map();this._supplementSerial=0;this._supplementState=null;this._supplementSelected=new Set();this._integrationReview=null;}
 connectedCallback(){this._connected=true;this._render();this._startDiscovery();if(!customElements.get('ha-entity-picker'))customElements.whenDefined?.('ha-entity-picker')?.then(()=>{if(this._connected&&!this._editing.size)this._render();});}
 disconnectedCallback(){this._connected=false;this._clearSupplement();this._cancel();this._status='waiting';}
 setConfig(c){
  const next=copy(c);
  if(this._raw&&JSON.stringify(next)===JSON.stringify(this._raw))return;
  const before=this._raw?setupMode(this._raw):null;
  this._clearSupplement();this._raw=next;this._editing.clear();this._choices.clear();this._drafts.clear();this._equipmentDraft.clear();this._pendingEquipment=null;this._confirmReset=false;
  if(before===null&&setupMode(next)===MANUAL)this._open.add('system');
  if(before!==setupMode(next)){this._cancel();this._prefs=null;this._info=null;this._status='waiting';}
  this._render();this._startDiscovery();
 }
 set hass(h){
  this._hass=h;
  for(const p of this._pickers)p.hass=h;
  this._updateStatus();this._startDiscovery();
 }
 _cancel(){this._serial++;clearTimeout(this._timer);}
 _clearSupplement(){this._integrationReview=null;this._supplementSerial++;clearTimeout(this._supplementTimer);this._supplementState=null;this._supplementSelected.clear();}
 _scanSupplement(){
  this._clearSupplement();const serial=this._supplementSerial,h=this._hass;
  this._supplementState={status:'loading'};this._render();
  const active=()=>this._connected&&this._supplementSerial===serial;
  const finish=state=>{if(!active())return;clearTimeout(this._supplementTimer);this._supplementSerial++;this._supplementState=state;this._render();};
  this._supplementTimer=setTimeout(()=>finish({status:'error',message:'Registry discovery timed out. Use manual mappings or retry.'}),10000);
  Promise.resolve().then(()=>active()?readSupplementary(h,active):null).then(snapshot=>{if(snapshot)finish({status:'ready',snapshot});},()=>finish({status:'error',message:'Registry discovery unavailable. Use manual mappings or retry.'}));
 }
 _supplement(parent,refs){
  const s=this._supplementState;
  const group=this._innerGroup(parent,'SolaX Modbus');
  if(!s){this._textAction(group,'Find additional equipment','refresh',()=>this._scanSupplement());return;}
  if(s.status==='loading'){group.append(el('small','Reading entity and device registry…'));this._textAction(group,'Cancel discovery','x',()=>{this._clearSupplement();this._render();});return;}
  if(s.status==='error'){group.append(el('small',s.message,'warning'));this._textAction(group,'Retry equipment discovery','refresh',()=>this._scanSupplement());this._textAction(group,'Close discovery','x',()=>{this._clearSupplement();this._render();});return;}
  const proposal=supplementaryProposal(this._raw,this._prefs,this._hass,refs,s.snapshot);
  const box=this._editBox(group,'supplementary','Review discovered equipment');
  box.append(el('small',proposal.title),el('small',proposal.message));
  if(proposal.warning)box.append(el('small',proposal.warning,'warning'));
  const fingerprint=JSON.stringify(proposal.groups);
  // Snapshot the reviewed options, clearing selections when a change in the
  // dashboard context would change what applying them means.
  if(s.fingerprint!==fingerprint){s.fingerprint=fingerprint;this._supplementSelected.clear();}
  for(const g of proposal.groups){
   const block=el('div',null,'supplement-choice');
   this._check(block,g.label,this._supplementSelected.has(g.key),checked=>{if(checked)this._supplementSelected.add(g.key);else this._supplementSelected.delete(g.key);this._render();});
   for(const [map,items] of Object.entries(g.mappings)){
    for(const [k,id] of Object.entries(items)){const name=k.startsWith('inverter_')?k.slice(-2).toUpperCase()+' inverter power':k.startsWith('grid_l')?k.slice(-2).toUpperCase()+' grid power':null;block.append(el('small',(name?name+' · ':'')+id));}
   }
   if(g.key==='phases')block.append(el('small','Confirm a physical three-phase supply and that these are your site meter readings. Phase grid positive means export; aggregate Grid sign is unchanged.'));
   if(g.key.startsWith('pv'))block.append(el('small','Confirm this PV string is installed.'));
   box.append(block);
  }
  if(proposal.groups.length){
   const actions=el('div',null,'actions'),cancel=el('button','Cancel'),apply=el('button','Apply','primary-action');
   cancel.type=apply.type='button';cancel.setAttribute('data-action','Cancel discovered equipment');apply.setAttribute('data-action','Apply discovered equipment');apply.disabled=!this._supplementSelected.size;
   cancel.addEventListener('click',()=>{this._clearSupplement();this._render();});
   apply.addEventListener('click',()=>{if(!this._supplementSelected.size)return;const c=applySupplementary(this._raw,this._prefs,this._hass,this._dashboard(),s.snapshot,this._supplementSelected,fingerprint);if(!c){this._clearSupplement();this._supplementState={status:'error',message:'Sources changed or configuration is incompatible. Review again.'};this._render();return;}this._commit(c);});
   actions.append(cancel,apply);box.append(actions);
  }else this._textAction(box,'Close discovery','x',()=>{this._clearSupplement();this._render();});
  this._textAction(group,'Scan again','refresh',()=>this._scanSupplement());
 }
 
 _integrationDiscovery(parent){
  const review=this._integrationReview;
  if(!review){this._textAction(parent,'Find available integrations','refresh',()=>{this._integrationReview={prefix:'',error:null};this._render();});return;}
  const proposal=integrationSuggestions(this._raw,this._prefs,this._hass,this._info);
  const box=this._editBox(parent,'integration-discovery','Review detected integrations');
  if(review.error)box.append(el('small',review.error,'warning'));
  for(const [key,title] of [['octopus','Octopus Energy'],['predbat','Predbat']]){
   const p=proposal[key],block=el('div',null,'supplement-choice');
   block.append(el('h4',title),el('small',p.message));
   const fingerprint=integrationFingerprint(p,key);
   if(key==='octopus'){
    for(const d of p.directions)block.append(el('small',(d.dir==='import'?'Import: ':'Export: ')+d.message));
    for(const f of p.fields)block.append(el('small',f.label+' · '+f.id+f.note));
   }else if(p.prefixes.length>1){
    if(!p.prefixes.includes(review.prefix))review.prefix='';
    this._select(block,'Predbat entity prefix',review.prefix,[['','Select installation'],...p.prefixes.map(v=>[v,v])],v=>{review.prefix=v;this._render();});
   }else if(p.prefixes.length===1)block.append(el('small','Entity prefix · '+p.prefixes[0]));
   if(key==='predbat'&&p.prefixes.length&&Object.keys(this._raw.forecast_entities||{}).length)block.append(el('small','Existing forecast overrides will be retained.'));
   if(key==='octopus'?p.ready:p.prefixes.length){
    const prefix=p.prefixes?.length===1?p.prefixes[0]:review.prefix;
    const enable=this._textAction(block,'Enable '+title,'check',()=>{
     if(this._integrationReview!==review)return;
     const c=applyIntegrationSuggestion(this._raw,this._prefs,this._hass,this._info,key,prefix,fingerprint);
     if(!c){review.error='Sources changed. Review again before enabling.';this._render();return;}
     this._commit(c);
     if(this._connected){this._integrationReview={prefix:'',error:null};this._render();}
    });
    enable.disabled=key==='predbat'&&!prefix;
   }
   box.append(block);
  }
  this._textAction(box,'Close integration discovery','x',()=>{this._integrationReview=null;this._render();});
 }
 
 _startDiscovery(){
  if(!this._connected||!this._raw||!this._auto()||this._status!=='waiting'||!this._hass)return;
  const h=this._hass,serial=++this._serial;
  if(typeof h.callWS!=='function'){this._status='unavailable';this._render();return;}
  this._status='loading';this._updateStatus();
  const active=()=>this._connected&&this._serial===serial;
  const finish=(prefs,status)=>{
   if(!active())return;clearTimeout(this._timer);this._prefs=prefs;this._status=status;this._render();
   // Read generated cost references, not stat values; optional, no edits or
   // second preference request. Don't disrupt an in-progress mapping draft.
   if(prefs&&status==='ready')Promise.resolve().then(()=>active()?h.callWS({type:'energy/info'}):null).then(info=>{
    if(!active()||!info)return;this._info=info;
    if(!this._editing.size&&!this.shadowRoot.activeElement)this._render();
   }).catch(()=>{});
  };
  this._timer=setTimeout(()=>{if(active()){this._serial++;this._prefs=null;this._info=null;this._status='unavailable';this._render();}},10000);
  Promise.resolve().then(()=>h.callWS({type:'energy/get_prefs'})).then(p=>finish(p,'ready'),()=>finish(null,'unavailable'));
 }
 _commit(c){
  if(JSON.stringify(c)===JSON.stringify(this._raw)){this._render();return;}
  const before=setupMode(this._raw);this._clearSupplement();this._raw=c;this._confirmReset=false;
  if(before!==setupMode(c)&&setupMode(c)===MANUAL)this._open.add('system');
  if(before!==setupMode(c)){this._cancel();this._prefs=null;this._info=null;this._status='waiting';this._editing.clear();this._choices.clear();this._drafts.clear();this._equipmentDraft.clear();this._pendingEquipment=null;}
  this._render();this._startDiscovery();
  this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:copy(c)},bubbles:true,composed:true}));
 }
 _change(key,value,group){this._commit(editField(this._raw,key,value,group));}
 _auto(){return setupMode(this._raw)===AUTO;}
 _inspect(){return this._auto()?inspectDashboard(this._prefs,this._hass):null;}
 _section(body,key,title){
  const d=el('details',null,'section');d.open=this._open.has(key);d.hidden=advancedKeys.includes(key)&&!this._advanced;d.setAttribute('data-section',key);d.addEventListener('toggle',()=>{if(d.isConnected===false)return;if(d.open)this._open.add(key);else this._open.delete(key);});
  const summary=el('summary'),[name,colour]=sectionIcons[key];const iconWrap=el('span',null,'section-icon '+colour);iconWrap.append(outlineIcon(name));summary.append(iconWrap,el('span',title),outlineIcon('chevron-down','section-chevron'));
  d.append(summary);const f=el('div',null,'fields');d.append(f);body.append(d);return f;
 }
 _innerGroup(body,title){
  const g=el('div',null,'inner-group');if(title)g.append(el('h4',title));body.append(g);return g;
 }
 _textAction(parent,label,iconName,fn){
  const b=el('button',null,'text-action');b.type='button';b.setAttribute('data-action',label);if(iconName)b.append(outlineIcon(iconName));b.append(el('span',label));b.addEventListener('click',fn);parent.append(b);return b;
 }
 _select(parent,label,value,options,change,hint=null){
  const wrap=el('div',null,'field'),control=el('select');control.id='field-'+(++this._controlId);
  const l=el('label',label);l.htmlFor=control.id;
  for(const [v,t] of options){const o=el('option',t);o.value=String(v);control.append(o);}
  control.value=String(value);control.addEventListener('change',()=>change(control.value));
  wrap.append(l,control);if(hint)wrap.append(el('small',hint));parent.append(wrap);return wrap;
 }
 _check(parent,label,checked,change,hint=null){
  const wrap=el('div'),row=el('div',null,'check'),control=el('input');control.type='checkbox';control.checked=checked;control.id='field-'+(++this._controlId);const l=el('label',label);l.htmlFor=control.id;row.append(control,l);wrap.append(row);if(hint)wrap.append(el('small',hint));control.addEventListener('change',()=>change(control.checked));parent.append(wrap);
 }
 _input(parent,label,value,opts,change){
  const wrap=el('div',null,'field'),control=el('input'),l=el('label',label);control.id='field-'+(++this._controlId);l.htmlFor=control.id;
  control.type=opts.type||'text';control.value=value??'';control.placeholder=opts.placeholder??'';if(opts.min!=null)control.min=String(opts.min);if(opts.max!=null)control.max=String(opts.max);if(opts.type==='number')control.step='any';
  control.addEventListener('change',()=>{if(control.checkValidity&&!control.checkValidity())return;const v=control.value.trim();if(!v){change(undefined);return;}if(opts.type==='number'){const x=Number(v);if(!Number.isFinite(x)||opts.positive&&x<=0)return;change(x);}else change(v);});
  wrap.append(l,control);if(opts.hint)wrap.append(el('small',opts.hint));parent.append(wrap);return control;
 }
 _icon(parent,glyph,label,fn){
  const b=el('button',null,'icon-action');b.append(outlineIcon({'✎':'pencil','+':'plus','×':'x','↶':'rotate-ccw'}[glyph]||glyph));b.type='button';b.setAttribute('aria-label',label);b.setAttribute('title',label);b.setAttribute('data-action',label);b.addEventListener('click',fn);parent.append(b);return b;
 }
 _add(parent,label,fn){const b=el('button',null,'add-action');b.append(outlineIcon('plus'),el('span',label));b.type='button';b.setAttribute('data-action',label);b.addEventListener('click',fn);parent.append(b);}
 _begin(tag,choice){this._editing.add(tag);if(choice)this._choices.set(tag,choice);this._render();}
 _end(tag){this._editing.delete(tag);this._choices.delete(tag);this._choices.delete(tag+':day');this._drafts.delete(tag);}
 _cancelEdit(tag){this._end(tag);this._render();}
 _row(parent,tag,label,value,status,edit,reset=null,automatic=false){
  const row=el('div',null,'mapping-row');row.setAttribute('data-field',tag);
  const main=el('div',null,'map-main');main.append(el('div',label,'map-label'));
  if(value!==undefined&&value!==null&&value!=='')main.append(el('div',ids(value),'map-value'));
  const statusNode=el('div',null,'map-status');this._setMapStatus(statusNode,status);main.append(statusNode);
  const actions=el('div',null,'map-actions');
  if(edit)this._icon(actions,value?'✎':'+',(value?'Edit ':'Add ')+label,edit);
  if(reset)this._icon(actions,automatic?'↶':reset.glyph||'×',reset.label,reset.fn);
  row.append(main,actions);parent.append(row);return statusNode;
 }
 _editBox(parent,tag,label){
  const b=el('div',null,'edit-box');b.setAttribute('data-field',tag);
  const head=el('div',null,'edit-head');head.append(el('div',label,'map-label'));b.append(head);b.setAttribute('data-edit-label',label);parent.append(b);return b;
 }
 _editActions(parent,tag,apply,action='Apply'){
  const label=parent.getAttribute('data-edit-label'),actions=el('div',null,'actions'),cancel=el('button','Cancel'),save=el('button','Apply','primary-action');
  cancel.type=save.type='button';cancel.setAttribute('data-action','Cancel '+label);save.setAttribute('data-action',action==='Apply'?'Apply '+label:action);
  cancel.addEventListener('click',()=>this._cancelEdit(tag));save.addEventListener('click',apply);actions.append(cancel,save);parent.append(actions);
 }
 _compatible(id,state,kind){
  const u=String(state?.attributes?.unit_of_measurement??'').trim().toLowerCase(),currency=costCurrency(this._hass);
  if(kind==='event')return id.startsWith('event.')||Array.isArray(state?.attributes?.rates);
  if(kind==='rate')return costRateFactor(u,currency)!=null;
  if(kind==='money')return moneyFactor(u,currency)!=null;
  if(kind==='soc')return u==='%';
  if(kind==='energy')return ['wh','kwh','mwh'].includes(u);
  if(kind==='reserve')return u==='%'||['wh','kwh','mwh'].includes(u);
  return ['w','kw'].includes(u);
 }
 _picker(parent,tag,label,value,kind,change){
  const id='field-'+(++this._controlId),initial=value||'',draft=this._drafts.get(tag)??initial;
  const stage=v=>{if(typeof v==='string')this._drafts.set(tag,v);};
  if(customElements.get('ha-entity-picker')){
   const p=el('ha-entity-picker');p.hass=this._hass;p.label=label;p.value=draft;p.allowCustomEntity=true;p.includeDomains=kind==='event'?['event','sensor']:['sensor','number','input_number'];p.id=id;
   p.addEventListener('value-changed',e=>{if(p.isConnected!==false)stage(e.detail?.value??'');});this._pickers.push(p);parent.append(p);
  }else{
   const wrap=el('div',null,'field'),l=el('label',label);l.htmlFor=id;const input=el('input');input.id=id;input.value=draft;input.placeholder='Select or enter entity ID';input.setAttribute('list',id+'-entities');input.autocomplete='off';input.setAttribute('data-picker',tag);
   const list=el('datalist');list.id=id+'-entities';
   for(const [entity,state] of Object.entries(this._hass?.states||{}).sort(([a],[b])=>a.localeCompare(b))){if(!this._compatible(entity,state,kind))continue;const o=el('option');o.value=entity;list.append(o);}
   input.addEventListener('input',()=>stage(input.value));input.addEventListener('change',()=>{if(input.isConnected!==false)stage(input.value);});wrap.append(l,input,list);parent.append(wrap);
  }
  this._editActions(parent,tag,()=>{const v=String(this._drafts.get(tag)??initial).trim();if(v===initial){this._cancelEdit(tag);return;}change(v||undefined);});
 }
 _setMapStatus(node,status){
  const text=status==='Configured'||status==='Not configured'||!status?'':status;
  node.textContent=text;node.hidden=!text;node.className='map-status'+(/unavailable|not found|missing required/i.test(text)?' error':'');
 }
 _sourceStatus(id,configured,discovered,kind,required=false){
  if(!id)return required?'Missing required mapping':'';
  const state=this._hass?.states?.[id],unavailable=state&&['unknown','unavailable',''].includes(String(state.state??'').trim().toLowerCase()),missing=!state&&this._hass;
  const prefix=configured?(discovered?'Overridden':''):'Automatic';
  const fault=unavailable?'Unavailable':missing?'Not found':'';
  return [prefix,fault].filter(Boolean).join(' · ');
 }
 _trackSource(node,id,configured,discovered,kind,required=false){
  const update=()=>this._setMapStatus(node,this._sourceStatus(id,configured,discovered,kind,required));
  update();this._mappingStatuses.push(update);
 }
 _entity(parent,key,label,{group='entities',discovered=null,reference=null,kind=key==='battery_soc'?'soc':'power',required=false,optional=false}={}){
  const tag=group+':'+key,raw=this._raw[group]?.[key],value=raw||discovered||reference||'',auto=this._auto(),editing=this._editing.has(tag);
  if(optional&&!value&&!editing)return;
  const save=v=>{this._end(tag);if(!raw&&(v===discovered||v===undefined)){this._render();return;}this._change(key,discovered&&v===discovered?undefined:v,group);};
  if(editing){const b=this._editBox(parent,tag,label);this._picker(b,tag,'Entity',raw||discovered||'',kind,save);return;}
  const reset=raw?{glyph:discovered||reference?'↶':'×',label:discovered||reference?'Restore automatic '+label:'Remove '+label,fn:()=>{this._end(tag);this._change(key,undefined,group);}}:null;
  const statusNode=this._row(parent,tag,label,value,reference&&!raw?'Automatic · Energy Dashboard statistic':this._sourceStatus(value,!!raw,discovered||reference,kind,required),()=>this._begin(tag),reset,!!(reference||discovered)&&!raw);
  if(value&&(!reference||raw))this._trackSource(statusNode,value,!!raw,discovered||reference,kind,required);
 }
 _equipment(parent,role,detected){
  const auto=this._auto(),raw=this._raw,keys=role==='solar'?['solar_power',...PV_KEYS]:['battery_power','battery_soc'];
  const mapped=keys.some(k=>raw.entities?.[k]),known=auto&&(keys.some(k=>detected?.entities?.[k])||Array.isArray(this._prefs?.energy_sources)&&this._prefs.energy_sources.some(x=>x?.type===role));
  const checked=!excludes(raw,role)&&(mapped||known||this._equipmentDraft.has(role));
  const label=(role==='solar'?'Solar':'Battery')+' installed';
  this._check(parent,label,!!checked,v=>{
   if(v){this._pendingEquipment=null;this._equipmentDraft.add(role);if(auto&&excludes(raw,role))this._commit(toggleExcluded(raw,role,false));else this._render();return;}
   this._equipmentDraft.delete(role);
   if(auto&&(mapped||known)){this._commit(toggleExcluded(raw,role,true));return;}
   if(!auto&&mapped){this._pendingEquipment=role;this._render();return;}
   this._render();
  });
  if(this._pendingEquipment===role){
   const box=el('div',null,'confirm-reset');box.append(el('h4','Remove '+role+' from the card?'),el('small','This removes its live entity mappings. Other saved settings remain unchanged.'));
   const actions=el('div',null,'actions'),cancel=el('button','Cancel'),apply=el('button','Remove','primary-action');cancel.type=apply.type='button';cancel.setAttribute('data-action','Cancel '+role+' removal');apply.setAttribute('data-action','Confirm '+role+' removal');
   cancel.addEventListener('click',()=>{this._pendingEquipment=null;this._render();});apply.addEventListener('click',()=>{let c=this._raw;for(const k of keys)c=editField(c,k,undefined,'entities');this._pendingEquipment=null;for(const k of keys)this._end('entities:'+k);this._commit(c);});
   actions.append(cancel,apply);box.append(actions);parent.append(box);
  }
  return checked;
 }
 _scope(parent,role,inspected){
  const keys={grid:'grid_power',home:'house_load',solar:'solar_power',battery:'battery_power'},key=keys[role],manual=this._raw.entities?.[key],sign=role+'_positive_is';
  const derived=!inspected?.entities?.[key]&&(role==='solar'&&PV_KEYS.some(k=>this._raw.entities?.[k])||role==='home'&&this._raw.phases>1&&PHASES.slice(0,this._raw.phases).every(k=>this._raw.entities?.['load_'+k]));
  if(!this._auto()||!(derived||manual&&manual!==inspected?.entities?.[key]||this._raw[sign]&&this._raw[sign]!==inspected?.signs?.[sign]||this._raw.dashboard_totals?.[role]!==undefined))return;
  this._select(parent,'Energy Dashboard totals for '+role,this._raw.dashboard_totals?.[role]===true?'keep':this._raw.dashboard_totals?.[role]===false?'off':'auto',[['auto','Automatic — do not mix different meters'],['keep','Keep — same installation / meter scope'],['off','Do not use Dashboard totals']],v=>this._change(role,v==='auto'?undefined:v==='keep','dashboard_totals'),role==='grid'?'Grid costs and tariffs also follow this choice.':'Associated energy and battery metadata follow this choice.');
 }
 _updateStatus(){
  if(!this._raw||!this._statusNode)return;
  for(const update of this._mappingStatuses||[])update();
  const auto=this._auto();let status='',invalid=false,warning=false,loading=false,liveEntities=null;
  if(auto&&(this._status==='waiting'||this._status==='loading')){status='Reading Energy Dashboard…';loading=true;}
  else if(auto){
   const r=resolveSetup(this._raw,this._prefs,this._hass);warning=!!r.policy?.blocked?.length;status=r.ok?'Energy Dashboard configuration ready'+(warning?' · Dashboard totals not used for '+r.policy.blocked.join(', '):''):r.message;invalid=!r.ok;
   if(r.ok)try{const resolved=normalizeConfig(mergeDashboardConfig(r.config,filterDashboard(dashboardSources(this._prefs,this._hass,this._info),r.policy).config));liveEntities=resolved.entities;}catch(e){invalid=true;status=e.message;}
   if(this._status==='unavailable'&&r.ok&&!invalid){status='Energy Dashboard unavailable · using explicit mappings';warning=true;}
  }else{try{const c=normalizeConfig(this._raw);liveEntities=c.entities;status='Manual configuration ready';if(this._hass)for(const [k,id] of Object.entries(c.entities)){if(!explicitMeasurement(this._hass,id,k)){status='Check '+k+': select a compatible '+(k==='battery_soc'?'percentage':'power (W or kW)')+' sensor.';invalid=true;break;}}}catch(e){status=e.message;invalid=true;}}
  if(!invalid&&!loading&&liveEntities&&Object.values(liveEntities).some(id=>{const state=this._hass?.states?.[id];return state&&['unknown','unavailable',''].includes(String(state.state??'').trim().toLowerCase());})){status+=' · sensor unavailable';warning=true;}
  const state=invalid?'error':warning?'warning':loading?'loading':'ready';
  this._statusNode.textContent=status;this._statusNode.className='status '+state;this._statusRow.className='status-row '+state;
  setOutlineIcon(this._statusIcon,invalid?'alert':warning?'warning':loading?'clock':'check');
  if(this._equipmentNode){
   const raw=this._raw,detected=auto?this._inspect()?.entities||{}:{},e={...detected,...raw.entities};
   const labels=[];
   if(e.grid_power)labels.push('Grid');
   if(e.house_load||PHASES.some(k=>e['load_'+k]))labels.push('Home');
   if(!excludes(raw,'solar')&&(e.solar_power||PV_KEYS.some(k=>e[k])))labels.push('Solar');
   if(!excludes(raw,'battery')&&e.battery_power)labels.push('Battery');
   this._equipmentNode.textContent=labels.join(' · ');
   this._equipmentNode.hidden=labels.length===0||auto&&(this._status==='waiting'||this._status==='loading');
  }
  if(this._retryNode)this._retryNode.hidden=!auto||this._status!=='unavailable'&&!invalid;

 }
 // Read-only alternate references are used only for display/restore status.
 // Respect whole-meter scope even when inspecting what clearing a manual
 // daily/cost/battery field would reveal.
 _dashboard(){
  const empty={energy:{},costs:{},config:{}};
  if(!this._auto()||!this._prefs)return empty;
  const result=resolveSetup(this._raw,this._prefs,this._hass),full=dashboardSources(this._prefs,this._hass,this._info);
  if(!result.ok)return empty;
  const refs=filterDashboard(full,{...result.policy,raw:{}});
  for(const [dir,key,energy] of [['import','import_cost','grid_import'],['export','export_credit','grid_export']]){
   if(own(this._raw.daily_entities,energy)||own(this._raw.cumulative_entities,energy)||own(this._raw.cost_entities,dir+'_energy'))delete refs.costs[key];
  }
  return refs;
 }
 _energyMapping(parent,key,group,discovered){
  const label=energyLabels[key],raw=this._raw,tag='energy:'+key+':'+group,id=raw[group]?.[key],kind=group==='daily_entities'?'Daily counter':'Cumulative counter';
  if(this._editing.has(tag)){
   const box=this._editBox(parent,tag,label+' · '+kind);
   this._picker(box,tag,'Energy entity',id,'energy',v=>{this._end(tag);this._change(key,v,group);});return;
  }
  const status=this._row(parent,tag,label+' · '+kind,id,discovered?'Overridden':'',()=>this._begin(tag),{glyph:discovered?'↶':'×',label:(discovered?'Clear override ':'Remove ')+label+' '+kind,fn:()=>this._change(key,undefined,group)});
  this._trackSource(status,id,true,discovered,'energy');
 }
 _energySettings(parent,relevant,refs){
  const raw=this._raw,auto=this._auto(),tag='energy:new',actual='actual_entities',groups=['daily_entities','cumulative_entities'];
  const summary=el('div',null,'energy-coverage');summary.append(el('h4',auto?'Energy Dashboard totals':'Recorded energy'));
  summary.append(el('small',auto?'Use Energy Dashboard statistics where available. Override only the measurements you need.':'Use configured energy counters, or estimates from recorded power where available.'));
  if(auto){
   const automatic=relevant.filter(k=>refs.energy[k]&&!groups.some(g=>raw[g]?.[k])),overridden=relevant.filter(k=>groups.some(g=>raw[g]?.[k])),fallback=relevant.filter(k=>!refs.energy[k]&&!groups.some(g=>raw[g]?.[k]));
   if(automatic.length)summary.append(el('small','Automatic statistics: '+automatic.map(k=>energyLabels[k]).join(' · ')));
   if(overridden.length)summary.append(el('small','Explicit counters: '+overridden.map(k=>energyLabels[k]).join(' · ')));
   if(fallback.length)summary.append(el('small','No automatic statistic: '+fallback.map(k=>energyLabels[k]).join(' · ')+'. Recorded power fallback where available.'));
  }
  parent.append(summary);
  const saved=Object.keys(energyLabels).filter(k=>groups.some(g=>raw[g]?.[k]));
  for(const k of saved.filter(k=>relevant.includes(k)))for(const g of groups)if(raw[g]?.[k])this._energyMapping(parent,k,g,refs.energy[k]);
  const dormant=saved.filter(k=>!relevant.includes(k));
  if(dormant.length){const sub=this._innerGroup(parent,'Other saved energy mappings');for(const k of dormant)for(const g of groups)if(raw[g]?.[k])this._energyMapping(sub,k,g,null);}
  if(raw[actual]?.solar_hour||this._editing.has(actual+':solar_hour'))this._entity(parent,'solar_hour','Solar actual this hour',{group:actual,kind:'energy',optional:true});
  const choices=relevant.filter(k=>groups.some(g=>!raw[g]?.[k]));
  if(relevant.includes('solar')&&!raw[actual]?.solar_hour)choices.push('solar_hour');
  if(!choices.length)return;
  const actionLabel=auto?'Add energy override':'Add energy sensor';
  if(!this._editing.has(tag)){this._add(parent,actionLabel,()=>this._begin(tag));return;}
  let {key,group}=this._choices.get(tag)||{};
  if(!choices.includes(key))key=choices[0];
  const available=key==='solar_hour'?[actual]:groups.filter(g=>!raw[g]?.[key]);if(!available.includes(group))group=available[0];
  const box=this._editBox(parent,tag,actionLabel);
  this._select(box,'Measurement',key,choices.map(k=>[k,energyLabels[k]||'Solar actual this hour']),v=>{this._choices.set(tag,{key:v});this._drafts.delete(tag);this._render();});
  if(key!=='solar_hour')this._select(box,'Counter type',group,available.map(g=>[g,g==='daily_entities'?'Daily energy counter (resets daily)':'Cumulative energy counter (lifetime)']),v=>{this._choices.set(tag,{key,group:v});this._drafts.delete(tag);this._render();});
  this._picker(box,tag,'Energy entity','','energy',v=>{if(!v||this._raw[group]?.[key])return;this._end(tag);this._change(key,v,group);});
 }
 _batteryChoice(parent,label,tag,keys,autoConfig,options){
  const b=this._raw.battery||{},selected=keys.find(k=>own(b,k)),automatic=keys.find(k=>own(autoConfig,k)),current=selected||automatic,raw=b[selected],value=selected?raw:autoConfig?.[automatic],editing=this._editing.has(tag);
  if(editing){
   const box=this._editBox(parent,tag,label),choice=this._choices.get(tag)||selected||keys[0];
   this._select(box,'Source',choice,options,v=>{this._choices.set(tag,v);this._drafts.delete(tag);this._render();});
   const save=v=>{if(v===undefined)return;this._end(tag);this._commit(replaceChoice(this._raw,'battery',keys,choice,v));};
   if(choice.endsWith('_entity'))this._picker(box,tag,label+' entity',b[choice]||'',tag==='battery:reserve'?'reserve':'energy',save);
   else{
    const wrap=el('div',null,'field'),n=el('input'),l=el('label',label+(choice.endsWith('percent')?' (%)':' (kWh)'));n.type='number';n.min='0';n.step='any';if(choice.endsWith('percent'))n.max='100';n.id='field-'+(++this._controlId);l.htmlFor=n.id;n.value=this._drafts.get(tag)??b[choice]??'';wrap.append(l,n);box.append(wrap);n.addEventListener('input',()=>this._drafts.set(tag,n.value));
    this._editActions(box,tag,()=>{const v=Number(n.value);if(n.value.trim()&&Number.isFinite(v)&&v>=0&&(!choice.endsWith('percent')||v<=100)&&(choice!=='capacity_kwh'||v>0))save(v);});
   }
   return;
  }
  const simpleKey=tag==='battery:capacity'?'capacity_kwh':'reserve_percent';
  if(!current||current===simpleKey){
   const wrap=el('div',null,'field');wrap.setAttribute('data-field',tag);
   const top=el('div',null,'field-label-row'),l=el('label',tag==='battery:capacity'?'Capacity (kWh)':'Minimum reserve (%)'),n=el('input');n.type='number';n.min='0';n.step='any';if(simpleKey==='reserve_percent')n.max='100';n.id='field-'+(++this._controlId);l.htmlFor=n.id;n.value=selected?String(raw??''):'';n.placeholder=automatic?'Automatic ('+value+')':'Optional';top.append(l);this._icon(top,'✎','Edit '+label,()=>this._begin(tag,selected||simpleKey));if(selected)this._icon(top,automatic?'↶':'×',(automatic?'Restore automatic ':'Remove ')+label,()=>this._commit(replaceChoice(this._raw,'battery',keys,null,undefined)));
   n.addEventListener('change',()=>{const v=Number(n.value);if(!n.value.trim()){this._commit(replaceChoice(this._raw,'battery',keys,null,undefined));return;}if(Number.isFinite(v)&&v>=0&&(simpleKey!=='capacity_kwh'||v>0)&&(simpleKey!=='reserve_percent'||v<=100))this._commit(replaceChoice(this._raw,'battery',keys,simpleKey,v));});
   wrap.append(top,n);parent.append(wrap);return;
  }
  const text=current?current.endsWith('_entity')?value:value+(current.endsWith('percent')?' %':' kWh'):null;
  const statusNode=this._row(parent,tag,label,text,current?(selected?(automatic?'Overridden':'Configured'):'Automatic · Energy Dashboard'):'Not configured',()=>this._begin(tag,selected||keys[0]),selected?{glyph:automatic?'↶':'×',label:automatic?'Restore automatic '+label:'Remove '+label,fn:()=>this._commit(replaceChoice(this._raw,'battery',keys,null,undefined))}:null,!!automatic&&!selected);
  if(current?.endsWith('_entity')&&value)this._trackSource(statusNode,value,!!selected,automatic,tag==='battery:reserve'?'reserve':'energy');
 }
 _costDirection(parent,dir,refs,effective){
  const raw=this._raw,tag='tariff:'+dir,t=raw.tariffs?.[dir],currentKey=dir+'_rate',isImport=dir==='import',label=isImport?'Import':'Export',ce=raw.cost_entities||{};
  const legacy=isImport?['yesterday','today','tomorrow']:['export_yesterday','export_today','export_tomorrow'],scalar=isImport?[currentKey,'next_rate']:[currentKey];
  const autoTariff=refs.config.tariffs?.[dir],autoRate=refs.config.cost_entities?.[currentKey],resolved=resolveCostIds(this._hass,effective);
  const configuredFixed=t&&(own(t,'fixed_rate')||own(t,'fixed_rate_entity')),published=legacy.some(k=>ce[k]),schedule=!!t?.schedule;
  const automatic=!!(autoTariff||autoRate||resolved[currentKey]&&!ce[currentKey]||legacy.some(k=>resolved[k]&&!ce[k]));
  const defaultSource=automatic||this._auto()||raw.octopus?'auto':'none';
  const source=schedule?'schedule':configuredFixed?(own(t,'fixed_rate')?'fixed':'fixed_entity'):published?'published':scalar.some(k=>ce[k])?'current':defaultSource;
  const box=el('div',null,'cost-direction');box.append(el('h4',label,isImport?'cost-import':'cost-export'));parent.append(box);
  const rateBox=el('div',null,'fields');rateBox.setAttribute('data-field',tag);box.append(rateBox);
  const options=[[defaultSource,defaultSource==='auto'?'Automatic':'Not configured'],['fixed','Fixed rate value'],['fixed_entity','Fixed rate entity'],['current','Variable / current rate entity'],['published','Published rate entities']];
  const editing=this._editing.has(tag),choice=editing?this._choices.get(tag):source;
  if(schedule){
   this._row(rateBox,tag+':schedule','Tariff source','Published schedule ('+t.schedule.length+' source'+(t.schedule.length===1?'':'s')+')','Configured in YAML',null);
  }else{
   this._select(rateBox,label+' tariff source',choice,options,v=>{if(v===source){this._cancelEdit(tag);return;}this._end(tag);this._begin(tag,v);});
   const currency=costCurrency(this._hass),scale=COST_MINOR_LABELS[currency]?100:1,unit=(COST_MINOR_LABELS[currency]||currency||'Currency')+'/kWh',major=currency?currency+'/kWh':null;
   const fixedValue=t||autoTariff,validFixed=own(fixedValue,'fixed_rate')&&costRateFactor(fixedValue.unit,currency)!=null;
   const begin=()=>this._begin(tag,source==='auto'?(autoTariff?'fixed':'current'):source);
   if(editing){
    const draft=this._editBox(rateBox,tag+':edit',label+' rate');
    if(choice!==source&&(configuredFixed||published||scalar.some(k=>ce[k])))draft.append(el('small','Apply replaces this direction’s existing rate mappings. Cost and energy mappings are retained.','warning'));
    const save=(v,key)=>{
     let c=copy(raw);
     if(choice!==source){c=editField(c,dir,undefined,'tariffs');for(const k of [...legacy,...scalar])c=editField(c,k,undefined,'cost_entities');}
     if(choice==='fixed')c=editField(c,dir,{fixed_rate:v,unit:major},'tariffs');
     if(choice==='fixed_entity')c=editField(c,dir,{fixed_rate_entity:v},'tariffs');
     if(choice==='current')c=editField(c,currentKey,v,'cost_entities');
     if(choice==='published')c=editField(c,key,v,'cost_entities');
     this._end(tag);this._commit(c);
    };
    if(choice==='auto'||choice==='none'){
     draft.append(el('small','Remove explicit rate mappings and use any available automatic sources.'));
     this._editActions(draft,tag,()=>save());
    }else if(choice==='fixed'){
     const n=el('input'),l=el('label','Fixed unit rate ('+unit+')');n.type='number';n.step='any';n.id='field-'+(++this._controlId);l.htmlFor=n.id;n.value=validFixed?String(Number((fixedValue.fixed_rate*costRateFactor(fixedValue.unit,currency)*scale).toPrecision(12))):'';draft.append(l,n);
     const err=el('small',null,'error');draft.append(err);
     this._editActions(draft,tag,()=>{const v=Number(n.value);if(!major||!n.value.trim()||!Number.isFinite(v)){err.textContent='Enter a valid rate in the Home Assistant currency.';return;}save(Number((v/scale).toPrecision(15)));},'Apply fixed rate');
    }else if(choice==='published'){
     // Require a real event mapping before selecting this source can be saved.
     const dayTag=tag+':day',day=this._choices.get(dayTag)||legacy[1];
     this._select(draft,'Published day',day,legacy.map((k,i)=>[k,['Yesterday','Today','Tomorrow'][i]]),v=>{this._choices.set(dayTag,v);this._drafts.delete(tag);this._render();});
     this._picker(draft,tag,'Published rate entity','','event',v=>{if(v)save(v,day);});
    }else{
     const initial=choice===source?(choice==='fixed_entity'?t?.fixed_rate_entity:ce[currentKey]):'';
     this._picker(draft,tag,choice==='fixed_entity'?'Fixed rate entity':'Current rate entity',initial||'','rate',v=>{if(v)save(v);});
    }
   }else if(source==='fixed'||source==='fixed_entity'){
    const value=source==='fixed'?validFixed?Number((fixedValue.fixed_rate*costRateFactor(fixedValue.unit,currency)*scale).toPrecision(12))+' '+unit:fixedValue.fixed_rate+' '+fixedValue.unit:t.fixed_rate_entity;
    const status=this._row(rateBox,tag+':value',label+' rate',value,'',begin);
    if(source==='fixed_entity')this._trackSource(status,value,true,autoRate,'rate');
   }else if(source==='auto'){
    const val=autoTariff&&own(autoTariff,'fixed_rate')?validFixed?Number((fixedValue.fixed_rate*costRateFactor(fixedValue.unit,currency)*scale).toPrecision(12))+' '+unit:autoTariff.fixed_rate+' '+autoTariff.unit:resolved[currentKey]||autoRate;
    if(val!=null)this._row(rateBox,tag+':automatic',autoTariff?'Fixed unit rate':'Current '+dir+' rate',val,'Automatic',null);
    else rateBox.append(el('small','No automatic rate source available.'));
    if(legacy.some(k=>this._hass?.states?.[resolved[k]]))rateBox.append(el('small','Published rates discovered automatically.'));
   }
  }
  if(!editing){
   if(source==='current'||source==='published'||schedule){
    const currentLabel='Current '+dir+' rate';
    if(source==='current'||ce[currentKey]||this._editing.has('cost_entities:'+currentKey))this._entity(box,currentKey,currentLabel,{group:'cost_entities',kind:'rate',discovered:resolved[currentKey]!==ce[currentKey]?resolved[currentKey]:autoRate,optional:source!=='current'});
    else this._add(box,'Add '+currentLabel.toLowerCase(),()=>this._begin('cost_entities:'+currentKey));
    if(isImport){
     if(ce.next_rate||this._editing.has('cost_entities:next_rate'))this._entity(box,'next_rate','Next import rate',{group:'cost_entities',kind:'rate',optional:true});
     else this._add(box,'Add next import rate',()=>this._begin('cost_entities:next_rate'));
    }
   }
   if(source==='published'||published){
    for(const [i,k] of legacy.entries())this._entity(box,k,['Yesterday','Today','Tomorrow'][i]+' rates',{group:'cost_entities',kind:'event',discovered:resolved[k]!==ce[k]?resolved[k]:null});
   }
  }
  const costKey=isImport?'import_cost':'export_credit',energyKey=dir+'_energy',costLabel=isImport?'Actual import cost':'Actual export credit';
  const ref=refs.costs[costKey],derived=!ce[costKey]&&this._hass?.states?.[resolved[costKey]]?resolved[costKey]:null;
  if(ce[costKey]||ref||derived||this._editing.has('cost_entities:'+costKey))this._entity(box,costKey,costLabel,{group:'cost_entities',kind:'money',reference:ref,discovered:derived,optional:true});
  else this._add(box,'Add '+costLabel.toLowerCase(),()=>this._begin('cost_entities:'+costKey));
  const energyLabel=label+' energy for tariff chart';
  if(ce[energyKey]||this._editing.has('cost_entities:'+energyKey))this._entity(box,energyKey,energyLabel,{group:'cost_entities',kind:'energy',optional:true});
  else if(source==='published'||schedule||['auto','current'].includes(source)&&legacy.some(k=>this._hass?.states?.[resolved[k]])){const hint=el('small','Tariff chart uses the configured '+dir+' energy source where available.');box.append(hint);this._add(box,'Override '+energyLabel.toLowerCase(),()=>this._begin('cost_entities:'+energyKey));}
 }
 _colourBand(parent,dir){
  const isImport=dir==='import',key=isImport?'tariff_colour_step':'export_tariff_colour_step',raw=this._raw,currency=costCurrency(this._hass),scale=COST_MINOR_LABELS[currency]?100:1,unit=(COST_MINOR_LABELS[currency]||currency||'Currency')+'/kWh',preset=COST_COLOUR_STEPS[currency],colours=isImport?COST_POSITIVE_COLOURS:EXPORT_POSITIVE_COLOURS,color=isImport?costColor:exportCostColor;
  const section=el('div',null,'colour-preview'),label=isImport?'Import':'Export';section.append(el('h4',label+' tariff colours',isImport?'cost-import':'cost-export'));
  const band=el('div',null,'colour-band'),help=el('small'),format=v=>String(Number(v.toPrecision(10)));
  band.setAttribute('data-band',dir);section.append(band,help);
  const draw=step=>{
   const effective=step??preset,available=!!currency&&effective>0&&Number.isFinite(effective*scale*colours.length);
   const cells=[['−',color(-1,effective),'Negative rate'],['0',color(0,effective),'Zero rate']];
   if(available)for(let i=0;i<colours.length;i++){
    const final=i===colours.length-1,upper=effective*scale*(i+1),lower=effective*scale*i;
    cells.push([final?'>'+format(lower):format(upper),color(effective*(i+.5),effective),final?'Above '+format(lower)+' '+unit:format(lower)+' < rate ≤ '+format(upper)+' '+unit]);
   }
   band.replaceChildren();
   for(const [value,c,title] of cells){const cell=el('div',null,'colour-cell'),swatch=el('div',null,'colour-swatch');cell.setAttribute('title',title);swatch.setAttribute('style','background:'+c);cell.append(swatch,el('span',value,'colour-value'));band.append(cell);}
   help.textContent=available?'Band upper limits ('+unit+'). Negative and zero colours stay fixed.':currency?'No automatic positive-rate colour bands for this currency. Set a band width to enable them.':'Home Assistant currency is unavailable or invalid.';
  };
  draw(raw[key]);
  const input=this._input(section,label+' colour band width ('+unit+')',raw[key]==null?'':format(raw[key]*scale),{type:'number',min:0,positive:true,placeholder:preset==null?'No automatic scale':'Automatic ('+format(preset*scale)+')',hint:'Leave blank for the currency default.'},v=>{if(v===undefined){this._change(key,undefined);return;}if(currency&&Number.isFinite(v*colours.length))this._change(key,Number((v/scale).toPrecision(15)));});
  input.addEventListener('input',()=>{const value=Number(input.value);if(!input.value.trim())draw(undefined);else if(currency&&value>0&&Number.isFinite(value*colours.length))draw(value/scale);else help.textContent='Enter a positive band width.';});
  parent.append(section);
 }
 _render(){
  if(!this._raw||!this.shadowRoot)return;
  const raw=this._raw,auto=this._auto(),info=this._inspect(),e=raw.entities||{},refs=this._dashboard();
  this._pickers=[];this._mappingStatuses=[];this._controlId=0;
  const body=el('div',null,'body'),css=el('style',style),setup=el('section',null,'setup'),sf=el('div',null,'setup-card');setup.setAttribute('data-section','setup');
  sf.append(el('h3','Setup'));
  const customised=auto&&hasCardSettings(raw);
  const modes=customised?[['customised','Energy Dashboard (customised)'],[AUTO,'Energy Dashboard (defaults)'],[MANUAL,'Manual']]:[[AUTO,'Energy Dashboard'],[MANUAL,'Manual']];
  const selected=this._confirmReset?AUTO:customised?'customised':auto?AUTO:MANUAL;
  this._select(sf,'Configuration source',selected,modes,choice=>{
   if(choice===AUTO&&(!auto||customised)){this._confirmReset=true;this._render();return;}
   if(choice===MANUAL&&auto){this._commit(switchMode(raw,MANUAL,this._prefs,this._hass));return;}
   this._confirmReset=false;this._render();
  });
  this._statusRow=el('div',null,'status-row');this._statusNode=el('span',null,'status');this._statusNode.setAttribute('role','status');this._statusNode.setAttribute('aria-live','polite');this._statusIcon=outlineIcon('clock','status-icon');this._statusRow.append(this._statusIcon,this._statusNode);sf.append(this._statusRow);
  this._equipmentNode=el('div',null,'equipment-summary');sf.append(this._equipmentNode);
  const refresh=()=>{this._clearSupplement();this._cancel();this._status='waiting';this._prefs=null;this._info=null;this._render();this._startDiscovery();};
  this._retryNode=this._textAction(sf,'Retry Energy Dashboard','refresh',refresh);this._retryNode.hidden=true;
  if(this._confirmReset){
   const confirm=el('div',null,'confirm-reset');confirm.setAttribute('role','group');confirm.setAttribute('aria-label','Confirm reset');
   confirm.append(el('h4','Restore Energy Dashboard defaults?'),el('small','Clear all custom card settings and mappings. Your Home Assistant dashboard settings stay unchanged.'));
   const actions=el('div',null,'actions'),cancel=el('button','Cancel'),apply=el('button','Restore defaults','primary-action');
   cancel.type=apply.type='button';cancel.setAttribute('data-action','Cancel reset');apply.setAttribute('data-action','Confirm reset');
   cancel.addEventListener('click',()=>{this._confirmReset=false;this._render();});
   apply.addEventListener('click',()=>{this._confirmReset=false;this._advanced=false;this._open.clear();this._editing.clear();this._choices.clear();this._drafts.clear();this._equipmentDraft.clear();this._pendingEquipment=null;this._cancel();this._status='waiting';this._prefs=null;this._info=null;this._commit(resetDashboardConfig(this._raw));});
   actions.append(cancel,apply);confirm.append(actions);sf.append(confirm);
  }
  setup.append(sf);body.append(setup);
  body.append(el('div','Equipment','group-heading'));
  const system=this._section(body,'system','Grid & Home');
  this._entity(system,'grid_power','Grid power',{discovered:info?.entities?.grid_power,required:true});
  this._select(system,'Grid power positive means',raw.grid_positive_is??(auto?'auto':'import'),[...(auto?[['auto','Automatic ('+(e.grid_power&&e.grid_power!==info?.entities?.grid_power?'Import':info?.signs?.grid_positive_is==='export'?'Export':'Import')+')']]:[]),['import','Import'],['export','Export']],v=>this._change('grid_positive_is',v==='auto'?undefined:v));this._scope(system,'grid',info);
  this._entity(system,'house_load','Home power',{discovered:info?.entities?.house_load,required:true});this._scope(system,'home',info);
  const solar=this._section(body,'solar','Solar & PV strings');
  if(this._equipment(solar,'solar',info)){
   this._entity(solar,'solar_power','Solar power',{discovered:info?.entities?.solar_power});
   const slots=PV_KEYS.filter(k=>e[k]||this._editing.has('entities:'+k));
   if(slots.length)solar.append(el('h4','PV strings'));
   for(const k of slots)this._entity(solar,k,'String '+k.at(-1)+' power',{optional:true});
   const next=PV_KEYS.find(k=>!slots.includes(k));if(next)this._add(solar,'Add PV string',()=>this._begin('entities:'+next));
   this._scope(solar,'solar',info);
  }
  const battery=this._section(body,'battery','Battery');
  const batteryInstalled=this._equipment(battery,'battery',info);
  const hasBattery=!excludes(raw,'battery')&&!!(e.battery_power||info?.entities?.battery_power||e.battery_soc);
  if(batteryInstalled){
   this._entity(battery,'battery_power','Battery power',{discovered:info?.entities?.battery_power});
   {
    const sameBattery=!e.battery_power||e.battery_power===info?.entities?.battery_power||raw.dashboard_totals?.battery===true;
    const sameSign=!raw.battery_positive_is||raw.battery_positive_is===info?.signs?.battery_positive_is||raw.dashboard_totals?.battery===true;
    this._entity(battery,'battery_soc','Battery state of charge',{discovered:sameBattery&&sameSign?info?.entities?.battery_soc:null});
    this._select(battery,'Battery power positive means',raw.battery_positive_is??(auto?'auto':'charge'),[...(auto?[['auto','Automatic ('+(e.battery_power&&e.battery_power!==info?.entities?.battery_power?'Charge':info?.signs?.battery_positive_is==='discharge'?'Discharge':'Charge')+')']]:[]),['charge','Charge'],['discharge','Discharge']],v=>this._change('battery_positive_is',v==='auto'?undefined:v));this._scope(battery,'battery',info);
    const paired=el('div',null,'paired');battery.append(paired);
    this._batteryChoice(paired,'Battery capacity','battery:capacity',capacityKeys,refs.config.battery||{},[['capacity_kwh','Fixed capacity (kWh)'],['capacity_entity','Capacity entity']]);
    this._batteryChoice(paired,'Minimum reserve','battery:reserve',reserveKeys,{},[['reserve_kwh','Fixed reserve (kWh)'],['reserve_percent','Percentage'],['reserve_entity','Reserve entity']]);
   }
  }
  const phases=this._section(body,'phases','Phases');
  const n=raw.phases??1,mode=raw.phase_load_mode??'direct';
  this._select(phases,'Supply',n,[[1,'Single phase'],[2,'Two phase'],[3,'Three phase']],v=>this._change('phases',Number(v)));
  const mapped=k=>['load_','grid_','inverter_'].some(p=>e[p+k]);
  if(n>1||PHASES.some(mapped)){
   this._select(phases,'Phase readings',mode,[['direct','Direct'],['calculated','Calculated']],v=>this._change('phase_load_mode',v));
   if(mode==='calculated')this._select(phases,'Phase grid power positive means',raw.phase_grid_positive_is??'same',[['same','Same as aggregate Grid'],['import','Import'],['export','Export']],v=>this._change('phase_grid_positive_is',v==='same'?undefined:v));
   this._select(phases,'Phase labels',raw.phase_naming??'iec',Object.entries(PHASE_NAMES).map(([k,v])=>[k,v.join(' / ')]),v=>this._change('phase_naming',v));
   this._select(phases,'Phase colours',raw.phase_colours??DEFAULT_PHASE_COLOURS,Object.entries(PHASE_COLOURS).map(([k,v])=>[k,({brown_black_grey:'UK / Europe',red_yellow_blue:'Legacy red / yellow / blue',black_red_blue:'US',red_black_blue:'Red / black / blue',red_white_blue:'Red / white / blue',yellow_green_red:'Yellow / green / red'}[k]||v.join(' / '))]),v=>this._change('phase_colours',v));
   for(const [i,k] of PHASES.entries()){
    if(i>=n||n===1){if(!mapped(k))continue;phases.append(el('small','Clear existing '+k.toUpperCase()+' mappings to reduce phase count.','warning'));}
    const phaseLabel=(PHASE_NAMES[raw.phase_naming??'iec']||PHASE_NAMES.iec)[i];
    this._entity(phases,'load_'+k,phaseLabel+(mode==='calculated'?' direct load (optional)':' home load'),{optional:mode==='calculated'&&!e['load_'+k]&&!this._editing.has('entities:load_'+k)});
    if(mode==='calculated'&&!e['load_'+k]&&!this._editing.has('entities:load_'+k))this._add(phases,'Add '+phaseLabel+' direct load (optional)',()=>this._begin('entities:load_'+k));
    if(mode==='calculated'||e['inverter_'+k]||e['grid_'+k]){
     if(mode!=='calculated')phases.append(el('small','Clear inverter/grid mappings to use direct mode.','warning'));
     this._entity(phases,'inverter_'+k,phaseLabel+' inverter power');this._entity(phases,'grid_'+k,phaseLabel+' grid power');
    }
   }
  }
  const integrations=this._section(body,'integrations','Integrations');
  this._check(integrations,'Predbat',raw.predbat===true,v=>this._change('predbat',v));
  if(raw.predbat===true||raw.predbat_prefix)this._input(integrations,'Entity prefix',raw.predbat_prefix,{placeholder:'predbat'},v=>this._change('predbat_prefix',v));
  this._check(integrations,'Octopus Energy',raw.octopus===true,v=>this._change('octopus',v));
  if(Object.keys(raw.forecast_entities||{}).length)integrations.append(el('small','Individual forecast overrides configured in YAML are preserved.'));
  this._integrationDiscovery(integrations);
  this._supplement(integrations,refs);
  const advancedButton=this._textAction(body,this._advanced?'Hide advanced settings':'Show advanced settings',this._advanced?'chevron-up':'chevron-down',()=>{this._advanced=!this._advanced;if(!this._advanced)for(const key of advancedKeys)this._open.delete(key);this._render();});advancedButton.setAttribute('aria-expanded',String(this._advanced));
  const energy=this._section(body,'energy','Today & history');
  const hasSolar=!excludes(raw,'solar')&&!!(e.solar_power||info?.entities?.solar_power||PV_KEYS.some(k=>e[k]));
  const relevant=['home','grid_import','grid_export',...(hasSolar?['solar',...PV_KEYS.filter(k=>e[k])]:[]),...(hasBattery?['battery_charge','battery_discharge']:[]),...PHASES.filter((k,i)=>i<n&&mapped(k)).map(k=>'load_'+k)];
  this._energySettings(energy,relevant,refs);
  const costs=this._section(body,'costs','Costs');
  const setupResult=auto?resolveSetup(raw,this._prefs,this._hass):null;
  const effective=setupResult?.ok?mergeDashboardConfig(setupResult.config,filterDashboard(dashboardSources(this._prefs,this._hass,this._info),setupResult.policy).config):raw;
  for(const dir of ['import','export'])this._costDirection(costs,dir,refs,effective);
  const standing=el('div',null,'standing-section');standing.append(el('h4','Standing charge'));
  const standingId=resolveCostIds(this._hass,effective).standing;
  this._entity(standing,'standing','Daily standing charge',{group:'cost_entities',kind:'money',discovered:standingId!==raw.cost_entities?.standing&&this._hass?.states?.[standingId]?standingId:null});costs.append(standing);
  const appearance=this._section(body,'appearance','Appearance');
  this._check(appearance,'Animate power flows',raw.animate!==false,v=>this._change('animate',v));this._check(appearance,'Show inactive connections',raw.show_inactive_connections!==false,v=>this._change('show_inactive_connections',v));
  this._colourBand(appearance,'import');this._colourBand(appearance,'export');
  const powerSettings=this._section(body,'power-settings','Power & data settings');
  this._input(powerSettings,'Power deadband (W)',raw.deadband_w,{type:'number',min:0,placeholder:'5'},v=>this._change('deadband_w',v));
  this._input(powerSettings,'Stale data threshold (seconds)',raw.stale_after_seconds,{type:'number',min:0,placeholder:'900'},v=>this._change('stale_after_seconds',v));
  this.shadowRoot.replaceChildren(css,body);this._updateStatus();
 }
}
export {EnergyTopologyEditor};
