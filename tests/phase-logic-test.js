// Run with node tests/phase-logic-test.js. Runs the production source and class
// with a minimal DOM test double; does not claim browser or visual coverage.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../ha-energy-topology-card.js'),'utf8');
const context=require('../test-support/test-loader.cjs').load();
const {capabilities,readings,calculate,historyTotals,topologyLayout,motionMarkup,pvTrunkMarkup,pvTrunkParticle,EnergyTopologyCard}=context.testing;
const plain=x=>JSON.parse(JSON.stringify(x));
const state=(n,u='W')=>({state:String(n),attributes:{unit_of_measurement:u},last_updated:new Date().toISOString()});
const ent={grid_power:'grid',house_load:'home'}, cfg=(phases,monitored=[],extra={})=>({phases,entities:{...ent,...Object.fromEntries(monitored.map(k=>['load_'+k,k])),...extra},predbat:false,octopus:false});
const hass={states:{grid:state(2000),home:state(2000),l1:state(1200),l2:state(800),l3:state(300)},config:{time_zone:'UTC'}};
const phaseIds=l=>Object.keys(l.nodes).filter(k=>k.startsWith('load_'));
const layout=c=>topologyLayout(c,capabilities(c));
const full={phases:3,entities:{grid_power:'grid',pv1:'p1',pv2:'p2',battery_power:'bat',battery_soc:'soc',load_l1:'l1',load_l2:'l2',load_l3:'l3'}};
assert.equal(layout(full).height,695);assert.equal(layout(full).shift,undefined);
assert.deepEqual(plain(layout(full).nodes.load_l3),[305,635,'L3','flash','l3']);
assert.equal(calculate(readings(hass,full)).home,2300);assert.equal(layout(full).phaseTrunk,'M180 520 V557');
for(const n of [1,2,3])assert.equal(phaseIds(layout(cfg(n))).length,0);
assert.equal(phaseIds(layout(cfg(1,['l1']))).length,0);
for(const n of [2,3]){
 const slots=['l1','l2','l3'].slice(0,n);
 for(const mapped of [slots,[slots[0]],[slots.at(-1)]]){
  const c=cfg(n,mapped),l=layout(c);assert.equal(phaseIds(l).length,n);
  assert.deepEqual(plain(phaseIds(l).map(k=>l.nodes[k][0])),n===2?[115,245]:[55,180,305]);
  assert.equal(l.nodes.home[0],180);assert.equal(l.nodes.grid_import[0],180);
  assert.equal(l.height,l.nodes.load_l1[1]+60);
  for(const id of phaseIds(l))assert(motionMarkup(id,'',l).includes(l.phaseTrunk+' H'+l.nodes[id][0]+' V'+l.phaseEndY));
  assert.equal(calculate(readings(hass,c)).home,2000);
 }
}
let c=cfg(3,['l1','l3'],{pv1:'p1',pv2:'p2',pv3:'p3',battery_power:'bat'});
let l=layout(c);assert.deepEqual(plain(l.nodes.solar.slice(0,2)),[180,240]);assert.deepEqual(plain(l.nodes.home.slice(0,2)),[180,420]);assert.equal(l.nodes.pv3[0],300);assert.equal(l.nodes.battery[0],305);assert.equal(l.height,695);
assert.equal(readings(hass,c).load_l2,null);
let inferred={entities:{...ent}};assert.equal(capabilities(inferred).phaseCount,1);assert.equal(phaseIds(layout(inferred)).length,0);assert.throws(()=>context.testing.normalizeConfig({entities:{...ent,load_l2:'l2'}}),/explicit phases/);
const names={iec:['L1','L2','L3'],abc:['A','B','C'],rst:['R','S','T'],ryb:['R','Y','B'],numeric:['1','2','3']};
for(const [phase_naming,labels] of Object.entries(names))assert.deepEqual(plain(phaseIds(layout({...c,phase_naming})).map(k=>layout({...c,phase_naming}).nodes[k][2])),labels);
c={...cfg(2,[],{inverter_l1:'i1',grid_l1:'g1',inverter_l2:'i2',grid_l2:'g2'}),phase_load_mode:'calculated',grid_positive_is:'export'};
const calcH={states:{...hass.states,i1:state(800),g1:state(-400),i2:state(300),g2:state(-500)}};
assert.equal(readings(calcH,c).load_l1,1200);assert.equal(readings(calcH,c).load_l2,800);
c.entities.load_l1='l1';calcH.states.l1=state(0);assert.equal(readings(calcH,c).load_l1,0);
calcH.states.l1=state('unavailable');assert.equal(readings(calcH,c).load_l1,1200);
calcH.states.g1=state('unavailable');assert.equal(readings(calcH,c).load_l1,null);
const start=Date.parse('2026-06-15T00:00Z'),end=start+3600000;
const rows=(h)=>Object.entries(h.states).map(([entity_id,s])=>[{...s,entity_id,last_changed:new Date(start).toISOString(),last_updated:new Date(start).toISOString()}]);
let totals=historyTotals(rows(hass),cfg(2,['l1','l2']),start,end).total;
assert.equal(totals.home,2);assert.equal(totals.load_l1,1.2);assert.equal(totals.load_l2,.8);assert.equal(totals.load_l3,null);
totals=historyTotals(rows(hass),cfg(3,['l1','l3']),start,end).total;assert.equal(totals.home,2);assert.equal(totals.load_l2,null);
const badH={states:{...hass.states,l2:state('unavailable')}};assert.equal(historyTotals(rows(badH),cfg(2,['l1','l2']),start,end).total.load_l2,null);
console.log('PASS: supply, labels, geometry, branch animation paths, complete/partial/zero/unavailable, aggregate Home, direct/calculated readings and historical energy.');
// Minimal test double of the actual selectors used in update/updateToday.
class Element{
 constructor(id=''){this.dataset={node:id};this.hidden=false;this.attrs={};this.children={};this.classes=new Set();this.style={setProperty:(k,v)=>this.attrs[k]=v,removeProperty:k=>delete this.attrs[k]};this.classList={contains:k=>this.classes.has(k),add:k=>this.classes.add(k),toggle:(k,b)=>b?this.classes.add(k):this.classes.delete(k)};this.textContent='';}
 querySelector(k){return this.children[k]??=new Element();}
 setAttribute(k,v){this.attrs[k]=String(v);}
 getAttribute(k){return this.attrs[k];}
}
const card=new EnergyTopologyCard();
for(const k of ['restore','updateHomeColor','layoutTopology','syncMotion','paintPredbatStatus','fitValues','forecastDetails','liveSolarForecast','transform','ensureMinimalHistory','refreshHistory','captureGridPlan'])card[k]=()=>{};
card.paintGauge=(el,a)=>el.gauge=a;card.paintMix=(mix,d)=>card.lastMix=mix;
card.build=function(){this.nodes=Object.fromEntries(Object.keys(this._topologyLayout.nodes).map(k=>[k,new Element(k)]));for(const [k,e] of Object.entries(this.nodes))if(k.startsWith('load_')&&!this.capabilities.monitoredPhases.includes(k.slice(5)))e.classes.add('phase-unconfigured');this.other={};this.shadowRoot.querySelectorAll=k=>k==='[data-node]'?Object.values(this.nodes):[];};
card.q=function(k){return this.other[k]??=new Element();};
for(const setup of [cfg(2,['l1','l2']),cfg(3,['l1','l3']),cfg(3,['l2']),cfg(1),cfg(3,[])]){card.setConfig(setup);card.hass=hass;assert.equal(card.nodes.home.querySelector('.power').textContent,'2 kW');const slots=card.capabilities.phaseSlots,full=card.capabilities.monitoredPhases.length===card.capabilities.phaseCount;
 for(const k of slots){const id='load_'+k,e=card.nodes[id];if(!card._topologyLayout.phase){assert(!e);continue;}if(!card.capabilities.monitoredPhases.includes(k)){assert.equal(e.querySelector('.power').textContent,'N/A');assert(e.title.endsWith('Not monitored'));assert.equal(card.q('[data-flow="'+id+'"]').querySelector('.particle').style.display,'none');}else if(full)assert(e.querySelector('small').textContent.endsWith('%'));else assert.equal(e.querySelector('small').textContent,'');}
}
card.setConfig(cfg(2,['l1','l2']));card.hass={...hass,states:{...hass.states,l2:state(0)}};assert.equal(card.nodes.load_l2.querySelector('.power').textContent,'0 W');assert.equal(card.nodes.load_l2.querySelector('small').textContent,'0%');
card.hass={...hass,states:{...hass.states,l2:state('unavailable')}};assert.equal(card.nodes.load_l2.querySelector('.power').textContent,'—');assert.equal(card.nodes.load_l1.querySelector('small').textContent,'');
card.setConfig({...cfg(2,['l1','l2']),daily_entities:{home:'dh',grid_import:'dg',load_l1:'d1',load_l2:'d2'}});card.hass={...hass,states:{...hass.states,dh:state(10,'kWh'),dg:state(10,'kWh'),d1:state(6,'kWh'),d2:state(4,'kWh')}};card.view='today';card.update();assert.equal(card.nodes.load_l1.querySelector('small').textContent,'60%');assert.equal(card.nodes.load_l2.querySelector('.power').textContent,'4.00 kWh');
card.setConfig({...cfg(3,['l1','l3']),daily_entities:{home:'dh',grid_import:'dg',load_l1:'d1',load_l2:'d2',load_l3:'d3'}});card.hass={...hass,states:{...hass.states,dh:state(10,'kWh'),dg:state(10,'kWh'),d1:state(6,'kWh'),d2:state(2,'kWh'),d3:state(2,'kWh')}};card.view='today';card.update();assert.equal(card.nodes.load_l2.querySelector('.power').textContent,'N/A');assert.equal(card.nodes.load_l1.querySelector('small').textContent,'');
assert.throws(()=>card.setConfig({...cfg(3),phases:4}),/phases must be/);
assert.throws(()=>card.setConfig({...cfg(3),phase_naming:'custom'}),/phase_naming/);
assert.throws(()=>card.setConfig(cfg(2,['l3'])),/L3 mapping/);
assert.throws(()=>card.setConfig({...cfg(2),entities:{grid_power:'grid',load_l1:'l1'}}),/house_load/);
card.setConfig({...full,entities:{...full.entities,pv1:null}});assert.equal(card.capabilities.pv.length,1);assert(!card.nodes.pv2);assert.throws(()=>card.setConfig(cfg(1,['l1'])),/single-phase/);
console.log('PASS: production Live/Today rendering logic with DOM test doubles, inactive particles, percentages, unmonitored vs unavailable, config validation and canonical validation.');

