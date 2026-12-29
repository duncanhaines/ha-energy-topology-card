import { chartInspector, captureChartFocus, restoreChartFocus, bindChartInteraction } from "../charts/interaction.mjs";
import { timeAxis, costTimeLabels, relativeDayLabel, scheduleRangeLabel } from "../charts/time-axis.mjs";
import { costNumber } from "../core/numbers.mjs";
import { esc, midnight } from "../core/time-format.mjs";
import { C } from "../core/visual-constants.mjs";
import { costCurrency, costRateFactor, costUnit, scaledCost } from "../costs/currency.mjs";
import { COST_COLOUR_STEPS, costPresentation, exportCostPresentation } from "../costs/presentation.mjs";
import { costTimestamp, sameCostRate } from "../costs/tariffs.mjs";
import { LEGACY_PREDBAT_SLOT, predbatPlanRows } from "../providers/predbat.mjs";

function renderScheduleUnitRate(item,rows=predbatPlanRows(this.fcState('cost_plan')?.attributes?.raw),coloured=false){
 const currency=costCurrency(this.h),field=item?.kind==='charge'?'import_rate':item?.kind==='export'?'export_rate':null;
 if(currency!=='GBP'||!field||!Number.isFinite(item.a)||!Number.isFinite(item.b)||item.b<=item.a)return '—';
 const source=this.fcState(field==='import_rate'?'cost_import_rates':'cost_export_rates'),unit=costUnit(source?.attributes?.unit_of_measurement);
 if(unit&&unit!=='p'&&costRateFactor(unit,currency)==null)return '—';
 const points=rows.map(r=>({t:costTimestamp(r.time),rate:scaledCost(r[field],.01),slot:costNumber(r.slot_minute),state:String(r.state||'').trim().toLowerCase(),mixed:r.state_mixed})).filter(r=>Number.isFinite(r.t)).sort((a,b)=>a.t-b.t);
 const now=Date.now();
 let cursor=item.a,min=Infinity,max=-Infinity;
 for(let i=0;i<points.length&&cursor<item.b;){
  const start=points[i].t,rate=points[i].rate;let next=i+1;
  while(next<points.length&&points[next].t===start)next++;
  const floor=Math.floor(start/LEGACY_PREDBAT_SLOT)*LEGACY_PREDBAT_SLOT,end=Math.min(points[next]?.t??Infinity,floor+LEGACY_PREDBAT_SLOT);
  if(end>cursor&&start<item.b){
   if(start>cursor){
    // Predbat truncates its first active row to the current plan time, while
    // scheduleWindows can recover the action's earlier start. Recover only
    // the elapsed part of that very same identified half-hour; never a gap
    // in a future row or an earlier/later settlement slot.
    if(i!==0||item.a!==cursor||cursor<floor||start>now||now>=end)return '—';
    const zone=this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone;
    const slot=(floor-midnight(floor,zone))/60000;
    const active=s=>item.kind==='charge'?/^(chrg|charge|charging)$/.test(s):/^(exp|exprt|export|exporting|dischrg|discharge|discharging)$/.test(s);
    if(!Number.isInteger(slot)||slot<0||slot%30!==0||!points.slice(i,next).every(p=>p.slot===slot&&active(p.state)&&!p.mixed))return '—';
   }
   if(!Number.isFinite(rate))return '—';
   for(let j=i+1;j<next;j++)if(!Number.isFinite(points[j].rate)||!sameCostRate(points[j].rate,rate))return '—';
   min=Math.min(min,rate);max=Math.max(max,rate);cursor=Math.min(item.b,end);
  }
  i=next;
 }
 if(cursor!==item.b||!Number.isFinite(min)||!Number.isFinite(max))return '—';
 const step=(item.kind==='charge'?this.cfg.tariff_colour_step:this.cfg.export_tariff_colour_step)??COST_COLOUR_STEPS[currency];
 const presentation=(item.kind==='charge'?costPresentation:exportCostPresentation)(currency,step);
 let lo=presentation.rate(min),hi=presentation.rate(max);
 const minColour=presentation.color(min),maxColour=presentation.color(max);
 // Distinct numeric rates that round to the same text can straddle a colour
 // boundary. Show more precision in that rare case rather than one colour.
 if(lo===hi&&minColour!==maxColour){lo=presentation.rateAxis(min*presentation.scale);hi=presentation.rateAxis(max*presentation.scale);}
 const endpoint=(label,colour)=>coloured?`<span class="schedule-rate-value" style="color:${esc(colour)}">${esc(label)}</span>`:label;
 return lo===hi?endpoint(lo+'/kWh',minColour):endpoint(lo.replace(/p$/,''),minColour)+'–'+endpoint(hi+'/kWh',maxColour);
}

