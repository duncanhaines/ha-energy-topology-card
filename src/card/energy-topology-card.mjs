import {dashboardRefresh,dashboardSnapshot} from "../discovery/dashboard-data.mjs";
import { AUTO,setupMode,validateSetupMode } from "../discovery/overrides.mjs";
import { beginDiscovery, leaveDiscovery, connectDiscovery, disconnectDiscovery, startDiscovery } from "../discovery/setup.mjs";
import { renderPowerDetails, renderPowerSpec } from "../charts/power.mjs";
import { renderClockLabel, renderDurationLabel } from "../charts/time-axis.mjs";
import { capabilities, normalizeConfig } from "../core/config.mjs";
import { PHASES, PV_KEYS } from "../core/constants.mjs";
import { energyRead, entityStatus, read } from "../core/entities.mjs";
import { sameReading } from "../core/numbers.mjs";
import { fmt, midnight, sum } from "../core/time-format.mjs";
import { C } from "../core/visual-constants.mjs";
import { costCurrency } from "../costs/currency.mjs";
import { modelCostAssumedRate, modelCostAvailability, modelCostExpectedNet, modelCostForecast, modelCostIds, modelCostModel, modelCostNum, modelCostStatFactor, modelLiveGridRate } from "../costs/model.mjs";
import { modelBatteryInputs, modelBatteryPredbatInputs, modelPredictedEmpty } from "../energy/battery.mjs";
import { DAILY_SOURCE, dailyHardwareKeys, resolveDailyEnergy } from "../energy/daily.mjs";
import { historyTotals, recordedPoints } from "../energy/history.mjs";
import { calculate, dead, proportionalMix, readings, sourceMix } from "../energy/live.mjs";
import { modelBenchmark, modelFcActual, modelFcData, modelForecastEnergyBetween, modelPowerForecast, modelSolarDetailed, modelSolarRemaining } from "../providers/forecasts.mjs";
import { modelCostAssumedData, modelFcEnergy, modelFcNum, modelFcState, modelFcText, modelForecastStatus, modelPredbatPlannedExportEnabled, modelPredbatStatus, modelScheduleWindows } from "../providers/predbat.mjs";
import { batteryIcon, paintSolarIcon, solarPositionIcon } from "../topology/icons.mjs";
import { N, isGrid, topologyLayout } from "../topology/layout.mjs";
import { renderLiveNodeAccessibility, renderFitValues, renderLayoutTopology, renderNodeKeys, renderPaintEdges, renderPaintGauge, renderPaintMix, renderPaintPVJunction, renderPaintPredbatStatus, renderPaintUnconfigured, renderPhaseKeys, renderUpdateHomeColor, renderUpdatePhaseColours, renderUpdateToday } from "../topology/render.mjs";
import { renderUpdateCosts } from "../ui/costs.mjs";
import { renderActualLabel, renderFcBar, renderFcMetric, renderFcProgress, renderFcRow, renderFcSegments, renderFcVariance, renderFcWeek, renderSummaryHeading } from "../ui/detail-primitives.mjs";
import { renderBatteryDailySummary, renderBatterySummary, renderForecastDetails, renderHomeSourceSummary, renderLiveSolarForecast, renderUpdateBatteryHeading } from "../ui/details.mjs";
import { renderScheduleHtml, renderScheduleTimeline, renderScheduleUnitRate } from "../ui/schedule.mjs";
import { renderBindViewport, renderBuild, renderCloseDetail, renderFocusDetail, renderSyncMotion, renderTransform } from "../ui/shell.mjs";

