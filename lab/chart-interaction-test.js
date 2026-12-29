// Actual standalone/native renderer + deterministic DOM doubles; no browser claim.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const {newCard,EnergyTopologyCard,production}=require('./combined-matrix-test.js'),P=EnergyTopologyCard.prototype;
const {bindChartInteraction,chartInspector,captureChartFocus,restoreChartFocus,costChart,costGeometry,costPresentation,costTimeLabels}=production;
const tests=[],test=(name,fn)=>tests.push([name,fn]),old=Date.now;
function fixture(file,stop,exports){
 const filename=path.join(__dirname,file),raw=fs.readFileSync(filename,'utf8'),i=raw.indexOf(stop);assert(i>0);
 const m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(__dirname);m._compile(raw.slice(0,i)+'\nmodule.exports={'+exports+'};',filename);return m.exports;
}
const key=k=>({key:k,preventDefault(){}}),touch=(x,y,id=1,primary=true)=>({pointerType:'touch',clientX:x,clientY:y,pointerId:id,isPrimary:primary});
function el(dataset={},shadow){
 return {dataset,attrs:{},focuses:0,setAttribute(k,v){this.attrs[k]=String(v);},removeAttribute(k){delete this.attrs[k];},hasAttribute(k){return Object.hasOwn(this.attrs,k);},focus(o){assert.equal(o.preventScroll,true);this.focuses++;if(shadow)shadow.activeElement=this;}};
}
function chart(dataset={},shadow,width=350){
 const x=el(dataset,shadow),markers={};
 Object.assign(x,{markers,querySelector:k=>markers[k]??=(el()),getBoundingClientRect:()=>({left:0,width}),captured:null,setPointerCapture(id){this.captured=id;},hasPointerCapture(id){return this.captured===id;},releasePointerCapture(){this.captured=null;}});
 return x;
}
function setup(kind='tariff',n=5,start=2){
 const shadow={},svg=chart({},shadow),prev=el({chartStep:kind+'-prev'},shadow),next=el({chartStep:kind+'-next'},shadow),root={querySelector:k=>k.includes('-prev')?prev:next};
 let index=start;
 const bind=()=>bindChartInteraction(svg,root,kind,n,()=>index,e=>Math.floor(e.clientX/10),i=>index=i);bind();
 return {svg,prev,next,bind,get index(){return index;}};
}
for(const kind of ['tariff','export','history','power','schedule'])test(kind+' moves one actual row/window, bounds are guarded',()=>{
 const x=setup(kind);x.prev.onclick();assert.equal(x.index,1);x.svg.onkeydown(key('ArrowLeft'));assert.equal(x.index,0);assert.equal(x.prev.attrs['aria-disabled'],'true');x.prev.onclick();assert.equal(x.index,0);
 for(let i=0;i<6;i++)x.next.onclick();assert.equal(x.index,4);assert.equal(x.next.attrs['aria-disabled'],'true');x.svg.onkeydown(key('ArrowRight'));assert.equal(x.index,4);x.svg.onkeydown(key('Tab'));assert.equal(x.index,4);
 const h=chartInspector(kind,'<div></div>',5);assert(h.includes('data-chart-step="'+kind+'-prev"'));assert(h.includes('aria-label="Previous '));assert(h.includes('type="button"'));assert.equal(chartInspector(kind,'<div></div>',1),'<div></div>');
});
test('mouse hover and mouse click select immediately',()=>{const x=setup();x.svg.onpointermove({pointerType:'mouse',clientX:12});assert.equal(x.index,1);x.svg.onpointerdown({pointerType:'mouse',clientX:38,button:0});assert.equal(x.index,3);});
test('tap deferred, vertical gesture leaves existing selection intact',()=>{const x=setup();x.svg.onpointerdown(touch(2,10));assert.equal(x.index,2);x.svg.onpointermove(touch(3,30));x.svg.onpointerup(touch(3,30));assert.equal(x.index,2);x.svg.onpointerdown(touch(42,10));assert.equal(x.index,2);x.svg.onpointerup(touch(42,10));assert.equal(x.index,4);});
test('horizontal drag, rebinding same SVG, cancellation and release',()=>{const x=setup();x.svg.onpointerdown(touch(20,10));x.svg.onpointermove(touch(33,11));assert.equal(x.index,3);assert.equal(x.svg.captured,1);x.bind();x.svg.onpointermove(touch(44,12));assert.equal(x.index,4);x.svg.onpointercancel(touch(44,12));assert.equal(x.svg.captured,null);x.svg.onpointermove(touch(3,12));assert.equal(x.index,4);});
test('multi-touch and uncommitted cancellation do not select',()=>{const x=setup();x.svg.onpointerdown(touch(2,10));x.svg.onpointerdown(touch(35,10,2,false));x.svg.onpointerup(touch(2,10));assert.equal(x.index,2);x.svg.onpointerdown(touch(43,10));x.svg.onpointercancel(touch(43,12));x.svg.onpointerup(touch(43,12));assert.equal(x.index,2);});
test('focus stable identity and no steal when focus moves elsewhere',()=>{const shadow={},a=el({chartStep:'tariff-next'},shadow),b=el({chartStep:'tariff-next'},shadow),unrelated=el({},shadow),root={contains:e=>e===a,querySelector:k=>k==='[data-chart-step="tariff-next"]'?b:null};shadow.activeElement=a;const saved=captureChartFocus(root,shadow);shadow.activeElement=null;restoreChartFocus(root,shadow,saved);assert.equal(shadow.activeElement,b);assert.equal(b.focuses,1);shadow.activeElement=unrelated;restoreChartFocus(root,shadow,saved);assert.equal(shadow.activeElement,unrelated);assert.equal(b.focuses,1);});
test('overlay exactly tracks real mixed-width intervals and not history',()=>{
 const Q=900000,a=Date.parse('2026-06-15T00:00Z'),rows=[{a,b:a+Q,rate:.2},{a:a+Q,b:a+3*Q,rate:.1},{a:a+3*Q,b:a+7*Q,rate:null}],width=350,geo=costGeometry(rows,36,width-28,true),opt={width,tariff:true,now:a,selected:1,format:costTimeLabels('UTC').tm,presentation:costPresentation('GBP',.05)};
 const html=costChart(rows,opt),m=html.match(/class="tariff-selection-marker" x="([^"]+)" y="[^"]+" width="([^"]+)"/);assert(m);assert(Math.abs(+m[1]-geo.left(1))<1e-8);assert(Math.abs(+m[2]-geo.span(1))<1e-8);assert(html.indexOf('tariff-selection-marker')>html.indexOf('cost-selection'));assert(!costChart([{t:a,imp:1,exp:0}],{...opt,tariff:false,selected:0}).includes('tariff-selection-marker'));
});
// The DOM double models element replacement and focus loss at innerHTML writes.
function mount(root,shadow,width=350){
 let markup='',nodes={},charts={},inspects={},buttons={},single=null;root.clientWidth=width;
 Object.defineProperty(root,'innerHTML',{configurable:true,get:()=>markup,set:h=>{
  if(root.contains(shadow.activeElement))shadow.activeElement=null;
  markup=h;nodes={};charts={};inspects={};buttons={};single=null;
  for(const m of h.matchAll(/data-chart="([^"]+)" data-left="([^"]+)" data-step="([^"]+)" data-count="([^"]+)"/g)){
   const v=chart({chart:m[1],left:m[2],step:m[3],count:m[4]},shadow,width-20);charts[m[1]]=v;nodes['[data-chart="'+m[1]+'"]']=v;
  }
  for(const m of h.matchAll(/data-chart-focus="(power|schedule)"/g)){single=chart({chartFocus:m[1]},shadow,width);nodes['[data-chart-focus="'+m[1]+'"]']=single;}
  for(const m of h.matchAll(/data-chart-step="([^"]+)"/g)){const b=el({chartStep:m[1]},shadow);nodes['[data-chart-step="'+m[1]+'"]']=b;buttons[m[1]]=b;}
  for(const m of h.matchAll(/data-inspect="([^"]+)"/g)){inspects[m[1]]={innerHTML:''};nodes['[data-inspect="'+m[1]+'"]']=inspects[m[1]];}
  for(const m of h.matchAll(/class="cost-inspect (power|schedule)-inspect"/g)){inspects[m[1]]={innerHTML:'',classList:{toggle(){}}};nodes['.'+m[1]+'-inspect']=inspects[m[1]];}
 }});
 root.contains=e=>Object.values(nodes).includes(e)&&e!=null;
 root.querySelector=k=>k==='svg'?single:nodes[k]??null;
 root.querySelectorAll=k=>k==='[data-chart]'?Object.values(charts):[];
 return {root,get charts(){return charts},get buttons(){return buttons},get inspects(){return inspects},get single(){return single}};
}
test('production import/export: independent nav, marker updates, button and SVG focus survive refresh',async()=>{
 const {make,settle}=fixture('export-tariff-test.js','const tests=[],test=','make,settle');const x=make();await settle(x);const c=x.c,p=mount(x.panel,c.shadowRoot,380);x.panel._html=null;c.updateCosts();
 let imp=c._costSlot,exp=c._costExportSlot;
 const next=p.buttons['tariff-next'];assert(next);next.focus({preventScroll:true});next.onclick();assert.equal(c._costSlot,imp+1);assert.equal(c._costExportSlot,exp);
 const marker=p.charts.tariff.markers['.tariff-selection-marker'];assert(Number.isFinite(+marker.attrs.x));assert(+marker.attrs.width>0);
 c.updateCosts();assert.notEqual(p.buttons['tariff-next'],next);assert.equal(c.shadowRoot.activeElement,p.buttons['tariff-next']);assert.equal(c._costSlot,imp+1);
 const svg=p.charts.export;svg.focus({preventScroll:true});svg.onkeydown(key('ArrowLeft'));assert.equal(c._costExportSlot,exp-1);assert.equal(c._costSlot,imp+1);c.updateCosts();assert.notEqual(p.charts.export,svg);assert.equal(c.shadowRoot.activeElement,p.charts.export);
});
test('production history: daily step controls and focus after rebuild',async()=>{
 Date.now=()=>Date.parse('2026-06-15T13:30:00Z');const {create}=fixture('cost-history-selector-test.js','const graph=','create');const x=await create(),c=x.c,p=mount(x.panel,c.shadowRoot,720);x.panel._html=null;c.updateCosts();
 const prev=p.buttons['history-prev'],index=c._costHist;assert(prev);prev.focus({preventScroll:true});prev.onclick();assert.equal(c._costHist,index-1);c.updateCosts();assert.equal(c.shadowRoot.activeElement,p.buttons['history-prev']);assert(p.inspects.history.innerHTML.includes('Import'));
});
test('production five-minute power: exact interval step, selection and focus after 30s refresh',()=>{
 let now=Date.parse('2026-06-15T13:30:00Z');Date.now=()=>now;
 const c=newCard();c.setConfig({entities:{grid_power:'sensor.grid',house_load:'sensor.home'}});c.hass={states:{'sensor.grid':{state:'120',attributes:{unit_of_measurement:'W'}},'sensor.home':{state:'500',attributes:{unit_of_measurement:'W'}}},config:{time_zone:'UTC',currency:'GBP'}};
 const day=Date.parse('2026-06-15T00:00:00Z'),h=mount({},c.shadowRoot),panel={querySelector:()=>h.root};c.powerHistory=spec=>({day,until:now,points:new Map(spec.ids.map(id=>[id,[[day,.5]]]))});
 P.powerDetails.call(c,panel,'home');const prev=h.buttons['power-prev'];prev.focus({preventScroll:true});prev.onclick();assert(h.inspects.power.innerHTML.includes('13:25–13:30'));const selection=c._powerSelected;now+=30000;P.powerDetails.call(c,panel,'home');assert.equal(c._powerSelected,selection);assert.equal(c.shadowRoot.activeElement,h.buttons['power-prev']);assert.notEqual(h.buttons['power-prev'],prev);
});
test('production schedule: next window, no invented gap action; minute refresh retains focus',()=>{
 const {create}=fixture('schedule-rate-test.js','let pass=0,fail=0;','create');const c=create(),h=mount({},c.shadowRoot),p={querySelector:()=>h.root,querySelectorAll:()=>[]};P.scheduleTimeline.call(c,p);
 const next=h.buttons['schedule-next'];next.focus({preventScroll:true});next.onclick();assert.equal(c._scheduleSelected.kind,'export');const selected=c._scheduleSelected.a;assert(h.inspects.schedule.innerHTML.includes('Export rate'));
 const now=Date.now();Date.now=()=>now+60000;P.scheduleTimeline.call(c,p);assert.equal(c._scheduleSelected.a,selected);assert.equal(c.shadowRoot.activeElement,h.buttons['schedule-next']);
});
(async()=>{let pass=0,fail=0;for(const [name,fn] of tests){try{await fn();pass++;console.log('PASS '+name);}catch(e){fail++;console.error('FAIL '+name,e.stack);}finally{Date.now=old;}}console.log('Chart interaction:',pass,'passed,',fail,'failed.');if(fail)process.exitCode=1;})();
