import { chartInspector, captureChartFocus, restoreChartFocus, bindChartInteraction } from "../charts/interaction.mjs";
import { costChart, costGeometry } from "../charts/costs.mjs";
import { costTimeLabels } from "../charts/time-axis.mjs";
import { entityStatus } from "../core/entities.mjs";
import { costDelta } from "../core/series.mjs";
import { esc, midnight } from "../core/time-format.mjs";
import { C } from "../core/visual-constants.mjs";
import { scaledCost } from "../costs/currency.mjs";
import { costActualDelta, costSum } from "../costs/model.mjs";
import { COST_COLOUR_STEPS, costPresentation, exportCostPresentation } from "../costs/presentation.mjs";
import { costComplete, costDayRows, costOverlaps, costPeriod, costWithin, sameCostRate } from "../costs/tariffs.mjs";
import { width } from "../topology/markup.mjs";

function renderUpdateCosts(){const panel=this.q('.costs');if(!this.h)return;
const now=Date.now(),zone=this.h.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone,day=midnight(now,zone),prev=midnight(day-1,zone),end=midnight(day+30*3600000,zone),nextEnd=midnight(end+30*3600000,zone),model=this.costModel(),presentation=costPresentation(model.currency,this.cfg.tariff_colour_step??COST_COLOUR_STEPS[model.currency]),ids=model.ids,avail=model.availability,importTariff=model.import,exportTariff=model.export,showExport=avail.exportActual;
const today=costWithin(importTariff.intervals,day,end),tomorrow=costWithin(importTariff.intervals,end,nextEnd),yesterday=costWithin(importTariff.intervals,prev,day);
const exportToday=costWithin(exportTariff.intervals,day,end),exportTomorrow=costWithin(exportTariff.intervals,end,nextEnd),exportYesterday=costWithin(exportTariff.intervals,prev,day);
const exportDays=[[exportYesterday,prev,day],[exportToday,day,end],[exportTomorrow,end,nextEnd]],relevantExport=exportDays.flatMap(([rows])=>rows);
const exportPlotConflict=costWithin(exportTariff.conflicts,prev,nextEnd),sameFullExport=relevantExport.length>0&&exportDays.every(([rows,a,b])=>!rows.length||costComplete(rows,a,b))&&relevantExport.every(r=>sameCostRate(r.rate,relevantExport[0].rate))&&!exportPlotConflict.length;
const exportNowPeriod=costPeriod(exportTariff.intervals,now),exportScalarConflict=exportNowPeriod&&exportTariff.current!=null&&Math.abs(exportNowPeriod.rate-exportTariff.current)>1e-7;
// Explicit fixed and complete, uniform published export retain the compact reference layout.
const showExportChart=avail.exportRates&&!exportTariff.fixedConfigured&&!!(relevantExport.length||exportPlotConflict.length)&&(!sameFullExport||exportScalarConflict);
const showImportChart=avail.importTariff&&!!(today.length||yesterday.length||tomorrow.length);
this.costLoad(ids,day,prev,now,avail,!!(today.length||yesterday.length),showExportChart&&!!(exportToday.length||exportYesterday.length||costWithin(exportTariff.conflicts,prev,end).length));
const hasTomorrow=tomorrow.length>0||showExportChart&&(exportTomorrow.length>0||costWithin(exportTariff.conflicts,end,nextEnd).length>0),days=hasTomorrow?['today','tomorrow']:['yesterday','today'];if(!days.includes(this._costDay))this._costDay='today';
const imp=model.actual.import,exp=showExport?model.actual.export:0,standing=model.actual.standing,exportRate=exportTariff.current,cur=importTariff.current,next=importTariff.next;
const fi=this.costForecast('grid_import'),fe=this.costForecast('grid_export'),forecastStart=fi[0]?.[0],fresh=fi.length>1&&Number.isFinite(forecastStart)&&Math.abs(now-forecastStart)<=10*60000;
const conflictsScalar=(tariff,r)=>{const current=costPeriod(tariff.intervals,now),upcoming=current&&tariff.intervals.find(v=>v.a===current.b);
 return !!r&&((current&&r.a<current.b&&r.b>current.a&&tariff.current!=null&&Math.abs(tariff.current-current.rate)>1e-7)||(upcoming&&r.a<upcoming.b&&r.b>upcoming.a&&tariff.next!=null&&Math.abs(tariff.next-upcoming.rate)>1e-7));};
let importCreditBreakdown=null;
const remaining=(pts,tariff,key)=>{if(pts.length<2||Math.abs(pts[0][0]-now)>600000||pts.at(-1)[0]<end)return null;
 const start=Math.max(now,pts[0][0]);if(start>=end)return start===end?0:null;const assumed=this.costAssumedData(key),bounds=new Set([start,end]);
 const add=t=>{if(t>start&&t<end)bounds.add(t);};for(const p of pts)add(p[0]);for(const r of [...tariff.intervals,...tariff.conflicts]){add(r.a);add(r.b);}for(const t of assumed.boundaries)add(t);
 // Keep the established five-minute forecast sampling, but split at every
 // source/rate boundary rather than applying one price across a change.
 for(let t=day;t<end;t+=300000)add(t);
 const edges=[...bounds].sort((a,b)=>a-b);let cost=0,credit=0,otherCost=0,verified=pts[0][0]<=now;
 for(let i=0;i<edges.length-1;i++){const a=edges[i],b=edges[i+1],n=costDelta(pts,a,b);if(n==null)return null;if(n===0)continue;
  const published=costPeriod(tariff.intervals,a);
  if(costOverlaps(tariff.conflicts,a,b)||conflictsScalar(tariff,published))return null;
  const rate=published&&published.b>=b?published.rate:tariff.fixed??assumed.rate(a,b);if(rate==null)return null;const amount=n*rate;cost+=amount;
  // Only present an explanatory import breakdown when the priced energy is
  // covered by published/explicit fixed tariffs, not assumed fallback rates.
  if(!(published&&published.b>=b)&&tariff.fixed==null)verified=false;
  if(amount<0)credit-=amount;else otherCost+=amount;
 }
 if(key==='cost_import_rates'&&verified&&[cost,credit,otherCost].every(Number.isFinite))importCreditBreakdown={credit,otherCost,net:cost};
 return Number.isFinite(cost)?cost:null;
};
const ri=remaining(fi,importTariff,'cost_import_rates'),publishedExport=costWithin(exportTariff.intervals,day,end),re=remaining(fe,exportTariff,'cost_export_rates'),ei=imp!=null&&ri!=null?imp+ri:null,ee=!showExport?0:exp!=null&&re!=null?exp+re:null,expectedNet=this.costExpectedNet(standing);
const published={today,yesterday,tomorrow}[this._costDay],bounds={today:[day,end],yesterday:[prev,day],tomorrow:[end,nextEnd]}[this._costDay],conflicts=costWithin(importTariff.conflicts,...bounds),rateSet=costDayRows(published,conflicts,...bounds);
const actualPts=this._costRaw?.pts||[],actualEnd=this._costRaw?.at??0;
const slotRows=rateSet.map(r=>{const todaySlot=r.a>=day&&r.a<end,old=r.b<=now;const aEnd=Math.min(r.b,actualEnd,now),startDay=r.a<day?prev:day;let a=null,f=null;if(aEnd>r.a&&r.a<now&&actualPts.length)a=costActualDelta(actualPts,r.a,aEnd,startDay,r.a<day?day:end);if(r.b>now&&fresh){const fa=Math.max(r.a,now,fi[0][0]);if(r.b>fa)f=costDelta(fi,fa,r.b);}
 const label=r.conflict?'Conflicting rates':r.rate==null?'Rate unavailable':conflictsScalar(importTariff,r)?'Rate conflict':old?(a!=null?'Actual':'No actual data'):todaySlot&&r.a<now?'In progress':f!=null?'Forecast':'Upcoming';
 return {...r,costRate:conflictsScalar(importTariff,r)?null:r.rate,actual:a,forecast:f,label:label+(r.rate!=null&&r.sourceA!=null?' · partial interval':'')};});
const exportPublished={today:exportToday,yesterday:exportYesterday,tomorrow:exportTomorrow}[this._costDay],exportConflicts=costWithin(exportTariff.conflicts,...bounds);
const exportRateSet=showExportChart?costDayRows(exportPublished,exportConflicts,...bounds):[],exportPts=this._costExportRaw?.pts||[],exportEnd=this._costExportRaw?.at??0,exportFresh=fe.length>1&&Math.abs(now-fe[0][0])<=600000;
const exportRows=exportRateSet.map(r=>{
 const old=r.b<=now,aEnd=Math.min(r.b,exportEnd,now),startDay=r.a<day?prev:day;
 const a=r.a<now&&aEnd>r.a&&exportPts.length?costActualDelta(exportPts,r.a,aEnd,startDay,r.a<day?day:end):null;
 const fa=Math.max(r.a,now,fe[0]?.[0]??Infinity);
 const f=exportFresh&&r.b>fa&&fe[0][0]<=fa&&fe.at(-1)[0]>=r.b&&!fe.some((p,i)=>i&&p[0]>fa&&fe[i-1][0]<r.b&&p[1]<fe[i-1][1])?costDelta(fe,fa,r.b):null;
 const conflict=conflictsScalar(exportTariff,r),label=r.conflict?'Conflicting rates':r.rate==null?'Rate unavailable':conflict?'Rate conflict':old?(a==null?'No actual data':aEnd<r.b?'Partial actual':'Actual'):r.a<now?'In progress':f!=null?'Forecast':'Upcoming';
 return {...r,actual:a,forecast:f,costRate:conflict?null:r.rate,label:label+(r.rate!=null&&r.sourceA!=null?' · partial interval':'')};
});
const exportPresentation=exportCostPresentation(model.currency,this.cfg.export_tariff_colour_step??COST_COLOUR_STEPS[model.currency]);
const stats=this._costStats||{},statTime=v=>typeof v==='number'?(v<1e12?v*1000:v):Date.parse(v),map=(id,k)=>new Map((Array.isArray(stats[id])?stats[id]:[]).filter(v=>!this._dashboard||Number.isFinite(statTime(v.start))&&midnight(statTime(v.start),zone)===statTime(v.start)&&midnight(statTime(v.start)+30*3600000,zone)===statTime(v.end)).map(v=>[statTime(v.start),scaledCost(v[k],this.costStatFactor(id))])),im=map(ids.import_cost,'change'),em=map(ids.export_credit,'change'),sm=map(ids.standing,'mean'),smin=map(ids.standing,'min'),smax=map(ids.standing,'max');let dates=[],t=day;for(let i=0;i<36;i++){t=midnight(t-1,zone);dates.unshift(t);}const all=dates.map(t=>({t,imp:im.get(t)??null,exp:showExport?(em.get(t)??null):0,standing:smin.get(t)===smax.get(t)?sm.get(t)??null:null})),hist=all.slice(6).map((v,i)=>({...v,avgI:costSum(all.slice(i,i+7).map(x=>x.imp),7),avgE:costSum(all.slice(i,i+7).map(x=>x.exp),7)}));const ti=costSum(hist.map(v=>v.imp)),te=costSum(hist.map(v=>v.exp)),ts=costSum(hist.map(v=>v.standing)),coverage=hist.filter(v=>(!avail.hasImport||v.imp!=null)&&(!avail.hasExport||v.exp!=null)).length;const net=(a,b)=>a!=null&&b!=null?a-b:null;const money=v=>esc(presentation.money(v));const timeLabels=costTimeLabels(zone),tm=timeLabels.tm,dt=t=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:zone}).format(t);const rateText=r=>esc(presentation.rate(r));const timeRange=r=>esc(timeLabels.range(r));const current=costPeriod(importTariff.intervals,now),upcoming=current&&importTariff.intervals.find(r=>r.a===current.b);const headline=(label,value,col,sub='')=>`<div><small>${label}</small><b style="color:${col}">${value}</b>${sub?`<small>${sub}</small>`:''}</div>`;const width=Math.max(220,Math.min(700,Math.round(panel.clientWidth-20)||350));const actualKey=this._costDay+':'+bounds[0]+':'+zone;const defaultSlot=Math.max(0,slotRows.findIndex(r=>r.a<=now&&r.b>now));if(this._costSelectedDay!==actualKey){this._costSelectedDay=actualKey;this._costExportSlot=null;this._costExportSlotTime=null;this._costSlot=this._costDay==='yesterday'?Math.max(0,slotRows.length-1):defaultSlot;}else if(Number.isFinite(this._costSlotTime)){const i=slotRows.findIndex(r=>r.a<=this._costSlotTime&&this._costSlotTime<r.b);if(i>=0)this._costSlot=i;}this._costSlot=Math.max(0,Math.min(slotRows.length-1,this._costSlot??defaultSlot));this._costSlotTime=slotRows[this._costSlot]?.a;
const defaultExport=this._costDay==='yesterday'?Math.max(0,exportRows.length-1):Math.max(0,exportRows.findIndex(r=>r.a<=now&&r.b>now));
if(Number.isFinite(this._costExportSlotTime)){const i=exportRows.findIndex(r=>r.a<=this._costExportSlotTime&&this._costExportSlotTime<r.b);if(i>=0)this._costExportSlot=i;}
this._costExportSlot=Math.max(0,Math.min(exportRows.length-1,this._costExportSlot??defaultExport));this._costExportSlotTime=exportRows[this._costExportSlot]?.a;this._costHist=Math.max(0,Math.min(hist.length-1,this._costHist??hist.length-1));
const coverageNote=(published.length&&!costComplete(published,...bounds)?`<div class="cost-note">Rates available until ${esc(tm(published.at(-1).b))}${published[0].a!==bounds[0]||published.some((r,i)=>i&&r.a!==published[i-1].b)?' · gaps in published rates':''}</div>`:'')+(conflicts.length?'<div class="cost-note">Conflicting published rates</div>':'');
const canNet=avail.hasImport&&(!showExport||avail.hasExport);
const incompatibleActual=[ids.import_cost,showExport?ids.export_credit:null,ids.standing].some(id=>id&&entityStatus(this.h,id)==='present'&&this.costStatFactor(id)==null);
const expected=(incompatibleActual?null:expectedNet)??net(ei,ee),actualNet=canNet&&(!this._dashboard||!showExport||model.actual.importEnd===model.actual.exportEnd)?net(imp,exp):null;
const heroLeft=canNet?headline('Net cost so far',money(actualNet),'currentColor'):'';
const heroRight=Number.isFinite(expected)?headline('Expected net cost',money(expected),'currentColor'):'';
const importBox=avail.hasImport?headline('Import',money(imp),C.import,ei!=null?money(ei)+' expected':''):'';
const exportBox=avail.hasExport?headline('Export credit',money(exp==null?null:-exp),C.export,ee!=null?money(-ee)+' expected':''):'';
const dailyHero=heroLeft+heroRight,dailyRows=importBox+exportBox;
const dashboardNote=Object.keys(this._dashboard?.refs.costs||{}).length?'<div class="cost-note">'+(avail.hasStanding?'Recorded energy costs':'Energy costs only · standing charges not included')+([model.actual.importEnd,model.actual.exportEnd].filter(Number.isFinite).length?' · Recorded to '+esc(tm(Math.min(...[model.actual.importEnd,model.actual.exportEnd].filter(Number.isFinite)))):'')+'</div>':'';
const standingNote=avail.hasStanding?`<div class="cost-note">${standing==null?'Standing charge unavailable':(dailyHero||dailyRows?'Excludes daily standing charge of ':'Daily standing charge of ')+money(standing)}</div>`:'';
// Gross negative-rate import credit and net remaining import forecast are
// separate; neither changes or reconciles the independent Predbat net forecast.
const creditInfo=avail.hasImport&&ei!=null&&importCreditBreakdown&&money(importCreditBreakdown.credit)!==money(0)?importCreditBreakdown:null;
const creditHtml=creditInfo?`<div class="cost-negative-credit"${this.h?.themes?.darkMode?' style="--negative-credit-color:#8bb6f0"':''}><div class="credit-main"><small>Forecast negative-rate import credit</small><b>${money(-creditInfo.credit)}</b></div><div class="cost-note">Other import costs ${money(creditInfo.otherCost)} · Remaining import cost <strong>${money(creditInfo.net)}</strong></div></div>`:'';
const heroPair=!!(heroLeft&&heroRight),rowPair=!!(importBox&&exportBox),groupedPair=!!(dailyRows&&dailyHero);
const componentGroup=dailyRows?`<div class="daily-components" role="group" aria-label="Import and export costs"><div class="cost-grid ${rowPair?'two':'one'}">${dailyRows}</div>${creditHtml}${dailyHero?'':standingNote}</div>`:'';
const hierarchyClass=heroPair?(actualNet==null?' emphasize-expected':' emphasize-actual'):'';
const netGroup=dailyHero?`<div class="daily-net" role="group" aria-label="Net costs"><div class="cost-grid hero ${heroPair?'two':'one'}${hierarchyClass}">${dailyHero}</div>${standingNote}</div>`:'';
const dailyHtml=avail.hasDaily||dailyHero?`<section class="costs-today-grouped costs-today-hierarchy costs-today-spacious"><h3>Today's costs</h3><div class="daily-groups${groupedPair?' has-pair':''}">${componentGroup}${netGroup}</div>${!dailyRows&&!dailyHero?standingNote:''}${dashboardNote}</section>`:'';
const showCur=importTariff.fixedConfigured||importTariff.currentConfigured||!!current||importTariff.scheduleConfigured&&costOverlaps(importTariff.conflicts,now,now+1),showNext=!importTariff.fixedConfigured&&(importTariff.nextConfigured||!!upcoming);
// Published intervals are usable even if no separate current/next sensor was mapped.
const rateCur=importTariff.fixedConfigured?importTariff.fixed:importTariff.currentConfigured?cur:current?.rate??null,rateNext=importTariff.nextConfigured?next:upcoming?.rate??null;
const exportPeriod=costPeriod(exportTariff.intervals,now);
const rateExport=exportTariff.fixedConfigured?exportTariff.fixed:exportTariff.currentConfigured?exportRate:exportPeriod?.rate??null;
const exportFixed=exportTariff.fixedConfigured||costComplete(publishedExport,day,end)&&publishedExport.every(r=>r.rate===publishedExport[0].rate)&&!conflictsScalar(exportTariff,exportPeriod);
const heads=[showCur?headline('Current import',rateText(rateCur),presentation.color(rateCur),importTariff.fixedConfigured&&rateCur!=null?'Fixed rate':current?timeRange(current):''):'',showNext?headline('Next import',rateText(rateNext),presentation.color(rateNext),upcoming?timeRange(upcoming):''):'',avail.exportRates?headline('Export',rateText(rateExport),showExportChart?exportPresentation.color(rateExport):C.export,rateExport==null?'':exportFixed?(exportTariff.fixedConfigured?'Fixed rate':'Fixed rate today'):exportPeriod?timeRange(exportPeriod):''):''].filter(Boolean);
const tariffGraph=showImportChart&&published.length?costChart(slotRows,{width,tariff:true,dark:!!this.h?.themes?.darkMode,now,selected:this._costSlot,format:tm,presentation,timeLabels}):'';
const scheduleConfigured=importTariff.scheduleConfigured;
const exportConflictNote=costWithin(exportTariff.conflicts,day,end).length?'<div class="cost-note">Conflicting published export rates</div>':'';
const exportGraph=showExportChart&&exportPublished.length?costChart(exportRows,{width,tariff:true,direction:'export',dark:!!this.h?.themes?.darkMode,now,selected:this._costExportSlot,format:tm,presentation:exportPresentation,timeLabels}):'';
const exportCoverage=(exportPublished.length&&!costComplete(exportPublished,...bounds)?'<div class="cost-note">Export rates incomplete for this day · gaps remain unavailable</div>':'')+(exportConflicts.length?'<div class="cost-note">Conflicting published export rates</div>':'');
const exportHtml=showExportChart?`<h4 class="tariff-direction${showImportChart?' chart-separator':''}">Export</h4>${exportGraph}${exportCoverage}${exportGraph?chartInspector('export','<div class="cost-inspect" data-inspect="export"></div>',exportRows.length):'<div class="cost-note">Export tariff data unavailable for this day</div>'}${this._costExportRawError&&exportGraph?`<small class="cost-note">${esc(this._costExportRawError)}</small>`:''}`:'';

