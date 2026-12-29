const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum=a=>a.every(Number.isFinite)?a.reduce((x,y)=>x+y,0):null;
const fmt=p=>p==null?'—':Math.abs(p)>=1000?`${(Math.abs(p)/1000).toFixed(2).replace(/\.?0+$/,'')} kW`:`${Math.round(Math.abs(p))} W`;
const efmt=(n,estimated=false)=>Number.isFinite(n)?`${estimated?'≈ ':''}${n.toFixed(2)} kWh`:'—';
function midnight(now,zone){const f=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});const date=f.format(now);let lo=now-36*3600000,hi=now;while(hi-lo>1){const m=Math.floor((lo+hi)/2);if(f.format(m)===date)hi=m;else lo=m;}return hi;}

export { esc, sum, fmt, efmt, midnight };
