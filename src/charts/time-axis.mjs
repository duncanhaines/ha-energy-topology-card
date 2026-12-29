import { esc, midnight } from "../core/time-format.mjs";

function costTimeLabels(zone){
 const clock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:zone});
 const zoneFmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone,timeZoneName:'short'});
 const offsetFmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone,timeZoneName:'longOffset'});
 const part=(f,t)=>f.formatToParts(t).find(v=>v.type==='timeZoneName')?.value||'';
 const date=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:zone});
 const tm=t=>clock.format(t),offset=t=>part(offsetFmt,t),withZone=t=>tm(t)+' '+part(zoneFmt,t),localDay=t=>date.format(t);
 const transition=(a,b)=>offset(a)!==offset(b-1);
 const range=r=>{if(!r)return '—';const day=midnight(r.a,zone),end=midnight(day+30*3600000,zone),last=midnight(r.b,zone),lastEnd=midnight(last+30*3600000,zone);const show=transition(day,end)||transition(last,lastEnd)||offset(r.a)!==offset(r.b);return show?withZone(r.a)+'–'+withZone(r.b):tm(r.a)+'–'+tm(r.b);};
 return {tm,withZone,transition,range,localDay};
}

// SVG time labels are 9px. Estimate width conservatively without DOM or
// font measurement; prefer the existing cadence whenever it fits.
const timeLabelWidth=label=>[...String(label)].reduce((n,c)=>n+(c===':'?3:5.4),0);
function axisLabels(ticks,L,R,y,{rolling=false,uniform=false}={}){
 const positioned=[];let last=rolling?L+30:-Infinity;
 for(const tick of ticks){
  const {x,label}=tick,w=timeLabelWidth(label),anchor=x-L<1&&L<w/2?'start':R-x<15?'end':'middle';
  const left=x-(anchor==='end'?w:anchor==='middle'?w/2:0),right=left+w;
  if(left<L-15||right>R+7||left<last+4){if(uniform)return null;continue;}
  positioned.push({x,label,anchor});last=right;
 }
 return positioned.map(({x,label,anchor})=>`<text class="time-axis-label" x="${x}" y="${y}" text-anchor="${anchor}">${esc(label)}</text>`).join('');
}
function timeAxis(start,end,L,R,y,format,interval=3,rolling=false,zoneLabels=null){
 const candidates=[];
 for(let t=Math.ceil(start/900000)*900000;t<end;t+=900000){
  const label=format(t);if(!/^\d{2}:00$/.test(label))continue;
  candidates.push({t,label,x:L+(R-L)*(t-start)/(end-start)});
 }
 const ticksFor=cadence=>{
  let ticks=candidates.filter(v=>Number(v.label.slice(0,2))%cadence===0);
  if(!rolling&&!zoneLabels)ticks=ticks.filter((v,i)=>ticks.findIndex(q=>q.label===v.label)===i);
  // Don't conflate the two occurrences of a repeated hour; attach zone if
  // both are candidates on a transition day, and allow density to thin them.
  return ticks.map(v=>({...v,label:zoneLabels&&ticks.some(q=>q!==v&&q.label===v.label&&zoneLabels.localDay(q.t)===zoneLabels.localDay(v.t))?zoneLabels.withZone(v.t):v.label}));
 };
 for(const cadence of [...new Set([interval,interval*2,interval*4,24])]){
  const ticks=ticksFor(cadence);if(!ticks.length)continue;
  // For rolling ranges, drop labels immediately beside the fixed Now label.
  const usable=rolling?ticks.filter(v=>v.x-L>=32+timeLabelWidth(v.label)/2):ticks;
  const result=axisLabels(usable,L,R,y,{rolling,uniform:true});if(result!==null&&result!=='')return result;
 }
 return axisLabels(ticksFor(interval*2),L,R,y,{rolling})||'';
}
function costTransitionAxis(start,end,L,R,y,labels){
 return timeAxis(start,end,L,R,y,labels.tm,3,false,labels);
}
// Date ticks stay aligned with real daily rows, never aggregated.
function historyAxis(rows,L,R,y,format,x,w){
 const startEvery=Math.ceil(rows.length/(w<400?5:8));
 for(let every=Math.max(1,startEvery);every<=rows.length;every++){
  const ticks=rows.map((r,i)=>({x:x(i),label:format(r.t),i})).filter(v=>v.i%every===0);
  let last=-Infinity,fit=true;
  for(const v of ticks){const half=timeLabelWidth(v.label)/2;if(v.x-half<0||v.x+half>w||v.x-half<last+4){fit=false;break;}last=v.x+half;}
  if(fit)return ticks.map(v=>`<text x="${v.x}" y="${y}" text-anchor="middle">${esc(v.label)}</text>`).join('');
 }
 return '';
}
function renderDurationLabel(ms){const m=Math.max(0,Math.round(ms/60000));return (m>=60?Math.floor(m/60)+'h ':'')+m%60+'m';}

function relativeDayLabel(t,now,zone){const day=midnight(now,zone),next=midnight(day+30*3600000,zone),after=midnight(next+30*3600000,zone);return t>=day&&t<next?'today':t>=next&&t<after?'tomorrow':new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short'}).format(t);}
function renderClockLabel(t){const zone=this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone,now=Date.now(),clock=costTimeLabels(zone).tm(t);return clock+' '+relativeDayLabel(t,now,zone);}
function scheduleRangeLabel(a,b,now,zone){
 const labels=costTimeLabels(zone),range=labels.range({a,b}),first=relativeDayLabel(a,now,zone),last=relativeDayLabel(b,now,zone);
 if(first===last)return range+' '+last;
 // Preserve real local dates on cross-midnight windows, including offsets
 // for repeated/nonexistent wall times.
 const [start,end]=range.split('–');return start+' '+first+' – '+end+' '+last;
}

export { costTimeLabels, timeAxis, costTransitionAxis, historyAxis, relativeDayLabel, scheduleRangeLabel, renderDurationLabel, renderClockLabel };
