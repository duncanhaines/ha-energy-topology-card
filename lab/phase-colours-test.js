/* v0.7.4d: real production source and card update paths, deterministic DOM doubles. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {newCard,representative,monitoring,geometry,live,today,production}=require('./combined-matrix-test.js');
const source=fs.readFileSync(__dirname+'/ha-energy-topology-card.js','utf8');
const ctx=require('./test-support/test-loader.cjs').load({getComputedStyle:el=>({color:el.computedColor||'rgb(33, 33, 33)'})});
const {PHASE_COLOURS,DEFAULT_PHASE_COLOURS,phaseColours,normalizeConfig,EnergyTopologyCard,C}=ctx.testing,P=EnergyTopologyCard.prototype,plain=x=>JSON.parse(JSON.stringify(x));
const palettes={
 brown_black_grey:['brown','black','grey'],
 red_yellow_blue:['red','yellow','blue'],
 black_red_blue:['black','red','blue'],
 red_black_blue:['red','black','blue'],
 red_white_blue:['red','white','blue'],
 yellow_green_red:['yellow','green','red']
};
const shades={brown:['#795548','#C08C71'],black:['var(--primary-text-color,#161616)','var(--primary-text-color,#E1E1E1)'],grey:['#656D76','#9299A3'],red:['#B94248','#F08085'],yellow:['#957000','#EBC552'],blue:['#326AAB','#80B4F0'],white:['#697580','#F1F1F0'],green:['#2E7B51','#73CA92']};
const labels={iec:['L1','L2','L3'],abc:['A','B','C'],rst:['R','S','T'],ryb:['R','Y','B'],numeric:['1','2','3']};
const base=representative.find(x=>x.id==='reference-full').options;
const cfgBase={entities:{grid_power:'sensor.grid',house_load:'sensor.home'}},current=Date.now,tests=[],test=(n,f)=>tests.push([n,f]);
const getAttrs=c=>c.q('ha-card').attrs;
const phaseAttrs=c=>[1,2,3].map(i=>getAttrs(c)['--energy-topology-l'+i+'-color']);
const label=(c,i)=>c._topologyLayout.nodes['load_l'+i]?.[2];
const read=(c,id)=>c.nodes[id].querySelector('.power').textContent;
const symbol=(i)=>C['l'+i];
const edge=(c,id)=>c.q('[data-flow="'+id+'"]').querySelector('.edge');
const particle=(c,id)=>c.q('[data-flow="'+id+'"]').querySelector('.particle');
function make(opts={},cfgOverride={}){
 const o={...base,phase:'3',phaseMonitoring:'all',phaseNaming:'iec',scenario:'day',theme:'light',...opts};
 const f=window.LabFixtures.create(o);Date.now=()=>f.now;
 const c=newCard();c.updateHomeColor=P.updateHomeColor;c.setConfig({...f.cfg,...cfgOverride});c.hass={...f.hass,themes:{darkMode:o.theme==='dark'}};
 return {c,f,o};
}
const expectPalette=(c,p,theme)=>assert.deepEqual(phaseAttrs(c),palettes[p].map(k=>shades[k][theme==='dark'?1:0]));
test('exactly six named presets, UK/EU default, no separate obsolete default',()=>{
 assert.equal(DEFAULT_PHASE_COLOURS,'brown_black_grey');assert.deepEqual(plain(PHASE_COLOURS),palettes);
 assert.equal(normalizeConfig(cfgBase).phase_colours,DEFAULT_PHASE_COLOURS);
 assert.equal(normalizeConfig({...cfgBase,phase_colours:undefined}).phase_colours,DEFAULT_PHASE_COLOURS);
 for(const v of ['default','custom','not_known','__proto__',null,true,1,[],['brown_black_grey'],{l1:'red'},''])assert.throws(()=>normalizeConfig({...cfgBase,phase_colours:v}),/phase_colours/);
});
test('original brown restored; shared theme-aware black in all regional schemes',()=>{
 for(const p of Object.keys(palettes))for(const dark of [false,true]){
  const actual=plain(phaseColours(p,dark)),expected=palettes[p].map(k=>shades[k][dark?1:0]);assert.deepEqual(actual,expected);
 }
 assert.equal(phaseColours(DEFAULT_PHASE_COLOURS,false)[0],'#795548');
 const light=phaseColours(DEFAULT_PHASE_COLOURS,false),dark=phaseColours(DEFAULT_PHASE_COLOURS,true);
 assert.notEqual(light[1],light[2]);assert.notEqual(dark[1],dark[2]);
});
test('proposed active foregrounds meet 4.5:1 on the two Lab themes',()=>{
 const lum=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
 for(const [mode,theme,primary] of [[false,'#FFFFFF','#212121'],[true,'#1C1C1C','#E1E1E1']])for(const p of Object.keys(palettes))for(let col of phaseColours(p,mode)){
  if(col.startsWith('var('))col=primary;const pair=[lum(col),lum(theme)].sort((a,b)=>a-b);assert((pair[1]+.05)/(pair[0]+.05)>=4.5,p+' '+col);
 }
});
for(const p of Object.keys(palettes))for(const theme of ['light','dark'])for(const phase of ['2','3'])for(const naming of Object.keys(labels))test([p,theme,phase,naming].join(' / '),()=>{
 const x=make({phase,theme,phaseColours:p,phaseNaming:naming}),{c,f,o}=x,mon=monitoring[phase].all;
 expectPalette(c,p,theme);assert.equal(c.cfg.phase_colours,p);geometry(c,o,mon);live(c,f,o,mon);
 const layout=JSON.stringify(c._topologyLayout),home=JSON.stringify(c.powerSpec('home'));
 const homeColour=theme==='dark'?'#C4C4C4':'#555555';assert.equal(getAttrs(c)['--energy-topology-home-color'],homeColour);
 for(let i=1;i<=+phase;i++){
  const id='load_l'+i,n=c.nodes[id];assert.equal(label(c,i),labels[naming][i-1]);
  assert.equal(n.attrs['--circle-quality'],symbol(i));assert.equal(n.attrs['--reading-color'],symbol(i));
  assert.equal(edge(c,id).attrs.stroke,symbol(i));assert.equal(particle(c,id).style.display,'');
  assert.equal(n.gauge[0][1],'l'+i);
 }if(phase==='2')assert(!c.nodes.load_l3);
 today(c,f,o,mon);expectPalette(c,p,theme);assert.equal(JSON.stringify(c._topologyLayout),layout);assert.equal(JSON.stringify(c.powerSpec('home')),home);
 for(let i=1;i<=+phase;i++){const id='load_l'+i;assert.equal(edge(c,id).attrs.stroke,symbol(i));assert.equal(particle(c,id).style.display,'none');assert.equal(c.nodes[id].attrs['--reading-color'],symbol(i));}
 assert.equal(getAttrs(c)['--energy-topology-home-color'],homeColour);
});
for(const p of Object.keys(palettes))test(p+' partial, unavailable, zero and aggregate preserve existing treatment',()=>{
 const partial=make({phaseColours:p,phaseMonitoring:'outer'}),c=partial.c;
 expectPalette(c,p,'light');assert.equal(read(c,'load_l2'),'N/A');assert.equal(c.nodes.load_l2.attrs['--circle-quality'],C.idle);assert.equal(edge(c,'load_l2').attrs.stroke,C.idle);assert.equal(particle(c,'load_l2').style.display,'none');assert.equal(c.nodes.load_l3.attrs['--reading-color'],symbol(3));
 c.view='today';c.update();assert.equal(read(c,'load_l2'),'N/A');
 const fault=make({phaseColours:p,availability:'phase-unavailable'}).c;
 assert.equal(read(fault,'load_l2'),'—');assert.equal(fault.nodes.load_l2.attrs['--circle-quality'],C.idle);assert.equal(edge(fault,'load_l2').attrs.stroke,C.idle);assert.equal(particle(fault,'load_l2').style.display,'none');
 const zero=make({phase:'2',phaseColours:p,scenario:'phase-zero'}).c;assert.equal(read(zero,'load_l2'),'0 W');assert.equal(zero.nodes.load_l2.attrs['--circle-quality'],C.idle);assert.equal(edge(zero,'load_l2').attrs.stroke,C.idle);
 const agg=make({phaseColours:p,phaseMonitoring:'none'}).c;assert(!agg._topologyLayout.phase);assert(!agg.nodes.load_l1);assert(phaseAttrs(agg).every(v=>v===undefined));
 const single=make({phaseColours:p,phase:'1'}).c;assert(!single.nodes.load_l1);assert(phaseAttrs(single).every(v=>v===undefined));
});
test('theme switches on same card; fallback inference for old HA theme data',()=>{
 const {c,f}=make({phaseColours:'yellow_green_red'});expectPalette(c,'yellow_green_red','light');const nodes=c.nodes,layout=c._topologyLayout;
 c.hass={...f.hass,themes:{darkMode:true}};expectPalette(c,'yellow_green_red','dark');assert.equal(c.nodes,nodes);assert.equal(c._topologyLayout,layout);
 c.hass={...f.hass,themes:{darkMode:false}};expectPalette(c,'yellow_green_red','light');
 // Simulate a host without hass.themes.darkMode and check the existing inferred theme logic.
 c.q('ha-card').computedColor='rgb(225, 225, 225)';c.hass={...f.hass,themes:{}};expectPalette(c,'yellow_green_red','dark');
 c.q('ha-card').computedColor='rgb(33, 33, 33)';c.update();expectPalette(c,'yellow_green_red','light');
});
test('per-card scope, reconfiguration and independent naming',()=>{
 const a=make({phaseColours:'red_yellow_blue',phaseNaming:'abc'}).c,b=make({phaseColours:'black_red_blue',phaseNaming:'ryb',theme:'dark'}).c;
 expectPalette(a,'red_yellow_blue','light');expectPalette(b,'black_red_blue','dark');assert.equal(label(a,2),'B');assert.equal(label(b,2),'Y');
 a.setConfig({...a.cfg,phase_colours:'red_white_blue'});expectPalette(a,'red_white_blue','light');expectPalette(b,'black_red_blue','dark');assert.equal(label(a,2),'B');
 a.setConfig({...a.cfg,phase_colours:undefined});expectPalette(a,'brown_black_grey','light');
});
test('real ring paint and initial markup use the same local variables, common trunk unchanged',()=>{
 const {c}=make({phaseColours:'red_yellow_blue'});const el=c.nodes.load_l1,track=el.querySelector('.node-gauge circle'),arcs=[el.querySelector('arc1'),el.querySelector('arc2')];el.querySelectorAll=k=>k==='.node-gauge .arc'?arcs:[];
 P.paintGauge.call(c,el,[[.46,'l1']]);assert.equal(arcs[0].attrs.stroke,symbol(1));assert(track.attrs.stroke.includes(symbol(1)));
 c.shadowRoot.querySelectorAll=()=>[];c.bindViewport=()=>{};production.EnergyTopologyCard.prototype.build.call(c);
 const html=c.shadowRoot.innerHTML;
 for(let i=1;i<=3;i++){const part=html.split('data-flow="load_l'+i+'"')[1].split('</g>')[0];assert(part.includes('stroke="'+symbol(i)+'"'));assert(part.includes('fill="'+symbol(i)+'"'));}
 assert(html.includes('id="phase-trunk"')&&html.includes('id="phase-bus"'));assert(html.includes('fill="var(--primary-text-color,#555)"'));assert(html.includes('stroke="'+C.idle+'"'));
});
test('Lab YAML emits non-default preset only for multiphase; no production global CSS modifications',()=>{
 for(const p of Object.keys(palettes)){
  const f=window.LabFixtures.create({...base,phase:'3',phaseColours:p});
  assert.equal(f.cfg.phase_colours,p===DEFAULT_PHASE_COLOURS?undefined:p);
  if(p!==DEFAULT_PHASE_COLOURS)assert(window.LabFixtures.yaml(f.cfg).includes('phase_colours: '+p));
 }
 assert.equal(window.LabFixtures.create({...base,phase:'1',phaseColours:'red_yellow_blue'}).cfg.phase_colours,undefined);
 assert(!source.includes('document.body.style.setProperty'));assert(!source.includes('document.documentElement.style.setProperty'));
});
test('Lab Grid idle time handler retained and physically balanced fixture',()=>{
 const lab=fs.readFileSync(__dirname+'/lab.js','utf8');assert(lab.includes("'grid-idle':'13:30'"));
 const f=window.LabFixtures.create({...base,scenario:'grid-idle'});assert(Math.abs(Number(f.states['sensor.demo_grid_power'].state))<1e-7);
});
let pass=0,fail=0;try{for(const [n,f] of tests){try{f();pass++;console.log('PASS '+n);}catch(e){fail++;console.error('FAIL '+n+' '+e.stack);}}}finally{Date.now=current;}
console.log('Phase colour presets: '+pass+' passed, '+fail+' failed.');if(fail)process.exitCode=1;
