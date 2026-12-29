import { captureChartFocus, restoreChartFocus } from "../charts/interaction.mjs";
import { efmt, esc, fmt, midnight, sum } from "../core/time-format.mjs";
import { C } from "../core/visual-constants.mjs";
import { batteryEnergy } from "../energy/battery.mjs";
import { DAILY_SOURCE } from "../energy/daily.mjs";
import { SOURCES, dead, readings } from "../energy/live.mjs";
import { batteryIcon } from "../topology/icons.mjs";
import { isGrid } from "../topology/layout.mjs";

function renderBatterySummary(soc){
 const {cap,reserve}=this.batteryInputs(),b=batteryEnergy(cap,reserve,soc);
 let html='';
 if(b.valid){
  const parts=[{label:'Minimum SOC',weight:b.reserved,color:C.idle,value:efmt(b.reserved)},{label:'Available',weight:b.usable,color:C.discharge,value:efmt(b.usable),emphasis:true},{label:'Uncharged',weight:b.uncharged,color:C.track,value:efmt(b.uncharged)}];
  const load=b.usable===0?null:this.runtimeLoad(),ms=b.usable===0?0:Number.isFinite(load)&&load>0?b.usable/load*3600000:null;
  const runtime=Number.isFinite(ms)&&ms>=0&&ms<=Number.MAX_SAFE_INTEGER?this.durationLabel(ms):'—',empty=this.predictedEmpty();
  html+=`<div class="row fctotal available"><span>Available energy</span><b style="color:${C.discharge}">${efmt(b.usable)}</b></div><div class="fc-capacity-labels"><small>Stored · ${efmt(b.stored)}</small><small>Capacity · ${efmt(cap)}</small></div>`+this.fcBar(parts,'Minimum SOC, available energy and uncharged capacity')+this.fcSegments(parts)+`<div class="cost-grid${empty!=='—'?'':' one'} fcmetrics">`+this.fcMetric('Battery-only runtime',runtime,'','Based on previous 30-minute average house load; excludes conversion losses and other energy sources')+(empty!=='—'?this.fcMetric('Predicted empty',empty):'')+'</div>';
 }else{
  if(cap!=null)html+=this.fcRow(this._dashboard?'Configured usable capacity':'Capacity',efmt(cap));
  if(reserve!=null)html+=this.fcRow('Minimum SOC',efmt(reserve));
  // The Predbat forecast is an independent plan, not a calculation from the
  // inverter SOC or the newly configured reserve. Show only a valid prediction.
  if(this.capabilities.predbat){const empty=this.predictedEmpty();if(empty!=='—')html+=this.fcRow('Predicted empty',empty);}
 }
 return html;
}

function renderBatteryDailySummary(){const {values,sources}=this.dailySnapshot();const labelFor=key=>efmt(values[key],sources[key]===DAILY_SOURCE.estimate);return `<div class="cost-grid two battery-daily-summary">${[['Charged today','battery_charge',C.charge],['Discharged today','battery_discharge',C.discharge]].map(([label,key,color])=>`<div><small>${label}</small><b style="color:${color}">${esc(labelFor(key))}</b></div>`).join('')}</div>`;}

function renderUpdateBatteryHeading(panel){const v=readings(this.h,this.cfg),p=dead(v.battery_power,this.cfg),soc=v.battery_soc,icon=panel.querySelector('.battery-heading-icon'),value=panel.querySelector('.battery-heading-soc');if(!icon||!value)return;icon.setAttribute('icon',batteryIcon(soc,p));icon.style.color=p==null||p===0?C.idle:p>0?C.charge:C.discharge;value.hidden=!this.cfg.entities.battery_soc;value.textContent=soc==null?'—':Math.round(soc)+'%';const badge=panel.querySelector('.battery-heading-status'),status=this.capabilities.predbat?this.predbatStatus():null;if(badge){badge.hidden=!status;if(status){badge.querySelector('.fc-status-icon').style.background=status.color;badge.querySelector('ha-icon').setAttribute('icon',status.icon);badge.querySelector('.battery-status-text').textContent=status.text;}}}

