// Original/current forecast series and energy benchmarks. Receiver-bound methods preserve the existing card accessors; the card retains snapshot and request ownership.
import { read } from "../core/entities.mjs";
import { costNumber } from "../core/numbers.mjs";
import { costDelta } from "../core/series.mjs";
import { midnight, sum } from "../core/time-format.mjs";
import { batteryForecastPoints } from "../energy/battery.mjs";

function modelForecastEnergyBetween(k,a,b,original=false){if(a===b)return 0;const pts=this.powerForecast(k,'kwh',original);if(!original){if(!pts.length||Math.abs(pts[0][0]-a)>600000)return null;a=Math.max(a,pts[0][0]);}if(pts.some((p,i)=>i&&p[1]<pts[i-1][1]))return null;const covered=t=>{const i=pts.findIndex(p=>p[0]>=t);return i>=0&&(pts[i][0]===t||i>0&&(pts[i][0]-pts[i-1][0]<=300000||pts[i][1]===pts[i-1][1]));};return covered(a)&&covered(b)?costDelta(pts,a,b):null;}

function modelBenchmark(k,until){const now=Date.now(),zone=this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone,day=midnight(now,zone);return k==='solar_daily'?this.solarDetailed(day,until,true):this.forecastEnergyBetween(k,day,until,true);}

function modelFcActual(k,snapshot=this.dailySnapshot()){return snapshot.values[k]??null;}

function modelFcData(){const now=Date.now(),zone=this.h?.config?.time_zone||Intl.DateTimeFormat().resolvedOptions().timeZone,end=midnight(midnight(now,zone)+30*3600000,zone);const daily=this.dailySnapshot(),actual=this.fcActual('solar',daily),remaining=this.fcEnergy('solar_daily','remainingCL')??this.solarRemaining(now,end),solar=sum([actual,remaining]),ia=this.fcActual('grid_import',daily),ea=this.fcActual('grid_export',daily),ha=this.fcActual('home',daily),hr=this.forecastEnergyBetween('home_power_forecast',now,end),home=sum([ha,hr]);return {solar,actual,remaining,ia,ea,home,ha,hr,soc:read(this.h,this.cfg.entities.battery_soc,true),solarBenchmark:this.fcEnergy('solar_daily','totalCL')??this.fcEnergy('solar_daily')??this.fcEnergy('week_today','today')};}

function modelPowerForecast(key,unit,original=false){const adjusted=original&&key==='home_power_forecast'?this.midnightState('home'):null;const s=adjusted||(original?this.midnightState(key):this.fcState(key));if(key==='battery_soc_forecast')return batteryForecastPoints(s,this.batteryPredbatInputs().cap);if(String(s?.attributes?.unit_of_measurement).toLowerCase()!==unit)return [];const pts=Object.entries(s.attributes.results||{}).map(([t,v])=>[Date.parse(t),costNumber(v)]).filter(([t,v])=>Number.isFinite(t)&&v!=null).sort((a,b)=>a[0]-b[0]);if(!adjusted)return pts;const day=this.gridPlanDay,step=300000;if(!pts.length||pts[0][0]!==day||pts.some(([t,v],i)=>t!==day+i*step||v<0||(i>0&&v<pts[i-1][1])))return [];return [[day,0],...pts.map(([t,v])=>[t+step,v])];}

function modelSolarDetailed(a,b,original=false){if(b===a)return 0;if(b<a)return null;const raw=(original?this.midnightState('solar_daily'):this.fcState('solar_daily'))?.attributes?.detailedForecast;if(!Array.isArray(raw))return null;const pts=raw.map(r=>[Date.parse(r.period_start),r.pv_estimateCL]).filter(([t,v])=>Number.isFinite(t)&&v!=null&&Number.isFinite(Number(v))&&Number(v)>=0).sort((a,b)=>a[0]-b[0]);let cursor=a,total=0;for(const [t,v] of pts){const start=Math.max(a,t,cursor),end=Math.min(b,t+1800000);if(end<=start)continue;if(start>cursor+1)return null;total+=Number(v)*(end-start)/3600000;cursor=end;if(cursor>=b)return total;}return null;}

function modelSolarRemaining(a,b){const detailed=this.solarDetailed(a,b);if(detailed!=null)return detailed;const p=this.powerForecast('solar_power_forecast','kwh'),now=Date.now();if(p.length<2||Math.abs(p[0][0]-now)>600000)return null;return costDelta(p,Math.max(a,p[0][0]),b);}

export { modelForecastEnergyBetween, modelBenchmark, modelFcActual, modelFcData, modelPowerForecast, modelSolarDetailed, modelSolarRemaining };
