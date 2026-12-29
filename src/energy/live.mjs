import { capabilities, hasEntity, phaseMapped } from "../core/config.mjs";
import { PHASES, PV_KEYS } from "../core/constants.mjs";
import { read } from "../core/entities.mjs";
import { sum } from "../core/time-format.mjs";

function readings(h,c){const cap=capabilities(c),v=Object.fromEntries(Object.keys(c.entities).map(k=>[k,read(h,c.entities[k],k==='battery_soc')]));for(const k of PV_KEYS)if(!cap.pv.includes(k))v[k]=0;if(!cap.battery)v.battery_power=0;if(v.grid_power!=null&&c.grid_positive_is==='export')v.grid_power*=-1;if(v.battery_power!=null&&c.battery_positive_is==='discharge')v.battery_power*=-1;if(!hasEntity(c,'house_load'))v.house_load=sum(cap.phaseSlots.map(k=>v['load_'+k]).map(n=>n!=null&&n>=0?n:null));if(c.phase_load_mode==='calculated')for(const k of cap.phaseSlots){const i=v['inverter_'+k],g=v['grid_'+k];const direct=v['load_'+k];v['load_'+k]=Number.isFinite(direct)&&direct>=0?direct:Number.isFinite(i)&&Number.isFinite(g)?i+((c.phase_grid_positive_is??c.grid_positive_is)==='export'?-g:g):null;}for(const k of PHASES)if(!phaseMapped(c,k)||!cap.phaseSlots.includes(k))v['load_'+k]=null;for(const k of [...PV_KEYS,'solar_power','load_l1','load_l2','load_l3','house_load'])if(v[k]<0)v[k]=null;return v;}

const dead=(v,c)=>Number.isFinite(v)&&Math.abs(v)<=Math.max(0,Number(c.deadband_w??5)||0)?0:v;

function calculate(v){const solar=Object.prototype.hasOwnProperty.call(v,'solar_power')?v.solar_power:sum(PV_KEYS.map(k=>v[k])),home=v.house_load;const split=(p,sign)=>Number.isFinite(p)?Math.max(0,p*sign):null;const f={...Object.fromEntries(PV_KEYS.map(k=>[k,v[k]])),solar,load_l1:v.load_l1,load_l2:v.load_l2,load_l3:v.load_l3,grid_import:split(v.grid_power,1),grid_export:split(v.grid_power,-1),battery_charge:split(v.battery_power,1),battery_discharge:split(v.battery_power,-1)};const incoming=sum([solar,f.grid_import,f.battery_discharge]),outgoing=sum([home,f.grid_export,f.battery_charge]);return {solar,home,f,residual:incoming==null||outgoing==null?null:incoming-outgoing,estimated:false};}

const SOURCES=[['solar','solar','Solar'],['grid_import','import','Grid'],['battery_discharge','discharge','Battery']];

function proportionalMix(amounts){const total=sum(amounts);if(!(total>0))return null;const fractions=amounts.map(p=>p/total),pct=fractions.map(p=>Math.floor(p*100+1e-9));const order=fractions.map((p,i)=>[i,p*100-pct[i]]).sort((a,b)=>b[1]-a[1]);const missing=100-pct.reduce((a,b)=>a+b,0);for(let j=0;j<missing;j++)pct[order[j][0]]++;return {amounts,fractions,pct};}

function sourceMix(d){return proportionalMix(SOURCES.map(([k])=>d.f[k]));}

export { readings, dead, calculate, SOURCES, proportionalMix, sourceMix };