// Shared PV junction on the real production descriptor and animation markup.
// Check the reference and all adaptive arrangements, without relying on a browser.
for (const [setup,count,positions] of [
 [cfg(1,[],{}),0,[]],
 [cfg(1,[],{solar_power:'total'}),0,[]],
 [cfg(1,[],{pv1:'p1'}),0,[]],
 [cfg(1,[],{pv1:'p1',pv2:'p2'}),2,[120,240]],
 [cfg(1,[],{pv1:'p1',pv2:'p2',pv3:'p3'}),3,[60,180,300]],
 [cfg(2,['l1','l2'],{pv1:'p1',pv2:'p2',battery_power:'bat'}),2,[120,240]],
 [cfg(3,['l1','l2','l3'],{pv1:'p1',pv2:'p2',pv3:'p3',battery_power:'bat'}),3,[60,180,300]],
 [full,2,[120,240]],
]){
 const l=layout(setup),pv=Object.keys(l.nodes).filter(k=>/^pv[123]$/.test(k));
 assert.equal(pv.length,count);
 assert.deepEqual(plain(pv.map(k=>l.nodes[k][0])),positions);
 if(!count){assert.equal(l.pvJunction,undefined);assert.equal(pvTrunkMarkup(l),'');assert.equal(pvTrunkParticle(l),'');continue;}
 assert.equal(l.nodes.solar[1],240);
 assert.equal(l.pvJunction.trunk,'M180 150 V190');
 assert(pvTrunkMarkup(l).includes('d="M180 150 V190"'));
 assert(pvTrunkParticle(l).includes('path="M180 150 V190"'));
 assert(pvTrunkParticle(l).includes('keyPoints="0;0;1" keyTimes="0;0.75;1"'));
 assert(pvTrunkParticle(l).includes('values="0;1;1"'));
 for(const [i,k] of pv.entries()){
   const edge=l.flows.find(f=>f[0]===k)[2],x=positions[i];
   assert.equal(edge,`M${x} 110 V150${x===180?'':' H180'}`);
   const motion=motionMarkup(k,edge,l);
   assert(motion.includes('path="'+edge+'"')&&motion.includes('values="1;0;0"'));
   assert(motion.includes('keyPoints="0;1;1" keyTimes="0;0.75;1"')&&motion.includes('dur="3s"'));
 }
}
const setupPV=cfg(3,['l1','l2','l3'],{pv1:'p1',pv2:'p2',pv3:'p3',solar_power:'total'});
card.setConfig({...setupPV,animate:true,show_inactive_connections:true});
const edge=k=>card.q('[data-flow="'+k+'"]');
const trunk=()=>card.q('#pv-trunk'),particle=()=>card.q('#pv-particle');
card.paintEdges({pv1:740,pv2:0,pv3:null,solar:1234},false);
assert.equal(edge('pv1').querySelector('.particle').style.display,'');
assert.equal(edge('pv2').querySelector('.particle').style.display,'none');
assert.equal(edge('pv3').querySelector('.particle').style.display,'none');
assert.equal(particle().style.display,'');
assert.equal(trunk().attrs.stroke,'var(--energy-solar-color,#ff9800)');
card.paintEdges({pv1:740,pv2:100,pv3:0,solar:1234},true);
assert.equal(particle().style.display,'none');
assert.equal(edge('pv1').querySelector('.particle').style.display,'none');
assert.equal(trunk().style.display,'');
card.paintEdges({pv1:0,pv2:0,pv3:null,solar:1234},false);
assert.equal(particle().style.display,'none');
assert.equal(trunk().attrs.stroke,'var(--energy-topology-idle-color,#a0a0a0)');
card.cfg.show_inactive_connections=false;card.paintEdges({pv1:0,pv2:null,pv3:null},false);
assert.equal(trunk().style.display,'none');assert.equal(edge('pv1').style.display,'none');
card.cfg.animate=false;card.paintEdges({pv1:100,pv2:0,pv3:0},false);
assert.equal(trunk().style.display,'');assert.equal(particle().style.display,'none');
card.hass={...hass,states:{...hass.states,p1:state(100),p2:state(0),p3:state('unavailable'),total:state(2345)}};
assert.equal(calculate(readings(card.h,setupPV)).solar,2345);
assert.equal(card.nodes.pv3.querySelector('.power').textContent,'—');
console.log('PASS: shared two/three-string PV junction in full and adaptive layouts, unchanged node positions, synchronized branch-to-trunk animation markup, no phantom overnight/unavailable flows, inactive and animate switches, Today and explicit sensor precedence.');