const tariffHtml=avail.hasTariff?`<section><h3>Tariffs</h3>${heads.length?`<div class="cost-grid ${['','one','two','three'][heads.length]}">${heads.join('')}</div>`:''}${showImportChart||showExportChart?`<div class="cost-day" role="group" aria-label="Tariff day">${days.map(d=>`<button data-cost-day="${d}" aria-pressed="${d===this._costDay}">${d[0].toUpperCase()+d.slice(1)}</button>`).join('')}</div>`:''}${showExportChart&&showImportChart?'<h4 class="tariff-direction">Import</h4>':''}${tariffGraph}${coverageNote}${showExportChart?'':exportConflictNote}${tariffGraph?chartInspector('tariff','<div class="cost-inspect" data-inspect="tariff"></div>',slotRows.length):scheduleConfigured?'<div class="cost-note">Import tariff data unavailable for this day</div>':''}${exportHtml}${avail.exportRates&&rateExport==null?'<div class="cost-note">Export tariff unavailable</div>':''}${this._costRawError&&tariffGraph?`<small class="cost-note">${esc(this._costRawError)}</small>`:''}</section>`:'';
// History-only filter. Keep the overall 30-day totals independent of the displayed series.
const importHistory=avail.hasImport&&hist.some(v=>v.imp!=null),exportHistory=avail.hasExport&&hist.some(v=>v.exp!=null),anyHistory=importHistory||exportHistory;
const historyModes=['combined','import','export'],historySelector=importHistory&&exportHistory;
const historyMode=historySelector&&historyModes.includes(this._costHistoryMode)?this._costHistoryMode:'combined';
const historyImport=avail.hasImport&&historyMode!=='export',historyExport=avail.hasExport&&historyMode!=='import',historyNet=historyMode==='combined'&&canNet;
const historyCoverage=historyMode==='combined'?coverage:hist.filter(v=>historyMode==='import'?v.imp!=null:v.exp!=null).length;
const historyCoverageLabel=historyMode==='combined'?(canNet?'complete days':'days with mapped cost history'):'days with '+historyMode+' cost history';
const historyControls=historySelector?`<div class="cost-day" role="group" aria-label="Cost history view">${historyModes.map(m=>`<button data-cost-history="${m}" aria-pressed="${m===historyMode}">${m[0].toUpperCase()+m.slice(1)}</button>`).join('')}</div>`:'';
const historyGraph=anyHistory?costChart(hist.map(v=>({...v,imp:historyImport?v.imp:null,avgI:historyImport?v.avgI:null,exp:historyExport?v.exp:null,avgE:historyExport?v.avgE:null})),{width,tariff:false,dark:!!this.h?.themes?.darkMode,selected:this._costHist,format:dt,historyMode,presentation}):'';
const historyRows=(avail.hasImport?headline('Import',money(ti),C.import):'')+(avail.hasExport?headline('Export credit',money(te==null?null:-te),C.export):'');
const historyHtml=avail.hasHistory?`<section><h3>Last 30 days</h3><div class="cost-note cost-date-range">${dt(hist[0].t)} – ${dt(hist.at(-1).t)} ${new Intl.DateTimeFormat('en-GB',{year:'numeric',timeZone:zone}).format(hist.at(-1).t)}</div>${anyHistory?`${canNet?`<div class="cost-grid hero one">${headline('Net energy cost',money(net(ti,te)),'currentColor')}</div>`:''}${avail.hasStanding?`<div class="cost-note">${ts==null?'Standing charge history incomplete':'Excludes '+money(ts)+' standing charges'}</div>`:''}<div class="cost-grid ${avail.hasImport&&avail.hasExport?'two':'one'}">${historyRows}</div>${historyControls}${historyGraph}${chartInspector('history','<div class="cost-inspect" data-inspect="history"></div>',hist.length)}${historyCoverage<30?`<div class="cost-note">${historyCoverage}/30 ${historyCoverageLabel}${this._costStatsToken?' · Loading…':''}</div>`:''}`:`<div class="cost-note">${this._costStatsToken?'Loading history…':this._costError?'Historical cost statistics unavailable.':'Historical cost data unavailable'}</div>`}${anyHistory&&this._costError?`<div class="cost-note">${esc(this._costError)}</div>`:''}</section>`:'';
const html=dailyHtml+tariffHtml+historyHtml;
let savedFocus=null;if(panel._html!==html){savedFocus=captureChartFocus(panel,this.shadowRoot);const focusedHistory=this.shadowRoot.activeElement?.dataset?.costHistory;panel._html=html;panel.innerHTML=html;panel.querySelectorAll('[data-cost-day]').forEach(b=>b.onclick=()=>{this._costDay=b.dataset.costDay;this.update();});panel.querySelectorAll('[data-cost-history]').forEach(b=>b.onclick=()=>{this._costHistoryMode=b.dataset.costHistory;this.update();});if(historySelector&&historyModes.includes(focusedHistory))panel.querySelector(`[data-cost-history="${focusedHistory}"]`)?.focus({preventScroll:true});}const inspect=(kind,index)=>{const rows=kind==='tariff'?slotRows:kind==='export'?exportRows:hist,d=rows[index],target=panel.querySelector(`[data-inspect="${kind}"]`);if(!target)return;if(!d){target.textContent='No data available';return;}if(kind==='tariff'){const energy=d.actual!=null?d.actual:d.forecast;const both=d.actual!=null&&d.forecast!=null;target.innerHTML=`<div class="cost-inspect-title"><b>${timeRange(d)}</b><small>${d.label}</small></div><div class="cost-grid three">${headline('Unit rate',rateText(d.rate),presentation.color(d.rate))}${headline('Import',energy==null?'—':energy.toFixed(2)+' kWh',C.import,both?d.forecast.toFixed(2)+' kWh forecast':'')}${headline('Cost',money(energy==null||d.costRate==null?null:energy*d.costRate),'currentColor',both?money(d.costRate==null?null:d.forecast*d.costRate)+' forecast':'')}</div>`;}else if(kind==='export'){const energy=d.actual??d.forecast,both=d.actual!=null&&d.forecast!=null,amount=energy==null||d.costRate==null?null:-energy*d.costRate;target.innerHTML=`<div class="cost-inspect-title"><b>${timeRange(d)}</b><small>${d.label}</small></div><div class="cost-grid three">${headline('Unit rate',rateText(d.rate),exportPresentation.color(d.rate))}${headline('Export',energy==null?'—':energy.toFixed(2)+' kWh',C.export,both?d.forecast.toFixed(2)+' kWh forecast':'')}${headline(d.rate<0?'Cost':'Export credit',money(amount),'currentColor',both?money(d.costRate==null?null:-d.forecast*d.costRate)+' forecast':'')}</div>`;}else target.innerHTML=`<div class="cost-inspect-title"><b>${dt(d.t)}</b>${historyNet?`<b>${money(net(d.imp,d.exp))} net</b>`:''}</div><div class="cost-grid ${historyImport&&historyExport?'two':'one'}">${historyImport?headline('Import',money(d.imp),C.import):''}${historyExport?headline('Export credit',money(d.exp==null?null:-d.exp),C.export):''}</div>`;const svg=panel.querySelector(`[data-chart="${kind}"]`);if(svg){const marker=svg.querySelector('.cost-selection');const L=Number(svg.dataset.left),step=Number(svg.dataset.step),geometry=costGeometry(rows,L,L+rows.length*step,kind!=='history');marker?.setAttribute('x',String(geometry.left(index)));marker?.setAttribute('width',String(geometry.span(index)));const outline=svg.querySelector('.tariff-selection-marker');outline?.setAttribute('x',String(geometry.left(index)));outline?.setAttribute('width',String(geometry.span(index)));}};inspect('tariff',this._costSlot);if(showExportChart)inspect('export',this._costExportSlot);inspect('history',this._costHist);panel.querySelectorAll('[data-chart]').forEach(svg=>{
 const kind=svg.dataset.chart,n=Number(svg.dataset.count),rows=kind==='tariff'?slotRows:kind==='export'?exportRows:hist;
 const get=()=>kind==='tariff'?this._costSlot:kind==='export'?this._costExportSlot:this._costHist;
 const pick=e=>{const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)*width/r.width,L=Number(svg.dataset.left),step=Number(svg.dataset.step);return costGeometry(rows,L,L+n*step,kind!=='history').pick(x);};
 const select=i=>{if(kind==='tariff'){this._costSlot=i;this._costSlotTime=slotRows[i]?.a;}else if(kind==='export'){this._costExportSlot=i;this._costExportSlotTime=exportRows[i]?.a;}else this._costHist=i;inspect(kind,i);};
 bindChartInteraction(svg,panel,kind,n,get,pick,select,this.shadowRoot);
});restoreChartFocus(panel,this.shadowRoot,savedFocus);}


export { renderUpdateCosts };
