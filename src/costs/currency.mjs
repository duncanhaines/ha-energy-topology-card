import { entityStatus } from "../core/entities.mjs";
import { costNumber } from "../core/numbers.mjs";

const costUnit=u=>String(u??'').trim().toLowerCase();

const ISO_CURRENCIES=typeof Intl.supportedValuesOf==='function'?new Set(Intl.supportedValuesOf('currency')):null;

function costCurrency(h){
 const raw=h?.config?.currency;
 const code=(raw==null?'GBP':String(raw).trim().toUpperCase());
 return /^[A-Z]{3}$/.test(code)&&!['XXX','XTS'].includes(code)&&(!ISO_CURRENCIES||ISO_CURRENCIES.has(code))?code:null;
}

// An unqualified cent unit is local only for the listed cent-denominated
// currencies. An explicit foreign code is always incompatible.
const COST_CENT_CURRENCIES=new Set(['USD','CAD','AUD','NZD','EUR']);

const COST_MINOR_LABELS=Object.freeze({GBP:'p',EUR:'€c',USD:'US¢',CAD:'CA¢',AUD:'A¢',NZD:'NZ¢',CHF:'Rp'});

const COST_MAJOR_ALIASES=Object.freeze({GBP:['£'],EUR:['€'],INR:['₹'],KRW:['₩'],PLN:['zł']});

function moneyFactor(unit,currency){
 if(!currency)return null;
 const u=costUnit(unit),code=currency.toLowerCase();
 if(u===code||COST_MAJOR_ALIASES[currency]?.includes(u))return 1;
 if(currency==='GBP'&&['p','pence','penny','gbp p','gbp pence'].includes(u))return .01;
 if(currency==='CHF'&&['rp','rappen','chf rp','chf rappen'].includes(u))return .01;
 if(['NOK','SEK','DKK'].includes(currency)&&[code+' øre',code+' öre'].includes(u))return .01;
 if(COST_CENT_CURRENCIES.has(currency)){
  const aliases=['c','¢','ct','cent','cents','euro cent','euro cents'];
  if(aliases.slice(0,5).includes(u)||[code+' c',code+' ¢',code+' ct',code+' cent',code+' cents','c'+code,'¢'+code,costUnit(COST_MINOR_LABELS[currency])].includes(u)||currency==='EUR'&&aliases.slice(5).includes(u))return .01;
 }
 return null;
}

function costRateFactor(unit,currency){
 const m=costUnit(unit).match(/^(.+?)\s*\/\s*(wh|kwh|mwh)$/);
 if(!m)return null;
 const f=moneyFactor(m[1],currency);
 return f==null?null:f*({wh:1000,kwh:1,mwh:.001}[m[2]]);
}

function scaledCost(v,f){const n=costNumber(v);if(n==null||f==null)return null;const value=n*f;return Number.isFinite(value)?value:null;}

function costState(h,id,currency,rate=false){
 if(entityStatus(h,id)!=='present')return null;
 const u=h.states[id].attributes?.unit_of_measurement;
 return scaledCost(h.states[id].state,rate?costRateFactor(u,currency):moneyFactor(u,currency));
}

export { costUnit, ISO_CURRENCIES, costCurrency, COST_CENT_CURRENCIES, COST_MINOR_LABELS, COST_MAJOR_ALIASES, moneyFactor, costRateFactor, scaledCost, costState };
