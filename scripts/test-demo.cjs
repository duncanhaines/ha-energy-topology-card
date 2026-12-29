'use strict';
const assert=require('node:assert/strict');
const {options,allowed}=require('../demo/demo.js');
const {load}=require('../test-support/test-loader.cjs');
const {testing:{normalizeConfig}}=load();
global.window={};require('../lab/fixtures.js');
let n=0;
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
   }
console.log(n+' public demo fixture combinations validated.');
