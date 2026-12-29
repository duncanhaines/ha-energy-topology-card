'use strict';
const assert=require('node:assert/strict'),{capture}=require('./renderer-parity-capture.cjs'),reference=require('./renderer-parity-reference.json'),projection=require('./r1a-renderer-axis-projection.json');
(async()=>{
 const result=await capture(__dirname);
 for(const [id,value] of Object.entries(reference.shell))assert.deepEqual(result.shell[id],value,'accepted shell markup: '+id);
 assert.deepEqual(Object.keys(result.shell),Object.keys(reference.shell));
 for(const [id,value] of Object.entries(reference.panels))assert.deepEqual(result.panels[id],{...value,costs:projection.panels[id].costs},'accepted panel markup and chart data: '+id);
 assert.deepEqual(Object.keys(result.panels),Object.keys(reference.panels));
 const panels=Object.values(result.panels).reduce((n,x)=>n+Object.keys(x).length,0);
 console.log('PASS:',Object.keys(result.shell).length,'exact accepted shell/style markup comparisons;',panels,'accepted detail/Costs axis-projected markup comparisons across',Object.keys(result.panels).length,'provider/topology configurations.');
})().catch(e=>{console.error(e);process.exitCode=1;});
