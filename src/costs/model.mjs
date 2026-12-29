// Cost model assembly and energy/cost counter calculations. Delegates to original card accessors without owning requests or cache state.
import {dashboardCostActual,dashboardCostFactor,dashboardRefresh} from "../discovery/dashboard-data.mjs";
import { entityStatus } from "../core/entities.mjs";
import { costNumber } from "../core/numbers.mjs";
import { costCurrency, costState, moneyFactor, scaledCost } from "./currency.mjs";
import { costPresentation } from "./presentation.mjs";
import { costOverlaps, costPeriod, tariffModel } from "./tariffs.mjs";
import { resolveCostIds } from "../providers/octopus.mjs";

const costSum=(a,div=1)=>a.length&&a.every(Number.isFinite)?a.reduce((x,y)=>x+y,0)/div:null;

function costActualDelta(pts,a,b,day,end){const dayPts=pts.filter(p=>p[0]>=day&&p[0]<end);if(!dayPts.length)return null;const previous=pts.filter(p=>p[0]<day).at(-1);const reset=dayPts.findIndex((p,i)=>p[0]<day+15*60000&&p[1]!=null&&((i?dayPts[i-1][1]:previous?.[1])??-1)>p[1]);let q=reset>=0?dayPts.slice(reset):dayPts;if(q[0][0]>day&&q[0][0]-day<=15*60000)q=[[day,0],...q];const value=t=>{const before=q.filter(p=>p[0]<=t).at(-1);if(!before||before[1]==null)return null;const after=q.find(p=>p[0]>t);if(after&&after[1]!=null&&after[1]>=before[1]&&after[0]-before[0]<=15*60000)return before[1]+(after[1]-before[1])*(t-before[0])/(after[0]-before[0]);return before[1];};const x=value(a),y=value(b);return x==null||y==null||y<x||q.some((p,i)=>p[0]>a&&p[0]<b&&(p[1]==null||(i&&q[i-1][1]!=null&&p[1]<q[i-1][1])))?null:y-x;}

function modelCostIds(){return {...resolveCostIds(this.h,this.cfg),...(this._dashboard?.refs.costs||{})};}

function modelCostNum(id,currency,rate=false){return costState(this.h,id,currency,rate);}

function modelCostAvailability(ids=this.costIds()){
 const discovered=k=>!!this._dashboard?.refs.costs[k],status=k=>entityStatus(this.h,ids[k]),configured=k=>!!ids[k]&&(discovered(k)||!!this.cfg.cost_entities?.[k]||['present','unavailable'].includes(status(k))),known=k=>discovered(k)?dashboardCostFactor(this,ids[k])!=null:['present','unavailable'].includes(status(k));
 const exportActual=this.gridExportEnabled(),exportTariff=exportActual||!!(this.cfg.cost_entities?.export_rate||this.cfg.cost_entities?.export_today||this.cfg.cost_entities?.export_yesterday||this.cfg.cost_entities?.export_tomorrow||this.cfg.tariffs?.export);
 const hasImport=configured('import_cost'),hasExport=exportActual&&configured('export_credit'),hasStanding=configured('standing');
 const importTariff=!!this.cfg.tariffs?.import||['import_rate','next_rate','today','yesterday','tomorrow'].some(configured),exportRates=exportTariff&&(!!this.cfg.tariffs?.export||['export_rate','export_today','export_yesterday','export_tomorrow'].some(configured));
 return {status,configured,known,exportActual,exportTariff,hasImport,hasExport,hasStanding,importTariff,exportRates,hasDaily:hasImport||hasExport||hasStanding,hasHistory:hasImport||hasExport,hasTariff:importTariff||exportRates,visible:hasImport||hasExport||hasStanding||importTariff||exportRates};
}

function modelCostModel(){
 if(this._dashboard&&this.view==='costs')dashboardRefresh(this);
 const ids=this.costIds(),availability=this.costAvailability(ids),currency=costCurrency(this.h),direction=d=>tariffModel(this.h,this.cfg,ids,d,availability.configured,currency);
 const discovered=key=>!!this._dashboard?.refs.costs[key];
 const actual=(key)=>discovered(key)?dashboardCostActual(this,key):null;
 const imp=actual('import_cost'),exp=actual('export_credit');
 return {ids,availability,currency,import:direction('import'),export:direction('export'),actual:{import:discovered('import_cost')?imp?.value??null:this.costNum(ids.import_cost,currency),export:discovered('export_credit')?exp?.value??null:this.costNum(ids.export_credit,currency),standing:this.costNum(ids.standing,currency),currency,...(this._dashboard?{importEnd:imp?.end??null,exportEnd:exp?.end??null}: {})}};
}

// Live uses the same direction, native currency and source precedence as Costs.
 // Never borrow the opposite direction, an assumed forecast tariff, or a future slot.
function modelLiveGridRate(power,now=Date.now()){
 if(!Number.isFinite(power)||power===0||!this.h)return null;
 const direction=power>0?'import':'export',ids=this.costIds(),currency=costCurrency(this.h);
 if(!currency)return null;
 const {configured}=this.costAvailability(ids),tariff=tariffModel(this.h,this.cfg,ids,direction,configured,currency),period=costPeriod(tariff.intervals,now);
 if(costOverlaps(tariff.conflicts,now,now+1)||period&&tariff.current!=null&&Math.abs(period.rate-tariff.current)>1e-7)return null;
 const rate=tariff.fixedConfigured?tariff.fixed:tariff.currentConfigured?tariff.current:period?.rate??null;
 if(!Number.isFinite(rate))return null;
 const label=costPresentation(currency).rate(rate)+'/kWh';
 return {label,direction,rate};
}

function modelCostForecast(key){const s=this.fcState(key);if(String(s?.attributes?.unit_of_measurement).toLowerCase()!=='kwh')return [];return Object.entries(s?.attributes?.results||{}).map(([t,v])=>[Date.parse(t),costNumber(v)]).filter(([t,v])=>Number.isFinite(t)&&v!=null&&v>=0).sort((a,b)=>a[0]-b[0]);}

function modelCostAssumedRate(key,t){return this.costAssumedData(key).rate(t);}

function modelCostExpectedNet(standing){const s=this.fcState('cost_metric'),n=scaledCost(s?.attributes?.today,moneyFactor(s?.attributes?.unit_of_measurement,costCurrency(this.h)));return n!=null&&standing!=null?n-standing:null;}

function modelCostStatFactor(id){if(this._dashboard&&Object.values(this._dashboard.refs.costs).includes(id))return dashboardCostFactor(this,id);return moneyFactor(this.h?.states?.[id]?.attributes?.unit_of_measurement,costCurrency(this.h));}

export { costSum, costActualDelta, modelCostIds, modelCostNum, modelCostAvailability, modelCostModel, modelLiveGridRate, modelCostForecast, modelCostAssumedRate, modelCostExpectedNet, modelCostStatFactor };
