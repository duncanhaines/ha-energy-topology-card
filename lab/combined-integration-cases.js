/* Representative combined optional-integration matrix, shared by Node and browser acceptance suites.
   Explicit expectations are independent of the production adapter. */
(function(root){
 const p=(id,options,counts=[0,0],extra={})=>({id,options,counts,...extra});
 const both={predbat:true,predbatInstalled:true,octopus:true,octopusInstalled:true,costs:true};
 const generic=(integrationCase,extra={})=>({...both,integrationCase,currency:'EUR',...extra});
 const profiles=[
   p('none',{},[0,0],{visible:false}),
   p('installed-but-disabled',{predbatInstalled:true,octopusInstalled:true},[0,0],{visible:false}),
   p('predbat-only',{predbat:true,predbatInstalled:true},[0,0],{visible:false}),
   p('both-requested-but-absent',{predbat:true,octopus:true},[0,0],{visible:false}),
   p('octopus-only',{octopus:true,octopusInstalled:true},[144,48]),
   p('both',both,[144,48]),
   p('octopus-unavailable',{...both,integrationCase:'octopus-unavailable'}),
   p('octopus-ambiguous',{...both,integrationCase:'octopus-ambiguous'},[0,48]),
   p('predbat-unavailable',{...both,integrationCase:'predbat-unavailable'},[144,48]),
   p('predbat-partial',{...both,integrationCase:'predbat-partial'},[144,48]),
   p('actual-costs-only',{costs:true}),
   p('current-only',generic('generic-current')),
   p('fixed',generic('generic-fixed')),
   p('dynamic',generic('generic-dynamic'),[96,48]),
   p('quarter-hour',generic('generic-quarter-hour'),[192,24]),
   p('hourly',generic('generic-hourly'),[48,24]),
   p('mixed',generic('generic-mixed-intervals'),[96,24]),
   p('partial',generic('generic-partial'),[92,48]),
   p('conflicts',generic('generic-interval-conflicts'),[187,24]),
   p('incompatible-import',generic('generic-unsupported'),[48,48]),
   p('incompatible-export',generic('generic-mixed-currency'),[96,0]),
   p('unavailable-actual',{...both,integrationCase:'cost-unavailable'},[144,48]),
   p('import-actual-only',{...both,octopus:false,predbat:false,integrationCase:'import-cost-only'}),
   p('export-actual-only',{...both,octopus:false,predbat:false,integrationCase:'export-cost-only' },[0,0],{exportOnly:true}),
   p('no-published-rates',{...both,integrationCase:'no-published-rates'}),
   p('octopus-with-fixed-export',{...both,integrationCase:'octopus-fixed-export'},[144,0]),
   p('octopus-dynamic-export',{...both,integrationCase:'octopus-dynamic-export'},[144,48]),
   p('generic-mixed-units',generic('generic-unit-mixed'),[96,48]),
   p('tariff-only-generic',generic('generic-mixed-intervals',{costs:false,predbat:false}),[96,24]),
 ];
 const currencies=['GBP','EUR','USD','CAD','AUD','NZD','CHF','SEK','NOK','DKK','PLN','CZK','JPY','INR'];
 const calendars=[
 {id:'spring-23h',mode:'generic-dst-spring',today:92,export:23,hours:23,zone:'Europe/London',time:'01:15'},
 {id:'autumn-first-25h',mode:'generic-dst-autumn',today:100,export:25,hours:25,zone:'Europe/London',time:'01:15'},
 {id:'autumn-second-25h',mode:'generic-dst-autumn-late',today:100,export:25,hours:25,zone:'Europe/London',time:'01:15'},
 {id:'lord-howe-23.5h',mode:'generic-dst-half-hour',today:94,export:24,hours:23.5,zone:'Australia/Lord_Howe',time:'02:15'},
 {id:'kathmandu-offset',mode:'generic-offset',today:96,export:24,hours:24,zone:'Asia/Kathmandu',time:'13:30'}
 ];
 root.LabIntegrationMatrix={profiles,currencies,calendars,both};
 if(typeof module!=='undefined'&&module.exports)module.exports=root.LabIntegrationMatrix;
})(typeof window!=='undefined'?window:globalThis);
