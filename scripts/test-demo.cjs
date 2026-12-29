'use strict';
const assert=require('node:assert/strict');
const {options,allowed}=require('../demo/demo.js');
const {load}=require('../test-support/test-loader.cjs');
const {testing:{normalizeConfig,EnergyTopologyCard}}=load();
global.window={};require('../lab/fixtures.js');
// Use the freshly built release, not the separately staged regression Lab bundle.
// Only DOM mounting and unrelated Recorder history requests are stubbed here.
function mountCostPanel(){
 const c=new EnergyTopologyCard();
 const panel={clientWidth:710,innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[]};
 c.build=()=>{};
 c.update=()=>{};
 c.costLoad=()=>{};
 c.shadowRoot.querySelector=k=>k==='.costs'?panel:null;
 return {c,panel};
}
const originalNow=Date.now;
let n=0,forecasts=0;
try{
 for(const [example,scenarios] of Object.entries(allowed))
  for(const scenario of scenarios)
   for(const theme of ['light','dark'])
    for(const engine of ['official','local']){
     const o=options(example,scenario,theme,engine);
     const fixture=window.LabFixtures.create(o);
     assert(fixture.states&&fixture.cfg);
     normalizeConfig(fixture.cfg);
     assert.equal(o.engine,engine);
     assert.equal(o.theme,theme);
     assert.equal(o.scenario,scenario);
     n++;
     if(!o.predbat){
      assert(!fixture.states['predbat.best_metric']);
      continue;
     }
     // Exercise the real Costs renderer with the synthetic Predbat metric,
     // then without it so the card independently prices the component forecasts.
     Date.now=()=>fixture.now;
     const {c,panel}=mountCostPanel();c.setConfig(fixture.cfg);c.hass=fixture.hass;c.view='costs';
     const expected=()=>panel.innerHTML.match(/<small>Expected net cost<\/small><b[^>]*>([^<]+)<\/b>/)?.[1];
     c.updateCosts();
     const metricNet=expected();
     assert(metricNet&&metricNet.includes('£'),scenario+' missing Predbat net forecast');
     assert(panel.innerHTML.match(/£[\d.]+ expected/g)?.length>=2,scenario+' missing components');
     assert(Number.isFinite(c.costExpectedNet(c.costModel().actual.standing)));
     c.costExpectedNet=()=>null;
     c.updateCosts();
     assert.equal(metricNet,expected(),scenario+' Predbat and component net forecasts disagree');
     forecasts++;
     console.log(scenario+' / '+theme+' / '+engine+': expected net '+metricNet);
    }
}finally{Date.now=originalNow;}
console.log(n+' public demo fixture combinations validated; '+forecasts+' Predbat cost forecasts reconciled.');
