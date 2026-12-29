// DOM-double byte-level markup reference capture. The stored reference was
// generated from the accepted v0.7.5b artifact, never from the candidate.
'use strict';
const path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {oldCosts,oldShell,chartAxisProjection}=require('./costs-presentation-normalize.cjs');
const {assertStyledShell}=require('./style-boundary-check.cjs');
const fs=require('node:fs');
const approvedPath="M9.41 3.07 A9.15 9.15 0 1 0 20.93 14.59 A8.8 8.8 0 0 1 9.41 3.07Z";
const paths=JSON.parse(fs.readFileSync(path.join(__dirname,'preview.js'),'utf8').match(/const solarPositionPaths=(\{.*?\});const paths=/)[1]);
const dusk=paths['weather-night'],previousPath=dusk.slice(dusk.indexOf('M18.97,15.95'));
assert(previousPath.startsWith('M18.97,15.95'));
const opening='<svg class="solar-night-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">';
const approved=opening+'<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" d="'+approvedPath+'"/></svg>';
const previous=opening+'<path transform="translate(1 -1)" fill="currentColor" fill-rule="evenodd" d="'+previousPath+'"/></svg>';
function oldCrescent(html){
 const count=(html.match(/class="solar-night-icon"/g)||[]).length;
 assert(count<=1);
 if(count){assert(html.includes(approved),'Only the approved original crescent may be normalized');return html.replace(approved,previous);}
 return html;
}
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
async function capture(root){
 const {newCard,EnergyTopologyCard,cases,representative}=require(path.join(path.resolve(root),'combined-matrix-test.js'));
 const P=EnergyTopologyCard.prototype,F=window.LabFixtures,old=Date.now,shell={},panels={};
 try{
  for(const {id,options} of cases){
   const c=newCard();c.setConfig(F.config(options));c.shadowRoot.querySelectorAll=()=>[];c.bindViewport=()=>{};
   P.build.call(c);
   assertStyledShell(c.shadowRoot.innerHTML);
   const html=oldShell(oldCrescent(c.shadowRoot.innerHTML));assert(html.startsWith('<style>')&&html.includes('</style><ha-card'));
   shell[id]={height:c._topologyLayout.height,markup:hash(html),styles:hash(html.slice(0,html.indexOf('</style>')+8))};
  }
  // Include whole detail and Cost markup for the nine representative topologies
  // with optional integrations on, and again with provider data unavailable.
  // Recorder disabled keeps the reference deterministic; other inherited suites
  // cover the Recorder lifecycle and chart/hit-test behaviour.
  for(const row of representative)for(const available of [true,false]){
   const o={...row.options,predbat:true,octopus:true,predbatInstalled:available,octopusInstalled:available,costs:true,recorder:false};
   const f=F.create(o);Date.now=()=>f.now;
   const c=newCard();c.setConfig(f.cfg);c.hass=f.hass;
   const cost=c.q('.costs'),detail=c.q('.details');cost.querySelectorAll=()=>[];cost.clientWidth=380;detail.querySelectorAll=()=>[];
   const detailQuery=detail.querySelector.bind(detail);detail.querySelector=k=>k==='.power-detail'||k==='.schedule-timeline'?null:detailQuery(k);
   c.powerDetails=()=>{};c.scheduleTimeline=()=>{};c.updateBatteryHeading=()=>{};
   const record={};
   c.view='costs';P.updateCosts.call(c);
   for(let i=0;i<100&&(c._costStatsToken||c._costRawToken||c._costExportRawToken);i++)await new Promise(r=>setTimeout(r,1));
   assert(!c._costStatsToken&&!c._costRawToken&&!c._costExportRawToken);
   P.updateCosts.call(c);record.costs=hash(chartAxisProjection(oldCosts(cost.innerHTML??'')));
   c.view='live';
   for(const id of ['home','grid_import','solar','battery']){
    if(!c._topologyLayout.nodes[id])continue;
    c.selected=id;P.forecastDetails.call(c,c.fcData());record[id]=hash(detail.innerHTML??'');
   }
   panels[row.id+'-'+(available?'available':'missing')]=record;
  }
 }finally{Date.now=old;}
 return {shell,panels};
}
module.exports={capture};