function renderForecastDetails(d){const panel=this.q('.details');panel.hidden=!this.selected;if(!this.selected){this._powerSelectionKey=null;const chart=panel.querySelector('.power-detail');if(chart)chart._revision=null;return;}const id=this.selected;let html=this.summaryHeading(isGrid(id)?'grid_import':id,'');if(id==='battery')html+=this.batteryDailySummary();
if(isGrid(id)){
 let hasForecast=false;
 for(const key of (this.gridExportEnabled()?['grid_import','grid_export']:['grid_import'])){
  const imp=key==='grid_import',now=Date.now(),zone=this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone,end=midnight(midnight(now,zone)+30*3600000,zone),forecast=this.benchmark(key,end),actual=imp?d.ia:d.ea,remaining=this.forecastEnergyBetween(key,now,end),total=sum([actual,remaining]);
  if(!imp&&!this.gridExportSummaryVisible(actual,remaining,forecast,midnight(now,zone)))continue;
  if(this.capabilities.predbat&&(forecast!=null||remaining!=null)){hasForecast=true;html+=this.fcProgress(imp?'Grid import':'Grid export',total,actual,remaining,imp?C.import:C.export,forecast,!imp,key);}
  else html+=`<section class="fcsection review-actual review-tone-${imp?'import':'export'}">`+this.fcRow(imp?'Grid import today':'Grid export today',this.actualLabel(key,actual))+'</section>';
 }
 if(hasForecast)html+='<div class="muted">Forecast and variance vs midnight plan.</div>';
}
if(id==='home'){
 html+=this.homeSourceSummary();
 const now=Date.now(),zone=this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone,end=midnight(midnight(now,zone)+30*3600000,zone),raw=this.benchmark('home_power_forecast',end);
 if(!this.capabilities.predbat||(d.hr==null&&raw==null))html+='<section class="fcsection review-actual review-tone-home">'+this.fcRow('Consumption today',this.actualLabel('home',d.ha))+'</section>';
 else {const valid=d.home>0&&d.ha!=null&&d.hr!=null,part=valid?Math.min(1,Math.max(0,d.ha/d.home)):0;html+=`<section class="fcsection"><strong>Consumption today</strong><div class="row fctotal"><span>Expected total</span><b style="color:${C.home}">${efmt(d.home)}</b></div>${this.fcBar(valid?[{weight:part,color:C.home},{weight:1-part,color:C.track}]:[],valid?'Consumed versus expected daily consumption':'Progress unavailable','fcbar')}<div class="fcends"><div><small>Consumed</small><b>${this.actualLabel('home',d.ha)}</b></div><div><small>Remaining</small><b>${efmt(d.hr)}</b></div></div>`;html+='<div class="cost-grid two fcmetrics">'+this.fcMetric('Forecast',efmt(raw))+this.fcVariance(d.home,raw,false)+'</div></section><div class="muted">Compared with midnight plan.</div>';}
}
const solarRow=(label,value)=>'<section class="fcsection review-actual review-tone-solar">'+this.fcRow(label,value)+'</section>';
if(id==='solar'&&!this.capabilities.predbat){html+=solarRow('Generation today',this.actualLabel('solar',d.actual));const ar=this.fcEnergy('solar_hour_actual');if(ar!=null)html+=solarRow('Generation this hour',efmt(ar));}
if(id==='solar'&&this.capabilities.predbat){const now=Date.now(),zone=this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone,day=midnight(now,zone),hour=day+Math.floor((now-day)/3600000)*3600000,hr=this.solarDetailed(hour,hour+3600000)??this.fcEnergy('solar_hour_predbat'),ar=this.fcEnergy('solar_hour_actual'),rr=this.solarRemaining(now,hour+3600000);const next=this.solarRemaining(hour+3600000,hour+7200000);html+=(d.remaining!=null||d.solarBenchmark!=null?this.fcProgress('Today',d.solar,d.actual,d.remaining,C.solar,this.benchmark('solar_daily',midnight(day+30*3600000,zone)),true,'solar'):solarRow('Generation today',this.actualLabel('solar',d.actual)))+(ar===0&&(hr===0||rr===0)&&(hr==null||hr===0)&&(rr==null||rr===0)?'':rr!=null||hr!=null?this.fcProgress('Current hour',sum([ar,rr]),ar,rr,C.solar,this.solarDetailed(hour,hour+3600000,true)):ar!=null?solarRow('Generation this hour',efmt(ar)):'')+(next!=null?solarRow('Next hour forecast',efmt(next)):'');const week=this.fcWeek();if(week)html+='<section class="fcsection">'+week+'</section>';}
if(id==='battery'){
 html+=this.batterySummary(d.soc);
 const showExport=this.predbatPlannedExportEnabled();
 if(this.capabilities.predbat&&(this.scheduleWindows('charge')!==null||showExport&&this.scheduleWindows('export')!==null))html+='<section class="fcsection"><div class="schedule-head"><strong>Predbat schedule</strong><div class="cost-day schedule-range"><button data-schedule-hours="24">24h</button><button data-schedule-hours="48">48h</button></div></div><div class="schedule-timeline"></div>'+this.scheduleHtml('charge')+(showExport?this.scheduleHtml('export'):'')+'</section>';
}let savedChartFocus=null;if(panel._summaryHtml!==html){savedChartFocus=captureChartFocus(panel,this.shadowRoot);const chart=panel.querySelector('.power-detail'),timeline=id==='battery'?panel.querySelector('.schedule-timeline'):null;const focused=this.shadowRoot.activeElement===panel.querySelector('[data-close]'),scroll=panel.scrollTop;const heading=panel.firstElementChild,keepHeading=heading?.classList.contains('detail-heading')&&panel._detailId===id;panel._summaryHtml=html;panel._detailId=id;panel.dataset.detail=id;panel.innerHTML=html;if(keepHeading)panel.firstElementChild.replaceWith(heading);if(chart)panel.firstElementChild.after(chart);if(timeline)panel.querySelector('.schedule-timeline')?.replaceWith(timeline);panel.querySelector('[data-close]').onclick=()=>this.closeDetail();panel.scrollTop=scroll;if(focused)panel.querySelector('[data-close]').focus({preventScroll:true});}if(id==='battery')this.updateBatteryHeading(panel);this.powerDetails(panel,id);if(id==='battery'&&this.capabilities.predbat)this.scheduleTimeline(panel);restoreChartFocus(panel,this.shadowRoot,savedChartFocus);}

