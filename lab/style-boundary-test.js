'use strict';
const assert=require('node:assert/strict');
const {assertStyledShell}=require('./style-boundary-check.cjs');
const {newCard,EnergyTopologyCard,representative}=require('./combined-matrix-test.js');
for(const {options,id} of representative){
 const c=newCard();c.setConfig(window.LabFixtures.config(options));
 c.shadowRoot.querySelectorAll=()=>[];c.bindViewport=()=>{};
 EnergyTopologyCard.prototype.build.call(c);
 const html=c.shadowRoot.innerHTML;assertStyledShell(html);
 // Specifically reproduce the r1 bug. Must fail even though every CSS rule is present.
 const block=html.match(/\/\* v0\.9d-r1 chart interaction start \*\/[\s\S]*?\/\* v0\.9d-r1 chart interaction end \*\/\n/)[0];
 const broken=html.replace(block,'').replace('</style>','</style>\n'+block);
 assert.throws(()=>assertStyledShell(broken),/Rendered CSS must be entirely inside/);
 console.log('PASS '+id+' stylesheet inside style; original leak mutation rejected');
}
console.log('PASS raw render boundary and negative control across representative hardware');
