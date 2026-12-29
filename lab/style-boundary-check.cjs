'use strict';
const assert=require('node:assert/strict');
// Validate actual raw shell, not a normalized reference or the source text.
// The single style element must end immediately before the root card.
// That guarantees no raw top-level CSS text can appear above the card.
function assertStyledShell(html){
 const boundary=html.match(/^<style>([\s\S]*?)<\/style>\s*(?=<ha-card\b)/i);
 assert(boundary,'Rendered CSS must be entirely inside the leading style element, followed immediately by the card');
 assert.equal((html.match(/<style(?:\s[^>]*)?>/gi)||[]).length,1,'One shell stylesheet expected');
 assert.equal((html.match(/<\/style>/gi)||[]).length,1,'One style closing tag expected');
 const styles=boundary[1],rest=html.slice(boundary[0].length);
 for(const token of ['/* v0.9d-r1 chart interaction start */','.cost-chart,.schedule-chart{touch-action:pan-y pinch-zoom}', '.chart-inspector-shell{position:relative;min-width:0}', '.chart-stepper{display:flex;gap:2px;position:absolute', '.chart-stepper button{box-sizing:border-box;min-width:40px;min-height:36px', '.chart-inspector-shell .cost-inspect-title{padding-right:86px', '@media (pointer:coarse)', '/* v0.9d-r1 chart interaction end */','/* v0.9d-r2 chart readability start */','.chart-selection-status{position:absolute','/* v0.9d-r2 chart readability end */']){
  assert(styles.includes(token),'Missing CSS inside style: '+token);
  assert(!rest.includes(token),'CSS text leaked outside style: '+token);
 }
 return styles;
}
module.exports={assertStyledShell};