function renderScheduleTimeline(panel){const host=panel.querySelector('.schedule-timeline');if(!host)return;const hours=this._scheduleHours||24,now=Date.now(),end=now+hours*3600000,zone=this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone,rows=predbatPlanRows(this.fcState('cost_plan')?.attributes?.raw);const times=rows.map(r=>Date.parse(r.time)).filter(Number.isFinite).sort((a,b)=>a-b),available=times.length&&times[0]<=now+600000&&times.at(-1)>=now-1800000,coverage=available?Math.min(end,Math.floor(times.at(-1)/1800000)*1800000+1800000):now;const windows=['charge','export'].flatMap(kind=>(this.scheduleWindows(kind)||[]).map(w=>({...w,kind}))).filter(w=>w.b>now&&w.a<end).sort((a,b)=>a.a-b.a).map(item=>({...item,unitRate:this.scheduleUnitRate(item,rows,true)}));const w=Math.max(220,Math.min(700,Math.round(host.clientWidth)||350)),L=0,R=w,x=t=>L+(R-L)*(Math.max(now,Math.min(end,t))-now)/(end-now),color=k=>k==='charge'?C.charge:C.export,timeLabels=costTimeLabels(zone),tm=timeLabels.tm,dayLabel=t=>{const v=relativeDayLabel(t,now,zone);return v.charAt(0).toUpperCase()+v.slice(1);};panel.querySelectorAll('[data-schedule-hours]').forEach(b=>{b.setAttribute('aria-pressed',String(Number(b.dataset.scheduleHours)===hours));b.onclick=()=>{this._scheduleHours=Number(b.dataset.scheduleHours);this._scheduleSelected=null;this.scheduleTimeline(panel);};});const key=JSON.stringify([w,hours,Math.floor(now/60000),coverage,times,windows]);if(host._key===key)return;host._key=key;let svg=`<svg class="cost-chart schedule-chart" viewBox="0 0 ${w} 60" tabindex="0" data-chart-focus="schedule" role="group" aria-label="Predbat schedule timeline; use arrow keys to select a window">`;svg+=`<rect class="schedule-track" x="${L}" y="20" width="${R-L}" height="18" rx="4" fill="${C.track}"/><defs><clipPath id="schedule-track-clip"><rect x="${L}" y="20" width="${R-L}" height="18" rx="4"/></clipPath></defs><g clip-path="url(#schedule-track-clip)">`;for(const item of windows)svg+=`<rect x="${x(item.a)}" y="20" width="${Math.max(.8,x(item.b)-x(item.a))}" height="18" rx="1" fill="${color(item.kind)}"/>`;svg+=`</g><text x="${L}" y="54" text-anchor="start">Now</text>`;svg+=timeAxis(now,end,L,R,54,tm,hours===24?3:6,true,timeLabels);let d=midnight(now,zone);for(let i=0;i<3;i++){d=midnight(d+30*3600000,zone);if(d>=end)break;svg+=`<path d="M${x(d)} 15V42" stroke="currentColor" opacity=".45" stroke-dasharray="2 2"/><text class="schedule-day" x="${x(d)}" y="11" text-anchor="${R-x(d)<35?'end':x(d)-L<35?'start':'middle'}">${esc(dayLabel(d))}</text>`;}svg+='<rect class="schedule-marker" y="18" height="22" rx="2" fill="none" stroke-width="1" pointer-events="none" visibility="hidden"/></svg>';const savedFocus=captureChartFocus(host,this.shadowRoot);host.innerHTML=svg+chartInspector('schedule','<div class="cost-inspect schedule-inspect"></div>',windows.length);const chart=host.querySelector('svg'),target=host.querySelector('.schedule-inspect'),marker=chart.querySelector('.schedule-marker');let selected=windows.findIndex(v=>v.a===this._scheduleSelected?.a&&v.kind===this._scheduleSelected?.kind);if(selected<0)selected=windows.length?0:-1;let rendered=-2;const inspect=i=>{if(i===rendered)return;rendered=i;selected=i;const item=windows[i];this._scheduleSelected=item||null;marker.setAttribute('visibility',item?'visible':'hidden');if(item){marker.setAttribute('stroke',color(item.kind));const left=Math.max(L+.5,x(item.a)-1),right=Math.min(R-.5,x(item.b)+1);marker.setAttribute('x',left);marker.setAttribute('width',Math.max(.5,right-left));}target.innerHTML=item?`<div class="cost-grid schedule-inspect-grid fcmetrics">${this.fcMetric('Action',item.kind==='charge'?'Charge':'Export','schedule-action-'+item.kind)}${this.fcMetric(dayLabel(item.a)===dayLabel(item.b)?dayLabel(item.a):dayLabel(item.a)+'–'+dayLabel(item.b),timeLabels.range(item),'',scheduleRangeLabel(item.a,item.b,now,zone))}${this.fcMetric('Duration',this.durationLabel(item.b-item.a))}<div><small>${item.kind==='charge'?'Import rate':'Export rate'}</small><b>${item.unitRate}</b></div></div>`:`<div class="cost-note">${available?'No window selected':'Plan unavailable'}</div>`;};inspect(selected);const pick=e=>{const rect=chart.getBoundingClientRect(),t=now+((e.clientX-rect.left)*w/rect.width-L)/(R-L)*(end-now);let i=windows.findIndex(v=>t>=v.a&&t<v.b);if(i<0){let distance=Infinity;windows.forEach((v,j)=>{const delta=Math.min(Math.abs(x(t)-x(v.a)),Math.abs(x(t)-x(v.b)));if(delta<4&&delta<distance){i=j;distance=delta;}});}return i;};bindChartInteraction(chart,host,'schedule',windows.length,()=>selected,pick,inspect,this.shadowRoot);restoreChartFocus(host,this.shadowRoot,savedFocus);}


function renderScheduleHtml(kind){const windows=this.scheduleWindows(kind),now=Date.now(),label=kind==='charge'?'Next scheduled charge':'Next planned export',color=kind==='charge'?C.charge:C.export,icon=kind==='charge'?'mdi:arrow-up-circle':'mdi:arrow-down-circle',first=windows?.[0],time=w=>{const zone=this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone;return scheduleRangeLabel(w.a,w.b,now,zone);};return `<div class="fcschedule"><ha-icon icon="${icon}" style="color:${color}"></ha-icon><div><small class="schedule-label">${label}</small>${first?`<span class="schedule-time">${esc(time(first))}</span>`:''}</div><span class="schedule-countdown">${first?(first.a<=now?'<b>In progress</b>':'<span class="schedule-countdown-prefix">in</span> <b>'+esc(this.durationLabel(first.a-now))+'</b>'):windows?'<b>Not scheduled</b>':'<b>Unavailable</b>'}</span></div>`;}

export { renderScheduleUnitRate, renderScheduleTimeline, renderScheduleHtml };
