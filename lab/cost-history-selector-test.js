/* Exercise actual production cost HTML, chart scaling, filtering and event handlers.
   DOM doubles, not browser rendering. */
'use strict';
const assert=require('node:assert/strict');
const {newCard,representative}=require('./combined-matrix-test.js');
const D=86400000,day=Date.parse('2026-06-15T00:00Z'),now=day+13.5*3600000,iso=t=>new Date(t).toISOString();
const state=(v,u,attrs={})=>({state:String(v),attributes:{unit_of_measurement:u,...attrs},last_updated:iso(now)});
const config={entities:{grid_power:'sensor.grid',house_load:'sensor.home',solar_power:'sensor.solar'},cost_entities:{import_cost:'sensor.imp',export_credit:'sensor.exp',standing:'sensor.standing',today:'event.today',import_rate:'sensor.rate'},predbat:false,octopus:false};
const rates=Array.from({length:48},(_,i)=>({start:iso(day+i*1800000),end:iso(day+(i+1)*1800000),value_inc_vat:.28}));
const states={'sensor.grid':state(200,'W'),'sensor.home':state(1000,'W'),'sensor.solar':state(800,'W'),'sensor.imp':state(4,'GBP'),'sensor.exp':state(.2,'GBP'),'sensor.standing':state(.52,'GBP'),'event.today':state(iso(now),'',{rates}),'sensor.rate':state(.28,'GBP/kWh')};
const daily=(fn)=>Array.from({length:36},(_,i)=>({start:day-(36-i)*D,change:fn(i)}));
const imp=daily(i=>8+(i%5)*2),exp=daily(i=>.08+(i%5)*.03),standing=daily(()=>.52).map(r=>({...r,min:.52,max:.52,mean:.52}));
const standard={'sensor.imp':imp,'sensor.exp':exp,'sensor.standing':standing};
function connect(c){
 const panel=c.q('.costs');panel.clientWidth=720;
 let markup='',buttons=[],charts=[],targets={},focusCount=0;
 Object.defineProperty(panel,'innerHTML',{configurable:true,get:()=>markup,set:h=>{
  markup=h;targets={};buttons=Array.from(h.matchAll(/<button data-cost-(history|day)="([^"]+)" aria-pressed="(true|false)">/g),m=>{
   const kind=m[1],v=m[2];return {dataset:kind==='history'?{costHistory:v}:{costDay:v},kind,pressed:m[3],focus:()=>{c.shadowRoot.activeElement=buttons.find(b=>b.dataset.costHistory===v);focusCount++;}};
  });
  charts=Array.from(h.matchAll(/<svg class="cost-chart" data-chart="([^"]+)" data-left="([^"]+)" data-step="([^"]+)" data-count="([^"]+)"/g),m=>{
   const marker={x:null,setAttribute:(k,v)=>{marker[k]=v;}};
   return {dataset:{chart:m[1],left:m[2],step:m[3],count:m[4]},getBoundingClientRect:()=>({width:700,left:0}),querySelector:()=>marker,marker,setAttribute:()=>{},removeAttribute:()=>{},setPointerCapture:()=>{}};
  });
 }});
 panel.querySelectorAll=k=>k==='[data-chart]'?charts:k==='[data-cost-history]'?buttons.filter(b=>b.kind==='history'):k==='[data-cost-day]'?buttons.filter(b=>b.kind==='day'):[];
 panel.querySelector=k=>{const b=k.match(/^\[data-cost-history="(.*)"\]$/),ch=k.match(/^\[data-chart="(.*)"\]$/),t=k.match(/^\[data-inspect="(.*)"\]$/);return b?buttons.find(v=>v.dataset.costHistory===b[1]):ch?charts.find(v=>v.dataset.chart===ch[1]):t&&(markup.includes('data-inspect="'+t[1]+'"'))?(targets[t[1]]??={innerHTML:''}):null;};
 return {panel,button:m=>buttons.find(b=>b.dataset.costHistory===m),chart:kind=>charts.find(b=>b.dataset.chart===kind),inspector:()=>targets.history?.innerHTML||'',focusCount:()=>focusCount};
}
async function settle(c){for(let i=0;i<100&&(c._costStatsToken||c._costRawToken||c._costExportRawToken);i++)await new Promise(r=>setTimeout(r,1));assert(!c._costStatsToken&&!c._costRawToken&&!c._costExportRawToken);}
async function create(stats=standard,cfg=config,hass=null){
 const c=newCard(),req=[];c.setConfig(cfg);const x=connect(c);c.view='costs';
 c.hass=hass||{states:structuredClone(states),config:{time_zone:'UTC'},callWS:async q=>{req.push(q);return Object.fromEntries(q.statistic_ids.filter(id=>stats[id]).map(id=>[id,stats[id]]));}};
 await settle(c);c.update();return {...x,c,req};
}
const graph=(x,kind='history')=>x.panel.innerHTML.match(new RegExp('<svg class="cost-chart" data-chart="'+kind+'"[\\s\\S]*?<\\/svg>'))?.[0]||'';
const present=(s,...words)=>words.forEach(w=>assert(s.includes(w),'missing '+w));
const absent=(s,...words)=>words.forEach(w=>assert(!s.includes(w),'unexpected '+w));
const importColor='var(--energy-grid-consumption-color,#488fc2)',exportColor='var(--energy-grid-return-color,#8359bb)';
function bars(s,color){return Array.from(s.matchAll(/<rect [^>]*height="([^"]+)"[^>]*fill="([^"]+)"/g),m=>({height:Number(m[1]),color:m[2]})).filter(r=>r.color===color).map(r=>r.height);}
function switchTo(x,m){assert(x.button(m),m+' button absent');x.button(m).onclick();assert.equal(x.button(m).pressed,'true');}
const cases=[];const test=(name,fn)=>cases.push([name,fn]);
test('combined default, overall totals, tariff unaffected',async()=>{const x=await create();assert.equal(x.button('combined').pressed,'true');assert.equal(x.button('import').pressed,'false');assert.equal(x.button('export').pressed,'false');const h=graph(x);assert.equal(bars(h,importColor).length,30);assert.equal(bars(h,exportColor).length,30);present(h,'#286fa8','#76439f','Daily energy costs');present(x.inspector(),'Import','Export credit','net');present(x.panel.innerHTML,'Net energy cost','Excludes £15.60 standing charges');assert(graph(x,'tariff'));});
test('export history isolated and genuinely rescaled',async()=>{const x=await create(),both=graph(x),tariff=graph(x,'tariff'),totals=x.panel.innerHTML.slice(0,x.panel.innerHTML.indexOf('<div class="cost-day" role="group" aria-label="Cost history view">'));switchTo(x,'export');const h=graph(x);assert.equal(bars(h,importColor).length,0);assert.equal(bars(h,exportColor).length,30);present(h,'#76439f','Daily export credits');absent(h,'#286fa8');assert(Math.max(...bars(h,exportColor))>10*Math.max(...bars(both,exportColor)),'export bar scale not expanded');present(x.inspector(),'Export credit','−£0.08');absent(x.inspector(),'>Import<',' net');assert.equal(graph(x,'tariff'),tariff);assert(x.panel.innerHTML.startsWith(totals));});
test('import isolated and no export trace or per-day net',async()=>{const x=await create();switchTo(x,'import');const h=graph(x);assert.equal(bars(h,importColor).length,30);assert.equal(bars(h,exportColor).length,0);present(h,'#286fa8','Daily import costs');absent(h,'#76439f');present(x.inspector(),'Import','£8.00');absent(x.inspector(),'Export credit',' net');});
test('select a previous day, keep that date and keyboard focus through all modes',async()=>{const x=await create();let prevented=false;x.chart('history').onkeydown({key:'ArrowLeft',preventDefault:()=>{prevented=true;}});assert(prevented);assert.equal(x.c._costHist,28);present(x.inspector(),'13 Jun');x.button('export').focus();const n=x.focusCount();switchTo(x,'export');assert(x.focusCount()>n);assert.equal(x.c.shadowRoot.activeElement,x.button('export'));present(x.inspector(),'13 Jun','−£0.20');assert.equal(x.c._costHist,28);switchTo(x,'import');present(x.inspector(),'13 Jun','£16.00');switchTo(x,'combined');present(x.inspector(),'13 Jun','£16.00','−£0.20');});
test('pointer selection and chart marker remain in selected mode',async()=>{const x=await create();switchTo(x,'export');const svg=x.chart('history'),idx=10,xx=+svg.dataset.left+(idx+.5)*+svg.dataset.step;svg.onpointermove({pointerType:'mouse',clientX:xx});assert.equal(x.c._costHist,idx);assert.equal(+svg.marker.x,+svg.dataset.left+idx*+svg.dataset.step);present(x.inspector(),'Export credit');absent(x.inspector(),' net','>Import<');switchTo(x,'combined');assert.equal(x.c._costHist,idx);});
test('toggle and unrelated live state updates reuse history requests, switching Live & Costs retains mode',async()=>{const x=await create(),n=x.req.length;switchTo(x,'export');x.c.update();x.c.view='live';x.c.update();x.c.view='costs';x.c.update();assert.equal(x.button('export').pressed,'true');assert.equal(x.req.length,n);switchTo(x,'import');switchTo(x,'combined');assert.equal(x.req.length,n);});
test('only import mapped, selector hidden',async()=>{const {export_credit,...cost_entities}=config.cost_entities;const x=await create(standard,{...config,cost_entities});assert(!x.button('combined'));assert.equal(bars(graph(x),importColor).length,30);assert.equal(bars(graph(x),exportColor).length,0);present(x.inspector(),'Import');absent(x.inspector(),'Export credit');});
test('only export mapped, selector hidden',async()=>{const {import_cost,...cost_entities}=config.cost_entities;const x=await create(standard,{...config,cost_entities});assert(!x.button('combined'));assert.equal(bars(graph(x),exportColor).length,30);assert.equal(bars(graph(x),importColor).length,0);present(x.inspector(),'Export credit');absent(x.inspector(),'Import',' net');});
test('both mapped but only import history, no unavailable mode or fabricated export',async()=>{const x=await create({'sensor.imp':imp});assert(!x.button('combined'));assert.equal(bars(graph(x),exportColor).length,0);present(x.inspector(),'Export credit','—');});
test('both mapped but only export history, no unavailable mode',async()=>{const x=await create({'sensor.exp':exp});assert(!x.button('combined'));assert.equal(bars(graph(x),importColor).length,0);present(x.inspector(),'Import','—');});
test('no recorded history => compact unavailable state, no chart or selector',async()=>{const x=await create({});assert(!x.button('combined'));assert(!graph(x));present(x.panel.innerHTML,'Historical cost data unavailable');});
test('actual zero is available and gets selectable mode',async()=>{const x=await create({...standard,'sensor.exp':daily(()=>0)});assert(x.button('combined'));switchTo(x,'export');assert.equal(bars(graph(x),exportColor).length,30);present(x.inspector(),'£0.00');});
test('negative import and export values retain signs; no cross-direction bars',async()=>{const x=await create({...standard,'sensor.imp':daily(()=>-.5),'sensor.exp':daily(()=>-.2)});switchTo(x,'import');present(x.inspector(),'−£0.50');switchTo(x,'export');present(x.inspector(),'£0.20');assert.equal(bars(graph(x),importColor).length,0);});
test('partial data: mode-specific coverage and missing selected day not zero',async()=>{const partial=exp.filter((_,i)=>i<35&&i%2===0),x=await create({...standard,'sensor.exp':partial});present(x.panel.innerHTML,'15/30 complete days');switchTo(x,'export');present(x.panel.innerHTML,'15/30 days with export cost history');present(x.inspector(),'—');switchTo(x,'import');absent(x.panel.innerHTML,'15/30');});
test('loss and recovery of selected direction: fallback visible then selection restored',async()=>{const x=await create();switchTo(x,'export');x.c._costStats={'sensor.imp':imp};x.c.update();assert(!x.button('export'));assert.equal(bars(graph(x),importColor).length,30);x.c._costStats=standard;x.c.update();assert.equal(x.button('export').pressed,'true');});
test('reconfigure resets to Combined without stale modes',async()=>{const x=await create();switchTo(x,'export');x.c.setConfig(config);const y=connect(x.c);x.c.view='costs';x.c.update();await settle(x.c);x.c.update();assert.equal(y.button('combined').pressed,'true');});
test('real Lab fixture: Combined default, export-only zoom and one-direction Lab availability',async()=>{const full={...representative.find(x=>x.id==='reference-full').options,predbat:true,predbatInstalled:true,octopus:true,octopusInstalled:true,costs:true};for(const integrationCase of ['normal','import-cost-only','export-cost-only']){const f=window.LabFixtures.create({...full,integrationCase}),x=await create({},f.cfg,f.hass);assert(graph(x));assert.equal(!!x.button('combined'),integrationCase==='normal');if(integrationCase==='normal'){const h=graph(x);switchTo(x,'export');assert(Math.max(...bars(graph(x),exportColor))>Math.max(...bars(h,exportColor)));}}});
(async()=>{const old=Date.now;Date.now=()=>now;let pass=0,fail=0;try{for(const [n,fn] of cases){try{await fn();pass++;console.log('PASS',n);}catch(e){fail++;console.error('FAIL',n,e.stack);}}}finally{Date.now=old;}console.log('Cost history selector:',pass,'passed,',fail,'failed');if(fail)process.exitCode=1;})();