class EnergyTopologyCard extends HTMLElement{
// Costs: one validated currency, signed import cost, positive export revenue.
gridExportEnabled(){if(this.capabilities.solar||this.capabilities.battery)return true;const day=midnight(Date.now(),this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone);if(this._dashboard?.refs.energy.grid_export||this.cfg.daily_entities?.grid_export||this.cfg.cumulative_entities?.grid_export||this.cfg.cost_entities?.export_credit||this.cfg.cost_entities?.export_energy)return true;const sign=this.cfg.grid_positive_is==='export'?-1:1,raw=read(this.h,this.cfg.entities.grid_power),cache=this._powerCaches?.get('grid');if((raw!=null&&dead(raw*sign,this.cfg)<0)||(this.history?.start===day&&this.history.total?.grid_export>0)||(cache?.day===day&&cache.points.get(this.cfg.entities.grid_power)?.some(([t,v])=>t>=day&&v!=null&&v*sign<0)))this._gridExportDay=day;return this._gridExportDay===day;}
gridExportSummaryVisible(actual,remaining,benchmark,day){
 // The day latch uses unrounded energy, including exports that format as 0.00 kWh.
 if(actual>0)this._gridExportSummaryDay=day;
 return this._gridExportSummaryDay===day||actual!==0||remaining!==0||benchmark>0;
}
costIds(){return modelCostIds.apply(this,arguments);}
costNum(id,currency){return modelCostNum.apply(this,arguments);}
costAvailability(){return modelCostAvailability.apply(this,arguments);}
costModel(){return modelCostModel.apply(this,arguments);}
// Live uses the same direction, native currency and source precedence as Costs.
 // Never borrow the opposite direction, an assumed forecast tariff, or a future slot.
liveGridRate(power){return modelLiveGridRate.apply(this,arguments);}
costForecast(key){return modelCostForecast.apply(this,arguments);}
// Only forecast calculations may use Predbat's assumed tariffs; published charts stay unchanged.
costAssumedData(key){return modelCostAssumedData.apply(this,arguments);}
costAssumedRate(key,t){return modelCostAssumedRate.apply(this,arguments);}
costExpectedNet(standing){return modelCostExpectedNet.apply(this,arguments);}
costStatFactor(id){return modelCostStatFactor.apply(this,arguments);}
costLoad(ids,day,prev,now,availability=this.costAvailability(ids),hasImportSeries=false,hasExportSeries=false){
 const {known,exportActual}=availability;
 const unit=k=>String(this.h?.states?.[ids[k]]?.attributes?.unit_of_measurement||'').trim().toLowerCase();
 const compatible=k=>known(k)&&this.costStatFactor(ids[k])!=null;
 const directional=['import_cost',...(exportActual?['export_credit']:[])].filter(compatible);
 const statIds=[...new Set([...directional,...(directional.length&&compatible('standing')?['standing']:[])].map(k=>ids[k]))];
 const rawId=hasImportSeries&&known('import_energy')&&['wh','kwh','mwh'].includes(unit('import_energy'))?ids.import_energy:null;
 const exportRawId=hasExportSeries&&exportActual&&known('export_energy')&&ids.export_energy!==ids.import_energy&&['wh','kwh','mwh'].includes(unit('export_energy'))?ids.export_energy:null;
 const key=JSON.stringify([ids,day,prev,this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone,exportActual,costCurrency(this.h),statIds.map(id=>[id,this.costStatFactor(id)]),rawId,exportRawId]);if(this._costKey!==key){this._costKey=key;this._costStats=null;this._costRaw=null;this._costStatsAt=0;this._costRawAt=0;this._costStatsToken=null;this._costRawToken=null;this._costError='';this._costRawError='';this._costExportRaw=null;this._costExportRawAt=0;this._costExportRawToken=null;this._costExportRawError='';}
 const iso=t=>new Date(t).toISOString(),zone=this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone;
 if(statIds.length&&!this._costStatsToken&&now-this._costStatsAt>300000){
  this._costStatsAt=now;const token={};this._costStatsToken=token;let from=day;for(let i=0;i<36;i++)from=midnight(from-1,zone);
  Promise.resolve().then(()=>{if(this._costStatsToken!==token)return null;if(!this.h?.callWS)throw Error('Statistics API unavailable');return this.h.callWS({type:'recorder/statistics_during_period',start_time:iso(from),end_time:iso(day),statistic_ids:statIds,period:'day',types:['change','min','max','mean']});}).then(r=>{if(this._costStatsToken!==token)return;this._costStats=r;this._costError='';}).catch(()=>{if(this._costStatsToken===token)this._costError='Historical cost statistics unavailable.';}).finally(()=>{if(this._costStatsToken===token){this._costStatsToken=null;if(this.view==='costs')this.update();}});
 }
 if(rawId&&!this._costRawToken&&now-this._costRawAt>120000){
  this._costRawAt=now;const token={};this._costRawToken=token;
  Promise.resolve().then(()=>this._costRawToken===token?this.h.callApi('GET',`history/period/${encodeURIComponent(iso(prev))}?filter_entity_id=${encodeURIComponent(rawId)}&end_time=${encodeURIComponent(iso(now))}&significant_changes_only=0`):null).then(r=>{if(this._costRawToken!==token)return;const pts=(r?.[0]||[]).map(v=>[Date.parse(v.last_changed||v.last_updated),energyRead({states:{[rawId]:v}},rawId)]).filter(([t])=>Number.isFinite(t)).sort((a,b)=>a[0]-b[0]);this._costRaw={pts,at:now};this._costRawError='';}).catch(()=>{if(this._costRawToken===token)this._costRawError='Actual import history unavailable.';}).finally(()=>{if(this._costRawToken===token){this._costRawToken=null;if(this.view==='costs')this.update();}});
 }
 // Independent daily export-counter history: no import fallback or guessed export energy.
 if(exportRawId&&!this._costExportRawToken&&now-this._costExportRawAt>120000){
  this._costExportRawAt=now;const token={};this._costExportRawToken=token;
  Promise.resolve().then(()=>{if(this._costExportRawToken!==token)return null;return this.h.callApi('GET',`history/period/${encodeURIComponent(iso(prev))}?filter_entity_id=${encodeURIComponent(exportRawId)}&end_time=${encodeURIComponent(iso(now))}&significant_changes_only=0`);}).then(r=>{if(this._costExportRawToken!==token)return;if(!Array.isArray(r))throw Error('Invalid export history');const pts=recordedPoints(r,exportRawId,now,state=>energyRead({states:{[exportRawId]:state}},exportRawId));this._costExportRaw={pts:(pts||[]).map(p=>[p.t,p.n]),at:now};this._costExportRawError='';}).catch(()=>{if(this._costExportRawToken===token)this._costExportRawError='Actual export history unavailable.';}).finally(()=>{if(this._costExportRawToken===token){this._costExportRawToken=null;if(this.view==='costs')this.update();}});
 }
}
updateCosts(){return renderUpdateCosts.apply(this,arguments);}

constructor(){super();this.attachShadow({mode:'open'});this.selected=null;this.view="live";this.history=null;this.historyRequest=null;this.historyError=null;this.historyAttempt=0;}
setConfig(c){validateSetupMode(c);if(setupMode(c)===AUTO){beginDiscovery(this,c);return;}leaveDiscovery(this);this._applyResolvedConfig(c);}
_applyResolvedConfig(c,restorePrefs=true){const cfg=normalizeConfig(c),cap=capabilities(cfg),layout=topologyLayout(cfg,cap);this.cfg=cfg;this.capabilities=cap;this._topologyLayout=layout;this._gridExportDay=null;this._gridExportSummaryDay=null;this._midnightCache=null;this.selected=null;this.history=null;this.historyDay=null;this.historyError=null;this.historyAttempt=0;this.historyRequest=null;this.gridPlanDay=null;this._powerCaches=new Map();this._powerSelectionKey=null;this._costKey=null;this._costStatsToken=null;this._costRawToken=null;this._costStats=null;this._costRaw=null;this._costStatsAt=0;this._costRawAt=0;this._costError="";this._costRawError="";this._costExportRaw=null;this._costExportRawAt=0;this._costExportRawToken=null;this._costExportRawError="";this._costExportSlot=null;this._costExportSlotTime=null;this._detailOrigin=null;this._costDay="today";this._costSelectedDay=null;this._costSlotTime=null;this._costHist=null;this._costHistoryMode="combined";this.view="live";if(restorePrefs)this.restore();this.build();this.update();}
static getConfigElement(){return document.createElement("ha-energy-topology-card-editor");}
static getStubConfig(){return {type:'custom:ha-energy-topology-card'};}
getCardSize(){return !this._topologyLayout?2:this._topologyLayout.phase?13:7;}
set hass(h){this.h=h;startDiscovery(this);this.update();}
connectedCallback(){this.resizeHandler=()=>{cancelAnimationFrame(this.resizeFrame);this.resizeFrame=requestAnimationFrame(()=>{if(this.view==='costs')this.updateCosts();else {this.transform();if(this.selected){const chart=this.q('.power-detail');if(chart)chart._revision=null;this.update();}}});};window.addEventListener('resize',this.resizeHandler);if(typeof ResizeObserver!=='undefined'){this.ro=new ResizeObserver(this.resizeHandler);this.ro.observe(this);}if(typeof IntersectionObserver!=='undefined'){this.io=new IntersectionObserver(entries=>{this.onScreen=entries[0]?.isIntersecting;this.syncMotion();this.q('ha-card')?.classList.toggle('paused',!this.onScreen);});this.io.observe(this);}this.motionQuery=window.matchMedia?.('(prefers-reduced-motion: reduce)');this.motionHandler=()=>this.syncMotion();this.motionQuery?.addEventListener?.('change',this.motionHandler);this.syncMotion();this.resizeHandler();this.timer=setInterval(()=>this.update(),30000);connectDiscovery(this);}
disconnectedCallback(){disconnectDiscovery(this);this.ro?.disconnect();this.io?.disconnect();this.motionQuery?.removeEventListener?.('change',this.motionHandler);window.removeEventListener('resize',this.resizeHandler);cancelAnimationFrame(this.resizeFrame);clearInterval(this.timer);}
q(s){return this.shadowRoot.querySelector(s);}
syncMotion(){return renderSyncMotion.apply(this,arguments);}
build(){return renderBuild.apply(this,arguments);}
bindViewport(){return renderBindViewport.apply(this,arguments);}
transform(){return renderTransform.apply(this,arguments);}
focusDetail(origin){return renderFocusDetail.apply(this,arguments);}
closeDetail(){return renderCloseDetail.apply(this,arguments);}

prefKey(){return 'ha-energy-topology-v021:'+JSON.stringify(Object.entries(this.cfg.entities).sort());}
restore(){try{const p=JSON.parse(localStorage.getItem(this.prefKey())||'{}');if(['live','today','costs'].includes(p.view))this.view=p.view;}catch{}}
save(){try{localStorage.setItem(this.prefKey(),JSON.stringify({view:this.view}));}catch{}}
stale(id){const t=Date.parse(this.h?.states?.[id]?.last_reported||this.h?.states?.[id]?.last_updated);return Number.isFinite(t)&&Date.now()-t>(Number(this.cfg.stale_after_seconds)||900)*1000;}
phaseKeys(k){return renderPhaseKeys.apply(this,arguments);}
updateHomeColor(){return renderUpdateHomeColor.apply(this,arguments);}
updatePhaseColours(card,dark){return renderUpdatePhaseColours.apply(this,arguments);}
nodeKeys(id){return renderNodeKeys.apply(this,arguments);}
paintGauge(el,parts){return renderPaintGauge.apply(this,arguments);}
paintUnconfigured(el){return renderPaintUnconfigured.apply(this,arguments);}
paintPVJunction(flows,today){return renderPaintPVJunction.apply(this,arguments);}
paintEdges(flows,today){return renderPaintEdges.apply(this,arguments);}
fitValues(){return renderFitValues.apply(this,arguments);}
update(){if(!this.cfg||!this.q('.canvas'))return;this.updateHomeColor();{const available=this.costAvailability().visible;this.q('[data-view=costs]').hidden=!available;if(!available&&this.h&&this.view==='costs')this.view='live';}this.layoutTopology();this.q('ha-card').classList.toggle('today',this.view==='today');this.syncMotion();this.paintPredbatStatus();this.shadowRoot.querySelectorAll('[data-view]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.view===this.view)));this.q('.viewport').hidden=this.view==='costs'||!!this.selected;if(!this.q('.viewport').hidden)this.transform();this.q('.costs').hidden=this.view!=='costs';if(this.view==='costs'){this.q('.details').hidden=true;this.updateCosts();return;}if(Object.keys(this.cfg.forecast_entities||{}).length)this.captureGridPlan();if(this.view==='today'){this.updateToday();return;}this.shadowRoot.querySelectorAll('[data-node] .power,[data-node] small').forEach(e=>e.style.removeProperty('font-size'));const v=readings(this.h,this.cfg);v.grid_power=dead(v.grid_power,this.cfg);v.battery_power=dead(v.battery_power,this.cfg);const d=calculate(v),values={...v,solar:d.solar,home:d.home,grid_import:d.f.grid_import,grid_export:d.f.grid_export,battery:v.battery_power};values.grid_import=v.grid_power;const gridRate=this.liveGridRate(v.grid_power),mix=sourceMix(d);const phaseValues=this.capabilities.phaseSlots.map(k=>v['load_'+k]),ps=this.capabilities.monitoredPhases.length===this.capabilities.phaseCount?sum(phaseValues):null,phaseMix=ps!=null?proportionalMix(phaseValues):null;for(const el of this.shadowRoot.querySelectorAll('[data-node]')){const id=el.dataset.node;if(el.classList.contains('phase-unconfigured')){this.paintUnconfigured(el);continue;}if(id==='solar')paintSolarIcon(el,solarPositionIcon(this.h));const p=values[id],dual=['grid','battery'].includes(id),isStale=this.nodeKeys(id).some(k=>this.stale(this.cfg.entities[k]));el.classList.toggle('selected',id===this.selected);el.classList.toggle('circleoffline',p==null);let col=N[id][4],status='';if(isGrid(id))col=p==null||p===0?'idle':p>0?'import':'export';if([...PV_KEYS,'solar'].includes(id)||id.startsWith('load_')){if(p==null||p===0)col='idle';if(id.startsWith('load_'))this.paintGauge(el,[[ps>0&&p!=null?p/ps:0,N[id][4]]]);}if(id==='grid'){col=p==null||p===0?'idle':p>0?'import':'export';status=p==null?'Unavailable':p>0?'Importing':p<0?'Exporting':'Idle';}if(id==='battery'){col=p==null||p===0?'idle':p>0?'charge':'discharge';status=p==null?'Unavailable':p>0?'Charging':p<0?'Discharging':'Idle';this.paintGauge(el,[[v.battery_soc==null?0:v.battery_soc/100,col]]);el.classList.toggle('soc-unavailable',v.battery_soc==null);if(v.battery_soc==null){const track=el.querySelector('.node-gauge circle');track.setAttribute('r','49.1');track.setAttribute('stroke',C[col]);track.setAttribute('stroke-width','1.8');}el.querySelector('ha-icon').setAttribute('icon',batteryIcon(v.battery_soc,p));}el.style.setProperty('--circle-quality',C[col]);el.style.setProperty('--reading-color',id==='home'?C.home:p!=null&&p!==0?C[col]:'var(--primary-text-color)');el.querySelector('.power').textContent=(isGrid(id)?(p>0?'↓ ':p<0?'↑ ':''):dual&&p!==null&&p!==0?((id==='battery'?p<0:p>0)?'↓ ':'↑ '):'')+fmt(p);el.querySelector('small').textContent=id==='battery'?(v.battery_soc==null?(this.cfg.entities.battery_soc?'—':''):Math.round(v.battery_soc)+'%'):isGrid(id)?gridRate?.label??'':id.startsWith('load_')&&ps>0&&p!=null&&phaseMix?phaseMix.pct[PHASES.indexOf(id.slice(5))]+'%':'';el.title=[id==='grid_import'?'Grid':this._topologyLayout.nodes[id][2],fmt(p),status+(dual&&p!=null&&p!==0?((id==='battery'?p<0:p>0)?' ↓ towards Home':' ↑ away from Home'):''),id==='battery'?`SOC ${v.battery_soc??'—'}%`:isGrid(id)&&gridRate?`Current ${gridRate.direction} rate: ${gridRate.label}`:id.startsWith('load_')&&ps>0&&p!=null?`${(p/ps*100).toFixed(1)}% of phase total`:'',PV_KEYS.includes(id)&&d.solar>0&&p!=null?`${(p/d.solar*100).toFixed(1)}% of solar generation`:'',isStale?'Possibly stale: no recent sensor update':''].filter(Boolean).join(' · ');renderLiveNodeAccessibility(this,el,{p,soc:v.battery_soc,gridRate,phaseMix:ps>0?phaseMix:null,mix,stale:isStale});}this.paintPredbatStatus();this.paintEdges(d.f,false);this.paintMix(mix,d,false);this.fitValues();const messages=[];if(this._topologyLayout.phase&&this.capabilities.monitoredPhases.length<this.capabilities.phaseCount)messages.push('Some phases are not monitored');else if(this._topologyLayout.phase&&ps==null)messages.push('Phase loads unavailable');else if(this._topologyLayout.phase&&ps!=null&&d.home!=null&&Math.abs(ps-d.home)>Math.max(25,d.home*.02))messages.push('Phase total differs from house load by '+fmt(ps-d.home));if(d.residual==null)messages.push('Power balance unavailable');else if(Math.abs(d.residual)>Math.max(25,Math.max(d.solar,d.home)*.02))messages.push(`Power balance: ${d.residual>0?'+':'−'}${fmt(d.residual)} (losses / sensor timing)`);if(this.capabilities.battery&&v.battery_soc==null)messages.push('Battery SOC unavailable');this.liveDiagnostics=messages;if(this.selected)this.ensureMinimalHistory();this.forecastDetails(this.selected?this.fcData():null);this.liveSolarForecast(d.solar);}

paintMix(mix,d,daily){return renderPaintMix.apply(this,arguments);}
refreshHistory(start,end){if(!this.h?.callApi){this.history=null;this.historyError='History unavailable — HA history API not accessible.';return;}if(end<=start||this.historyRequest||end-this.historyAttempt<120000)return;this.historyAttempt=end;const cfg=this.cfg;const token={};this.historyRequest=token;const ids=[...new Set(Object.keys(cfg.entities).filter(k=>k!=='battery_soc').map(k=>cfg.entities[k]).concat(dailyHardwareKeys(cfg).map(k=>cfg.cumulative_entities?.[k])).filter(Boolean))];const iso=t=>encodeURIComponent(new Date(t).toISOString());const path=`history/period/${iso(start)}?filter_entity_id=${encodeURIComponent(ids.join(','))}&end_time=${iso(end)}&significant_changes_only=0`;Promise.resolve().then(()=>this.historyRequest===token?this.h.callApi('GET',path):null).then(rows=>{if(this.historyRequest!==token)return;if(!Array.isArray(rows))throw Error('Unexpected history response');this.history={start,end,...historyTotals(rows,cfg,start,end)};this.historyError=null;}).catch(()=>{if(this.historyRequest===token){this.history=null;this.historyError='History unavailable — check HA Recorder and permissions.';}}).finally(()=>{if(this.historyRequest===token){this.historyRequest=null;if(this.view==='today'||this.selected)this.update();}});}
reducedDailyKeys(){return dailyHardwareKeys(this.cfg).filter(k=>k!=='grid_export'||this.gridExportEnabled());}
 dailySnapshot(day=midnight(Date.now(),this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone)){
  const now=Date.now(),h=this.history,hist=h?.start===day&&h.end>day&&h.end<=now&&now-h.end<=300000?h:null;
  const snapshot=resolveDailyEnergy(this.h,this.cfg,hist,day,now);
  if(this._dashboard){
   if(this.view==='today'||this.selected||this.view==='costs')dashboardRefresh(this,now);
   const recorded=dashboardSnapshot(this,day,now);
   snapshot.statisticEnds=recorded.ends;
   for(const [k,n] of Object.entries(recorded.values))if(Number.isFinite(n)&&n>=0&&!snapshot.native[k]){
    snapshot.values[k]=n;snapshot.sources[k]=DAILY_SOURCE.statistics;
   }
  }
  if(snapshot.values.grid_export>0)this._gridExportSummaryDay=day;
  return snapshot;
 }
 ensureMinimalHistory(){const now=Date.now(),day=midnight(now,this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone);
  if(this.historyDay!==day||this.historyAttempt>now||this.history?.end>now){this.historyDay=day;this.history=null;this.historyAttempt=0;this.historyRequest=null;this.historyError=null;}
  const {native,sources}=this._dashboard?this.dailySnapshot(day):resolveDailyEnergy(this.h,this.cfg,null,day,now);
  if(this.reducedDailyKeys().some(k=>!native[k]&&sources[k]!==DAILY_SOURCE.statistics)){if(now>day)this.refreshHistory(day,now);}
  else if(this.historyRequest||this.historyError){this.historyRequest=null;this.historyError=null;this.historyAttempt=0;}
 }
 updateToday(){return renderUpdateToday.apply(this,arguments);}
layoutTopology(){return renderLayoutTopology.apply(this,arguments);}
captureGridPlan(){if(!this.capabilities.predbat||!this.h||!this.selected)return;const now=Date.now(),zone=this.h.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone,day=midnight(now,zone);if(this.gridPlanDay!==day){this.gridPlanDay=day;this._midnightCache={day,states:{},pending:false,attempt:0};}const end=midnight(day+30*3600000,zone);const c=this._midnightCache;if(!this.h.callApi||!c||c.pending||now<day+300000||now-c.attempt<300000)return;const keys=['grid_import','grid_export','home_power_forecast','home','battery_power','battery_soc_forecast','solar_daily'];const ids=[...new Set(keys.filter(k=>(this.capabilities.battery||!['battery_power','battery_soc_forecast'].includes(k))&&(this.capabilities.solar||k!=='solar_daily')&&(this.gridExportEnabled()||k!=='grid_export')).map(k=>this.cfg.forecast_entities?.[k]).filter(id=>['present','unavailable'].includes(entityStatus(this.h,id))))];if(!ids.length||ids.every(id=>c.states[id]))return;const missing=ids.filter(id=>!c.states[id]);c.attempt=now;c.pending=true;const iso=t=>encodeURIComponent(new Date(t).toISOString());const path=`history/period/${iso(day)}?filter_entity_id=${encodeURIComponent(missing.join(','))}&end_time=${iso(Math.min(now,day+300000))}&significant_changes_only=0`;Promise.resolve().then(()=>this._midnightCache===c?this.h.callApi('GET',path):null).then(rows=>{if(this._midnightCache!==c||!Array.isArray(rows))return;for(const series of rows){const id=series[0]?.entity_id;if(!ids.includes(id)||c.states[id])continue;const candidates=series.slice().sort((a,b)=>Date.parse(a.last_updated||a.last_changed)-Date.parse(b.last_updated||b.last_changed)).filter(r=>{if(r.state==null||['','unknown','unavailable'].includes(String(r.state).trim().toLowerCase()))return false;const a=r.attributes||{},p=a.results?Object.keys(a.results).map(Date.parse).filter(Number.isFinite):Array.isArray(a.detailedForecast)?a.detailedForecast.map(v=>Date.parse(v.period_start)).filter(Number.isFinite):[];const adjusted=id===this.cfg.forecast_entities?.home;if(adjusted)return String(a.unit_of_measurement).toLowerCase()==='kwh'&&p.length===(end-day)/300000&&Math.min(...p)===day&&Math.max(...p)===end-300000&&new Set(p).size===p.length&&p.every(t=>(t-day)%300000===0);return p.length>1&&Math.min(...p)<=day&&Math.max(...p)>=(Array.isArray(a.detailedForecast)?end-1800000:end);});const exact=candidates.find(r=>Object.keys(r.attributes?.results||{}).some(t=>Date.parse(t)===day)&&Date.parse(r.last_updated||r.last_changed)>day);const chosen=exact||candidates[0];if(chosen)c.states[id]=chosen;}}).catch(()=>{}).finally(()=>{c.pending=false;if(this._midnightCache===c&&this.selected)this.update();});}
midnightState(k){if(!this.capabilities.predbat)return null;return this._midnightCache?.day===this.gridPlanDay?this._midnightCache?.states?.[this.cfg.forecast_entities?.[k]]:null;}
forecastEnergyBetween(k,a,b){return modelForecastEnergyBetween.apply(this,arguments);}
benchmark(k,until){return modelBenchmark.apply(this,arguments);}
forecastStatus(k){return modelForecastStatus.apply(this,arguments);}
fcState(k){return modelFcState.apply(this,arguments);}
fcNum(k,attr){return modelFcNum.apply(this,arguments);}
fcEnergy(k,attr){return modelFcEnergy.apply(this,arguments);}
batteryPredbatInputs(){return modelBatteryPredbatInputs.apply(this,arguments);}
batteryInputs(){return modelBatteryInputs.apply(this,arguments);}
batterySummary(soc){return renderBatterySummary.apply(this,arguments);}
fcActual(k){return modelFcActual.apply(this,arguments);}
 actualLabel(k,n){return renderActualLabel.apply(this,arguments);}
fcText(k){return modelFcText.apply(this,arguments);}
fcData(){return modelFcData.apply(this,arguments);}
batteryDailySummary(){return renderBatteryDailySummary.apply(this,arguments);}
updateBatteryHeading(panel){return renderUpdateBatteryHeading.apply(this,arguments);}
summaryHeading(id,suffix){return renderSummaryHeading.apply(this,arguments);}
fcBar(parts,label){return renderFcBar.apply(this,arguments);}
fcSegments(parts){return renderFcSegments.apply(this,arguments);}
fcRow(label,value){return renderFcRow.apply(this,arguments);}
fcMetric(label,value){return renderFcMetric.apply(this,arguments);}
// Period summary comparisons use the original forecast for exactly the same
// full period; elapsed/live power chart comparisons have their own inspector.
fcVariance(expected,forecast){return renderFcVariance.apply(this,arguments);}
fcProgress(label,total,actual,remaining,col){return renderFcProgress.apply(this,arguments);}
fcWeek(){return renderFcWeek.apply(this,arguments);}


// Detail power charts: independent from the energy and cost history caches.
powerSpec(id){return renderPowerSpec.apply(this,arguments);}
powerHistory(spec,day,now){
 const caches=this._powerCaches??=new Map(),key=spec.key;let c=caches.get(key);
 if(!c||c.day!==day||c.at>now||c.until>now){c={day,at:0,until:day,points:new Map()};caches.set(key,c);}
 if(!this.h?.callApi||c.pending||now<=day||now-c.at<120000)return c;
 c.at=now;c.pending=true;const ids=spec.ids.filter(Boolean),start=c.until>day?Math.max(day,c.until-300000):day;
 const path=`history/period/${encodeURIComponent(new Date(start).toISOString())}?filter_entity_id=${encodeURIComponent(ids.join(','))}&end_time=${encodeURIComponent(new Date(now).toISOString())}&significant_changes_only=0`;
 const active=()=>this._powerCaches===caches&&caches.get(key)===c;
 Promise.resolve().then(()=>active()?this.h.callApi('GET',path):null).then(rows=>{
  if(!active())return;if(!Array.isArray(rows))throw Error('Invalid history');
  for(const id of ids){
   const soc=spec.soc&&id===spec.ids[1],points=recordedPoints(rows,id,now,state=>{
    const n=read({states:{[id]:state}},id,soc);return n==null||(!soc&&['home','runtime-home','solar'].includes(spec.key)&&n<0)?null:soc?n:n/1000;
   })||[];
   const old=(c.points.get(id)||[]).filter(([t])=>t<start),baseline=points.findLast(p=>p.t<=start);
   const m=new Map(old);m.set(start,baseline?.n??null);for(const p of points)if(p.t>start)m.set(p.t,p.n);
   c.points.set(id,[...m]);
  }
  c.until=now;c.error=false;
 }).catch(()=>{if(active())c.error=true;}).finally(()=>{c.pending=false;if(active()&&this.selected&&this.view!=='costs')this.update();});
 return c;
}
powerForecast(key,unit){return modelPowerForecast.apply(this,arguments);}
powerDetails(panel,id){return renderPowerDetails.apply(this,arguments);}

forecastDetails(d){return renderForecastDetails.apply(this,arguments);}
liveSolarForecast(actual){return renderLiveSolarForecast.apply(this,arguments);}
solarDetailed(a,b){return modelSolarDetailed.apply(this,arguments);}
solarRemaining(a,b){return modelSolarRemaining.apply(this,arguments);}
predbatStatus(){return modelPredbatStatus.apply(this,arguments);}
paintPredbatStatus(){return renderPaintPredbatStatus.apply(this,arguments);}
durationLabel(ms){return renderDurationLabel.apply(this,arguments);}
clockLabel(t){return renderClockLabel.apply(this,arguments);}
predictedEmpty(){return modelPredictedEmpty.apply(this,arguments);}
runtimeLoad(){
 const now=Date.now(),start=now-1800000,home=this.powerSpec('home'),shared=this._powerCaches?.get('home'),recent=this._powerCaches?.get('runtime-home');
 const c=shared&&shared.day<=start?this.powerHistory(home,shared.day,now):this.powerHistory({...home,key:'runtime-home'},recent&&recent.day<=start&&start-recent.day<3600000?recent.day:start,now);
 if(c.error||!Number.isFinite(c.until)||c.until<now-150000||c.until>now||c.until<start||!home.ids.length||home.ids.some(id=>!id))return null;
 const values=home.ids.map(id=>{
  const pts=(c.points.get(id)||[]).slice().filter(p=>p[0]<=c.until),s=this.h?.states?.[id],last=Date.parse(s?.last_updated??s?.last_changed),vNow=read(this.h,id);
  if(c.until<now){
   if(!Number.isFinite(last)||last>now)return null;
   const n=vNow==null||vNow<0?null:vNow/1000;
   if(last>=c.until)pts.push([last,n]);
   else if(n==null||!sameReading(pts.findLast(p=>p[0]<=c.until)?.[1],n))return null;
  }
  pts.sort((a,b)=>a[0]-b[0]);const merged=[];
  for(const p of pts){
   if(!Number.isFinite(p[0]))return null;
   if(merged.at(-1)?.[0]===p[0]){if(!sameReading(merged.at(-1)[1],p[1]))merged.at(-1)[1]=null;}
   else merged.push([...p]);
  }
  const i=merged.findLastIndex(p=>p[0]<=start);if(i<0)return null;
  let t=start,v=merged[i][1],total=0;
  const valid=n=>Number.isFinite(n)&&n>=0&&Number.isFinite(n*1000);
  for(const [at,n] of merged.slice(i+1)){
   if(at>=now)break;
   if(!valid(v))return null;total+=v*((at-t)/1800000);t=at;v=n;
  }
  return valid(v)&&Number.isFinite(total+v*((now-t)/1800000))?total+v*((now-t)/1800000):null;
 });
 const total=sum(values);return Number.isFinite(total)?total:null;
}
predbatPlannedExportEnabled(){return modelPredbatPlannedExportEnabled.apply(this,arguments);}
scheduleWindows(kind){return modelScheduleWindows.apply(this,arguments);}
// Rate for the entire selected planned window, not the current supplier rate.
 // The Predbat raw-row contract here is the known UK p/kWh, half-hour plan.
 // No partial range, adjusted optimizer rate, published rate or guessed currency.
scheduleUnitRate(item){return renderScheduleUnitRate.apply(this,arguments);}
scheduleTimeline(panel){return renderScheduleTimeline.apply(this,arguments);}
scheduleHtml(kind){return renderScheduleHtml.apply(this,arguments);}


homeSourceSummary(){return renderHomeSourceSummary.apply(this,arguments);}

}

export { EnergyTopologyCard };