function renderLiveSolarForecast(actual){if(this.selected!=='solar')return;const now=Date.now(),n=this.solarRemaining(now,now+300000),predicted=n==null?null:n*12000,panel=this.q('.details');if(predicted==null){panel.querySelector('.fc-live')?.remove();return;}const div=document.createElement('section');div.className='fc-live fcsection';div.innerHTML='<strong>Solar forecast now</strong><div class="cost-grid fcmetrics">'+this.fcMetric('Predicted power',fmt(predicted))+this.fcMetric('Variance',actual==null?'—':(actual>=predicted?'+':'−')+fmt(Math.abs(actual-predicted)),actual==null?'':actual>predicted?'fcgood':actual<predicted?'fcbad':'')+'</div>';const old=panel.querySelector('.fc-live');if(!old)panel.append(div);else if(old.innerHTML!==div.innerHTML)old.replaceWith(div);}

function renderHomeSourceSummary(){const daily=this.view==='today',diagnostics=(daily?this.dailyDiagnostics:this.liveDiagnostics)?.map(m=>`<div class="muted">${esc(m)}</div>`).join('')||'';if(!this.capabilities.solar&&!this.capabilities.battery)return diagnostics?`<section class="fcsection grid-only-diagnostics">${diagnostics}</section>`:'';const mix=this.mix,parts=SOURCES.map(([key,col,label],i)=>({label,color:C[col],weight:mix?.amounts[i]??0,value:mix?(daily?efmt(mix.amounts[i],this.mixEstimated):fmt(mix.amounts[i])):'—',pct:mix?.pct[i]})).filter((_,i)=>i===1||(i===0&&this.capabilities.solar)||(i===2&&this.capabilities.battery));return `<section class="fcsection"><strong>${daily?'Incoming energy today':'Incoming power now'}</strong>${this.fcBar(parts,mix?'Gross incoming source mix':'Source mix unavailable')}${this.fcSegments(parts)}<div class="muted">Gross incoming ${daily?'energy':'power'}, not household supply attribution.${daily&&this.capabilities.battery?' Storage can be counted twice.':''}</div>${diagnostics}</section>`;}

export { renderBatterySummary, renderBatteryDailySummary, renderUpdateBatteryHeading, renderForecastDetails, renderLiveSolarForecast, renderHomeSourceSummary };
