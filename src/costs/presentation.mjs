import { C } from "../core/visual-constants.mjs";
import { COST_MINOR_LABELS } from "./currency.mjs";

const COST_COLOUR_STEPS=Object.freeze({GBP:.05,EUR:.05,USD:.025,CAD:.025,AUD:.05,NZD:.05,CHF:.05,SEK:.5,NOK:.25,DKK:.25,PLN:.25,CZK:1.25,JPY:5});

const COST_POSITIVE_COLOURS=Object.freeze(['#369b75','#65ad64','#a5bd52','#e0c545','#edb32c','#ef9900','#e97632','#df5555','#e35179','#df6498','#9264bf']);

function costColor(r,step){
 if(!Number.isFinite(r))return C.idle;
 if(r<0)return '#285b9e';
 if(r===0)return '#488fc2';
 if(!(step>0))return 'currentColor';
 const ratio=r/step;
 const i=Math.max(0,Math.min(10,Math.ceil(ratio-Number.EPSILON*Math.max(1,ratio)*4)-1));
 return COST_POSITIVE_COLOURS[Number.isFinite(i)?i:10];
}

// Keep the GBP presentation exactly as before, and use explicit native
// minor labels where researched; other currencies retain their ISO code.
const EXPORT_POSITIVE_COLOURS=Object.freeze(['#c9b7e5','#aa87d5','#8359bb','#7445ae','#57278a','#38125f']);

function exportCostColor(r,step){
 if(!Number.isFinite(r))return C.idle;
 if(r<0)return '#d76b65';
 if(r===0)return '#b0a7ba';
 if(!(step>0))return 'currentColor';
 const ratio=r/step,i=Math.max(0,Math.min(5,Math.ceil(ratio-Number.EPSILON*Math.max(1,ratio)*4)-1));
 return EXPORT_POSITIVE_COLOURS[Number.isFinite(i)?i:5];
}

// Keep independent fixed native-currency export bands; import overrides do not recolour export.
function exportCostPresentation(currency,step){return {...costPresentation(currency,step),color:v=>exportCostColor(v,step)};}

function costPresentation(currency,step){
 const minor=COST_MINOR_LABELS[currency],scale=minor?100:1;
 const moneyFmt=currency?new Intl.NumberFormat('en-GB',{style:'currency',currency}):null;
 const money=v=>!Number.isFinite(v)||!moneyFmt?'—':(v<0?'−':'')+moneyFmt.format(Math.abs(v));
 const compact=v=>Number(v.toPrecision(10)).toString();
 const label=v=>minor?minor:currency==='JPY'?'¥':currency?' '+currency:'';
 const rateValue=(v,axis=false)=>{if(!Number.isFinite(v))return '—';let n=axis?compact(v):v.toFixed(2);if(!axis&&v!==0&&Number(n)===0)n=compact(v);return currency==='JPY'?'¥'+n:n+label(v);};
 const moneyAxis=v=>{if(!moneyFmt)return '—';if(currency==='GBP')return (v<0?'−':'')+'£'+Number(Math.abs(v).toFixed(2));return money(v);};
 return {currency,scale,step,money,rate:v=>Number.isFinite(v)?rateValue(v*scale):'—',rateAxis:v=>rateValue(v,true),moneyAxis,color:v=>costColor(v,step)};
}

export { COST_COLOUR_STEPS, COST_POSITIVE_COLOURS, costColor, EXPORT_POSITIVE_COLOURS, exportCostColor, exportCostPresentation, costPresentation };
