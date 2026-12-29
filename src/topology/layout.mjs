import { isMinimal } from "../core/config.mjs";
import { PHASE_NAMES, PV_KEYS } from "../core/constants.mjs";

// Logical energy topology, not a physical wiring diagram. PV branches merge at the aggregate solar node.
const N={pv1:[120,60,'Solar string 1','solar-panel','solar'],pv2:[240,60,'Solar string 2','solar-panel','solar'],pv3:[300,60,'Solar string 3','solar-panel','solar'],grid_import:[55,205,'Grid import','transmission-tower','import'],solar:[180,205,'Solar','white-balance-sunny','solar'],battery:[305,205,'Battery','battery','discharge'],home:[180,385,'Home','home','idle'],load_l1:[55,600,'L1','flash','l1'],load_l2:[180,600,'L2','flash','l2'],load_l3:[305,600,'L3','flash','l3']};

const MINIMAL_LAYOUT={height:375,nodes:{grid_import:[180,60,...N.grid_import.slice(2)],home:[180,265,...N.home.slice(2)]},flows:[['grid_import','import','M180 110 V165'],['grid_export','export','M180 165 V110']],todayPaths:{grid_import:'M192 108.54 V165.72',grid_export:'M168 165.72 V108.54'},arrows:{grid_import:'M188 132 l4 5 4 -5',grid_export:'M164 137 l4 -5 4 5'},phase:false};

function solarLayout(pv,solar=true,battery=false){
 if(pv.length<2)pv=[];
 const y=pv.length?240:60,h=pv.length?420:265;
 const nodes={grid_import:[55,y,...N.grid_import.slice(2)],solar:[180,y,...N.solar.slice(2)],home:[180,h,...N.home.slice(2)]};
 const flows=[['grid_import','import',`M55 ${y+50} V${h} H80`],['grid_export','export',`M80 ${h} H55 V${y+50}`],['solar','solar',`M180 ${y+50} V${h-100}`]];
 pv.forEach((k,i)=>{const x=180+(i-(pv.length-1)/2)*120;nodes[k]=[x,60,...N[k].slice(2)];flows.push([k,'solar','']);});
 if(!solar){delete nodes.solar;flows.splice(flows.findIndex(f=>f[0]==='solar'),1);}
 if(battery){nodes.battery=[305,y,...N.battery.slice(2)];flows.push(['battery_discharge','discharge',`M305 ${y+50} V${h} H280`],['battery_charge','charge',`M280 ${h} H305 V${y+50}`]);}
 return withPVJunction({height:h+110,nodes,flows,todayPaths:{battery_discharge:`M293 ${y+48.54} V${h-12} H279.28`,battery_charge:`M279.28 ${h+12} H317 V${y+48.54}`,grid_import:`M67 ${y+48.54} V${h-12} H80.72`,grid_export:`M80.72 ${h+12} H43 V${y+48.54}`},arrows:{battery_discharge:`M289 ${y+90} l4 5 4 -5`,battery_charge:`M313 ${y+95} l4 -5 4 5`,grid_import:`M63 ${y+90} l4 5 4 -5`,grid_export:`M39 ${y+95} l4 -5 4 5`,solar:`M176 ${y+60} l4 5 4 -5`},phase:false});
}

// PV branches are defined in the same final coordinates as the main nodes.
function withPVJunction(layout){
 const keys=PV_KEYS.filter(k=>layout.nodes[k]);
 if(keys.length<2)return layout;
 const x=layout.nodes.solar[0],start=layout.nodes[keys[0]][1]+50,end=layout.nodes.solar[1]-50,bus=(start+end)/2;
 const paths=Object.fromEntries(keys.map(k=>{const px=layout.nodes[k][0];return [k,`M${px} ${start} V${bus}${px===x?'':` H${x}`}`];}));
 return {...layout,pvJunction:{keys,busY:bus,trunk:`M${x} ${bus} V${end}`},flows:layout.flows.map(f=>Object.hasOwn(paths,f[0])?[f[0],f[1],paths[f[0]]]:f)};
}

function topologyLayout(c,cap){
 const names=PHASE_NAMES[c.phase_naming||'iec'];
 const base=isMinimal(c)?MINIMAL_LAYOUT:solarLayout(cap.pv,cap.solar,cap.battery);
 if(cap.phaseCount===1||!cap.monitoredPhases.length)return base;
 const homeY=base.nodes.home[1],busY=homeY+137,endY=homeY+165,phaseY=endY+50;
 const nodes={...base.nodes},flows=[...base.flows];
 cap.phaseSlots.forEach((k,i)=>{const id='load_'+k,x=cap.phaseCount===2?[115,245][i]:[55,180,305][i];nodes[id]=[x,phaseY,names[i],...N[id].slice(3)];flows.push([id,k,`M${x} ${busY} V${endY}`]);});
 const arrows=cap.pv.length===2&&cap.battery&&cap.phaseCount===3&&cap.monitoredPhases.length===3?{grid_import:'M63 345 l4 5 4 -5',grid_export:'M39 350 l4 -5 4 5',battery_discharge:'M289 345 l4 5 4 -5',battery_charge:'M313 350 l4 -5 4 5',solar:'M176 302 l4 5 4 -5'}:base.arrows;
 return {...base,arrows,height:phaseY+60,nodes,flows,phase:true,phaseTrunk:`M180 ${homeY+100} V${busY}`,phaseBusY:busY,phaseEndY:endY};
}

const isGrid=id=>id==='grid_import'||id==='grid_export';

export { N, MINIMAL_LAYOUT, solarLayout, withPVJunction, topologyLayout, isGrid };
