/* v0.7.4e-r3 — actual production update paths with deterministic state and DOM doubles. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {newCard,representative,monitoring,geometry,live,today}=require('./combined-matrix-test.js');
const source=fs.readFileSync(__dirname+'/ha-energy-topology-card.js','utf8');
const ctx=require('./test-support/test-loader.cjs').load();
const {solarPositionIcon,paintSolarIcon,SOLAR_DAY_ICON:day,SOLAR_NIGHT_OUTLINE_PATH,solarNightMarkup}=ctx.testing;
const horizon='mdi:weather-sunset',night='mdi:moon-waning-crescent',dusk='mdi:weather-night';
const expected={day,sunrise:horizon,sunset:horizon,dusk,night,'unknown-direction':horizon,unavailable:day,missing:day};
const sun=(e,r,state='above_horizon')=>({states:{'sun.sun':{state,attributes:{elevation:e,rising:r}}}});
const tests=[],test=(n,f)=>tests.push([n,f]),realNow=Date.now;
const icon=c=>c.nodes.solar?.querySelector('ha-icon').getAttribute('icon');
const outlined=c=>!!c.nodes.solar?.classes.has('solar-night-outline');
const state=(c)=>{
 const nodes=Object.fromEntries(Object.entries(c.nodes).map(([k,e])=>[k,{power:e.querySelector('.power').textContent,small:e.querySelector('small').textContent,attrs:e.attrs,gauge:e.gauge,classes:[...e.classes].filter(k=>k!=='solar-night-outline').sort(),title:e.title,icon:k==='solar'?undefined:e.querySelector('ha-icon').getAttribute('icon')}]));
 const flows=Object.fromEntries(c._topologyLayout.flows.map(([id])=>[id,{edge:c.q('[data-flow="'+id+'"]').querySelector('.edge').attrs,particle:c.q('[data-flow="'+id+'"]').querySelector('.particle').style.display}]));
 return JSON.stringify({nodes,flows,layout:c._topologyLayout,data:c.lastData,mix:c.lastMix});
};
function make(o){const f=window.LabFixtures.create(o);Date.now=()=>f.now;const c=newCard();c.setConfig(f.cfg);c.hass=f.hass;return {c,f};}
for(const [e,r,want] of [
 [-90,true,night],[-6.01,true,night],[-6,true,horizon],[-3,true,horizon],[-0.01,true,horizon],[0,true,horizon],[5.99,true,horizon],[6,true,day],[90,true,day],
 [-6.01,false,night],[-6,false,dusk],[-3,false,dusk],[-0.01,false,dusk],[0,false,horizon],[5.99,false,horizon],[6,false,day],
 [-3,undefined,horizon],[-3,'false',horizon],[3,undefined,horizon],[35,undefined,day],[-18,undefined,night],[' -3.5 ',false,dusk],['0',false,horizon]
])test('boundary '+e+' / '+r,()=>assert.equal(solarPositionIcon(sun(e,r)),want));
for(const v of [null,undefined,NaN,Infinity,-Infinity,91,-91,'',' ','bad',true,false,[],{},'0x10','Infinity','NaN'])
 test('invalid elevation '+String(v),()=>assert.equal(solarPositionIcon(sun(v,false)),day));
for(const h of [undefined,null,{}, {states:{}},{states:{'sun.sun':{state:'unknown'}}},sun(-18,false,'unavailable'),sun(-18,false,'unknown'),sun(-18,false,'on'),{states:{'sun.sun':{state:'above_horizon'}}}])
 test('missing/unavailable state',()=>assert.equal(solarPositionIcon(h),day));
// Model does not use state as a simplistic sunrise threshold (actual sun horizon offset differs).
test('valid below-horizon state with close elevation, high-latitude midnight sun',()=>{
 assert.equal(solarPositionIcon(sun(-.5,true,'below_horizon')),horizon);
 assert.equal(solarPositionIcon(sun(14,false)),day);
});
for(const {id,options} of representative)for(const theme of ['light','dark'])for(const [stage,want] of Object.entries(expected)){
 test(id+' / '+theme+' / '+stage,()=>{
  const o={...options,theme,sunStage:stage},mon=monitoring[o.phase][o.phaseMonitoring],{c,f}=make(o),hasSolar=+o.pv>0||o.solar;
  geometry(c,o,mon);live(c,f,o,mon);
  assert.equal(icon(c),hasSolar?want:undefined);assert.equal(outlined(c),hasSolar&&want===night);
  assert.equal(JSON.stringify(f.cfg),JSON.stringify(window.LabFixtures.config({...o,sunStage:'missing'})));
  assert(!window.LabFixtures.yaml(f.cfg).includes('sun.sun'));
  const start=state(c),requestCount=f.requests.length,old=f.states['sun.sun'];
  delete f.states['sun.sun'];c.hass=f.hass;assert.equal(icon(c),hasSolar?day:undefined);assert.equal(outlined(c),false);assert.equal(state(c),start);
  if(old)f.states['sun.sun']=old;c.hass=f.hass;assert.equal(icon(c),hasSolar?want:undefined);assert.equal(outlined(c),hasSolar&&want===night);assert.equal(state(c),start);
  assert.equal(f.requests.length,requestCount);
  today(c,f,o,mon);assert.equal(icon(c),hasSolar?day:undefined);assert.equal(outlined(c),false);
  c.view='live';c.update();assert.equal(icon(c),hasSolar?want:undefined);assert.equal(outlined(c),hasSolar&&want===night);
 });
}
const ref=representative.find(x=>x.id==='reference-full').options;
test('same card progresses through all stages, no icon churn within a stage',()=>{
 const {c,f}=make({...ref,sunStage:'day'});const n=c.nodes.solar.querySelector('ha-icon'),original=n.setAttribute.bind(n);let writes=0;n.setAttribute=(k,v)=>{if(k==='icon')writes++;original(k,v);};
 for(const [e,r,want] of [[-18,true,night],[-3,true,horizon],[2,true,horizon],[35,true,day],[3,false,horizon],[-3,false,dusk],[-18,false,night]]){
  f.states['sun.sun']=sun(e,r,e<0?'below_horizon':'above_horizon').states['sun.sun'];c.hass=f.hass;assert.equal(icon(c),want);assert.equal(outlined(c),want===night);
  const count=writes;c.hass=f.hass;assert.equal(writes,count);
 }assert.equal(writes,6);
});
for(const theme of ['light','dark'])for(const availability of ['normal','solar-unavailable','solar-zero'])test('night operating case and unchanged solar styling '+theme+' '+availability,()=>{
 const {c,f}=make({...ref,theme,scenario:'night',time:'21:30',sunStage:'dusk',availability:'normal'});
 // Use direct states for controlled unavailable/zero scenarios.
 if(availability==='solar-unavailable')for(const k of ['pv1','pv2'])f.states[f.cfg.entities[k]].state='unavailable';
 if(availability==='solar-zero')for(const k of ['pv1','pv2'])f.states[f.cfg.entities[k]].state='0';
 c.hass=f.hass;assert.equal(icon(c),dusk);assert(!outlined(c));const before=state(c);
 f.states['sun.sun'].attributes.elevation=-18;c.hass=f.hass;assert.equal(icon(c),night);assert(outlined(c));assert.equal(state(c),before);
 if(availability==='solar-unavailable')assert(c.nodes.solar.classes.has('circleoffline'));
});
test('reconfigure full -> grid only -> solar with same sun state',()=>{
 const {c,f}=make({...ref,sunStage:'night'});assert.equal(icon(c),night);assert(outlined(c));
 const bare=window.LabFixtures.create({...representative[0].options,sunStage:'night'});
 c.setConfig(bare.cfg);c.hass=bare.hass;assert.equal(icon(c),undefined);assert(!outlined(c));
 c.setConfig(f.cfg);c.hass=f.hass;assert.equal(icon(c),night);assert(outlined(c));
});
test('paint helper skips missing icon safely',()=>paintSolarIcon({querySelector:()=>null},night));
test('Lab selector and real local icon paths; no direction arrows',()=>{
 const index=fs.readFileSync(__dirname+'/index.html','utf8'),lab=fs.readFileSync(__dirname+'/lab.js','utf8'),preview=fs.readFileSync(__dirname+'/preview.js','utf8');
 for(const k of Object.keys(expected))assert(index.includes('value="'+k+'"'));
 assert(lab.includes("'scenario','sunStage','time'"));assert(lab.includes("sunStage:$('sunStage').value"));
 const paths=JSON.parse(preview.match(/const solarPositionPaths=(\{.*?\});const paths=/)[1]);assert.deepEqual(Object.keys(paths).sort(),['moon-waning-crescent','weather-night','weather-sunset']);
 assert(preview.includes('Object.hasOwn(solarPositionPaths,n)'));assert(!source.includes('mdi:weather-sunset-up'));assert(!source.includes('mdi:weather-sunset-down'));
});
test('actual Test Lab controls send independent sunStage and preserve YAML, scenario, presets and reset',()=>{
 const index=fs.readFileSync(__dirname+'/index.html','utf8'),lab=fs.readFileSync(__dirname+'/lab.js','utf8');
 const elements={},messages=[];let onMessage;
 const el=()=>({value:'',checked:false,hidden:false,style:{},listeners:{},classList:{toggle(){}},checkValidity(){return /^\d\d:\d\d$/.test(this.value)},setAttribute(){},hasAttribute(){return false},addEventListener(k,fn){this.listeners[k]=fn},contentWindow:{postMessage(m){messages.push(m)}},textContent:''});
 for(const m of index.matchAll(/id="([^"]+)"/g))elements[m[1]]=el();
 const defaults=vm.runInNewContext('('+lab.match(/const defaults=(\{[^;]+\});/)[1]+')');
 for(const [k,v] of Object.entries(defaults))if(elements[k]){if(typeof v==='boolean')elements[k].checked=v;else elements[k].value=v;}
 vm.runInNewContext(lab,{document:{getElementById:id=>elements[id],createElement:el,addEventListener(){},body:el()},window:{addEventListener(type,cb){if(type==='message')onMessage=cb},scrollTo(){}},LabFixtures:window.LabFixtures,navigator:{},console,URL,Blob});
 onMessage({source:elements.frame.contentWindow,data:{type:'lab-ready'}});
 const choose=(id,v)=>{elements[id].value=v;elements[id].listeners.change()},options=()=>messages.filter(m=>m.type==='lab-render').at(-1).options;
 const initialYaml=elements.yaml.textContent;assert.equal(options().sunStage,'day');
 for(const stage of Object.keys(expected)){choose('sunStage',stage);assert.equal(options().sunStage,stage);assert.equal(options().scenario,'day');assert.equal(options().time,'13:30');assert.equal(elements.yaml.textContent,initialYaml);}
 choose('scenario','night');assert.equal(options().sunStage,'missing');assert.equal(options().time,'21:30');
 elements.preset.value='total';elements.preset.onchange();assert.equal(options().sunStage,'missing');assert.equal(options().solar,true);
 choose('theme','dark');assert.equal(options().theme,'dark');assert.equal(options().sunStage,'missing');
 elements.reset.onclick();assert.equal(options().sunStage,'day');assert.equal(options().theme,'light');assert.equal(options().scenario,'day');
});
test('approved original Balanced crescent, outline only, no transform or stars',()=>{
 const preview=fs.readFileSync(__dirname+'/preview.js','utf8');
 const paths=JSON.parse(preview.match(/const solarPositionPaths=(\{.*?\});const paths=/)[1]);
 const expected="M9.41 3.07 A9.15 9.15 0 1 0 20.93 14.59 A8.8 8.8 0 0 1 9.41 3.07Z";
 assert.equal(SOLAR_NIGHT_OUTLINE_PATH,expected);
 assert(!paths['weather-night'].includes(expected));
 const markup=solarNightMarkup();assert.equal(markup,'<svg class="solar-night-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" d="'+expected+'"/></svg>');
});
// Inspect the exact bundle's rendered shell, not the spelling of a minified conditional.
function renderedShell(options){
 const c=newCard();c.setConfig(window.LabFixtures.config(options));c.shadowRoot.querySelectorAll=()=>[];c.bindViewport=()=>{};
 ctx.testing.EnergyTopologyCard.prototype.build.call(c);return c.shadowRoot.innerHTML;
}
test('Solar-only outline slot, normal icon suppressed only for night, same 22px and circle quality',()=>{
 const html=renderedShell(ref), body=html.slice(html.indexOf('</style>')+8);
 const solarButton=body.match(/<button[^>]*data-node="solar"[^>]*>[\s\S]*?<\/button>/)?.[0];
 assert(solarButton?.includes(solarNightMarkup()),'outline is inside the Solar node');assert.equal((body.match(/class="solar-night-icon"/g)||[]).length,1);
 const bare=renderedShell(representative[0].options);assert(!bare.slice(bare.indexOf('</style>')+8).includes('class="solar-night-icon"'),'no outline for Grid/Home only');
 const styles=html.slice(0,html.indexOf('</style>'));
 assert.match(styles,/\.mapcircle\[data-node=solar\]>\.solar-night-icon\{display:none;position:static;inset:auto;width:22px;height:22px;color:var\(--circle-quality,var\(--primary-text-color\)\);flex:none;pointer-events:none\}/);
 assert(styles.includes('.mapcircle[data-node=solar].solar-night-outline>ha-icon{display:none}'));
 assert(styles.includes('.mapcircle[data-node=solar].solar-night-outline>.solar-night-icon{display:block}'));
 assert(!source.includes('M18.97,15.95C19.8,15.87'));assert(!source.includes('Artwork notice for the embedded Solar night crescent only:'));
});
test('outline visibility class never applied outside Solar or persists into Today and fallback',()=>{
 const {c,f}=make({...ref,sunStage:'night'});assert(outlined(c));
 for(const [id,e] of Object.entries(c.nodes))if(id!=='solar')assert(!e.classes.has('solar-night-outline'));
 c.view='today';c.update();assert(!outlined(c));assert.equal(icon(c),day);
 c.view='live';c.update();assert(outlined(c));
 delete f.states['sun.sun'];c.hass=f.hass;assert(!outlined(c));assert.equal(icon(c),day);
});
test('night outline explicitly overrides canvas absolute SVG positioning and stays in the original flex slot',()=>{
 // Check actual stylesheet rules, including the generic rule that caused the owner-reported defect.
 const html=renderedShell(ref),stylesheet=html.slice(0,html.indexOf('</style>'));
 const generic=stylesheet.match(/\.canvas svg\{([^}]+)\}/)?.[1];
 const outline=stylesheet.match(/\.mapcircle\[data-node=solar\]>\.solar-night-icon\{([^}]+)\}/)?.[1];
 const native=stylesheet.match(/\.mapcircle ha-icon\{([^}]+)\}/)?.[1];
 const node=stylesheet.match(/\.mapcircle\{([^}]+)\}/)?.[1];
 const declarations=rules=>Object.fromEntries(rules.split(';').filter(Boolean).map(entry=>{const i=entry.indexOf(':');return [entry.slice(0,i),entry.slice(i+1)]}));
 // More-specific solar-child rule wins over .canvas svg; verify both, not just display or sizing.
 const common=declarations(generic),specific=declarations(outline),resolved={...common,...specific},original=declarations(native),parent=declarations(node);
 assert.equal(common.position,'absolute');assert.equal(common.inset,'0');
 assert.equal(resolved.position,'static');assert.equal(resolved.inset,'auto');
 assert.equal(resolved.width,original.width);assert.equal(resolved.height,original.height);assert.equal(resolved.flex,original.flex);
 assert.equal(parent.display,'flex');assert.equal(parent['flex-direction'],'column');assert.equal(parent['align-items'],'center');assert.equal(parent['justify-content'],'center');
 assert(stylesheet.includes('.canvas .node-gauge{width:100px;height:100px;position:absolute;inset:auto;'));
});
let pass=0,fail=0;for(const [n,f] of tests){try{f();pass++;}catch(e){fail++;console.error('FAIL',n,e.stack); }finally{Date.now=realNow;}}
console.log('Solar position and night outline: '+pass+' passed, '+fail+' failed.');if(fail)process.exitCode=1;
