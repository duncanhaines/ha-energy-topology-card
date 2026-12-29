'use strict';
const assert=require('node:assert/strict');
const {newCard,EnergyTopologyCard,production}=require('./combined-matrix-test.js'),P=EnergyTopologyCard.prototype;
const {costChart,costGeometry,costTimeLabels,costPresentation,exportCostPresentation,timeAxis,historyAxis,scheduleRangeLabel,bindChartInteraction}=production;
const H=3600000,Q=900000,M=60000,day=Date.parse('2026-06-15T00:00Z'),labels=costTimeLabels('UTC');
const tests=[],test=(n,f)=>tests.push([n,f]),old=Date.now;
const width=s=>[...s].reduce((n,c)=>n+(c===':'?3:5.4),0);
const ticks=h=>[...h.matchAll(/<text class="time-axis-label" x="([^"]+)" y="[^"]+" text-anchor="([^"]+)">([^<]+)<\/text>/g)].map(m=>({x:+m[1],anchor:m[2],label:m[3]}));
function noOverlap(list,w){let last=-Infinity;for(const v of list){const len=width(v.label),left=v.x-(v.anchor==='middle'?len/2:v.anchor==='end'?len:0),right=left+len;assert(left>=-.01&&right<=w+.01,JSON.stringify({v,w,left,right}));assert(left>=last+4-.01,JSON.stringify({v,last,left}));last=right;}}
const span=(a,b)=>Array.from({length:(b-a)/Q},(_,i)=>({a:a+i*Q,b:a+(i+1)*Q,rate:i%6===0?-.12:.22,actual:i%2?null:.2,forecast:i%2?.3:null}));
const sizes=[220,280,320,350,390,700];
for(const currency of ['GBP','EUR','JPY','DKK','INR','CZK'])test(currency+' six widths: readable ticks and intact interval geometry',()=>{
 const rows=span(day,day+24*H),presentation=costPresentation(currency,.05),counts=[];
 for(const w of sizes){
  const h=costChart(rows,{width:w,tariff:true,now:day+12*H,selected:41,format:labels.tm,timeLabels:labels,presentation});
  const m=h.match(/data-left="([^"]+)" data-step="([^"]+)" data-count="([^"]+)"/);assert.equal(+m[3],96);const geo=costGeometry(rows,+m[1],+m[1]+96*+m[2],true);
  for(let i=0;i<rows.length;i++)assert.equal(geo.pick(geo.center(i)),i);
  const t=ticks(h);assert(t.length>=2);noOverlap(t,w);counts.push(t.length);
  const marker=h.match(/class="tariff-selection-marker" x="([^"]+)" y="[^"]+" width="([^"]+)"/);assert(Math.abs(+marker[1]-geo.left(41))<1e-7);assert(Math.abs(+marker[2]-geo.span(41))<1e-7);
  assert.equal((h.match(/<rect x="[^"]+" y="[^"]+" width="[^"]+" height="[^"]+" rx=/g)||[]).length,96);
 }
 assert(counts[0]<counts.at(-1),counts);
});
for(const [zone,a,b,n] of [
 ['Europe/London','2026-03-29T00:00Z','2026-03-29T23:00Z',92],
 ['Europe/London','2026-10-24T23:00Z','2026-10-26T00:00Z',100],
 ['Australia/Lord_Howe','2026-10-03T13:30Z','2026-10-04T13:00Z',94],
 ['Asia/Kathmandu','2026-06-14T18:15Z','2026-06-15T18:15Z',96]
])test(zone+' '+a+' true elapsed day and non-overlapping time axes',()=>{
 const start=Date.parse(a),end=Date.parse(b),t=costTimeLabels(zone),rows=span(start,end);assert.equal(rows.length,n);
 for(const w of sizes){const h=costChart(rows,{width:w,tariff:true,now:start,selected:n-1,format:t.tm,timeLabels:t,presentation:costPresentation('GBP',.05)});assert(h.includes('data-count="'+n+'"'));noOverlap(ticks(h),w);assert(ticks(h).every(v=>v.label!=='24:00'));}
});
test('48-hour rolling schedule labels fit; repeated hours on separate normal dates are not falsely marked DST',()=>{
 for(const w of sizes){
  const h=timeAxis(day+H/2,day+H/2+48*H,0,w,54,labels.tm,6,true,labels),t=ticks(h);
  assert(t.length>=1);noOverlap([{x:0,anchor:'start',label:'Now'},...t],w);assert(t.every(v=>/^\d{2}:00$/.test(v.label)));
 }
});
test('30-day history axis remains aligned to real dates and fits',()=>{
 const rows=Array.from({length:30},(_,i)=>({t:day+i*24*H})),format=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'numeric',month:'short'}).format(t);
 for(const w of sizes){const geo=costGeometry(rows,36,w-8,false),h=historyAxis(rows,36,w-8,127,format,geo.center,w);const t=[...h.matchAll(/<text x="([^"]+)" y="127" text-anchor="middle">([^<]+)<\/text>/g)].map(m=>({x:+m[1],anchor:'middle',label:m[2]}));assert(t.length>=2);noOverlap(t,w);assert(t.every(v=>rows.some((r,i)=>geo.center(i)===v.x&&format(r.t)===v.label)));}
});
test('axis contrast improves and export tariff line retains approved colours in both themes',()=>{
 const rows=span(day,day+24*H),o={width:350,tariff:true,now:day,selected:0,format:labels.tm,timeLabels:labels,presentation:exportCostPresentation('GBP',.05),direction:'export'};
 const light=costChart(rows,{...o,dark:false}),dark=costChart(rows,{...o,dark:true});
 assert(light.includes('stroke="#ae8bdc" stroke-width="1.8"'));assert(light.includes('fill="#76439f">kWh'));assert(dark.includes('stroke="#cfb7f6" stroke-width="1.8"'));assert(!light.includes('stroke-width="4.4"'));
 const hist=Array.from({length:30},(_,i)=>({t:day+i*24*H,imp:1,exp:.2,avgI:1,avgE:.2}));
 const ho={...o,tariff:false,format:t=>'15 Jun'};
 assert(costChart(hist,{...ho,dark:true}).includes('stroke="#76b3df"'));assert(costChart(hist,{...ho,dark:true}).includes('stroke="#b998e0"'));
 assert(costChart(hist,{...ho,dark:false}).includes('stroke="#286fa8"'));
 const luminance=hex=>{const n=hex.match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*n[0]+.7152*n[1]+.0722*n[2];};
 for(const [fg,bg] of [['94701f','ffffff'],['d6af62','1c1c1c'],['76439f','ffffff'],['286fa8','ffffff'],['76b3df','1c1c1c'],['b998e0','1c1c1c']]){let a=luminance(fg),b=luminance(bg);assert((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5);}
});
function chartHost(w=350){const marker={setAttribute(){}};const chart={querySelector:()=>marker,removeAttribute(){},setAttribute(){},getBoundingClientRect:()=>({left:0,width:w})},target={classList:{toggle(){}},innerHTML:''},host={clientWidth:w,querySelector:k=>k==='svg'?chart:k.startsWith('[data-chart-step')?null:target},panel={querySelector:()=>host,querySelectorAll:()=>[]};return {host,panel,chart,target};}
function make(now,zone='Europe/London',dark=false){
 Date.now=()=>now;const c=newCard();c.setConfig({predbat:true,entities:{grid_power:'sensor.g',house_load:'sensor.h',battery_power:'sensor.b',battery_soc:'sensor.soc'}});c.hass={states:{'sensor.g':{state:'100',attributes:{unit_of_measurement:'W'}},'sensor.h':{state:'200',attributes:{unit_of_measurement:'W'}},'sensor.b':{state:'0',attributes:{unit_of_measurement:'W'}},'sensor.soc':{state:'50',attributes:{unit_of_measurement:'%'}}},config:{time_zone:zone,currency:'GBP'},themes:{darkMode:dark}};return c;
}
const first=Date.parse('2026-10-25T00:10Z'),second=first+H;
test('actual power inspector distinguishes both 01:10 periods; resize and SOC theme refresh preserve selected period',()=>{
 const c=make(first),h=chartHost(220),mid=Date.parse('2026-10-24T23:00Z');c.powerHistory=spec=>({day:mid,until:Date.now(),points:new Map(spec.ids.map(id=>[id,[[mid,id==='sensor.soc'?50:.2]]]))});
 P.powerDetails.call(c,h.panel,'battery');assert(h.target.innerHTML.includes('01:10 BST–01:15 BST'));assert(h.host.innerHTML.includes('0 0 220 142'));assert(h.host.innerHTML.includes('fill="#94701f"'));
 Date.now=()=>second;c._powerSelected=26;P.powerDetails.call(c,h.panel,'battery');assert(h.target.innerHTML.includes('01:10 GMT–01:15 GMT'));
 h.host.clientWidth=390;c.h.themes.darkMode=true;P.powerDetails.call(c,h.panel,'battery');assert(h.host.innerHTML.includes('0 0 390 142'));assert(h.host.innerHTML.includes('fill="#d6af62"'));assert.equal(c._powerSelected,26);assert(h.target.innerHTML.includes('01:10 GMT'));
});
test('actual Predbat inspector and next action distinguish repeated clocks and preserve elapsed duration',()=>{
 const now=first-10*M,c=make(now),h=chartHost(),a=first,b=first+5*M,aa=second,bb=second+5*M;
 c.scheduleWindows=k=>k==='charge'?[{a,b},{a:aa,b:bb}]:[];c.scheduleUnitRate=()=> '10p/kWh';
 P.scheduleTimeline.call(c,h.panel);assert(h.target.innerHTML.includes('01:10 BST–01:15 BST'));assert(h.target.innerHTML.includes('5m'));
 h.chart.onkeydown({key:'ArrowRight',preventDefault(){}});assert(h.target.innerHTML.includes('01:10 GMT–01:15 GMT'));assert.equal(c._scheduleSelected.a,aa);
 assert(scheduleRangeLabel(a,b,now,'Europe/London').includes('BST'));assert(scheduleRangeLabel(aa,bb,now,'Europe/London').includes('GMT'));
 assert.equal(scheduleRangeLabel(day+H,day+2*H,day,'UTC'),'01:00–02:00 today');assert.equal(scheduleRangeLabel(day+23*H,day+25*H,day,'UTC'),'23:00 today – 01:00 tomorrow');
});
test('Lab repeated autumn schedule fixture produces both real charge windows in order',()=>{
 const {representative}=require('./combined-matrix-test.js'),full=representative.find(v=>v.id==='reference-full').options;
 const f=window.LabFixtures.create({...full,predbat:true,predbatInstalled:true,integrationCase:'generic-dst-autumn',panelCase:'schedule-dst-repeat',time:'00:30'}),c=newCard();
 Date.now=()=>f.now;c.setConfig(f.cfg);c.hass=f.hass;const windows=c.scheduleWindows('charge');assert.equal(windows.length,2);assert.equal(windows[1].a-windows[0].a,H);
 const h=chartHost();P.scheduleTimeline.call(c,h.panel);assert(h.target.innerHTML.includes('01:00 BST–01:30 BST'));h.chart.onkeydown({key:'ArrowRight',preventDefault(){}});assert(h.target.innerHTML.includes('01:00 GMT–01:30 GMT'));
});
test('accessible status persists; announce explicit click/key/tap or completed drag only, never hover/refresh/vertical/cancel',()=>{
 let i=1,region,updates=0;const target={get innerText(){return 'Period '+i+'\nUnit rate\n10p';}},button=k=>({dataset:{chartStep:'tariff-'+k},setAttribute(){}}),prev=button('prev'),next=button('next'),root={querySelector:k=>k.includes('prev')?prev:k.includes('next')?next:target},shadow={querySelector:()=>region,append:r=>region=r,ownerDocument:{createElement:()=>({attrs:{},setAttribute(k,v){this.attrs[k]=v;},set textContent(v){updates++;this.text=v;}})}},chart={setAttribute(){},removeAttribute(){},setPointerCapture(){},hasPointerCapture(){return false;}};
 const bind=()=>bindChartInteraction(chart,root,'tariff',5,()=>i,e=>Math.floor(e.clientX/10),n=>i=n,shadow),touch=(x,y)=>({pointerType:'touch',clientX:x,clientY:y,pointerId:1,isPrimary:true});
 bind();assert.equal(region.attrs.role,'status');assert.equal(updates,0);const original=region;
 chart.onpointermove({pointerType:'mouse',clientX:20});assert.equal(i,2);assert.equal(updates,0);
 next.onclick();assert.equal(updates,1);assert.equal(region.text,'Period 3, Unit rate, 10p');
 chart.onkeydown({key:'ArrowLeft',preventDefault(){}});assert.equal(updates,2);
 chart.onpointerdown(touch(2,10));chart.onpointermove(touch(3,30));chart.onpointerup(touch(3,30));assert.equal(updates,2);
 chart.onpointerdown(touch(42,10));chart.onpointerup(touch(42,10));assert.equal(updates,3);assert.equal(i,4);next.onclick();assert.equal(updates,3);
 chart.onpointerdown(touch(40,10));chart.onpointermove(touch(20,10));assert.equal(updates,3);chart.onpointerup(touch(20,10));assert.equal(updates,4);
 chart.onpointerdown(touch(12,10));chart.onpointercancel(touch(12,10));assert.equal(updates,4);
 bind();assert.equal(original,region);assert.equal(updates,4);
 chart.onpointerdown({pointerType:'mouse',clientX:10,button:0});assert.equal(updates,5);
});
(async()=>{let pass=0,fail=0;for(const [n,f] of tests){try{await f();pass++;console.log('PASS '+n);}catch(e){fail++;console.error('FAIL '+n,e.stack);}finally{Date.now=old;}}console.log('Chart readability:',pass,'passed,',fail,'failed.');if(fail)process.exitCode=1;})();
