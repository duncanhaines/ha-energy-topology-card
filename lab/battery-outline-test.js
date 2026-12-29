/* Production live/today render updates using DOM doubles; no browser screenshots. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {newCard,EnergyTopologyCard}=require('./combined-matrix-test.js');
const P=EnergyTopologyCard.prototype;
const cfg={entities:{grid_power:'sensor.g',house_load:'sensor.h',battery_power:'sensor.b',battery_soc:'sensor.soc'},daily_entities:{home:'sensor.hd',grid_import:'sensor.gd',battery_charge:'sensor.cd',battery_discharge:'sensor.dd'},predbat:true,octopus:false};
const state=(v,u)=>({state:String(v),attributes:{unit_of_measurement:u}});
const states={'sensor.h':state(1000,'W'),'sensor.g':state(680,'W'),'sensor.b':state(-320,'W'),'sensor.soc':state('unavailable','%'),'sensor.hd':state(12,'kWh'),'sensor.gd':state(10,'kWh'),'sensor.cd':state(2,'kWh'),'sensor.dd':state(4,'kWh'),'predbat.status':state('Demand','')};
let pass=0;
const check=(name,fn)=>{fn();pass++;console.log('PASS:',name);};
function create(config=cfg){
 const c=newCard();c.setConfig(config);const battery=c.nodes.battery,track=battery.querySelector('.node-gauge circle');
 const arcs=[battery.querySelector('a0'),battery.querySelector('a1')],seps=[battery.querySelector('s0'),battery.querySelector('s1')],badge=battery.querySelector('.predbat-badge');
 battery.querySelectorAll=k=>k==='.node-gauge .arc'?arcs:k==='.node-gauge .separator'?seps:[];
 c.paintGauge=(el,...args)=>{if(el===battery)P.paintGauge.call(c,el,...args);};c.paintPredbatStatus=P.paintPredbatStatus;
 const data=structuredClone(states);function change(soc,power,status='Demand'){data['sensor.b'].state=String(power);if(soc===null)delete data['sensor.soc'];else data['sensor.soc']=state(soc,'%');data['predbat.status'].state=status;c.hass={states:data,config:{time_zone:'UTC'}};}
 return {c,battery,track,arcs,seps,badge,change};
}
const color={charge:'var(--energy-battery-in-color,#df6498)',discharge:'var(--energy-battery-out-color,#4db6ac)',idle:'var(--energy-topology-idle-color,#a0a0a0)'};
function thin(x,col,flow){assert.equal(x.track.getAttribute('r'),'49.1');assert.equal(x.track.getAttribute('stroke-width'),'1.8');assert.equal(x.track.getAttribute('stroke'),color[col]);assert.equal(x.battery.attrs['--circle-quality'],color[col]);assert(x.battery.classes.has('soc-unavailable'));for(const arc of [...x.arcs,...x.seps])assert.equal(Number(arc.getAttribute('stroke-dasharray').split(' ')[0]),0);if(flow)assert.equal(x.c.q('[data-flow="'+flow+'"]').querySelector('.edge').getAttribute('stroke'),color[col]);}
function thick(x,soc){assert.equal(x.track.getAttribute('r'),'47');assert.equal(x.track.getAttribute('stroke-width'),'6');assert(!x.battery.classes.has('soc-unavailable'));assert.equal(x.battery.querySelector('small').textContent,soc+'%');assert(Math.abs(Number(x.arcs[0].getAttribute('stroke-dasharray').split(' ')[0])-2*Math.PI*47*soc/100)<1e-8);}
const x=create();
for(const soc of ['unavailable','unknown',null,101,-1,'']){
 check('discharge / invalid SOC '+soc,()=>{x.change(soc,-320);thin(x,'discharge','battery_discharge');assert.equal(x.battery.querySelector('small').textContent,'—');assert(!x.badge.hidden);});
}
check('charging updates outline colour',()=>{x.change('unavailable',320,'Charging');thin(x,'charge','battery_charge');assert(!x.badge.hidden);});
check('idle stays neutral',()=>{x.change('unavailable',0,'Demand');thin(x,'idle','battery_discharge');});
check('power unavailable stays neutral',()=>{x.change('unavailable','unavailable');thin(x,'idle','battery_discharge');assert.equal(x.battery.querySelector('.power').textContent,'—');});
for(const soc of [0,66,100])check('valid SOC restores original gauge '+soc,()=>{x.change('unavailable',-320);x.change(soc,-320);thick(x,soc);assert(!x.badge.hidden);});
check('power-only configuration uses flow outline, no SOC label',()=>{const {battery_soc,...entities}=cfg.entities;const y=create({...cfg,entities});y.change(60,-320);thin(y,'discharge','battery_discharge');assert.equal(y.battery.querySelector('small').textContent,'');});
check('Predbat disabled keeps badge hidden',()=>{const y=create({...cfg,predbat:false});y.change('unavailable',-320);thin(y,'discharge','battery_discharge');assert(y.badge.hidden);});
check('Predbat missing keeps badge hidden',()=>{x.change('unavailable',-320,'unavailable');thin(x,'discharge','battery_discharge');assert(x.badge.hidden);});
check('Today restores original dual gauge and clears fallback; Live returns to fallback',()=>{x.change('unavailable',-320);x.c.view='today';x.c.update();assert.equal(x.track.getAttribute('stroke-width'),'6');assert.equal(x.track.getAttribute('r'),'47');assert(!x.battery.classes.has('soc-unavailable'));assert(x.badge.hidden);assert(Number(x.arcs[0].getAttribute('stroke-dasharray').split(' ')[0])>0);assert(Number(x.arcs[1].getAttribute('stroke-dasharray').split(' ')[0])>0);x.c.view='live';x.c.update();thin(x,'discharge','battery_discharge');assert(!x.badge.hidden);});
check('badge offset moves inwards only in fallback, and intersects ring',()=>{const s=fs.readFileSync(__dirname+'/ha-energy-topology-card.js','utf8');assert(s.includes('left:calc(50% + 41.72px);top:calc(50% + 41.72px)'));assert(s.includes('.mapcircle[data-node=battery].soc-unavailable .predbat-badge{left:calc(50% + 38.5px);top:calc(50% + 38.5px)}'));const center=Math.hypot(38.5,38.5);assert(center-11<49.1+.9);assert(center+11>49.1-.9);});
console.log('TOTAL:',pass,'passed');
