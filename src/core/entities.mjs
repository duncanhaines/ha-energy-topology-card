function read(h,id,soc=false){const s=h?.states?.[id],raw=String(s?.state??'').trim();if(!raw)return null;const p=Number(raw),u=String(s.attributes?.unit_of_measurement??'').trim().toLowerCase();if(!Number.isFinite(p))return null;if(soc)return (u==='%'||u==='')&&p>=0&&p<=100?p:null;const w=u==='kw'?p*1000:u==='w'?p:null;return Number.isFinite(w)?w:null;}
function energyRead(h,id){const s=h?.states?.[id],raw=String(s?.state??'').trim();if(!raw)return null;const n=Number(raw),u=String(s.attributes?.unit_of_measurement??'').toLowerCase().trim();if(!Number.isFinite(n)||n<0)return null;const kwh=u==='kwh'?n:u==='wh'?n/1000:u==='mwh'?n*1000:null;return Number.isFinite(kwh)?kwh:null;}
const entityStatus=(h,id)=>!id?'unconfigured':!Object.hasOwn(h?.states||{},id)?'missing':!h.states[id]||h.states[id].state==null||['','unknown','unavailable'].includes(String(h.states[id].state).trim().toLowerCase())?'unavailable':'present';

export { read, energyRead, entityStatus };
