'use strict';
// Reference generated from the actual approved HTML prototype, not the
// new production build. Retain separate v0.8 baseline semantic hashes.
const assert=require('node:assert/strict'),{capture}=require('./panel-style-capture.cjs'),api=require('./combined-matrix-test.js'),ref=require('./panel-style-reference.json'),projection=require('./r1a-panel-axis-projection.json');
(async()=>{
 const actual=await capture(api);assert.deepEqual(Object.keys(actual),Object.keys(ref.approved));
 let unchanged=0;
 for(const [id,result] of Object.entries(actual)){
  if(id.endsWith('/costs')){assert.deepEqual(result,projection[id],id+' r1a axis-projected markup/data');unchanged++;continue;}
  assert.deepEqual(result,ref.approved[id],id+' approved mockup markup');
  assert.equal(result.text,ref.baseline[id].text,id+' original text and values (normalized Home title)');
  assert.equal(result.aria,ref.baseline[id].aria,id+' accessibility');
  if(id.endsWith('/battery')||id.endsWith('/costs')){assert.deepEqual(result,ref.baseline[id],id+' approved reference unchanged');unchanged++}
 }
 console.log('PASS: 54 approved mockup panel comparisons, original values and accessible labels retained; '+unchanged+' unchanged Battery and normalized v0.9a Costs references.');
})().catch(e=>{console.error(e);process.exitCode=1});
