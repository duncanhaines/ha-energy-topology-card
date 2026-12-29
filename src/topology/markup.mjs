import { PV_KEYS } from "../core/constants.mjs";
import { C } from "../core/visual-constants.mjs";
import { SOURCES } from "../energy/live.mjs";

const GROUP_DURATION='3s',PHASE_SPLIT=.25,PV_MERGE=1-PHASE_SPLIT;

const grouped=id=>PV_KEYS.includes(id)||id.startsWith('load_');

const PHASE_TRUNK='M180 485 V522';

function motionMarkup(id,p,layout){if(layout.pvJunction?.keys.includes(id))return `<animateMotion path="${p}" begin="0s" dur="${GROUP_DURATION}" repeatCount="indefinite" calcMode="linear" keyPoints="0;1;1" keyTimes="0;${PV_MERGE};1"/><animate attributeName="opacity" values="1;0;0" keyTimes="0;${PV_MERGE};1" calcMode="discrete" dur="${GROUP_DURATION}" repeatCount="indefinite"/>`;if(id.startsWith('load_')){const x=layout.nodes[id][0],length=37+Math.abs(x-180)+28;return `<animateMotion path="${layout.phaseTrunk} H${x} V${layout.phaseEndY}" begin="0s" dur="3s" repeatCount="indefinite" calcMode="linear" keyPoints="0;${37/length};1" keyTimes="0;${PHASE_SPLIT};1"/><animate attributeName="opacity" values="0;1;1" keyTimes="0;${PHASE_SPLIT};1" calcMode="discrete" dur="3s" repeatCount="indefinite"/>`;}return `<animateMotion path="${p}" begin="0s" dur="3s" repeatCount="indefinite"/>`;}

function trunkParticle(layout){return `<circle id="phase-particle" class="particle" r="3.5" fill="var(--primary-text-color,#555)" style="display:none"><animateMotion path="${layout.phaseTrunk||PHASE_TRUNK}" dur="3s" repeatCount="indefinite" calcMode="linear" keyPoints="0;1;1" keyTimes="0;${PHASE_SPLIT};1"/><animate attributeName="opacity" values="1;0;0" keyTimes="0;${PHASE_SPLIT};1" calcMode="discrete" dur="3s" repeatCount="indefinite"/></circle>`;}

function pvTrunkMarkup(layout){const j=layout.pvJunction;if(!j)return '';return `<path id="pv-trunk" d="${j.trunk}" stroke="${C.idle}" stroke-width="1.3" fill="none" style="display:none"/>`;}

function pvTrunkParticle(layout){const j=layout.pvJunction;if(!j)return '';return `<circle id="pv-particle" class="particle" r="3.5" fill="${C.solar}" style="display:none"><animateMotion path="${j.trunk}" begin="0s" dur="${GROUP_DURATION}" repeatCount="indefinite" calcMode="linear" keyPoints="0;0;1" keyTimes="0;${PV_MERGE};1"/><animate attributeName="opacity" values="0;1;1" keyTimes="0;${PV_MERGE};1" calcMode="discrete" dur="${GROUP_DURATION}" repeatCount="indefinite"/></circle>`;}

const width=()=>1.3;

function homeMarkup(){return `<svg class="home-rings" viewBox="0 0 200 200" aria-hidden="true"><g transform="rotate(-90 100 100)">${[96,88].map((r,i)=>`<circle cx="100" cy="100" r="${r}" fill="none" class="home-track" stroke="${C.background}" stroke-width="${i?2.5:6}"/>${SOURCES.map(([,col],j)=>`<circle data-ring="${i}-${j}" cx="100" cy="100" r="${r}" fill="none" stroke="${C[col]}" stroke-width="${i?2.5:6}" stroke-dasharray="0 ${2*Math.PI*r}"/>`).join('')}`).join('')}</g></svg><span class="home-sources">${SOURCES.map(([,col,name],i)=>`<span class="source-row" data-source="${i}" style="--source:${C[col]}"><i></i><span>${name}</span><strong>—</strong></span>`).join('')}</span>`;}

function gaugeMarkup(){return `<svg class="node-gauge" viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(-90 50 50)"><circle cx="50" cy="50" r="47" stroke="${C.track}" stroke-width="6" fill="none"/>${[0,1].map(()=>`<circle class="arc" cx="50" cy="50" r="47" fill="none" stroke-width="6" stroke-dasharray="0 301.59"/>`).join('')}${[0,1].map(()=>`<circle class="separator" cx="50" cy="50" r="47" fill="none" stroke="${C.background}" stroke-width="6.4" stroke-dasharray="0 301.59"/>`).join('')}</g></svg>`;}

export { GROUP_DURATION, PHASE_SPLIT, PV_MERGE, grouped, PHASE_TRUNK, motionMarkup, trunkParticle, pvTrunkMarkup, pvTrunkParticle, width, homeMarkup, gaugeMarkup };
