/* Shared deterministic matrix specification, for tests only. */
(function(root){
 const base={pv:'0',solar:false,battery:false,soc:false,phase:'1',phaseMonitoring:'none',phaseMode:'direct',phaseNaming:'iec',daily:'native',scenario:'day',time:'13:30',gridSign:'import',batSign:'charge',availability:'normal',theme:'light',width:'1100',predbat:false,predbatInstalled:false,octopus:false,octopusInstalled:false,costs:false,recorder:true,animate:true,inactive:true,chrome:true};
 const monitoring={1:{none:[]},2:{none:[],first:[1],second:[2],all:[1,2]},3:{none:[],first:[1],second:[2],last:[3],firsttwo:[1,2],outer:[1,3],lasttwo:[2,3],all:[1,2,3]}};
 const solar=[{pv:'0',solar:false},{pv:'0',solar:true},...['1','2','3'].flatMap(pv=>[false,true].map(solar=>({pv,solar})))];
 const battery=[{battery:false,soc:false},{battery:true,soc:false},{battery:true,soc:true}];
 const names=['iec','abc','rst','ryb','numeric'];
 const cases=[];
 for(const s of solar)for(const b of battery)for(const phase of ['1','2','3'])for(const [phaseMonitoring,monitored] of Object.entries(monitoring[phase]))for(const phaseMode of monitored.length?['direct','calculated']:['direct']){
   const i=cases.length;
   const id=`pv${s.pv}-total${+s.solar}-bat${+b.battery}-soc${+b.soc}-p${phase}-${phaseMonitoring}-${phaseMode}`;
   cases.push({id,monitored,options:{...base,...s,...b,phase,phaseMonitoring,phaseMode,phaseNaming:names[i%names.length],gridSign:i%2?'export':'import',batSign:Math.floor(i/2)%2?'discharge':'charge'}});
 }
 const representative=[
  {id:'grid-only',options:{...base}},
  {id:'solar-only-split',options:{...base,solar:true,phase:'2',phaseMonitoring:'all'}},
  {id:'single-pv-partial',options:{...base,pv:'1',phase:'3',phaseMonitoring:'firsttwo'}},
  {id:'battery-only-three',options:{...base,battery:true,soc:false,phase:'3',phaseMonitoring:'all',phaseMode:'calculated'}},
  {id:'split-hybrid-without-soc',options:{...base,pv:'2',battery:true,phase:'2',phaseMonitoring:'second',phaseMode:'calculated'}},
  {id:'three-pv-hybrid',options:{...base,pv:'3',solar:true,battery:true,soc:true,phase:'3',phaseMonitoring:'all',phaseMode:'calculated'}},
  {id:'three-pv-hybrid-partial',options:{...base,pv:'3',battery:true,soc:true,phase:'3',phaseMonitoring:'outer'}},
  {id:'three-phase-aggregate',options:{...base,pv:'2',battery:true,soc:true,phase:'3',phaseMonitoring:'none'}},
  {id:'reference-full',options:{...base,pv:'2',battery:true,soc:true,phase:'3',phaseMonitoring:'all'}},
 ];
 root.LabMatrix={base,monitoring,cases,representative};
 if(typeof module!=='undefined'&&module.exports)module.exports=root.LabMatrix;
})(typeof window!=='undefined'?window:globalThis);
