// Owns the short-lived discovery request; ordinary runtime stays in the card.
import { resolveSetup, mergeDashboardConfig } from './overrides.mjs';
import {isTypeOnlyConfig} from './energy-dashboard.mjs';
import {initDashboard,clearDashboard,loadDashboard} from './dashboard-data.mjs';

const DEADLINE_MS=10000;
function clearDeadline(card){if(card._setupTimer!=null){clearTimeout(card._setupTimer);card._setupTimer=null;}}
function cancelPending(card){card._setupToken=null;clearDeadline(card);}
function clearRuntime(card){
 clearDashboard(card);
 card.cfg=null;card.capabilities=null;card._topologyLayout=null;card.selected=null;card.view='live';
 card.historyRequest=null;card._costStatsToken=null;card._costRawToken=null;card._costExportRawToken=null;
 card._powerCaches=new Map();card._midnightCache=null;
}
function showSetup(card,message=null){
 const root=card.shadowRoot;
 // Only fixed application messages; no raw user/endpoint data or HTML.
 root.innerHTML='<style>:host{display:block}.setup{min-height:88px;padding:18px 16px;box-sizing:border-box;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--primary-text-color,#555);font-size:13px}.setup strong{font-size:14px}.setup p{margin:0;line-height:1.4;color:var(--secondary-text-color,#777)}.setup button{font:inherit;color:var(--primary-color,#5196bc);border:0;background:none;padding:6px 12px;border-radius:6px;cursor:pointer}.setup button:focus-visible{outline:2px solid currentColor}</style><ha-card><div class="setup" role="status" aria-live="polite">'+(message?'<strong>Configuration required</strong><p>'+String(message).replace(/[&<>]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[ch]))+'</p><p>Configure compatible power sensors in the Energy Dashboard, or select entities in the card editor.</p><button type="button" data-discovery-retry>Retry</button>':'<p>Reading Energy Dashboard…</p>')+'</div></ha-card>';
 const retry=root.querySelector?.('[data-discovery-retry]');
 if(retry)retry.onclick=()=>{if(card._setupMode&&card._setupState==='error'){card._setupPrefsKnown=false;beginWaiting(card);startDiscovery(card);}};
}
function beginWaiting(card){
 cancelPending(card);clearRuntime(card);card._setupState='waiting';showSetup(card);
}
function fail(card,message){cancelPending(card);clearRuntime(card);card._setupState='error';showSetup(card,message);}
function beginDiscovery(card,c){
 if(card._setupMode){
  if(JSON.stringify(card._setupRaw)===JSON.stringify(c))return;
  card._setupRaw=JSON.parse(JSON.stringify(c));
  if(card._setupState==='loading'||card._setupState==='waiting')return;
  if(card._setupPrefsKnown){beginWaiting(card);applyPreferences(card,card._setupPrefs);return;}
  beginWaiting(card);startDiscovery(card);return;
 }
 card._setupMode=true;card._setupRaw=JSON.parse(JSON.stringify(c));card._setupPrefsKnown=false;
 beginWaiting(card);startDiscovery(card);
}
function leaveDiscovery(card){if(!card._setupMode)return;cancelPending(card);clearDashboard(card);card._setupMode=false;card._setupState=null;card._setupRaw=null;card._setupPrefsKnown=false;card._setupPrefs=null;}
function connectDiscovery(card){card._setupConnected=true;if(card._setupMode){if(card._setupState==='waiting')showSetup(card);startDiscovery(card);}}
function disconnectDiscovery(card){
 card._setupConnected=false;
 if(card._setupMode){cancelPending(card);clearRuntime(card);card._setupState='waiting';card._setupPrefsKnown=false;card._setupPrefs=null;}
}
function startDiscovery(card){
 if(!card._setupMode||!card._setupConnected||card._setupState!=='waiting')return;
 const h=card.h;
 if(!h||!h.states){
  if(card._setupTimer==null)card._setupTimer=setTimeout(()=>{if(card._setupMode&&card._setupState==='waiting'&&card._setupConnected)fail(card,'Home Assistant context is unavailable.');},DEADLINE_MS);
  return;
 }
 clearDeadline(card);
 if(typeof h.callWS!=='function'){applyPreferences(card,null);return;}
 const token={};card._setupToken=token;card._setupState='loading';
 const active=()=>card._setupConnected&&card._setupMode&&card._setupToken===token;
 card._setupTimer=setTimeout(()=>{if(active()){if(isTypeOnlyConfig(card._setupRaw))fail(card,'Energy Dashboard discovery timed out.');else applyPreferences(card,null);}},DEADLINE_MS);
 Promise.resolve().then(()=>active()?h.callWS({type:'energy/get_prefs'}):null).then(prefs=>{
  if(!active())return;
  applyPreferences(card,prefs);
 }).catch(()=>{if(active())applyPreferences(card,null);});

}
function applyPreferences(card,prefs){
 card._setupPrefsKnown=true;card._setupPrefs=prefs;
 const result=resolveSetup(card._setupRaw,prefs,card.h);
 if(!result.ok){fail(card,result.message);return;}
 cancelPending(card);card._setupState='ready';
 try{
  const supplemental=initDashboard(card,prefs,result.policy);
  card._applyResolvedConfig(mergeDashboardConfig(result.config,supplemental),false);loadDashboard(card);
 }catch{fail(card,'The discovered configuration could not be displayed.');}
}
export {beginDiscovery,leaveDiscovery,connectDiscovery,disconnectDiscovery,startDiscovery};
