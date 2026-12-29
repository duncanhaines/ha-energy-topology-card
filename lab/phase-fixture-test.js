const assert=require('node:assert/strict');global.window={};require('./fixtures.js');
const base={pv:'0',phase:'3',phaseMode:'direct',phaseNaming:'iec',phaseMonitoring:'all',daily:'native',time:'13:30',scenario:'phase-balanced',gridSign:'import',batSign:'charge',availability:'normal',theme:'light',battery:false,predbat:false,predbatInstalled:false,octopus:false,octopusInstalled:false,costs:false,recorder:true};
const create=o=>window.LabFixtures.create({...base,...o}), val=(f,id)=>+f.states[id].state;
for(const n of [2,3]){
 for(const scenario of ['phase-balanced','phase-unbalanced','phase-zero']){
  const f=create({phase:String(n),scenario}),keys=Array.from({length:n},(_,i)=>'sensor.demo_load_l'+(i+1));
  assert.equal(f.cfg.phases,n);assert(Math.abs(keys.reduce((a,id)=>a+val(f,id),0)-val(f,'sensor.demo_house_load'))<.001);
  assert(Math.abs(Array.from({length:n},(_,i)=>val(f,'sensor.demo_l'+(i+1)+'_daily')).reduce((a,v)=>a+v,0)-val(f,'sensor.demo_home_daily'))<.00003);
  if(scenario==='phase-zero')assert.equal(val(f,keys[1]),0);
 }
}
const partial=create({phaseMonitoring:'outer',phaseNaming:'ryb'});
assert.equal(partial.cfg.phase_naming,'ryb');assert(!partial.cfg.entities.load_l2);assert(!partial.cfg.daily_entities.load_l2);assert(partial.cfg.entities.load_l3);
const aggregate=create({phaseMonitoring:'none'});assert.equal(aggregate.cfg.phases,3);assert(!aggregate.cfg.entities.load_l1);
const single=create({phase:'1'});assert(!single.cfg.entities.load_l1);
const unavailable=create({availability:'phase-unavailable'});assert.equal(unavailable.states['sensor.demo_load_l2'].state,'unavailable');assert.equal(unavailable.states['sensor.demo_l2_daily'].state,'unavailable');
const missing=create({availability:'phase-missing'});assert(!missing.states['sensor.demo_load_l2']);assert(missing.cfg.entities.load_l2);
const reference=create({pv:'2',battery:true});assert.equal(reference.cfg.phases,3);assert(reference.cfg.entities.load_l3);
const combined=create({pv:'3',battery:true});assert.equal(combined.cfg.phases,3);assert(combined.cfg.entities.pv3);
console.log('PASS: Lab phase presets and mappings, balanced/unbalanced/zero power and energy conservation, partial/aggregate, availability, reference and three-PV configuration.');
