const VERSION='1.0.0-beta.1', W=360;
const PV_KEYS=['pv1','pv2','pv3'];
const PHASES=['l1','l2','l3'];
const PHASE_NAMES=Object.freeze({iec:['L1','L2','L3'],abc:['A','B','C'],rst:['R','S','T'],ryb:['R','Y','B'],numeric:['1','2','3']});
// Regional phase identities are display presets, not wiring instructions.
const DEFAULT_PHASE_COLOURS='brown_black_grey';
const PHASE_COLOURS=Object.freeze({
 brown_black_grey:Object.freeze(['brown','black','grey']),
 red_yellow_blue:Object.freeze(['red','yellow','blue']),
 black_red_blue:Object.freeze(['black','red','blue']),
 red_black_blue:Object.freeze(['red','black','blue']),
 red_white_blue:Object.freeze(['red','white','blue']),
 yellow_green_red:Object.freeze(['yellow','green','red'])
});
const PHASE_COLOUR_SHADES=Object.freeze({
 brown:['#795548','#C08C71'],black:['var(--primary-text-color,#161616)','var(--primary-text-color,#E1E1E1)'],
 grey:['#656D76','#9299A3'],red:['#B94248','#F08085'],yellow:['#957000','#EBC552'],
 blue:['#326AAB','#80B4F0'],white:['#697580','#F1F1F0'],green:['#2E7B51','#73CA92']
});
const phaseColours=(preset,dark=false)=>PHASE_COLOURS[preset].map(colour=>PHASE_COLOUR_SHADES[colour][dark?1:0]);
const DAILY_KEYS=[...PV_KEYS,'solar','home','load_l1','load_l2','load_l3','grid_import','grid_export','battery_charge','battery_discharge'];

export { VERSION, W, PV_KEYS, PHASES, PHASE_NAMES, DEFAULT_PHASE_COLOURS, PHASE_COLOURS, PHASE_COLOUR_SHADES, phaseColours, DAILY_KEYS };
