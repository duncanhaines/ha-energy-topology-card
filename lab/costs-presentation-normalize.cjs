// Preserve the accepted v0.9a semantic/markup references. Remove only the
// approved v0.9b presentation wrapper and extra credit detail when comparing.
'use strict';
const assert=require('node:assert/strict');
function oldShell(html){return html.replace(/\n\/\* v0\.9d-r2 chart readability start \*\/[\s\S]*?\/\* v0\.9d-r2 chart readability end \*\/\n/,'\n').replace(/\n\/\* v0\.9d-r1 chart interaction start \*\/[\s\S]*?\/\* v0\.9d-r1 chart interaction end \*\/\n/,'\n').replace(/\n\/\* v0\.9b approved r6 Costs presentation start \*\/[\s\S]*?\/\* v0\.9b approved r6 Costs presentation end \*\/\n/,'');}
function divs(html){
 const list=[];let start=-1,depth=0,at=0;
 for(const m of html.matchAll(/<\/?div(?:\s[^>]*)?>/g)){
  if(m[0].startsWith('</')){assert(depth>0);if(--depth===0){list.push(html.slice(start,m.index+m[0].length));at=m.index+m[0].length;}}
  else {if(depth===0){assert.equal(html.slice(at,m.index),'');start=m.index;}depth++;}
 }
 assert.equal(depth,0);assert.equal(html.slice(at),'');return list;
}
const inner=html=>html.slice(html.indexOf('>')+1,-6);
// Remove precisely the new inspector chrome/overlay for accepted v0.9b/c
// reference comparisons. Values, geometry, existing bars and lines remain exact.
function chartAxisProjection(html){
 return html.replace(/<svg[^>]*data-chart="(tariff|export|history)"[\s\S]*?<\/svg>/g,(svg,kind)=>{
  // Only x-axis labels and energy-axis tick labels are allowed to differ.
  // The chart's underlying bars, geometry, selection, now marker, grid and
  // unit rate values are still compared exactly against the accepted baseline.
  let h=svg.replace(/<text class="time-axis-label"[^>]*>[^<]*<\/text>/g,'');
  if(kind==='history')h=h.replace(/<text x="[^"]+" y="127" text-anchor="middle">[^<]*<\/text>/g,'')
   .replace(/stroke="#76b3df"/g,'stroke="#286fa8"').replace(/stroke="#b998e0"/g,'stroke="#76439f"');
  else h=h.replace(/<text x="[^"]+" y="[^"]+" fill="(?:var\(--energy-grid-consumption-color,#488fc2\)|#ae8bdc|#cfb7f6|#286fa8|#8bb6f0|#76439f)">(?:[0-9.]+|kWh)<\/text>/g,'');
  return h;
 });
}
function oldInteraction(html){
 return html.replace(/<div class="chart-inspector-shell chart-inspector-(tariff|export|history|power|schedule)">(<div class="cost-inspect[^"]*"(?: data-inspect="[^"]+")?><\/div>)<div class="chart-stepper" role="group" aria-label="Inspect [^"]+"><button type="button" data-chart-step="\1-prev" aria-label="Previous [^"]+" aria-disabled="false" title="Previous [^"]+">‹<\/button><button type="button" data-chart-step="\1-next" aria-label="Next [^"]+" aria-disabled="false" title="Next [^"]+">›<\/button><\/div><\/div>/g,'$2')
 .replace(/<rect class="tariff-selection-marker" x="[^"]+" y="12.5" width="[^"]+" height="99" fill="none" stroke="currentColor" stroke-width=".8" opacity=".65" pointer-events="none"\/>/g,'')
 .replace(/ data-chart-focus="(?:power|schedule)"/g,'');
}
function oldCosts(html){html=oldInteraction(html);
 const m=html.match(/^<section class="costs-today-grouped costs-today-hierarchy costs-today-spacious"><h3>Today's costs<\/h3>([\s\S]*?)<\/section>/);
 if(!m)return html;
 const [groups,...outside]=divs(m[1]);assert(groups.startsWith('<div class="daily-groups'));
 let hero='',rows='',standing='',dashboard='';
 for(const group of divs(inner(groups))){
  const children=divs(inner(group));
  if(group.startsWith('<div class="daily-components"')){
   const [grid,...notes]=children;assert(grid.startsWith('<div class="cost-grid '));rows=grid;
   for(const note of notes){if(note.startsWith('<div class="cost-negative-credit'))continue;assert(note.startsWith('<div class="cost-note">'));assert(!standing);standing=note;}
  }else if(group.startsWith('<div class="daily-net"')){
   const [grid,...notes]=children;assert(grid.startsWith('<div class="cost-grid hero '));
   hero=grid.replace(/^<div class="cost-grid hero (one|two)(?: emphasize-(?:actual|expected))?">/,'<div class="cost-grid $1 hero">');
   assert(notes.length<=1);if(notes.length){assert(!standing);standing=notes[0];}
  }else throw Error('Unexpected group');
 }
 for(const note of outside){
  assert(note.startsWith('<div class="cost-note">'));
  if(note.includes('Standing charge unavailable')||note.includes('Daily standing charge of ')||note.includes('Excludes daily standing charge of ')){assert(!standing);standing=note;}else{assert(!dashboard);dashboard=note;}
 }
 return "<section><h3>Today's costs</h3>"+hero+standing+dashboard+rows+'</section>'+html.slice(m[0].length);
}
module.exports={oldCosts,oldShell,oldInteraction,chartAxisProjection};
