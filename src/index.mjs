import { VERSION } from './core/constants.mjs';
import { EnergyTopologyEditor } from './editor/editor.mjs';
import { EnergyTopologyCard } from './card/energy-topology-card.mjs';

if(!customElements.get('ha-energy-topology-card-editor'))customElements.define('ha-energy-topology-card-editor',EnergyTopologyEditor);
if(!customElements.get('ha-energy-topology-card'))customElements.define('ha-energy-topology-card',EnergyTopologyCard);
window.customCards=window.customCards||[];if(!window.customCards.some(c=>c.type==='ha-energy-topology-card'))window.customCards.push({type:'ha-energy-topology-card',name:'Energy Topology Card',description:'Live and daily household energy distribution',preview:false});
console.info(`%c ENERGY TOPOLOGY CARD %c v${VERSION} `,'background:#333;color:#fff','background:#ff9800;color:#111');
