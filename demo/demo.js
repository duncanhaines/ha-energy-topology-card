'use strict';
(function(){
 const $=id=>document.getElementById(id);
 // Same fixture inputs as the development Lab. Only a small preset surface is exposed.
 const base={demoCostForecast:true,editor:false,setupMode:'manual',discoveryCase:'normal',supplementCase:'none',integrationDiscoveryCase:'anchored',pv:'2',phase:'3',phaseMonitoring:'all',phaseNaming:'iec',phaseColours:'brown_black_grey',phaseMode:'direct',daily:'native',scenario:'day',sunStage:'day',time:'13:30',gridSign:'import',batSign:'charge',availability:'normal',panelCase:'normal',integrationCase:'normal',currency:'GBP',historyCase:'normal',batteryCase:'existing',engine:'official',theme:'light',width:'1100',solar:false,battery:true,soc:true,predbat:true,predbatInstalled:true,octopus:true,octopusInstalled:true,costs:true,recorder:true,animate:true,inactive:true,chrome:true};
 const equipment={hybrid:{},solar:{pv:'1',phase:'1',battery:false,soc:false,predbat:false,predbatInstalled:false},grid:{pv:'0',phase:'1',battery:false,soc:false,predbat:false,predbatInstalled:false,daily:'native'}};
 const allowed={hybrid:['day','export','charge','night','negative'],solar:['day','export','night','negative'],grid:['day','negative','night']};
 function options(example,scenario,theme,engine){
  if(!allowed[example]?.includes(scenario))scenario='day';
  return {...base,...equipment[example],scenario,theme,engine,time:scenario==='night'?'22:00':scenario==='charge'?'02:30':'13:30',sunStage:['night','charge'].includes(scenario)?'night':'day'};
 }
 if(typeof module==='object'&&module.exports){module.exports={options,allowed};return;}
 const frame=$('frame'),status=$('status'),fallback=$('fallback');
 let engine='official',revision=0,ready=false,sent=0,loadingTimer;
 const origin=location.origin==='null'?'*':location.origin;
 function send(){
  if(!ready||sent===revision)return;
  sent=revision;
  frame.contentWindow.postMessage({type:'lab-render',revision,options:options($('example').value,$('scenario').value,$('theme').value,engine)},origin);
 }
 function statusText(message,offerFallback=false){status.textContent=message;fallback.hidden=engine!=='official'||(!offerFallback&&message.startsWith('Loading'));}
 function render(reload=false){
  const example=$('example').value;
  for(const opt of $('scenario').options)opt.disabled=!allowed[example].includes(opt.value);
  if(!allowed[example].includes($('scenario').value))$('scenario').value='day';
  document.documentElement.classList.toggle('dark',$('theme').value==='dark');
  revision++;
  clearTimeout(loadingTimer);
  statusText(engine==='official'?'Loading Home Assistant preview…':'Loading local preview…');
  if(reload){ready=false;sent=0;frame.src='preview.html';}
  send();
  loadingTimer=setTimeout(()=>statusText('The preview is taking longer than expected.',engine==='official'),16000);
 }
 window.addEventListener('message',e=>{
  if(e.source!==frame.contentWindow||(origin!=='*'&&e.origin!==origin))return;
  const d=e.data;
  if(d?.type==='lab-ready'){ready=true;send();return;}
  if(d?.revision!==revision)return;
  if(d.type==='lab-height'&&Number.isFinite(d.height))frame.style.height=Math.max(360,Math.min(5000,d.height))+'px';
  if(d.type==='lab-status'){
   clearTimeout(loadingTimer);
   if(d.error)statusText('The '+(engine==='official'?'Home Assistant':'local')+' preview could not load.',engine==='official');
   else statusText(engine==='official'?'Home Assistant frontend · example data':'Local preview · example data');
  }
 });
 for(const k of ['example','scenario','theme'])$(k).addEventListener('change',()=>render());
 fallback.addEventListener('click',()=>{engine='local';render(true);});
 render(true);
})();
