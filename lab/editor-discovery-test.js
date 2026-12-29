'use strict';
const assert=require('node:assert/strict');
const {load}=require('./test-support/test-loader.cjs');
global.window={};require('./fixtures.js');
const F=window.LabFixtures,{representative}=require('./matrix-cases.js');
const plain=x=>JSON.parse(JSON.stringify(x));
const raw={type:'custom:ha-energy-topology-card'},hybrid={...raw,setup_mode:'energy_dashboard'};
const make=(options={})=>F.create({...representative[0].options,solar:true,battery:true,soc:true,setupMode:'discovery',editor:true,...options});
const flush=async()=>{for(let i=0;i<25;i++)await Promise.resolve();};
let checks=0;
const test=(name,fn)=>{fn();console.log('PASS '+name);checks++;};
const timers=new Map();let timerId=0;
class Node{
 constructor(tag='element'){this.tagName=tag.toUpperCase();this.children=[];this.listeners={};this.classList={toggle(){}};this.attributes={};this.textContent='';}
 attachShadow(){return this.shadowRoot=new Node('shadow');}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(k,v){this.attributes[k]=v;}
 getAttribute(k){return this.attributes[k];}

 addEventListener(k,fn){(this.listeners[k]??=[]).push(fn);}
 dispatchEvent(e){for(const fn of this.listeners[e.type]||[])fn(e);return true;}
 find(fn){if(fn(this))return this;for(const n of this.children){const r=n.find?.(fn);if(r)return r;}}
 all(fn){return [...(fn(this)?[this]:[]),...this.children.flatMap(n=>n.all?.(fn)||[])];}
}
class CE{constructor(type,attrs={}){this.type=type;Object.assign(this,attrs);}}
let ctx;
const document={createElement(tag){const c=ctx?.registry.get(tag);return c?new c():new Node(tag);}};
ctx=load({HTMLElement:Node,document,CustomEvent:CE,window:{addEventListener(){},removeEventListener(){}},setTimeout(fn){timers.set(++timerId,fn);return timerId;},clearTimeout(id){timers.delete(id);},setInterval(){return ++timerId;},clearInterval(){},requestAnimationFrame(){return ++timerId;},cancelAnimationFrame(){}});
const {integrationSuggestions,integrationFingerprint,applyIntegrationSuggestion,readSupplementary,supplementaryProposal,applySupplementary,resolveSetup,filterDashboard,mergeDashboardConfig,dashboardSources,editField,switchMode,toggleExcluded,mappingRows,readings,calculate,historyTotals,normalizeConfig,capabilities,setupMode,EnergyTopologyCard:Card}=ctx.testing;
const f=make(),prefs=f.prefs,h=f.hass;
const cfg=(c=hybrid,x=f)=>{const r=resolveSetup(c,x.prefs,x.hass);assert(r.ok,r.message);return r;};
const sources=(r,x=f)=>filterDashboard(dashboardSources(x.prefs,x.hass,x.info),r.policy);
const combined=(r,x=f)=>normalizeConfig(mergeDashboardConfig(r.config,sources(r,x).config));
test('type-only continues to preserve outer metadata and auto data; opening editor is not a YAML migration',()=>{
 const c={...raw,grid_options:{rows:'auto'},visibility:[{condition:'screen',media_query:'(min-width: 400px)'}]};
 const r=cfg(c),s=sources(r);assert.deepEqual(plain(r.config.grid_options),c.grid_options);
 assert.equal(r.config.entities.solar_power,'sensor.demo_solar_power');assert.equal(s.config.battery.capacity_kwh,11.6);
 assert.equal(Object.keys(s.energy).length,6);assert.equal(Object.keys(s.costs).length,2);
 assert.equal(setupMode(c),'energy_dashboard');assert.equal(setupMode({...raw,entities:{}}),'manual');
});
test('supplement PV and direct phases without losing aggregate power, statistics, rates or capacity',()=>{
 const c={...hybrid,entities:{pv1:'sensor.demo_pv1',pv2:'sensor.demo_pv2',load_l1:'sensor.demo_load_l1',load_l2:'sensor.demo_load_l2',load_l3:'sensor.demo_load_l3'},phases:3};
 const before=JSON.stringify(c),r=cfg(c),s=sources(r),effective=combined(r);
 assert.equal(JSON.stringify(c),before);assert.deepEqual(plain(r.policy.blocked),[]);
 assert.equal(effective.entities.solar_power,'sensor.demo_solar_power');assert.equal(capabilities(effective).pv.length,2);assert.equal(capabilities(effective).threePhase,true);
 assert.equal(Object.keys(s.energy).length,6);assert.equal(Object.keys(s.costs).length,2);assert.equal(effective.battery.capacity_kwh,11.6);
 assert.equal(calculate(readings(h,effective)).solar,Number(h.states[effective.entities.solar_power].state));
});
test('same aggregate mapping retains statistics; different override blocks only affected scope',()=>{
 const same=cfg({...hybrid,entities:{grid_power:'sensor.demo_grid_power'}});assert.deepEqual(plain(same.policy.blocked),[]);
 const r=cfg({...hybrid,entities:{grid_power:'sensor.demo_alternative_grid'},grid_positive_is:'export'}),s=sources(r);
 assert.equal(r.config.grid_positive_is,'export');assert.equal(r.config.entities.grid_power,'sensor.demo_alternative_grid');
 assert(!s.energy.grid_import&&!s.energy.grid_export);assert(s.energy.home&&s.energy.solar);assert(!Object.keys(s.costs).length);assert(!s.config.cost_entities);
 const keep=cfg({...hybrid,entities:{grid_power:'sensor.demo_alternative_grid'},dashboard_totals:{grid:true}});
 assert(sources(keep).energy.grid_import);assert(sources(keep).costs.import_cost);
 const off=cfg({...hybrid,dashboard_totals:{grid:false}});assert(!sources(off).energy.grid_import);
});
test('battery override does not inherit old SOC/capacity or daily totals without same-scope confirmation',()=>{
 const x=make();x.states['sensor.another_battery']={...x.states['sensor.demo_battery_power']};
 const r=cfg({...hybrid,entities:{battery_power:'sensor.another_battery'}},x);
 assert(!r.config.entities.battery_soc);assert(!sources(r,x).energy.battery_charge);assert(!sources(r,x).config.battery);
 assert.equal(r.config.battery_positive_is,'charge');assert(sources(r,x).energy.grid_import);
 const keep=cfg({...hybrid,entities:{battery_power:'sensor.another_battery'},dashboard_totals:{battery:true}},x);
 assert(keep.config.entities.battery_soc);assert.equal(sources(keep,x).config.battery.capacity_kwh,11.6);
});
test('intentional optional hardware exclusion keeps raw dormant mapping but no runtime equipment/statistics',()=>{
 const base={...hybrid,entities:{pv1:'sensor.demo_pv1',battery_power:'sensor.demo_battery_power'},daily_entities:{solar:'sensor.demo_solar_daily'},battery:{reserve_percent:10}};
 const c=toggleExcluded(toggleExcluded(base,'solar',true),'battery',true),r=cfg(c),s=sources(r),effective=combined(r);
 assert(c.entities.pv1&&c.daily_entities.solar&&c.battery.reserve_percent===10);
 assert(!capabilities(effective).solar&&!capabilities(effective).battery);assert(!effective.daily_entities.solar);assert(!effective.battery);
 assert(!s.energy.solar&&!s.energy.battery_charge&&s.energy.home);
 assert(cfg(toggleExcluded(c,'solar',false)).config.entities.pv1);
});
test('incomplete discovery repaired by explicit mappings; denied preferences can be fully mapped',()=>{
 const x=make({discoveryCase:'missing-home'});assert(!resolveSetup(raw,x.prefs,x.hass).ok);
 const repaired=cfg({...hybrid,entities:{house_load:'sensor.demo_alternative_home'}},x);
 assert.equal(repaired.config.entities.house_load,'sensor.demo_alternative_home');assert(!sources(repaired,x).energy.home);
 const y=make({discoveryCase:'missing-solar'});assert(cfg(toggleExcluded(hybrid,'solar',true),y).ok);
 const denied=resolveSetup({...hybrid,entities:{grid_power:'sensor.demo_grid_power',house_load:'sensor.demo_house_load'}},null,h);
 assert(denied.ok,denied.message);assert.deepEqual(plain(denied.policy.blocked),['grid','home']);
});
test('invalid explicit input never falls back to discovered entity; overlapping mappings rejected',()=>{
 for(const bad of ['sensor.missing','sensor.demo_home_daily','sensor.demo_house_load'])assert(!resolveSetup({...hybrid,entities:{grid_power:bad}},prefs,h).ok);
 const x=make();x.states['sensor.demo_alternative_grid'].state='unavailable';assert(cfg({...hybrid,entities:{grid_power:'sensor.demo_alternative_grid'}},x).ok);
 assert(!resolveSetup({...hybrid,exclude_equipment:['grid']},prefs,h).ok);
 assert(!resolveSetup({...hybrid,dashboard_totals:{solar:'yes'}},prefs,h).ok);
});
test('directional explicit daily/cumulative and costs override discovered stats; fixed schedule can coexist safely',()=>{
 const c={...hybrid,daily_entities:{grid_import:'sensor.demo_import_daily'},cumulative_entities:{solar:'sensor.demo_solar_total'},cost_entities:{export_credit:'sensor.demo_export_daily_compensation'},tariffs:{import:{fixed_rate:.1,unit:'GBP/kWh'}},battery:{capacity_entity:'sensor.capacity',reserve_percent:10}};
 const r=cfg(c),s=sources(r),effective=combined(r);
 assert(!s.energy.grid_import&&!s.energy.solar);assert(!s.costs.import_cost&&!s.costs.export_credit);
 assert(!s.config.cost_entities.import_rate);assert.equal(effective.tariffs.import.fixed_rate,.1);assert.equal(effective.battery.capacity_entity,'sensor.capacity');assert(!effective.battery.capacity_kwh);
});
test('calculated phase sign independent from discovered aggregate direction',()=>{
 const r=cfg({...hybrid,phases:2,phase_load_mode:'calculated',phase_grid_positive_is:'export',entities:{inverter_l1:'sensor.demo_inverter_l1',grid_l1:'sensor.demo_grid_l1'}});
 const c=combined(r),v=readings(h,c);assert.equal(c.grid_positive_is,'import');
 assert.equal(v.grid_power,Number(h.states[c.entities.grid_power].state));assert.equal(v.load_l1,Number(h.states[c.entities.inverter_l1].state)-Number(h.states[c.entities.grid_l1].state));
});
test('manual-start Lab fixtures support clean discovery for all representative hardware and both power signs',()=>{
 let count=0;
 for(const {id,options} of representative)for(const gridSign of ['import','export'])for(const batSign of ['charge','discharge']){
  const x=F.create({...options,setupMode:'manual',editor:true,discoveryCase:'normal',gridSign,batSign});
  const manual=normalizeConfig(x.cfg),auto=combined(cfg(raw,x),x),m=calculate(readings(x.hass,manual)),a=calculate(readings(x.hass,auto));
  for(const key of ['home','solar'])assert(Math.abs(a[key]-m[key])<.001,id+' '+key);
  for(const key of ['grid_import','grid_export','battery_charge','battery_discharge'])assert(Math.abs(a.f[key]-m.f[key])<.001,id+' '+key);
  assert.equal(auto.grid_positive_is,gridSign);if(options.battery)assert.equal(auto.battery_positive_is,batSign);
  assert.equal(capabilities(auto).solar,!!(+options.pv||options.solar));assert.equal(capabilities(auto).battery,options.battery);
  assert.equal(capabilities(auto).pv.length,0);assert.equal(auto.phases,1);
  assert(sources(cfg(raw,x),x).energy.home);count++;
 }
 assert.equal(count,36);
});
test('raw editing round-trip preserves nested mappings, host metadata and explicit null overrides',()=>{
 const c={...raw,entities:{grid_power:'sensor.demo_grid_power',house_load:'sensor.demo_house_load'},tariffs:{import:{schedule:[{entity:'sensor.schedule',attribute:'today',start_field:'start',end_field:'end',rate_field:'rate',unit:'GBP/kWh'}]}},forecast_entities:{battery_soc_forecast:null},visibility:[{condition:'screen'}],layout_options:{grid_columns:4}};
 const edited=editField(c,'pv1','sensor.demo_pv1','entities');assert.deepEqual(plain(edited.tariffs),c.tariffs);assert.deepEqual(plain(edited.forecast_entities),c.forecast_entities);assert.deepEqual(plain(edited.visibility),c.visibility);assert.deepEqual(plain(edited.layout_options),c.layout_options);assert(!Object.hasOwn(edited,'setup_mode'));
 assert(!Object.hasOwn(c.entities,'pv1'));
 const manual=switchMode(raw,'manual',prefs,h);assert(manual.entities.grid_power&&manual.entities.battery_soc);assert(!manual.daily_entities&&!manual.cost_entities&&!manual.battery&&!manual.setup_mode);
 const auto=switchMode(c,'energy_dashboard',prefs,h);assert.equal(auto.setup_mode,'energy_dashboard');assert.deepEqual(plain(auto.tariffs),c.tariffs);
 assert(!editField({...hybrid,entities:{grid_power:'sensor.demo_grid_power'}},'grid_power',undefined,'entities').entities);
});
const integrated=(mode='anchored',options={})=>make({integrationDiscoveryCase:mode,predbatInstalled:true,octopusInstalled:true,...options});
const imp='sensor.octopus_energy_electricity_demo_import_current_rate',exp='sensor.octopus_energy_electricity_demo_export_current_rate';
const suggestion=(x,c=raw)=>integrationSuggestions(c,x.prefs,x.hass,x.info);
const accept=(x,c,key,prefix,proposal=suggestion(x,c)[key])=>applyIntegrationSuggestion(c,x.prefs,x.hass,x.info,key,prefix,integrationFingerprint(proposal,key));
test('Octopus discovery anchors independent import/export supplies to Dashboard, not matching entity names alone',()=>{
 const x=integrated('multiple-anchored'),p=suggestion(x).octopus;
 assert(p.ready);assert.deepEqual(plain(p.pins),{});assert.equal(p.directions[0].id,imp);assert.equal(p.directions[1].id,exp);
 assert(p.fields.some(f=>f.key==='next_rate'));assert(p.fields.some(f=>f.key==='standing'));assert(p.fields.some(f=>f.key==='today'));
 const c=accept(x,raw,'octopus');assert.deepEqual(plain(c),{...raw,setup_mode:'energy_dashboard',octopus:true});
 const effective=combined(cfg(c,x),x);assert.equal(effective.cost_entities.import_rate,imp);assert.equal(effective.cost_entities.export_rate,exp);
 assert.equal(effective.battery.capacity_kwh,11.6);assert.equal(Object.keys(sources(cfg(c,x),x).energy).length,6);
 assert.equal(x.requests.length,0);
});
test('Octopus unbound reviewed rates are pinned; ambiguous import never guesses; manual source anchor works',()=>{
 const x=integrated('unanchored'),p=suggestion(x).octopus;
 assert(p.ready);assert.deepEqual(plain(p.pins),{import_rate:imp,export_rate:exp});
 const c=accept(x,raw,'octopus');assert.deepEqual(plain(c.cost_entities),{import_rate:imp,export_rate:exp});
 const y=integrated('multiple-unanchored'),q=suggestion(y).octopus;
 assert(q.ready);assert(!q.directions[0].id);assert.match(q.directions[0].message,/Multiple supplies/);assert.equal(q.pins.export_rate,exp);
 const d=accept(y,raw,'octopus');assert(!d.cost_entities.import_rate);assert.equal(d.cost_entities.export_rate,exp);
 const manual={...raw,entities:{grid_power:'sensor.demo_grid_power',house_load:'sensor.demo_house_load'},cost_entities:{import_rate:imp,import_cost:'sensor.demo_import_daily_cost'}};
 const m=accept(y,manual,'octopus');assert.equal(m.cost_entities.import_rate,imp);assert.equal(m.cost_entities.import_cost,manual.cost_entities.import_cost);assert.equal(setupMode(m),'manual');
});
test('fixed/generic and manual mappings win; invalid, changed grid scope, missing and non-GBP discovery stay safe',()=>{
 const x=integrated('anchored',{discoveryCase:'fixed-rates'});assert(!suggestion(x).octopus.ready);
 const y=integrated('anchored');const fixed={...hybrid,tariffs:{export:{fixed_rate:.12,unit:'GBP/kWh'}},cost_entities:{import_rate:imp,standing:'sensor.custom_standing'}};
 const result=accept(y,fixed,'octopus');assert(result);assert.deepEqual(plain(result.tariffs),fixed.tariffs);assert.deepEqual(plain(result.cost_entities),fixed.cost_entities);
 const generic={...hybrid,tariffs:{import:{fixed_rate:.2,unit:'GBP/kWh'},export:{schedule:[{entity:'sensor.generic',attribute:'rates',start_field:'from',end_field:'to',rate_field:'price',unit:'GBP/kWh'}]}}};
 assert(!suggestion(y,generic).octopus.ready);assert.equal(accept(y,generic,'octopus'),null);
 const bad={...hybrid,entities:{grid_power:'sensor.demo_alternative_grid'}};assert(!suggestion(y,bad).octopus.ready);
 const foreign=integrated('anchored',{discoveryCase:'international-eur'});assert(!suggestion(foreign).octopus.ready);
 const z=integrated('anchored');z.states[imp].attributes.unit_of_measurement='EUR/kWh';assert(!suggestion(z).octopus.ready);
 const modern=integrated('unanchored');modern.prefs={sources:modern.prefs.energy_sources.map(({type,power_config,...rest})=>({resource:'electricity',type:({grid:'meter',home:'home',solar:'production',battery:'storage'})[type],...rest,...(power_config?{rate_config:power_config}:{})}))};modern.prefs.sources.find(s=>s.type==='meter').entity_energy_price='sensor.missing_rate';assert(!suggestion(modern).octopus.ready);
 const absent=integrated('existing',{predbatInstalled:false,octopusInstalled:false});assert(!suggestion(absent).octopus.ready);assert.equal(suggestion(absent).predbat.prefixes.length,0);
});
test('published schedules are optional, and an unavailable/empty schedule is not advertised as usable',()=>{
 const x=integrated('no-schedules'),p=suggestion(x).octopus;assert(p.ready);assert(!p.fields.some(f=>f.id.startsWith('event.')));assert(p.fields.some(f=>f.key==='export_rate'));
 const y=integrated('anchored');const id='event.octopus_energy_electricity_demo_import_next_day_rates';y.states[id].attributes.rates=[];assert.match(suggestion(y).octopus.fields.find(f=>f.key==='tomorrow').note,/no usable published rates/);
 const c=accept(x,raw,'octopus');assert(c.octopus);assert(!c.tariffs);
});
test('Predbat discovery requires recognizable evidence, preserves explicit overrides and offers custom and multiple prefixes',()=>{
 const x=integrated('custom-prefix'),c={...hybrid,predbat:false,forecast_entities:{status:'predbat.custom_status',cost_metric:null},predbat_prefix:'demo_predbat'};
 const p=suggestion(x,c).predbat;assert.deepEqual(plain(p.prefixes),['demo_predbat']);
 const d=accept(x,c,'predbat','demo_predbat');assert(d.predbat);assert.equal(d.predbat_prefix,c.predbat_prefix);assert.deepEqual(plain(d.forecast_entities),c.forecast_entities);
 const e=accept(x,raw,'predbat','demo_predbat');assert.equal(e.predbat_prefix,'demo_predbat');
 const n=integrated('anchored');assert(!('predbat_prefix' in accept(n,raw,'predbat','predbat')));
 const many=integrated('multiple-prefix');assert.deepEqual(plain(suggestion(many).predbat.prefixes),['demo_predbat','predbat']);assert.equal(accept(many,raw,'predbat',''),null);
 assert(!suggestion(many,{...hybrid,predbat:true}).predbat.prefixes.length);
 assert(!suggestion(many,{...hybrid,predbat_prefix:'missing'}).predbat.prefixes.length);
 for(const id of Object.keys(n.states))if(id.startsWith('predbat.')&&id!=='predbat.status')delete n.states[id];assert(!suggestion(n).predbat.prefixes.length);
});
test('stale integration review invalidates changed identities, not ordinary pricing updates',()=>{
 const x=integrated('unanchored'),p=suggestion(x).octopus;
 x.states[imp].state='-0.05';assert(accept(x,raw,'octopus',null,p));
 const grid=x.prefs.energy_sources.find(s=>s.type==='grid');grid.entity_energy_price='sensor.demo_discovery_import_rate';assert.equal(accept(x,raw,'octopus',null,p),null);
 const y=integrated('multiple-prefix'),q=suggestion(y).predbat;delete y.states['demo_predbat.status'];assert.equal(accept(y,raw,'predbat','predbat',q),null);
});
async function editorTests(){
 const Editor=ctx.registry.get('ha-energy-topology-card-editor');assert(Editor);
 const pathTo=(root,target)=>{if(root===target)return [root];for(const child of root.children){const path=pathTo(child,target);if(path)return [root,...path];}};
 const visible=(e,node)=>{const path=pathTo(e.shadowRoot,node);return !!path&&!path.some((n,i)=>n.hidden||n.tagName==='DETAILS'&&!n.open&&path[i+1]&&path[i+1].tagName!=='SUMMARY');};
 const section=(e,key)=>{const n=e.shadowRoot.find(n=>n.attributes['data-section']===key);assert(n,'Missing section '+key);return n;};
 const openFor=(e,n)=>{for(const d of pathTo(e.shadowRoot,n)||[])if(d.tagName==='DETAILS'&&!d.open){d.open=true;d.dispatchEvent({type:'toggle'});}assert(visible(e,n));};
 const action=(e,name)=>{const b=e.shadowRoot.find(n=>n.attributes['data-action']===name);assert(b,'Missing action '+name);openFor(e,b);b.dispatchEvent({type:'click'});};
 const field=(e,tag)=>{const f=e.shadowRoot.find(n=>n.attributes['data-field']===tag);assert(f,'Missing field '+tag);return f;};
 const picker=(e,tag,id)=>{const p=field(e,tag).find(n=>n.tagName==='INPUT'&&n.attributes['data-picker']===tag);assert(p,'Missing picker '+tag);p.value=id;p.dispatchEvent({type:'change'});const apply=field(e,tag).find(n=>n.attributes['data-action']?.startsWith('Apply '));assert(apply,'Missing Apply '+tag);apply.dispatchEvent({type:'click'});};
 const text=n=>[n.textContent,...n.children.map(text)].join(' ');
 const select=(f,val)=>{const p=f.find(n=>n.tagName==='SELECT');assert(p);p.value=val;p.dispatchEvent({type:'change'});};
 const control=(e,label,tag,val)=>{const l=e.shadowRoot.find(n=>n.tagName==='LABEL'&&n.textContent===label);assert(l,label);const p=e.shadowRoot.find(n=>n.id===l.htmlFor&&n.tagName===tag);assert(p,label);openFor(e,p);if(p.type==='checkbox')p.checked=val;else p.value=val;p.dispatchEvent({type:'change'});};
 const create=async(c=raw,x=f)=>{const e=Card.getConfigElement(),events=[];assert(e instanceof Editor);e.addEventListener('config-changed',ev=>events.push(plain(ev.detail.config)));e.setConfig(c);e.hass=x.hass;e.connectedCallback();await flush();return [e,events];};
 const [editor,changes]=await create();
 const main=editor.shadowRoot.find(n=>n.className==='body');
 const details=main.children.filter(n=>n.tagName==='DETAILS');
 assert.deepEqual(details.map(n=>n.attributes['data-section']),['system','solar','battery','phases','integrations','energy','costs','appearance','power-settings']);
 assert(details.every(n=>!n.open));assert(!details.some(n=>n.all(x=>x.tagName==='DETAILS').length!==1),'no nested panels');
 assert.deepEqual(details.filter(n=>!n.hidden).map(n=>n.attributes['data-section']),['system','solar','battery','phases','integrations']);
 assert(details.every(n=>n.children[0].find(x=>x.tagName==='HA-ICON'&&x.attributes.icon?.startsWith('mdi:'))));
 assert.equal(text(editor._equipmentNode),'Grid · Home · Solar · Battery');
 const visibleControls=editor.shadowRoot.all(n=>['SELECT','INPUT','HA-ENTITY-PICKER'].includes(n.tagName)).filter(n=>visible(editor,n));
 assert.equal(visibleControls.length,1);assert.equal(visibleControls[0].value,'energy_dashboard');assert(section(editor,'setup').find(n=>n===visibleControls[0]));
 assert.equal(editor.shadowRoot.all(n=>n.tagName==='LABEL'&&n.textContent==='Configuration source').length,1);
 assert(!editor.shadowRoot.find(n=>n.attributes['data-action']==='Reset to Energy Dashboard defaults'));
 assert.equal(changes.length,0);
 // Section disclosure and Advanced toggle are strictly presentation operations.
 action(editor,'Show advanced settings');assert(!section(editor,'energy').hidden);assert(!section(editor,'costs').hidden);
 assert(!section(editor,'energy').open);action(editor,'Hide advanced settings');assert(section(editor,'energy').hidden&&section(editor,'costs').hidden);
 const gridSection=section(editor,'system');gridSection.open=true;gridSection.dispatchEvent({type:'toggle'});
 assert(visible(editor,field(editor,'entities:grid_power')));
 assert(!visible(editor,section(editor,'energy')));assert(!visible(editor,field(editor,'tariff:import')));
 assert.equal(changes.length,0);
 assert.equal(editor._statusNode.className,'status ready');assert.equal(editor._statusIcon.attributes['data-icon'],'check');
 console.log('PASS flat peer sections, themed icons, setup selector only, advanced reveal and green ready state');checks++;
 assert.equal(changes.length,0);assert.equal(editor._status,'ready');assert.match(editor._statusNode.textContent,/Energy Dashboard configuration ready/);
 assert.match(text(field(editor,'entities:grid_power')),/sensor.demo_grid_power Automatic/);
 assert.equal(editor.shadowRoot.all(n=>n.textContent==='sensor.demo_grid_power').length,1);
 assert(!field(editor,'entities:grid_power').find(n=>n.tagName==='INPUT'));
 assert(!editor.shadowRoot.find(n=>n.textContent==='Use automatic'));
 assert(!editor.shadowRoot.find(n=>n.attributes['data-field']==='entities:pv1'));
 action(editor,'Edit Grid power');picker(editor,'entities:grid_power','sensor.demo_alternative_grid');
 assert.equal(changes.length,1);assert.equal(changes[0].entities.grid_power,'sensor.demo_alternative_grid');assert.equal(changes[0].setup_mode,'energy_dashboard');
 assert.match(editor._statusNode.textContent,/not used for grid/);assert.match(text(field(editor,'entities:grid_power')),/Overridden/);
 assert.equal(editor._statusNode.className,'status warning');assert.equal(section(editor,'setup').find(n=>n.tagName==='SELECT').value,'customised');
 select(section(editor,'setup'),'energy_dashboard');assert.equal(changes.length,1);assert(editor.shadowRoot.find(n=>n.attributes['data-action']==='Confirm reset'));action(editor,'Cancel reset');assert.equal(changes.length,1);assert.equal(section(editor,'setup').find(n=>n.tagName==='SELECT').value,'customised');
 assert(!editor.shadowRoot.find(n=>n.attributes['data-field']==='cost_entities:import_cost'));
 action(editor,'Restore automatic Grid power');assert.equal(changes.length,2);assert(!changes[1].entities);
 const before=changes.length;editor.hass={...h};editor.setConfig(changes.at(-1));assert.equal(changes.length,before);
 action(editor,'Edit Grid power');action(editor,'Cancel Grid power');assert.equal(changes.length,before);
 editor.disconnectedCallback();
 console.log('PASS compact automatic mapping, override, reset, cancel, scope and raw-only roundtrip');checks++;
 // Approved mockup parity: layout, exact labels, outline icons, separators,
 // in-place drafts, manual and automatic equipment installed states.
 const [visual,visualEvents]=await create();
 const solar=section(visual,'solar'),battery=section(visual,'battery'),solarPower=field(visual,'entities:solar_power');
 assert(solar.find(n=>n.tagName==='LABEL'&&n.textContent==='Solar installed'));
 assert(battery.find(n=>n.tagName==='LABEL'&&n.textContent==='Battery installed'));
 assert(!solar.find(n=>n.tagName==='SELECT'&&n.children.some(x=>x.textContent==='Discover or map')));
 assert(solarPower.find(n=>n.textContent==='Solar power'));
 assert(solarPower.find(n=>n.tagName==='HA-ICON'&&n.attributes.icon==='mdi:pencil-outline'));
 assert(!solarPower.find(n=>n.attributes['data-icon']==='x'),'automatic source cannot be removed by x');
 assert(solar.find(n=>n.attributes['data-action']==='Add PV string').find(n=>n.attributes['data-icon']==='plus'));
 const css=visual.shadowRoot.find(n=>n.tagName==='STYLE').textContent;
 assert.match(css,/min-height:47px;padding:12px 13px;gap:11px/);
 assert.match(css,/padding:6px 14px 14px;border-top:1px solid var\(--et-line\);gap:12px/);
 assert.match(css,/min-height:45px;padding:9px 0;border-bottom:1px solid/);
 assert.match(css,/width:17px;height:17px;accent-color:/);
 assert.match(css,/font-size:11.5px/);
 const capacity=field(visual,'battery:capacity'),reserveVisual=field(visual,'battery:reserve');
 assert.equal(capacity.find(n=>n.tagName==='INPUT').placeholder,'Automatic (11.6)');
 assert.equal(reserveVisual.find(n=>n.tagName==='INPUT').placeholder,'Optional');
 const pair=battery.find(n=>n.className==='paired');assert(pair.find(n=>n===capacity)&&pair.find(n=>n===reserveVisual));
 action(visual,'Edit Solar power');const pick=field(visual,'entities:solar_power').find(n=>n.tagName==='INPUT');
 pick.value='sensor.demo_alternative_grid';pick.dispatchEvent({type:'change'});assert.equal(visualEvents.length,0);
 action(visual,'Cancel Solar power');assert.equal(visualEvents.length,0);
 control(visual,'Solar installed','INPUT',false);assert.deepEqual(visualEvents.at(-1).exclude_equipment,['solar']);
 assert(!section(visual,'solar').find(n=>n.attributes['data-field']==='entities:solar_power'));
 control(visual,'Solar installed','INPUT',true);assert(!visualEvents.at(-1).exclude_equipment);
 assert(field(visual,'entities:solar_power'));
 control(visual,'Battery installed','INPUT',false);assert.deepEqual(visualEvents.at(-1).exclude_equipment,['battery']);
 control(visual,'Battery installed','INPUT',true);assert(!visualEvents.at(-1).exclude_equipment);
 visual.disconnectedCallback();
 const vm=make({setupMode:'manual',solar:true,pv:'0',battery:true});
 const [manualVisual,manualVisualEvents]=await create(vm.cfg,vm);
 const manualSolar=field(manualVisual,'entities:solar_power');assert(manualSolar.find(n=>n.attributes['data-icon']==='x'));assert(manualSolar.find(n=>n.className==='map-status').hidden);
 control(manualVisual,'Solar installed','INPUT',false);assert.equal(manualVisualEvents.length,0);
 action(manualVisual,'Cancel solar removal');assert.equal(manualVisualEvents.length,0);
 control(manualVisual,'Solar installed','INPUT',false);action(manualVisual,'Confirm solar removal');
 const removed=manualVisualEvents.at(-1);assert(!removed.entities.solar_power&&!removed.exclude_equipment);assert(!capabilities(normalizeConfig(removed)).solar);
 const nEvents=manualVisualEvents.length;control(manualVisual,'Solar installed','INPUT',true);assert.equal(manualVisualEvents.length,nEvents);assert(field(manualVisual,'entities:solar_power'));
 action(manualVisual,'Add Solar power');picker(manualVisual,'entities:solar_power','sensor.demo_solar_power');assert(manualVisualEvents.at(-1).entities.solar_power);
 control(manualVisual,'Battery installed','INPUT',false);action(manualVisual,'Confirm battery removal');assert(!manualVisualEvents.at(-1).entities.battery_power&&!manualVisualEvents.at(-1).entities.battery_soc);assert(!capabilities(normalizeConfig(manualVisualEvents.at(-1))).battery);
 manualVisual.disconnectedCallback();
 console.log('PASS mockup visual contract, outline actions, optional equipment checkbox semantics, paired battery inputs and staged cancel');checks++;
 const nohw=make({solar:false,battery:false,pv:'0'}),[emptyVisual,emptyEvents]=await create(raw,nohw);
 assert(!section(emptyVisual,'solar').find(n=>n.tagName==='INPUT').checked);assert(!section(emptyVisual,'battery').find(n=>n.tagName==='INPUT').checked);
 control(emptyVisual,'Solar installed','INPUT',true);assert.equal(emptyEvents.length,0);assert(field(emptyVisual,'entities:solar_power'));
 control(emptyVisual,'Solar installed','INPUT',false);assert.equal(emptyEvents.length,0);emptyVisual.disconnectedCallback();
 console.log('PASS absent optional equipment remains unchecked; enabling mapping draft emits no YAML');checks++;
 const [pv,pvChanges]=await create(raw,make({pv:'3'}));
 action(pv,'Add PV string');assert(field(pv,'entities:pv1'));action(pv,'Cancel String 1 power');assert.equal(pvChanges.length,0);
 for(let i=1;i<=3;i++){action(pv,'Add PV string');picker(pv,'entities:pv'+i,'sensor.demo_pv'+i);assert.equal(pvChanges.at(-1).entities['pv'+i],'sensor.demo_pv'+i);}
 assert(!pv.shadowRoot.find(n=>n.attributes['data-action']==='Add PV string'));
 action(pv,'Remove String 2 power');assert.deepEqual(Object.keys(pvChanges.at(-1).entities).sort(),['pv1','pv3']);
 action(pv,'Add PV string');assert(field(pv,'entities:pv2'));picker(pv,'entities:pv2','sensor.demo_pv2');
 assert.equal(Object.keys(pvChanges.at(-1).entities).length,3);pv.disconnectedCallback();
 console.log('PASS PV strings added on demand, cancel does not serialize, three maximum, sparse slots preserved');checks++;
 const preserved={...hybrid,tariffs:{export:{schedule:[{entity:'sensor.schedule',attribute:'today',start_field:'start',end_field:'end',rate_field:'rate',unit:'GBP/kWh'}]}},forecast_entities:{battery_soc_forecast:null},grid_options:{rows:'auto'}};
 const [ed,ev]=await create(preserved);action(ed,'Show advanced settings');
 assert.equal(ev.length,0);assert.match(text(section(ed,'energy')),/Automatic statistics:.*Home consumption/);
 assert(!section(ed,'energy').find(n=>n.className==='mapping-row'));
 assert.match(text(field(ed,'cost_entities:import_cost')),/Automatic.*statistic/);
 const addEnergy=(key,group,id)=>{action(ed,'Add energy override');control(ed,'Measurement','SELECT',key);if(group)control(ed,'Counter type','SELECT',group);picker(ed,'energy:new',id);};
 action(ed,'Add energy override');action(ed,'Cancel Add energy override');assert.equal(ev.length,0);
 addEnergy('home','daily_entities','sensor.demo_home_daily');
 assert.equal(ev.at(-1).daily_entities.home,'sensor.demo_home_daily');
 action(ed,'Add energy override');control(ed,'Measurement','SELECT','home');assert.deepEqual(field(ed,'energy:new').all(n=>n.tagName==='SELECT')[1].children.map(n=>n.value),['cumulative_entities']);picker(ed,'energy:new','sensor.demo_home_total');
 assert.equal(ev.at(-1).cumulative_entities.home,'sensor.demo_home_total');assert(ev.at(-1).daily_entities.home);
 action(ed,'Clear override Home consumption Daily counter');assert(!ev.at(-1).daily_entities);assert(ev.at(-1).cumulative_entities.home);
 action(ed,'Clear override Home consumption Cumulative counter');assert(!ev.at(-1).cumulative_entities);assert.match(text(section(ed,'energy')),/Automatic statistics:.*Home consumption/);
 addEnergy('grid_import','daily_entities','sensor.demo_import_daily');
 assert(!text(section(ed,'costs')).includes('Automatic · Energy Dashboard statistic sensor.demo_import_daily_cost'));action(ed,'Clear override Grid import Daily counter');
 action(ed,'Edit Actual import cost');picker(ed,'cost_entities:import_cost','sensor.demo_import_daily_cost');assert.equal(ev.at(-1).cost_entities.import_cost,'sensor.demo_import_daily_cost');action(ed,'Restore automatic Actual import cost');assert(!ev.at(-1).cost_entities);
 addEnergy('solar_hour',null,'sensor.demo_solar_daily');assert(ev.at(-1).actual_entities.solar_hour);action(ed,'Remove Solar actual this hour');assert(!ev.at(-1).actual_entities);
 console.log('PASS compact Today/history automatic coverage, staged add, daily and cumulative alternatives, directional cost reset and hourly actual');checks++;
 action(ed,'Edit Battery capacity');let b=field(ed,'battery:capacity');const inp=b.find(n=>n.tagName==='INPUT');inp.value='12.2';inp.dispatchEvent({type:'change'});action(ed,'Apply Battery capacity');assert.equal(ev.at(-1).battery.capacity_kwh,12.2);
 action(ed,'Edit Battery capacity');select(field(ed,'battery:capacity'),'capacity_entity');picker(ed,'battery:capacity','sensor.capacity');assert.equal(ev.at(-1).battery.capacity_entity,'sensor.capacity');assert(!Object.hasOwn(ev.at(-1).battery,'capacity_kwh'));
 action(ed,'Edit Minimum reserve');select(field(ed,'battery:reserve'),'reserve_percent');b=field(ed,'battery:reserve');const reserve=b.find(n=>n.tagName==='INPUT');reserve.value='10';reserve.dispatchEvent({type:'change'});action(ed,'Apply Minimum reserve');assert.equal(ev.at(-1).battery.reserve_percent,10);
 action(ed,'Restore automatic Battery capacity');assert.deepEqual(ev.at(-1).battery,{reserve_percent:10});
 action(ed,'Remove Minimum reserve');assert(!ev.at(-1).battery);
 console.log('PASS battery capacity and reserve, atomic alternative replacement, independent reset');checks++;
 control(ed,'Import tariff source','SELECT','fixed');
 const applyRate=n=>{const box=field(ed,'tariff:import:edit'),input=box.find(n=>n.tagName==='INPUT');input.value=String(n);action(ed,'Apply fixed rate');};
 applyRate(0);assert.equal(ev.at(-1).tariffs.import.fixed_rate,0);assert(!section(ed,'costs').find(n=>n.attributes['data-action']==='Add next import rate'));
 action(ed,'Edit Import rate');applyRate(-5);assert.equal(ev.at(-1).tariffs.import.fixed_rate,-.05);
 control(ed,'Import tariff source','SELECT','auto');action(ed,'Apply Import rate');assert(!ev.at(-1).tariffs.import);
 control(ed,'Predbat','INPUT',true);control(ed,'Entity prefix','INPUT','predbat_test');control(ed,'Octopus Energy','INPUT',true);
 control(ed,'Animate power flows','INPUT',false);control(ed,'Show inactive connections','INPUT',false);control(ed,'Import colour band width (p/kWh)','INPUT','3');control(ed,'Power deadband (W)','INPUT','8');control(ed,'Stale data threshold (seconds)','INPUT','500');
 const last=ev.at(-1);assert.equal(last.predbat,true);assert.equal(last.octopus,true);assert.equal(last.predbat_prefix,'predbat_test');assert.equal(last.animate,false);assert.equal(last.show_inactive_connections,false);assert.equal(last.tariff_colour_step,.03);assert.equal(last.deadband_w,8);assert.equal(last.stale_after_seconds,500);assert.deepEqual(last.tariffs,preserved.tariffs);assert.deepEqual(last.forecast_entities,preserved.forecast_entities);assert.deepEqual(last.grid_options,preserved.grid_options);assert(!last.entities);
 ed.disconnectedCallback();
 console.log('PASS fixed zero/negative tariffs, integrations, appearance, advanced controls, protected schedule/forecast/HA metadata');checks++;
 // Published rate entities retain their existing selection/roundtrip; the
 // reveal is a link within Costs, not a nested card/panel.
 const [rates,rateEv]=await create(raw);
 action(rates,'Show advanced settings');
 control(rates,'Import tariff source','SELECT','published');
 assert.equal(rateEv.length,0);action(rates,'Cancel Import rate');assert.equal(rateEv.length,0);
 control(rates,'Import tariff source','SELECT','published');const draft=field(rates,'tariff:import:edit'),pickRate=draft.find(n=>n.attributes['data-picker']==='tariff:import');pickRate.value='event.demo_today_rates';pickRate.dispatchEvent({type:'change'});action(rates,'Apply Import rate');
 assert.equal(rateEv.at(-1).cost_entities.today,'event.demo_today_rates');assert(visible(rates,field(rates,'cost_entities:today')));
 control(rates,'Import tariff source','SELECT','fixed');action(rates,'Cancel Import rate');assert.equal(rateEv.at(-1).cost_entities.today,'event.demo_today_rates');
 control(rates,'Import tariff source','SELECT','fixed');field(rates,'tariff:import:edit').find(n=>n.tagName==='INPUT').value='25';action(rates,'Apply fixed rate');assert.equal(rateEv.at(-1).tariffs.import.fixed_rate,.25);assert(!rateEv.at(-1).cost_entities);
 assert(!section(rates,'costs').find(n=>n.attributes['data-field']==='cost_entities:today'));
 rates.disconnectedCallback();
 console.log('PASS staged published-rate source selection, cancel, atomic switch to fixed, conditional fields');checks++;
 const [colour,colourEv]=await create(raw);action(colour,'Show advanced settings');
 const band=dir=>colour.shadowRoot.find(n=>n.attributes['data-band']===dir);
 const labels=dir=>band(dir).all(n=>n.className==='colour-value').map(n=>n.textContent);
 assert.deepEqual(labels('import'),['−','0','5','10','15','20','25','30','35','40','45','50','>50']);
 assert.deepEqual(labels('export'),['−','0','5','10','15','20','25','>25']);
 const l=colour.shadowRoot.find(n=>n.textContent==='Import colour band width (p/kWh)'&&n.tagName==='LABEL'),input=colour.shadowRoot.find(n=>n.id===l.htmlFor);input.value='2.5';input.dispatchEvent({type:'input'});
 assert.equal(colourEv.length,0);assert.equal(labels('import').at(-1),'>25');assert.equal(labels('export').at(-1),'>25');input.dispatchEvent({type:'change'});assert.equal(colourEv.at(-1).tariff_colour_step,.025);
 control(colour,'Import colour band width (p/kWh)','INPUT','');assert(!colourEv.at(-1).tariff_colour_step);assert.equal(labels('import').at(-1),'>50');colour.disconnectedCallback();
 console.log('PASS live independent colour previews, negative and zero bands, minor-unit conversion, restore preset');checks++;

 const [inr,inrEv]=await create(raw,{...f,hass:{...f.hass,config:{...f.hass.config,currency:'INR'}}});action(inr,'Show advanced settings');
 const readBand=(e,dir)=>e.shadowRoot.find(n=>n.attributes['data-band']===dir).all(n=>n.className==='colour-value').map(n=>n.textContent);
 assert.deepEqual(readBand(inr,'import'),['−','0']);control(inr,'Import colour band width (INR/kWh)','INPUT','2');assert.equal(inrEv.at(-1).tariff_colour_step,2);assert.equal(readBand(inr,'import').at(-1),'>20');assert.deepEqual(readBand(inr,'export'),['−','0']);inr.disconnectedCallback();
 const [eur,eurEv]=await create(raw,{...f,hass:{...f.hass,config:{...f.hass.config,currency:'EUR'}}});action(eur,'Show advanced settings');
 control(eur,'Export colour band width (€c/kWh)','INPUT','2');assert.equal(eurEv.at(-1).export_tariff_colour_step,.02);assert.equal(readBand(eur,'export').at(-1),'>10');eur.disconnectedCallback();
 const [saved,savedEv]=await create({...hybrid,exclude_equipment:['solar'],daily_entities:{solar:'sensor.demo_solar_daily'},actual_entities:{solar_hour:'sensor.demo_solar_daily'},cost_entities:{import_energy:'sensor.demo_import_daily'},tariffs:{import:{fixed_rate_entity:'sensor.demo_import_rate'}}});action(saved,'Show advanced settings');
 assert(field(saved,'energy:solar:daily_entities'));assert(field(saved,'actual_entities:solar_hour'));assert(field(saved,'cost_entities:import_energy'));assert(!section(saved,'costs').find(n=>n.attributes['data-action']==='Add next import rate'));
 control(saved,'Import tariff source','SELECT','published');control(saved,'Published day','SELECT','tomorrow');const nextDraft=field(saved,'tariff:import:edit').find(n=>n.attributes['data-picker']==='tariff:import');nextDraft.value='event.demo_tomorrow_rates';nextDraft.dispatchEvent({type:'change'});action(saved,'Apply Import rate');
 assert.equal(savedEv.at(-1).cost_entities.tomorrow,'event.demo_tomorrow_rates');assert.equal(savedEv.at(-1).cost_entities.import_energy,'sensor.demo_import_daily');assert(!savedEv.at(-1).tariffs);assert(savedEv.at(-1).daily_entities.solar);saved.disconnectedCallback();
 console.log('PASS EUR and unknown-scale INR, dormant energy/hourly and chart mappings, fixed entity to published tomorrow');checks++;

 // On-demand review is read-only, independent of equipment registry discovery.
 const integrationsFixture=integrated('multiple-anchored'),[ie,ieEvents]=await create(raw,integrationsFixture);
 const integrationRequestCount=integrationsFixture.requests.length;
 action(ie,'Find available integrations');assert.equal(ieEvents.length,0);assert.match(text(field(ie,'integration-discovery')),new RegExp(imp));assert.equal(integrationsFixture.requests.length,integrationRequestCount);
 action(ie,'Close integration discovery');assert.equal(ieEvents.length,0);
 action(ie,'Find available integrations');action(ie,'Enable Octopus Energy');assert.equal(ieEvents.length,1);assert.deepEqual(ieEvents[0],{...raw,setup_mode:'energy_dashboard',octopus:true});
 assert.match(text(field(ie,'integration-discovery')),/Already enabled/);action(ie,'Enable Predbat');assert.equal(ieEvents.length,2);assert(ieEvents[1].predbat&&ieEvents[1].octopus);assert(!ieEvents[1].forecast_entities);
 assert.equal(integrationsFixture.requests.length,integrationRequestCount);ie.disconnectedCallback();
 console.log('PASS editor opens/cancels review without config events or discovery requests; enables providers independently');checks++;
 const [multi,multiEvents]=await create(raw,integrated('multiple-prefix'));
 action(multi,'Find available integrations');const enable=()=>multi.shadowRoot.find(n=>n.attributes['data-action']==='Enable Predbat');
 assert(enable().disabled);control(multi,'Predbat entity prefix','SELECT','demo_predbat');assert(!enable().disabled);action(multi,'Enable Predbat');assert.equal(multiEvents.length,1);assert.equal(multiEvents[0].predbat_prefix,'demo_predbat');multi.disconnectedCallback();
 console.log('PASS editor multiple-prefix selection is explicit; no default or config write before confirmation');checks++;
 // Editor-only supplementary reference adapter. Registry metadata uses
 // deliberately renamed IDs, explicit native UID roles and a synthetic HA net helper.
 const sf=make({pv:'2',phase:'3',supplementCase:'reference'});
 const snap=await readSupplementary(sf.hass),proposal=(c=raw,x=sf,snapshot=snap)=>supplementaryProposal(c,x.prefs,x.hass,sources(cfg(c,x),x),snapshot);
 const p=proposal();
 assert.deepEqual(plain(p.groups.map(g=>g.key)),['pv1','pv2','phases']);
 assert.equal(p.groups[0].mappings.entities.pv1,'sensor.demo_discovered_string_1');
 assert.equal(p.groups[2].settings.phase_grid_positive_is,'export');
 assert.equal(Object.keys(p.groups[2].mappings.entities).length,6);
 const added=applySupplementary(raw,sf.prefs,sf.hass,sources(cfg(raw,sf),sf),snap,new Set(['pv1','pv2','phases']),JSON.stringify(p.groups));
 assert(added);assert.equal(added.setup_mode,'energy_dashboard');assert.equal(added.phases,3);assert.equal(added.phase_load_mode,'calculated');assert.equal(added.phase_grid_positive_is,'export');assert(!added.grid_positive_is&&!added.battery_positive_is);assert(!added.entities.grid_power&&!added.entities.solar_power&&!added.entities.house_load);
 assert(!added.daily_entities&&!added.cost_entities&&!added.predbat&&!added.octopus);
 const applied=combined(cfg(plain(added),sf),sf),values=calculate(readings(sf.hass,applied));
 assert.equal(applied.grid_positive_is,'import');assert.equal(applied.battery_positive_is,'discharge');
 assert(Math.abs(values.home-['l1','l2','l3'].reduce((n,k)=>n+readings(sf.hass,applied)['load_'+k],0))<.01);
 assert.equal(sources(cfg(plain(added),sf),sf).energy.solar[0],'sensor.demo_solar_daily');
 assert.equal(sources(cfg(plain(added),sf),sf).config.battery.capacity_kwh,11.6);
 // Fresh editor does not call registry; review/cancel and Apply each have
 // predictable event counts. Existing setup controls and panel layout remain.
 const [sd,sdEv]=await create(raw,sf);const countRegistry=()=>sf.requests.filter(r=>r.request.includes('config/entity_registry')||r.request.includes('config/device_registry')).length;
 const requestCount=countRegistry();sd.hass={...sf.hass};assert.equal(countRegistry(),requestCount);
 action(sd,'Find additional equipment');await flush();assert(field(sd,'supplementary'));assert.equal(sdEv.length,0);
 assert(sd.shadowRoot.find(n=>n.attributes['data-action']==='Apply discovered equipment').disabled);
 control(sd,'PV string 1','INPUT',true);control(sd,'Three-phase supply · calculated readings (3 of 3 phases)','INPUT',true);assert.equal(sdEv.length,0);
 action(sd,'Cancel discovered equipment');assert.equal(sdEv.length,0);
 action(sd,'Find additional equipment');await flush();control(sd,'PV string 1','INPUT',true);control(sd,'PV string 2','INPUT',true);control(sd,'Three-phase supply · calculated readings (3 of 3 phases)','INPUT',true);action(sd,'Apply discovered equipment');
 assert.equal(sdEv.length,1);assert.deepEqual(sdEv[0],plain(added));const afterScan=countRegistry();sd.hass={...sf.hass};assert.equal(countRegistry(),afterScan);assert(field(sd,'entities:pv1'));assert(field(sd,'entities:grid_l3'));
 sd.disconnectedCallback();
 console.log('PASS editor-only registry scan, renamed native roles, staged manual confirmation, atomic canonical supplements, independent aggregate signs and retained Dashboard statistics');checks++;
 // No overwrite, no cross-scope mixing, no enabling sensors or integrations.
 for(const [scenario,expected] of [['zero-channel',['pv1','pv2','phases']],['partial',['pv1','pv2','phases']],['ambiguous',['pv2','phases']],['multiple',['pv1','pv2','phases']],['wrong-scope',[]],['unsupported',[]],['none',[]],['missing-daily',['pv1','pv2','phases','daily:grid_import']]]){
  const x=make({pv:'2',phase:'3',supplementCase:scenario}),ss=await readSupplementary(x.hass),q=proposal(raw,x,ss);
  assert.deepEqual(plain(q.groups.map(g=>g.key)),expected,scenario+' '+q.message);
  if(scenario==='partial')assert(!q.groups.find(g=>g.key==='phases').mappings.entities.grid_l2);
  if(scenario==='ambiguous')assert.match(q.warning,/Ambiguous/);
  if(scenario==='missing-daily'){assert.equal(q.groups.find(g=>g.key==='daily:grid_import').mappings.daily_entities.grid_import,'sensor.demo_import_daily');assert(!q.groups.find(g=>g.key==='daily:grid_export'));}
 }
 assert.deepEqual(plain(proposal({...hybrid,entities:{pv1:'sensor.demo_pv1'},phases:2}).groups.map(g=>g.key)),['pv2']);
 assert.deepEqual(plain(proposal({...hybrid,exclude_equipment:['solar']}).groups.map(g=>g.key)),['phases']);
 assert.deepEqual(plain(proposal({...hybrid,phase_grid_positive_is:'import'}).groups.map(g=>g.key)),['pv1','pv2']);
 assert.equal(proposal({...hybrid,phases:3,phase_load_mode:'calculated',entities:{load_l1:'sensor.demo_load_l1'}}).groups.find(g=>g.key==='phases').mappings.entities.grid_l1,undefined);
 const noApply=applySupplementary({...hybrid,entities:{pv1:'sensor.demo_pv1'}},sf.prefs,sf.hass,sources(cfg(hybrid,sf),sf),snap,new Set(['pv1']),JSON.stringify(p.groups));assert.equal(noApply,null);
 // Nonmatching native UID prefix must never be chosen over a role sibling.
 const copied=plain(snap);copied.entries.find(r=>r.entity_id==='sensor.demo_discovered_grid_1').unique_id='reference_meter_1_measured_power_l1';
 const scope=proposal(raw,sf,copied);assert(!scope.groups.find(g=>g.key==='phases').mappings.entities.grid_l1);
 const noDelimiter=plain(snap);for(const r of noDelimiter.entries)r.unique_id=r.unique_id.replace(/^reference_/,'reference');assert.deepEqual(plain(proposal(raw,sf,noDelimiter).groups.map(g=>g.key)),['pv1','pv2','phases']);
 console.log('PASS zero, partial, duplicate roles, unrelated inverter, conflicting scope, unsupported profile, daily gap, manual priority and exact native prefix');checks++;
 const deniedFixture=make({pv:'2',supplementCase:'denied'}),[deniedEd,deniedEv]=await create(raw,deniedFixture);action(deniedEd,'Find additional equipment');await flush();assert.match(text(section(deniedEd,'integrations')),/Registry discovery unavailable/);assert.equal(deniedEv.length,0);deniedEd.disconnectedCallback();
 const late=make({pv:'2',supplementCase:'reference'}),origWS=late.hass.callWS;let complete;
 late.hass.callWS=q=>q.type==='config/entity_registry/list'?new Promise(r=>complete=r):origWS(q);
 const [lateEd,lateEv]=await create(raw,late);action(lateEd,'Find additional equipment');await flush();action(lateEd,'Cancel discovery');complete(late.registry.entries);await flush();assert.equal(lateEv.length,0);assert(!lateEd.shadowRoot.find(n=>n.attributes['data-field']==='supplementary'));lateEd.disconnectedCallback();
 console.log('PASS registry permission failure and cancelled stale registry response');checks++;

 // Reproduce manual-start Lab session: choosing Energy Dashboard now
 // requests a clean reset, with no separate control or unsolicited change.
 const mf=make({setupMode:'manual',pv:'2',solar:false,gridSign:'export',batSign:'charge',phase:'3',daily:'both',costs:true});
 const mp=await mf.hass.callWS({type:'energy/get_prefs'});assert.equal(mp.energy_sources.length,4);
 assert.equal(Number(mf.states['sensor.demo_solar_power'].state),Math.round((Number(mf.states['sensor.demo_pv1'].state)+Number(mf.states['sensor.demo_pv2'].state))*100000)/100000);
 const host={visibility:[{condition:'screen',media_query:'(min-width: 400px)'}],grid_options:{rows:'auto'},layout_options:{grid_columns:4},view_layout:{position:'main'}};
 const manualCfg={...mf.cfg,...host,predbat:true,octopus:false,tariffs:{export:{fixed_rate:.12,unit:'GBP/kWh'}},forecast_entities:{battery_soc_forecast:null}};
 delete manualCfg.cost_entities?.export_rate;
 for(const k of ['export_today','export_yesterday','export_tomorrow'])delete manualCfg.cost_entities?.[k];
 const [manual,manualEvents]=await create(manualCfg,mf);
 assert.equal(setupMode(manual._raw),'manual');assert(section(manual,'system').open);assert(!section(manual,'solar').open&&!section(manual,'integrations').open&&section(manual,'energy').hidden);
 assert.equal(manual._statusNode.className,'status ready');assert.match(manual._statusNode.textContent,/Manual configuration ready/);
 const gridStatus=()=>field(manual,'entities:grid_power').find(n=>n.className.startsWith('map-status'));assert(gridStatus().hidden);assert.equal(gridStatus().textContent,'');
 const grid=manualCfg.entities.grid_power,unavailable={...mf.hass,states:{...mf.hass.states,[grid]:{...mf.hass.states[grid],state:'unavailable'}}};
 manual.hass=unavailable;assert.equal(gridStatus().textContent,'Unavailable');assert.equal(gridStatus().className,'map-status error');assert(!gridStatus().hidden);assert.equal(manual._statusNode.className,'status warning');
 manual.hass=mf.hass;assert(gridStatus().hidden);assert.equal(manual._statusNode.className,'status ready');assert.equal(manualEvents.length,0);
 select(section(manual,'setup'),'energy_dashboard');assert(manual.shadowRoot.find(n=>n.attributes['data-action']==='Confirm reset'));
 assert.equal(manualEvents.length,0);assert.deepEqual(plain(manual._raw),plain(manualCfg));
 action(manual,'Cancel reset');assert.equal(manualEvents.length,0);assert.equal(section(manual,'setup').find(n=>n.tagName==='SELECT').value,'manual');
 select(section(manual,'setup'),'energy_dashboard');action(manual,'Confirm reset');await flush();
 assert.equal(manualEvents.length,1);assert.deepEqual(manualEvents.at(-1),{...raw,...host});assert.equal(manual._status,'ready');assert.match(manual._statusNode.textContent,/Energy Dashboard configuration ready/);
 assert(!section(manual,'system').open&&!section(manual,'integrations').open&&section(manual,'energy').hidden);
 assert(!manual.shadowRoot.find(n=>n.attributes['data-action']==='Reset to Energy Dashboard defaults'));
 const effective=combined(cfg(manualEvents.at(-1),mf),mf);
 assert.equal(effective.battery.capacity_kwh,11.6);assert.equal(effective.entities.solar_power,'sensor.demo_solar_power');assert.equal(effective.grid_positive_is,'export');assert.equal(effective.battery_positive_is,'charge');
 // Switching to Manual materialises only live IDs/signs, with no separate reset control.
 select(section(manual,'setup'),'manual');assert.equal(setupMode(manual._raw),'manual');assert.equal(manual._raw.entities.solar_power,'sensor.demo_solar_power');assert(!manual._raw.daily_entities);
 select(section(manual,'setup'),'energy_dashboard');action(manual,'Confirm reset');await flush();assert.deepEqual(manualEvents.at(-1),{...raw,...host});
 manual.disconnectedCallback();
 console.log('PASS single source selector, green ready/amber unavailable/red mapping, cancel and confirmed reset, HA metadata, discovery and default collapse');checks++;
 const unknown={...hybrid,entities:{grid_power:'sensor.demo_grid_power'},custom_host_metadata:{other:true}};
 const [metadata,metEv]=await create(unknown);
 select(section(metadata,'setup'),'energy_dashboard');action(metadata,'Confirm reset');await flush();
 assert.deepEqual(metEv.at(-1),{...hybrid,custom_host_metadata:{other:true}});metadata.disconnectedCallback();
 const denied=make({setupMode:'manual',discoveryCase:'denied',pv:'2',solar:true});
 const [failed,failEv]=await create(denied.cfg,denied);
 select(section(failed,'setup'),'energy_dashboard');action(failed,'Cancel reset');assert.equal(failEv.length,0);
 select(section(failed,'setup'),'energy_dashboard');action(failed,'Confirm reset');await flush();
 assert.equal(failed._status,'unavailable');assert.match(failed._statusNode.textContent,/Energy Dashboard.*unavailable/i);assert(!failed._retryNode.hidden);assert.equal(failed._statusNode.className,'status error');assert.equal(failEv.length,1);
 failed.disconnectedCallback();
 console.log('PASS unknown host metadata retained, true denied-discovery still reports error after confirmed reset');checks++;
 ctx.registry.set('ha-entity-picker',class extends Node{constructor(){super('ha-entity-picker');}});
 const [native,events]=await create();
 action(native,'Edit Grid power');const nativePicker=field(native,'entities:grid_power').find(n=>n.tagName==='HA-ENTITY-PICKER');assert(nativePicker);assert.equal(nativePicker.hass,h);assert(nativePicker.includeDomains.includes('sensor'));
 nativePicker.dispatchEvent({type:'value-changed',detail:{value:'sensor.demo_alternative_grid'}});assert.equal(events.length,0);action(native,'Apply Grid power');assert.equal(events.length,1);
 action(native,'Edit Grid power');const refreshed=field(native,'entities:grid_power').find(n=>n.tagName==='HA-ENTITY-PICKER');assert.equal(refreshed.value,'sensor.demo_alternative_grid');
 refreshed.dispatchEvent({type:'value-changed',detail:{value:''}});assert.equal(events.length,1);action(native,'Apply Grid power');assert.equal(events.length,2);assert(!events[1].entities);native.disconnectedCallback();
 console.log('PASS HA picker contract (DOM double), selection and clear');checks++;
 let finish;const delayed={...h,callWS:()=>new Promise(r=>finish=r)},race=Card.getConfigElement(),raceEv=[];race.addEventListener('config-changed',e=>raceEv.push(e.detail.config));
 race.setConfig(raw);race.hass=delayed;race.connectedCallback();await flush();
 assert.equal(race._statusNode.className,'status loading');select(section(race,'setup'),'manual');finish(prefs);await flush();
 assert.equal(setupMode(race._raw),'manual');assert.equal(raceEv.length,1);assert(!race._prefs);race.disconnectedCallback();
 console.log('PASS stale auto response cannot overwrite manual editor draft');checks++;
}
async function runtimeTests(){
 const x=make({pv:'2'}),c=new Card();c.shadowRoot.querySelector=()=>null;
 c.build=function(){this.builds=(this.builds||0)+1;};c.update=function(){};c.restore=()=>{};
 const old=Date.now;Date.now=()=>x.now;
 try{
  c.setConfig(raw);c.hass=x.hass;c.connectedCallback();await flush();
  assert.equal(c._setupState,'ready');assert(c._dashboard.ready);
  c.view='today';c.dailySnapshot();await flush();
  const baseline=c.dailySnapshot(),cost=c.costModel().actual;assert(Number.isFinite(cost.import));assert(Number.isFinite(baseline.values.home));
  const supplement={...hybrid,entities:{pv1:'sensor.demo_pv1',pv2:'sensor.demo_pv2'},phases:3};
  c.setConfig(supplement);await flush();assert.equal(c._setupState,'ready');assert(c.capabilities.solar);assert.equal(c.capabilities.pv.length,2);
  c.view='today';c.dailySnapshot();await flush();
  const changed=c.dailySnapshot();
  for(const k of ['home','grid_import','grid_export','solar','battery_charge','battery_discharge'])assert.equal(changed.values[k],baseline.values[k],k);
  assert.equal(c.costModel().actual.import,cost.import);assert.equal(c.batteryInputs().cap,11.6);
  assert.equal(x.requests.filter(r=>r.request.includes('energy/get_prefs')).length,1);
  const replaced={...supplement,entities:{...supplement.entities,grid_power:'sensor.demo_alternative_grid'}};
  c.setConfig(replaced);await flush();
  assert(!c._dashboard.refs.energy.grid_import);assert(!c._dashboard.refs.costs.import_cost);assert(c._dashboard.refs.energy.home);
  assert.equal(c.costModel().actual.import,null);
  c.setConfig({...replaced,entities:{...replaced.entities,grid_power:'sensor.bad'}});await flush();assert.equal(c._setupState,'error');assert.equal(c.cfg,null);
  c.setConfig(supplement);await flush();assert.equal(c._setupState,'ready');assert(c._dashboard.refs.energy.grid_import);
  c.setConfig({type:raw.type,entities:{grid_power:'sensor.demo_grid_power',house_load:'sensor.demo_house_load'}});await flush();
  assert(!c._setupMode);assert.equal(c._dashboard,null);assert.equal(x.requests.filter(r=>r.request.includes('energy/get_prefs')).length,1);
 }finally{c.disconnectedCallback();Date.now=old;}
 console.log('PASS production card lifecycle: supplements preserve Today, Costs and capacity; override policy survives refresh; invalid draft can recover; manual switch removes discovery');checks++;
 const mf=make({setupMode:'manual',pv:'2',solar:false,gridSign:'export',batSign:'charge',daily:'native',costs:true}),preview=new Card();
 preview.shadowRoot.querySelector=()=>null;preview.build=function(){};preview.update=function(){};preview.restore=()=>{};
 try{
  Date.now=()=>mf.now;preview.setConfig(mf.cfg);preview.hass=mf.hass;preview.connectedCallback();await flush();
  assert(!preview._setupMode);const oldReading=calculate(readings(mf.hass,preview.cfg));
  preview.setConfig({...mf.cfg,setup_mode:'energy_dashboard'});await flush();assert.equal(preview._setupState,'ready');
  preview.setConfig(raw);await flush();assert.equal(preview._setupState,'ready');assert(preview._dashboard.ready);assert.equal(preview.cfg.grid_positive_is,'export');assert.equal(preview.cfg.battery_positive_is,'charge');
  const newReading=calculate(readings(mf.hass,preview.cfg));for(const k of ['solar','home'])assert(Math.abs(newReading[k]-oldReading[k])<.001,k);for(const k of ['grid_import','grid_export','battery_charge','battery_discharge'])assert(Math.abs(newReading.f[k]-oldReading.f[k])<.001,k);
  preview.view='today';preview.dailySnapshot();await flush();assert(Number.isFinite(preview.dailySnapshot().values.home));assert(Number.isFinite(preview.costModel().actual.import));
 }finally{preview.disconnectedCallback();Date.now=old;}
 console.log('PASS production preview on manual-start Lab fixture: retained readings, discovery reset, Today and Costs');checks++;

 const both=integrated('multiple-anchored'),withOctopus=accept(both,raw,'octopus'),withPredbat=accept(both,withOctopus,'predbat','predbat'),card=new Card();
 card.shadowRoot.querySelector=()=>null;card.build=function(){};card.update=function(){};card.restore=()=>{};
 try{
  Date.now=()=>both.now;card.setConfig(withPredbat);card.hass=both.hass;card.connectedCallback();await flush();
  assert.equal(card._setupState,'ready');assert(card.cfg.predbat&&card.cfg.octopus);
  assert.equal(card.cfg.forecast_entities.cost_plan,'predbat.plan_html');
  const before=card.costModel();assert.equal(before.ids.import_rate,imp);assert.equal(before.ids.export_rate,exp);
  assert.equal(before.import.current,Number(both.states[imp].state));assert.equal(before.export.current,Number(both.states[exp].state));assert(before.import.intervals.length>0);
  assert.equal(card.batteryInputs().cap,11.6);
  card.view='today';card.dailySnapshot();await flush();
  assert(Number.isFinite(card.dailySnapshot().values.home));assert(Number.isFinite(card.costModel().actual.import));
  assert(!both.requests.some(r=>r.request.includes('config/entity_registry')||r.request.includes('config/device_registry')));
 }finally{card.disconnectedCallback();Date.now=old;}
 console.log('PASS production runtime uses reviewed Octopus anchors and Predbat settings; Dashboard Today, Costs and battery metadata survive');checks++;

 // Actual production history request on SolaX-discovered, renamed strings;
 // aggregate Dashboard totals/costs and capacity must not be affected.
 for(const [historyCase,gap,accepted] of [['pv-short-gap',1802,true],['pv-long-gap',60001,false]]){
  const x=make({pv:'2',supplementCase:'reference',historyCase}),ss=await readSupplementary(x.hass),refs=sources(cfg(raw,x),x),q=supplementaryProposal(raw,x.prefs,x.hass,refs,ss);
  const reviewed=applySupplementary(raw,x.prefs,x.hass,refs,ss,new Set(['pv1','pv2']),JSON.stringify(q.groups));assert(reviewed);
  const c=new Card();c.shadowRoot.querySelector=()=>null;c.build=function(){};c.update=function(){};c.restore=()=>{};
  try{
   Date.now=()=>x.now;c.setConfig(reviewed);c.hass=x.hass;c.connectedCallback();await flush();
   assert.equal(c._setupState,'ready');assert.equal(c.cfg.entities.pv1,'sensor.demo_discovered_string_1');
   c.view='today';c.dailySnapshot();c.ensureMinimalHistory();await flush();const d=c.dailySnapshot();
   for(const k of ['pv1','pv2']){
    assert.equal(c.history.duration-c.history.coverage[k],gap);
    assert.equal(d.sources[k],accepted?'Recorded power estimate':'History unavailable');
    if(accepted)assert(d.values[k]>0);else assert.equal(d.values[k],null);
   }
   assert.equal(d.sources.solar,'Energy Dashboard statistics');assert(Number.isFinite(d.values.solar));assert(Number.isFinite(c.costModel().actual.import));assert.equal(c.batteryInputs().cap,11.6);assert.equal(c.historyError,null);
  }finally{c.disconnectedCallback();Date.now=old;}
  console.log('PASS SolaX-discovered PV '+historyCase+': history request and daily source, aggregate statistics and costs retained');checks++;
 }

}
editorTests().then(runtimeTests).then(()=>console.log('PASS '+checks+' v0.8d-r3 editor/discovery groups')).catch(e=>{console.error(e);process.exitCode=1;});
