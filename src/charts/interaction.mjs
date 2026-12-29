// Shared chart interaction: selection is always a real row/window index.
const focusKeys=[['chartStep','chart-step'],['chartFocus','chart-focus'],['chart','chart'],['costDay','cost-day'],['costHistory','cost-history'],['scheduleHours','schedule-hours']];
const labels={tariff:'import interval',export:'export interval',history:'day',power:'power period',schedule:'scheduled action'};
function chartInspector(kind,content,count){
 if(count<2)return content;
 const label=labels[kind];
 const button=(dir,word,glyph)=>`<button type="button" data-chart-step="${kind}-${dir}" aria-label="${word} ${label}" aria-disabled="false" title="${word} ${label}">${glyph}</button>`;
 return `<div class="chart-inspector-shell chart-inspector-${kind}">${content}<div class="chart-stepper" role="group" aria-label="Inspect ${label}">${button('prev','Previous','‹')}${button('next','Next','›')}</div></div>`;
}
function captureChartFocus(root,shadow){
 const el=shadow?.activeElement;
 if(!el||root.contains&&!root.contains(el))return null;
 for(const [key,attr] of focusKeys){const value=el.dataset?.[key];if(value!=null&&/^[a-z0-9_-]+$/i.test(value))return {el,selector:`[data-${attr}="${value}"]`,pointer:!!el.hasAttribute?.('data-pointer-focus')};}
 return null;
}
function restoreChartFocus(root,shadow,saved){
 if(!saved)return;
 const el=root.querySelector(saved.selector),active=shadow?.activeElement;
 if(!el||el===active||active&&active!==saved.el)return;
 if(saved.pointer)el.setAttribute?.('data-pointer-focus','');
 el.focus?.({preventScroll:true});
}
function chartStatus(shadow){
 if(!shadow?.ownerDocument||!shadow.querySelector||!shadow.append)return null;
 let region=shadow.querySelector('.chart-selection-status');
 if(!region){region=shadow.ownerDocument.createElement('div');region.className='chart-selection-status';region.setAttribute('role','status');region.setAttribute('aria-live','polite');region.setAttribute('aria-atomic','true');shadow.append(region);}
 return region;
}
function announceSelection(root,kind,region){
 if(!region)return;
 const target=root.querySelector(kind==='power'?'.power-inspect':kind==='schedule'?'.schedule-inspect':`[data-inspect="${kind}"]`);
 if(!target)return;
 // innerText separates visible headings and values. Do not announce hover,
 // drag frames, automatic selection or background refresh.
 const parts=(target.innerText||target.textContent||'').split(/\n+/).map(v=>v.trim()).filter(Boolean);
 if(parts.length)region.textContent=parts.join(', ');
}
function bindChartInteraction(chart,root,kind,count,getIndex,pickIndex,select,shadow){
 if(!chart)return;
 const find=dir=>{const id=kind+'-'+dir,b=root.querySelector?.(`[data-chart-step="${id}"]`);return b?.dataset?.chartStep===id?b:null;};
 const prev=find('prev'),next=find('next'),region=chartStatus(shadow);
 const sync=()=>{const i=getIndex();prev?.setAttribute('aria-disabled',String(i<=0||count<2));next?.setAttribute('aria-disabled',String(i>=count-1||count<2));};
 const choose=(i,announce=false)=>{if(count>0&&Number.isInteger(i)&&i>=0&&i<count){select(i);if(announce)announceSelection(root,kind,region);}sync();};
 const step=d=>choose(getIndex()+d,true),pick=(e,announce=false)=>choose(pickIndex(e),announce);
 if(prev)prev.onclick=()=>step(-1);if(next)next.onclick=()=>step(1);
 const state=chart._chartGesture??={gesture:null};
 const clear=()=>{const g=state.gesture;state.gesture=null;if(g?.captured&&chart.hasPointerCapture?.(g.id)){try{chart.releasePointerCapture(g.id);}catch{}}};
 // Touch is pending until tap or intentional horizontal movement. Vertical
 // panning remains native; cancel (including a second finger) changes nothing.
 const point=e=>[e.clientX,Number.isFinite(e.clientY)?e.clientY:0];
 chart.onpointerdown=e=>{
  if(e.pointerType==='mouse'){if(e.button!=null&&e.button!==0)return;chart.setAttribute('data-pointer-focus','');pick(e,true);return;}
  if(state.gesture||e.isPrimary===false){clear();return;}
  const [x,y]=point(e);state.gesture={id:e.pointerId,x,y,mode:'pending',captured:false};
  chart.setAttribute('data-pointer-focus','');
 };
 chart.onpointermove=e=>{
  if(e.pointerType==='mouse'){if(!state.gesture)pick(e);return;}
  const gesture=state.gesture;if(!gesture||gesture.id!==e.pointerId)return;
  const [x,y]=point(e),dx=Math.abs(x-gesture.x),dy=Math.abs(y-gesture.y);
  if(gesture.mode==='pending'&&Math.max(dx,dy)>=7){
   if(dy>=dx){gesture.mode='vertical';return;}
   gesture.mode='horizontal';
   try{chart.setPointerCapture?.(e.pointerId);gesture.captured=true;}catch{}
  }
  if(gesture.mode==='horizontal')pick(e);
 };
 chart.onpointerup=e=>{
  const gesture=state.gesture;if(!gesture||gesture.id!==e.pointerId)return;
  const [x,y]=point(e),dx=Math.abs(x-gesture.x),dy=Math.abs(y-gesture.y);
  if(gesture.mode==='horizontal'||gesture.mode==='pending'&&Math.max(dx,dy)<7)pick(e,true);
  clear();
 };
 chart.onpointercancel=e=>{if(state.gesture?.id===e.pointerId)clear();};
 chart.onlostpointercapture=e=>{if(state.gesture?.id===e.pointerId)state.gesture=null;};
 chart.onblur=()=>chart.removeAttribute('data-pointer-focus');
 chart.onkeydown=e=>{chart.removeAttribute('data-pointer-focus');if(!count||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();step(e.key==='ArrowLeft'?-1:1);};
 sync();
}
export { chartInspector, captureChartFocus, restoreChartFocus, bindChartInteraction };
