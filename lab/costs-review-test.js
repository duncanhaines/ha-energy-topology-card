'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const {EnergyTopologyCard,newCard,representative}=require('./combined-matrix-test.js');
const {oldCosts,oldInteraction,chartAxisProjection}=require('./costs-presentation-normalize.cjs');
const P=EnergyTopologyCard.prototype;
const approvedHtml=fs.readFileSync(path.join(__dirname,'approved-v0.9b-costs-review-r6.html'),'utf8');
const script=approvedHtml.match(/<script>([\s\S]+)<\/script>/)[1],i=script.indexOf('  // tmp/v09b-mockup/browser.mjs');
assert(i>0);
const box={};vm.createContext(box);
vm.runInContext(script.slice(0,i)+'globalThis.api={createContext,scenarios,fixtures};\n})();',box);
const {createContext,scenarios,fixtures}=box.api;
function mount(width){
 let markup='';const inspects={},charts={},buttons={};
 const p={clientWidth:width,getRootNode:()=>({activeElement:null}),querySelector(k){const m=k.match(/^\[data-(chart|inspect)="([^"]+)"\]$/);return m?(m[1]==='chart'?charts[m[2]]:inspects[m[2]]):null;},querySelectorAll(k){return k==='[data-chart]'?Object.values(charts):k==='[data-cost-day]'?Object.values(buttons):[];}};
 Object.defineProperty(p,'innerHTML',{get:()=>markup,set(h){markup=h;
 for(const m of h.matchAll(/data-inspect="([^"]+)"/g))inspects[m[1]]={innerHTML:''};
 for(const m of h.matchAll(/data-chart="([^"]+)" data-left="([^"]+)" data-step="([^"]+)" data-count="([^"]+)"/g)){const marker={setAttribute(){}};charts[m[1]]={dataset:{chart:m[1],left:m[2],step:m[3],count:m[4]},querySelector:()=>marker,removeAttribute(){},setAttribute(){},getBoundingClientRect:()=>({left:0,width})};}
 for(const m of h.matchAll(/data-cost-day="([^"]+)"/g))buttons[m[1]]={dataset:{costDay:m[1]}};
 }});
 return {p,get markup(){return markup},inspects,charts,buttons};
}
function capture(s,mode,dark,width,modify){
 const m=mount(width),ctx=createContext(m.p,s,mode,dark);
 const now=fixtures(s).now;
 if(mode==='production'){
  ctx.update=()=>{const original=Date.now;try{Date.now=()=>now;P.updateCosts.call(ctx);}finally{Date.now=original;}};
  if(modify)modify(ctx,now);
 }
 ctx.update();return {...m,get markup(){return m.markup},ctx};
}
const normalizeDark=h=>oldInteraction(h).replace('<div class="cost-negative-credit" style="--negative-credit-color:#8bb6f0">','<div class="cost-negative-credit">');
const credits=h=>h.includes('class="cost-negative-credit"');
const creditText=h=>h.match(/<div class="cost-negative-credit"[^>]*>[\s\S]*?<\/div><\/div>/)?.[0]?.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const ids=new Set(['negative-net','mixed-positive','negative-day','independent-net','euro','import-only']);
let count=0;
for(const s of scenarios)for(const [dark,width] of [[false,710],[false,340],[true,340]]){
 const ref=capture(s,'spacious',dark,width),actual=capture(s,'production',dark,width),prior=capture(s,'current',dark,width);
 assert.equal(chartAxisProjection(normalizeDark(actual.markup)),chartAxisProjection(ref.markup),s.id+' approved r6 renderer markup');
 assert.equal(chartAxisProjection(oldCosts(actual.markup)),chartAxisProjection(prior.markup),s.id+' v0.9a original markup/data');
 assert.equal(actual.inspects.tariff.innerHTML,ref.inspects.tariff.innerHTML);
 assert.equal(credits(actual.markup),ids.has(s.id));
 if(dark&&ids.has(s.id))assert(actual.markup.includes('--negative-credit-color:#8bb6f0'));
 actual.charts.tariff.onkeydown({key:'ArrowRight',preventDefault(){}});ref.charts.tariff.onkeydown({key:'ArrowRight',preventDefault(){}});
 assert.equal(actual.inspects.tariff.innerHTML,ref.inspects.tariff.innerHTML);
 actual.buttons.tomorrow.onclick();ref.buttons.tomorrow.onclick();
 assert.equal(chartAxisProjection(normalizeDark(actual.markup)),chartAxisProjection(ref.markup));
 count++;
}
console.log('PASS:',count,'exact approved r6 renderer comparisons (11 scenarios, 3 theme/width combinations); prior underlying markup, tariff/history and inspectors unchanged.');
const s=scenarios[0],trial=(name,modify,check)=>{const h=capture(s,'production',false,710,modify).markup;check(h);console.log('PASS:',name);};
const amend=(ctx,fn)=>{const old=ctx.costModel;ctx.costModel=()=>{const model=old();fn(model);return model;};};
const noCredit=h=>assert(!credits(h),'unsupported forecast credit');
const yesCredit=h=>assert(credits(h),'missing forecast credit');
trial('forecast stale',(c,now)=>{const old=c.costForecast;c.costForecast=k=>k==='grid_import'?old(k).map(([t,v])=>[t-20*60000,v]):old(k);},noCredit);
trial('forecast starts after now',(c)=>{const old=c.costForecast;c.costForecast=k=>k==='grid_import'?[[old(k)[0][0]+60000,old(k)[0][1]],...old(k).slice(1)]:old(k);},noCredit);
trial('decreasing cumulative forecast',(c)=>{const old=c.costForecast;c.costForecast=k=>k==='grid_import'?old(k).map(([t,v],i)=>[t,i===8?0:v]):old(k);},noCredit);
trial('conflicting current scalar',(c,now)=>amend(c,m=>{m.import.current=.99;}),noCredit);
trial('conflicting published interval',(c,now)=>amend(c,m=>{m.import.conflicts=[{a:now+3600000,b:now+7200000}];}),noCredit);
trial('unverified assumed fallback is not explained',(c,now)=>{amend(c,m=>{m.import.intervals=m.import.intervals.filter(r=>r.a!==now+3600000);});c.costAssumedData=()=>({boundaries:[],rate:()=>-.08});},h=>{noCredit(h);assert(h.includes('Expected net cost'));});
trial('fixed verified negative rate',(c)=>amend(c,m=>{m.import.intervals=[];m.import.fixed=-.08;m.import.fixedConfigured=true;}),h=>{yesCredit(h);assert(creditText(h).includes('−£0.40'));});
trial('mixed 15/30 minute intervals preserve credit',(c)=>amend(c,m=>{m.import.intervals=m.import.intervals.flatMap((r,i)=>i%2?[{...r,b:(r.a+r.b)/2},{...r,a:(r.a+r.b)/2}]:[r]);}),h=>{yesCredit(h);assert(creditText(h).includes('−£0.32'));assert(creditText(h).includes('−£0.21'));});
trial('unavailable actual import',(c)=>amend(c,m=>{m.actual.import=null;}),noCredit);
trial('rounded-zero gross credit',(c)=>amend(c,m=>{m.import.intervals=m.import.intervals.map(r=>({...r,rate:r.rate<0?-.000001:r.rate}));}),noCredit);
trial('export-only availability',(c)=>amend(c,m=>{m.availability.hasImport=false;m.actual.import=null;}),h=>{noCredit(h);assert(!h.includes('aria-label="Net costs"'));});
const fixtureOptions={...representative.find(x=>x.id==='reference-full').options,predbat:true,predbatInstalled:true,costs:true,octopus:false,recorder:false,time:'13:45'};
const original=Date.now;
async function lab(){
 try{
  for(const mode of ['generic-negative-credit','generic-negative-offset','generic-negative-incomplete']){
   const f=window.LabFixtures.create({...fixtureOptions,integrationCase:mode,currency:'GBP'});Date.now=()=>f.now;
   const c=newCard();c.setConfig(f.cfg);c.hass=f.hass;c.view='costs';
   const p=c.q('.costs');p.clientWidth=710;p.querySelectorAll=()=>[];
   P.updateCosts.call(c);
   for(let n=0;n<100&&(c._costStatsToken||c._costRawToken||c._costExportRawToken);n++)await new Promise(r=>setTimeout(r,1));
   P.updateCosts.call(c);
   const h=p.innerHTML;
   if(mode.endsWith('incomplete'))noCredit(h);else{yesCredit(h);const amount=creditText(h);assert(amount.includes('Remaining import cost '+(mode.endsWith('credit')?'−£':'£')),amount);}
   console.log('PASS: actual Lab fixture '+mode,creditText(h)||'no credit');
  }
  const c=newCard();c.setConfig(window.LabFixtures.config(fixtureOptions));c.shadowRoot.querySelectorAll=()=>[];c.bindViewport=()=>{};P.build.call(c);
  const scoped=c.shadowRoot.innerHTML.match(/\/\* v0\.9b approved r6 Costs presentation start \*\/\n([\s\S]*?)\n\/\* v0\.9b approved r6 Costs presentation end \*\//)[1];
  const expected=approvedHtml.slice(approvedHtml.indexOf('.costs .cost-negative-credit{margin:14px'),approvedHtml.indexOf('/* Responsive to actual card width')).trim()+'\n'+approvedHtml.slice(approvedHtml.indexOf('/* r4: components -> net'),approvedHtml.indexOf('.mock-header{padding:12px')).trim();
  assert.equal(scoped,expected,'approved responsive CSS must match exactly');
  console.log('PASS: exact approved r6 responsive CSS; 11 forecast/evidence checks and 3 full Lab fixtures.');
 }finally{Date.now=original;}
}
lab().catch(e=>{console.error(e);process.exitCode=1});
