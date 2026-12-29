'use strict';
const crypto=require('node:crypto'),assert=require('node:assert/strict');
const {oldCosts,chartAxisProjection}=require('./costs-presentation-normalize.cjs');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const textOnly=html=>html.replace(/<[^>]*>/g,'').replace('Expected daily consumption','Consumption todayExpected total');
async function capture(api){
 const create=window.LabFixtures.create;
 // Exact same fixture options as the approved comparison (reference full).
 const options={...api.representative[8].options,solar:false,phase:'3',predbat:true,predbatInstalled:true,octopus:true,octopusInstalled:true,costs:true,recorder:false,animate:false};
 const scenarios={day:{},actual:{predbat:false,predbatInstalled:false,batteryCase:'fixed'},night:{scenario:'night',time:'21:30',sunStage:'night',panelCase:'solar-zero'},zero:{panelCase:'grid-zero'},missing:{availability:'predbat-unavailable'},history:{availability:'daily-unavailable'}};
 const results={},old=Date.now;
 function mount(f,view){
  const c=api.newCard(),p=api.EnergyTopologyCard.prototype;
  c.setConfig(f.cfg);c.hass=f.hass;c.view=view;
  const cost=c.q('.costs'),detail=c.q('.details');cost.querySelectorAll=()=>[];cost.clientWidth=380;detail.querySelectorAll=()=>[];
  const query=detail.querySelector.bind(detail);detail.querySelector=k=>k==='.power-detail'||k==='.schedule-timeline'?null:query(k);
  c.powerDetails=()=>{};c.scheduleTimeline=()=>{};c.updateBatteryHeading=()=>{};
  return {c,p,cost,detail};
 }
 function record(id,html){assert(html,id+' missing markup');results[id]={markup:hash(html),text:hash(textOnly(html)),aria:hash(JSON.stringify([...html.matchAll(/aria-label="([^"]+)"/g)].map(m=>m[1])))};}
 try{
  for(const [scenario,override] of Object.entries(scenarios)){
   for(const view of ['live','today']){
    const f=create({...options,...override});Date.now=()=>f.now;const m=mount(f,view);
    for(const id of ['grid_import','solar','home','battery']){
     m.c.selected=id;m.p.forecastDetails.call(m.c,m.c.fcData());record(scenario+'/'+view+'/'+id,m.detail.innerHTML);
    }
   }
   const f=create({...options,...override});Date.now=()=>f.now;const m=mount(f,'costs');m.p.updateCosts.call(m.c);
   for(let i=0;i<100&&(m.c._costStatsToken||m.c._costRawToken||m.c._costExportRawToken);i++)await new Promise(r=>setTimeout(r,1));
   assert(!m.c._costStatsToken&&!m.c._costRawToken&&!m.c._costExportRawToken);
   m.p.updateCosts.call(m.c);record(scenario+'/costs',chartAxisProjection(oldCosts(m.cost.innerHTML)));
  }
 }finally{Date.now=old}
 return results;
}
module.exports={capture};
