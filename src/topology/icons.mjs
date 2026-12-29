// Cosmetic solar position only: read the existing Home Assistant Sun entity.
const SOLAR_DAY_ICON='mdi:white-balance-sunny';

const SOLAR_NIGHT_ICON='mdi:moon-waning-crescent';

// Original Balanced crescent: two circular arcs, optically centred in the 24-unit viewBox.
// The native icon remains the night identifier/fallback. Only its visual is replaced.
const SOLAR_NIGHT_OUTLINE_PATH='M9.41 3.07 A9.15 9.15 0 1 0 20.93 14.59 A8.8 8.8 0 0 1 9.41 3.07Z';

function solarNightMarkup(){
 return `<svg class="solar-night-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" d="${SOLAR_NIGHT_OUTLINE_PATH}"/></svg>`;
}

function solarPositionIcon(h){
 const sun=h?.states?.['sun.sun'],a=sun?.attributes;
 if(!['above_horizon','below_horizon'].includes(sun?.state))return SOLAR_DAY_ICON;
 const raw=a?.elevation;
 if(!(typeof raw==='number'||(typeof raw==='string'&&/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(raw.trim()))))return SOLAR_DAY_ICON;
 const elevation=Number(raw);
 if(!Number.isFinite(elevation)||Math.abs(elevation)>90)return SOLAR_DAY_ICON;
 if(elevation < -6)return SOLAR_NIGHT_ICON;
 if(elevation >= 6)return SOLAR_DAY_ICON;
 if(elevation < 0&&a.rising===false)return 'mdi:weather-night';
 return 'mdi:weather-sunset';
}

function paintSolarIcon(el,icon){
 const element=el.querySelector('ha-icon');
 if(!element)return;
 el.classList.toggle('solar-night-outline',icon===SOLAR_NIGHT_ICON);
 if(element.getAttribute?.('icon')!==icon)element.setAttribute('icon',icon);
}

function batteryIcon(soc,p){if(soc==null)return 'mdi:battery-unknown';const n=Math.max(0,Math.min(100,Math.round(soc/10)*10));return p>0?(n===0?'mdi:battery-charging-outline':n===100?'mdi:battery-charging-100':`mdi:battery-charging-${n}`):n===100?'mdi:battery':n===0?'mdi:battery-outline':`mdi:battery-${n}`;}

export { SOLAR_DAY_ICON, SOLAR_NIGHT_ICON, SOLAR_NIGHT_OUTLINE_PATH, solarNightMarkup, solarPositionIcon, paintSolarIcon, batteryIcon };
