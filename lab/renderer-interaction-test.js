// Exercise the real shell handlers using deterministic DOM doubles, not a browser.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {newCard,EnergyTopologyCard,representative}=require(path.join(path.resolve(process.env.HA_ENERGY_INTERACTION_REFERENCE||__dirname),'combined-matrix-test.js'));
const P=EnergyTopologyCard.prototype,c=newCard(),o=representative.find(x=>x.id==='reference-full').options;
c.setConfig(window.LabFixtures.config(o));
const log=[],push=x=>log.push(x),take=(expected,label)=>{assert.deepEqual(log.splice(0),expected,label);};
const button=(key,value)=>({dataset:{[key]:value},addEventListener(name,fn){this[name]=fn;},focus(opts){assert.equal(opts.preventScroll,true);push('focus:'+value);}});
const view=button('view','costs'),node=button('node','battery'),source=button('source','solar');
const home=c.q('[data-node=home]');home.focus=opts=>{assert.equal(opts.preventScroll,true);push('focus:home');};
const top=c.q('.top'),detail=c.q('.details'),viewport=c.q('.viewport'),canvas=c.q('.canvas');
top.getBoundingClientRect=()=>({top:-5});top.scrollIntoView=opts=>{assert.equal(opts.block,'start');push('scroll:top');};
detail.querySelector=k=>{assert.equal(k,'[data-close]');return {focus(opts){assert.equal(opts.preventScroll,true);push('focus:close');}};};
c.update=()=>push('update');c.transform=()=>push('transform');c.save=()=>push('save');c.syncMotion=()=>push('motion');
c.shadowRoot.querySelectorAll=selector=>({
 '[data-view]':[view],'button[data-node]':[node],'[data-source]':[source]
}[selector]||[]);
c.view='live';c.selected=null;c._powerSelectionKey='previous';P.build.call(c);take(['transform','motion'],'build callback order');
view.onclick();assert.equal(c.view,'costs');assert.equal(c.selected,null);assert.equal(c._powerSelectionKey,null);take(['update','transform','save'],'view change');
c.view='live';node.click();assert.equal(c.selected,'battery');assert.equal(c._detailOrigin,node);take(['update','scroll:top','focus:close'],'node selection and focus');
node.click();assert.equal(c.selected,null);take(['update'],'toggle close');
source.click({stopPropagation(){push('stopPropagation');}});assert.equal(c.selected,'home');assert.equal(c._detailOrigin,home);take(['stopPropagation','update','scroll:top','focus:close'],'source selection');
const haCard=c.q('ha-card');haCard.onkeydown({key:'Enter',preventDefault(){throw Error('unrelated key intercepted');}});assert.equal(c.selected,'home');take([],'unrelated key');
haCard.onkeydown({key:'Escape',preventDefault(){push('preventDefault');}});assert.equal(c.selected,null);assert.equal(c._detailOrigin,null);take(['preventDefault','update','focus:home'],'escape closes detail and restores focus');
c.selected='battery';c._detailOrigin=node;for(const inside of [detail,viewport,c.q('.view-toggle')]){haCard.onclick({composedPath:()=>[inside,haCard]});assert.equal(c.selected,'battery');take([],'inside click does not close');}
haCard.onclick({composedPath:()=>[haCard]});assert.equal(c.selected,null);assert.equal(c._detailOrigin,null);take(['update','focus:battery'],'outside click closes and restores focus');
for(const width of [180,360,540]){
 viewport.clientWidth=width;P.transform.call(c);const scale=Math.min(width/360,1);
 assert.equal(viewport.style.height,Math.ceil(c._topologyLayout.height*scale)+'px');assert.equal(canvas.style.transform,'translate('+((width-360*scale)/2)+'px,0px) scale('+scale+')');
}
const svg=c.q('.canvas > svg');svg.pauseAnimations=()=>push('pause');svg.unpauseAnimations=()=>push('resume');
c.onScreen=true;c.motionQuery={matches:false};c.view='live';c.cfg.animate=true;P.syncMotion.call(c);take(['resume'],'live animation');
c.view='today';P.syncMotion.call(c);take(['pause'],'Today animation disabled');c.view='live';c.motionQuery.matches=true;P.syncMotion.call(c);take(['pause'],'reduced motion');c.motionQuery.matches=false;c.onScreen=false;P.syncMotion.call(c);take(['pause'],'off screen');c.onScreen=true;c.cfg.animate=false;P.syncMotion.call(c);take(['pause'],'animation setting');
console.log('PASS: real shell event binding, view changes, node/source selection, outside click, Escape, focus restoration, responsive transform and animation preferences.');
