/* All five daily source modes across every canonical hardware configuration.
   DOM doubles, synthetic Recorder REST, real normalization/calculation/render methods. */
'use strict';
const assert=require('node:assert/strict');
const {newCard,geometry,historyData,actual,text,small,near,efmt,cases,production}=require('./combined-matrix-test.js');
const S={native:'Daily energy counter',counter:'Cumulative energy history',estimate:'Recorded power estimate',absent:'Hardware not configured'};
const OLD=Date.now;
(async()=>{
 let count=0,channels=0;
 try{
 for(const {id,options:base,monitored} of cases){
  for(const daily of ['native','both','cumulative','history','mixed']){
   const o={...base,daily},f=window.LabFixtures.create(o),c=newCard();Date.now=()=>f.now;
   try{
    c.setConfig(f.cfg);c.hass=f.hass;geometry(c,o,monitored);
    c.view='today';
    if(!['native','both'].includes(daily)){c.history=await historyData(c,f);c.historyDay=f.day;}
    c.update();const snap=c.dailySnapshot();
    const pv=Array.from({length:+o.pv},(_,i)=>'pv'+(i+1));
    const keys=['home','grid_import',...(+o.pv||o.solar||o.battery?['grid_export']:[]),...(+o.pv||o.solar?['solar',...pv]:[]),...(o.battery?['battery_charge','battery_discharge']:[]),...monitored.map(i=>'load_l'+i)];
    for(const k of keys){
     const native=!!f.cfg.daily_entities?.[k]||(k==='solar'&&!o.solar&&pv.length>0&&pv.every(k=>f.cfg.daily_entities?.[k]));
     const expected=native?S.native:f.cfg.cumulative_entities?.[k]?S.counter:S.estimate;
     assert.equal(snap.sources[k],expected,k+' source');near(snap.values[k],actual(f,k),.0001);
     assert.equal(c.fcActual(k),snap.values[k],k+' detail value');
     assert.equal(c.actualLabel(k,snap.values[k]),efmt(snap.values[k],expected===S.estimate),k+' detail label');
     const n=efmt(snap.values[k],expected===S.estimate);
     if(k==='grid_import'||k==='battery_discharge')assert.equal(text(c,k==='grid_import'?'grid_import':'battery'),'↓ '+n);
     else if(k==='grid_export'||k==='battery_charge')assert.equal(small(c,k==='grid_export'?'grid_import':'battery'),'↑ '+n);
     else if(c.nodes[k])assert.equal(text(c,k),n);
     channels++;
    }
    for(let i=1;i<=3;i++)if(!monitored.includes(i)){assert.equal(snap.values['load_l'+i],null);assert.equal(snap.sources['load_l'+i],S.absent);}
    if(!o.battery){assert.equal(snap.values.battery_discharge,0);assert.equal(snap.sources.battery_discharge,S.absent);}
    if(!o.solar&&!pv.length){assert.equal(snap.values.solar,0);assert.equal(snap.sources.solar,S.absent);}
    if(c.lastMix)assert.equal(c.lastMix.pct.reduce((a,b)=>a+b,0),100);
    count++;
   }catch(e){throw Error(id+'/'+daily+': '+e.message,{cause:e});}
  }
  if(count%250===0)console.log('Five-mode matrix',count,'/2760');
 }
 assert.equal(count,2760);
 console.log('PASS:',count,'hardware/source combinations;',channels,'active-channel source, value and detail checks.');
 }finally{Date.now=OLD;}
})().catch(e=>{console.error(e);process.exitCode=1;});
