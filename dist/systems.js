'use strict';
((root)=>{
const rules={
 tank:{goldfish:{waste:6,watts:20,kind:'Ornamental'},tilapia:{waste:10,watts:26,kind:'Edible species',unlock:'harvest'},trout:{waste:12,watts:34,kind:'Edible species',unlock:'night'}},
 pipe:{copper:{},blue:{},glass:{}},
 filter:{clay:{capacity:8,watts:0},moving:{capacity:16,watts:8,unlock:'loop'}},
 bed:{lettuce:{need:3,growth:.30},basil:{need:4,growth:.24},tomato:{need:8,growth:.16,unlock:'harvest'},flower:{need:3,growth:.21}},
 solar:{silicon:{watts:100},glass:{watts:60},tandem:{watts:170,unlock:'night'}},
 battery:{starter:{wh:280},bank:{wh:560,unlock:'night'}},
 lamp:{amber:{watts:6},jade:{watts:6}}
};
const habitats={
 mountain:{name:'Mountain Glasshouse',sun:.85,temperatures:{goldfish:1,tilapia:.8,trout:1},summary:'Sheltered stone terraces. Rated solar × 0.85; cool water favors trout over tilapia.'},
 coast:{name:'Tideglass Coast',sun:1,temperatures:{goldfish:1,tilapia:1,trout:.8},summary:'A sunny coastal terrace. Rated solar × 1.0; warmer water favors tilapia over trout.'}
};
const milestones={loop:'Close and power your first water loop',harvest:'Harvest your first crop',night:'Keep a connected pump running through the night'};
const fresh=()=>({hour:8,day:1,charge:0,nightHours:0,achieved:{},journal:{},seedBank:{}});
// Older saves only knew whether the first harvest happened. Do not infer counts.
function readCropJournal(value){
 const journal={};
 for(const crop of Object.keys(rules.bed)){
  const record=value?.[crop];
  const count=key=>Number.isSafeInteger(record?.[key])&&record[key]>=0?record[key]:0;
  const harvest=count('harvest'),seeds=count('seeds');
  if(harvest||seeds)journal[crop]={harvest,seeds};
 }
 return journal;
}
// A bank entry represents a spare planting packet, not historical collections.
function readSeedBank(value){
 const bank={};
 for(const crop of Object.keys(rules.bed)){
  const count=value?.[crop];
  if(Number.isSafeInteger(count)&&count>0)bank[crop]=count;
 }
 return bank;
}
function seedAvailability(board,state,crop){
 if(!Object.hasOwn(rules.bed,crop))return {packets:0,source:null};
 const packets=readSeedBank(state.seedBank)[crop]||0;
 if(packets)return {packets,source:'bank'};
 return {packets,source:board.some(o=>o?.t==='bed'&&o.v===crop)?null:'nursery'};
}
function plantCrop(board,state,crop){
 const {source,packets}=seedAvailability(board,state,crop);
 if(!source)return null;
 if(source==='nursery')return state;
 const seedBank=readSeedBank(state.seedBank);
 if(packets===1)delete seedBank[crop];else seedBank[crop]=packets-1;
 return {...state,seedBank};
}
function seedBankSummary(state){
 const bank=readSeedBank(state.seedBank);
 return Object.keys(rules.bed).map(crop=>(crop==='flower'?'Nasturtium':crop[0].toUpperCase()+crop.slice(1))+': '+(bank[crop]||0)).join(' · ');
}
function recordCrop(state,crop,action){
 if(!Object.hasOwn(rules.bed,crop)||!['harvest','seeds'].includes(action))return state;
 const journal=readCropJournal(state.journal);
 const record=journal[crop]||{harvest:0,seeds:0};
 journal[crop]={...record,[action]:Math.min(Number.MAX_SAFE_INTEGER,record[action]+1)};
 const seedBank=readSeedBank(state.seedBank);
 if(action==='seeds')seedBank[crop]=Math.min(Number.MAX_SAFE_INTEGER,(seedBank[crop]||0)+1);
 return {...state,journal,seedBank,achieved:action==='harvest'?{...state.achieved,harvest:true}:state.achieved};
}
// Apply the same maturity, regrowth and journal rules as the individual
// inspector, but return a single snapshot for one Undo and one save.
function tendMatureBeds(board,state,action,positions=null){
 if(!['harvest','seeds'].includes(action))return {layout:board,next:state,count:0};
 const chosen=positions===null?null:new Set(positions);
 let layout=board,next=state,count=0;
 for(const [i,part] of board.entries()){
  if((chosen&&!chosen.has(i))||part?.t!=='bed'||part.g<1)continue;
  if(!count)layout=board.slice();
  layout[i]={...part,g:action==='harvest'&&part.v==='basil'?.45:0};
  next=recordCrop(next,part.v,action);count++;
 }
 return {layout,next,count};
}
function cropJournalSummary(value){
 const journal=readCropJournal(value);
 return Object.keys(rules.bed).map(crop=>{
  const {harvest=0,seeds=0}=journal[crop]||{};
  return crop[0].toUpperCase()+crop.slice(1)+': '+harvest+' harvest'+(harvest===1?'':'s')+', '+seeds+' seed collection'+(seeds===1?'':'s');
 }).join(' · ');
}
const atNight=hour=>hour<6||hour>=18;
const gridWidth=8;
const lampReach=2;
const lampEnabled=o=>o?.t==='lamp'&&o.enabled!==false;
function cropLight(board,position,darkness,lampsOn){
 if(!darkness)return {factor:1,label:'Daylight'};
 const withinReach=i=>Math.abs(i%gridWidth-position%gridWidth)+Math.abs(Math.floor(i/gridWidth)-Math.floor(position/gridWidth))<=lampReach;
 const near=board.some((o,i)=>lampEnabled(o)&&withinReach(i));
 if(near&&lampsOn)return {factor:1,label:'Powered night light'};
 const switchedOff=board.some((o,i)=>o?.t==='lamp'&&o.enabled===false&&withinReach(i));
 return {factor:.5,label:near?'Nearby lantern is off':switchedOff?'Nearby lantern switched off':'Unlit at night'};
}
const sum=(list,fn)=>list.reduce((n,i)=>n+fn(i),0);
const r=o=>rules[o.t][o.v];
const stockDensity=o=>o?.stock==='light'?.5:1;
const tankWaste=o=>r(o).waste*stockDensity(o);
function budget(board,water,state,habitat='mountain'){
 const items=board.filter(Boolean), habitatRules=habitats[habitat];
 const capacity=sum(items.filter(o=>o.t==='battery'),o=>r(o).wh);
 const rated=sum(items.filter(o=>o.t==='solar'),o=>r(o).watts);
 const darkness=atNight(state.hour);
 const daylightSolar=Math.round(rated*habitatRules.sun);
 const solar=darkness?0:daylightSolar;
 const pumpPart=o=>o?.t==='tank'||o?.t==='filter';
 const pump=sum(items.filter(pumpPart),o=>r(o).watts);
 const unconnectedPump=board.reduce((n,o,i)=>n+(pumpPart(o)&&!water.wet.has(i)?r(o).watts:0),0);
 const lamps=darkness?sum(items.filter(lampEnabled),o=>r(o).watts):0;
 const charge=Math.max(0,Math.min(state.charge,capacity));
 const pumpOn=pump>0&&solar+charge>=pump;
 const lampsOn=lamps>0&&(!pump||pumpOn)&&solar+charge-(pumpOn?pump:0)>=lamps;
 const tileStats=new Map();
 let waste=0,filter=0,nutrients=0,crops=0;
 for(const group of water.groups){
   const tanks=group.filter(i=>board[i].t==='tank'), beds=group.filter(i=>board[i].t==='bed');
   const load=sum(tanks,i=>tankWaste(board[i]));
   const room=sum(group.filter(i=>board[i].t==='filter'),i=>r(board[i]).capacity);
   const need=sum(beds,i=>r(board[i]).need);
   const feed=pumpOn?Math.min(load,room):0;
   const temperature=Math.min(...tanks.map(i=>habitatRules.temperatures[board[i].v]));
   const stress=load>room?room/load:1;
   const factor=(need?Math.min(1,feed/need):0)*stress*temperature;
   for(const i of group){
     const light=board[i].t==='bed'?cropLight(board,i,darkness,lampsOn):null;
     tileStats.set(i,{load,room,need,feed,factor:factor*(light?.factor??1),temperature,light});
   }
   waste+=load;filter+=room;crops+=need;nutrients+=feed;
 }
 return {capacity,rated,daylightSolar,solar,pump,unconnectedPump,lamps,charge,pumpOn,lampsOn,darkness,tileStats,waste,filter,nutrients,crops,
   nextCharge:Math.max(0,Math.min(capacity,charge+solar-(pumpOn?pump:0)-(lampsOn?lamps:0)))};
}
// This reports actual served demand in the current game hour, not merely solar output.
function powerSummary(b){
 const demand=b.pump+b.lamps;
 const supplied=(b.pumpOn?b.pump:0)+(b.lampsOn?b.lamps:0);
 const battery=Math.max(0,supplied-b.solar);
 const charging=Math.max(0,b.nextCharge-b.charge);
 const parts=[demand?supplied+' of '+demand+' W supplied':'No equipment drawing power'];
 if(b.solar)parts.push('solar '+b.solar+' W');
 if(battery)parts.push('battery '+battery+' W');
 if(charging)parts.push('charging '+charging+' W');
 if(b.unconnectedPump)parts.push(b.unconnectedPump+' W disconnected pump demand');
 if(b.pump&&!b.pumpOn)parts.push(b.lamps?'pump and lamps off':'pump off');
 else if(b.lamps&&!b.lampsOn)parts.push('lamps off');
 return parts.join(' · ');
}
// Each tick represents one game hour. Energy is W × one hour, in Wh.
// Waste, filter and crop values are relative game units per day, not stocking advice.
function advance(board,water,state,habitat,hours=6){
 const next={...state,achieved:{...state.achieved}};
 const layout=board.slice();
 let grown=0,stalled=0;
 for(let i=0;i<hours;i++){
   if(next.hour===18)next.nightHours=0;
   const b=budget(layout,water,next,habitat);
   next.charge=b.nextCharge;
   if(b.pumpOn&&water.wet.size){
     next.achieved.loop=true;
     if(atNight(next.hour))next.nightHours++;
     for(const [pos,s] of b.tileStats){
       const o=layout[pos];
       if(o.t!=='bed'||o.g>=1)continue;
       const increment=r(o).growth*s.factor/6;
       const accrued=o.g+increment;
       // Accumulating fractional hourly growth can leave a mathematically
       // mature crop one floating-point rounding unit short of harvest.
       const g=increment>0&&accrued>=1-8*Number.EPSILON?1:Math.min(1,accrued);
       if(g>o.g){grown++;layout[pos]={...o,g};}
     }
   }else stalled++;
   next.hour=(next.hour+1)%24;
   if(next.hour===0)next.day++;
   if(next.hour===6&&next.nightHours===12)next.achieved.night=true;
 }
 return {layout,next,grown,stalled};
}
// Forecast a single bed without advancing the greenhouse. Reuse the real
// one-hour transition so growth, lamp priority and battery depletion agree
// exactly with advancing time. Bound the forecast to seven game days.
function cropHarvestOutlook(board,water,state,habitat,position){
 const bed=board[position];
 if(bed?.t!=='bed')return null;
 const horizon=168;
 if(bed.g>=1)return {hours:0,day:state.day,hour:state.hour,grew:false};
 if(!water.wet.has(position))return {hours:null,horizon,grew:false};
 let layout=board,next=state;
 for(let hours=1;hours<=horizon;hours++){
  ({layout,next}=advance(layout,water,next,habitat,1));
  if(layout[position].g>=1)return {hours,day:next.day,hour:next.hour,grew:true};
 }
 return {hours:null,horizon,grew:layout[position].g>bed.g};
}
// Find the first moment a crop is ready, without overshooting an existing
// harvest or guessing from constant sunlight. Return the exact simulated
// snapshot so the workbench preview and single Undo-able jump agree.
function nextHarvestOutlook(board,water,state,habitat){
 if(!water.wet.size||board.some(o=>o?.t==='bed'&&o.g>=1)||
  !board.some((o,i)=>o?.t==='bed'&&water.wet.has(i)))return null;
 let layout=board,next=state,stalled=0;
 for(let hours=1;hours<=168;hours++){
  const tick=advance(layout,water,next,habitat,1);
  ({layout,next}=tick);stalled+=tick.stalled;
  const ready=layout.filter(o=>o?.t==='bed'&&o.g>=1).length;
  if(ready)return {layout,next,stalled,hours,ready};
 }
 return null;
}
// Preview the same hourly budget used by advance without advancing the farm.
function overnightOutlook(board,water,state,habitat){
 if(!water.wet.size)return null;
 const current=atNight(state.hour);
 const projection={hour:state.hour,charge:state.charge};
 while(!atNight(projection.hour)){
   projection.charge=budget(board,water,projection,habitat).nextCharge;
   projection.hour++;
 }
 let hours=0,powered=0;
 while(atNight(projection.hour)){
   const b=budget(board,water,projection,habitat);
   hours++;
   if(b.pumpOn)powered++;
   projection.charge=b.nextCharge;
   projection.hour=(projection.hour+1)%24;
 }
 return {current,hours,powered,dawnCharge:projection.charge};
}
// Distinguish absent storage from storage that needs to recharge.
function nightPumpWarning(b){
 const label=!b.capacity?'battery needed':!b.charge?'battery empty':'low battery charge';
 const reason=!b.capacity?'no battery is installed.':!b.charge?'the battery is empty.':'the remaining charge cannot run the pump for an hour.';
 // Panels that are absent or only cover the daytime pump cannot provide
 // continuous circulation and a reliable nightly reserve at the same time.
 const generation=!b.daylightSolar?'Add solar for daytime power.':
  b.daylightSolar<=b.pump?'Daytime solar supplies '+b.daylightSolar+' W against '+b.pump+' W of pump demand. Add more solar or reduce that load to charge while circulating.':'';
 const storage=!b.capacity?' Add a battery to store daytime solar power.':'';
 if(generation||storage)return {label,hint:'Nighttime: '+reason+(generation?' '+generation:'')+storage};
 return {label,hint:'Nighttime: '+reason+(!b.charge?' Advance time into daylight to recharge.':' Recharge in daylight or reduce the load.')};
}
// Describe an inspected tile's conditions separately from the raw game units.
function loopConditions(link,pumpOn){
 if(!link)return ['No filtered return loop. Connect the tank, pipe, filter and bed in a square.'];
 if(!pumpOn)return ['Loop is closed, but the pump is off. Check solar power or stored energy.'];
 const conditions=[];
 if(link.load>link.room)conditions.push('Fish waste exceeds this loop’s filter capacity. Upgrade filtration on the closed return path or reduce stocking.');
 if(link.feed<link.need)conditions.push('Not enough nutrients for these crops. Reduce demand or improve nutrient supply.');
 if(link.temperature<1)conditions.push('This habitat’s water temperature slows crop growth in this loop.');
 return conditions.length?conditions:['Balanced loop.'];
}
// Creative uses a click-based growth model, separate from the hourly farm.
const creativeGrowth={lettuce:.30,basil:.23,tomato:.16,flower:.21};
const creativePower={silicon:2,glass:1,tandem:3};
function stats(t,v,habitat='mountain',mode='steward'){
 if(mode==='creative'){
  if(t==='tank')return ['Needs a closed return through a biofilter and a grow bed',habitats[habitat].temperatures[v]===1?'Suited to this habitat':'20% slower crop growth in this habitat',...(v==='trout'?['A moving bed avoids the 40% growth penalty of a clay-only return']:[])];
  if(t==='filter')return ['Required on the closed return path','No watt or capacity limit in Creative',...(v==='moving'?['Helps trout loops reach their full growth rate']:[])];
  if(t==='bed')return [Math.round(creativeGrowth[v]*100)+'% of full maturity per Let it grow click in ideal conditions','Needs a closed, solar-powered filtered return'];
  if(t==='solar')return [creativePower[v]===1?'One panel supplies half the maximum growth rate':'One panel supplies the maximum solar-assisted growth rate','Power is shared across the greenhouse; no hourly power budget'];
  if(t==='battery')return ['Decorative storage in Creative; batteries store power in Stewardship'];
  if(t==='lamp')return ['Decorative evening light in Creative; supports growth in Stewardship'];
  return ['Connects neighboring water parts','Same flow as the other finishes'];
 }
 const a=rules[t][v];
 if(t==='tank')return [a.waste+' waste units/day at standard stock',a.watts+' W pump', 'Up to '+Math.floor(a.waste/3)+' lettuce beds at standard stock and matching filtration',a.kind,habitats[habitat].temperatures[v]===1?'Suited to this habitat':'20% slower crops in this habitat'];
 if(t==='filter')return [a.capacity+' waste units/day capacity',a.watts+' W draw'];
 if(t==='bed')return [a.need+' nutrient units/day',Math.ceil(1/a.growth*6)+' powered hours to mature in ideal conditions'];
 if(t==='solar')return [a.watts+' W rated',Math.round(a.watts*habitats[habitat].sun)+' W in this habitat by day','0 W at night'];
 if(t==='battery')return [a.wh+' Wh storage','About '+(a.wh/20)+' hours for one 20 W goldfish pump'];
 if(t==='lamp')return [a.watts+' W at night','Supports beds within 2 tile steps at night','Pump gets power first'];
 return ['0 W draw','Same flow as the other finishes'];
}
const api={rules,habitats,creativeGrowth,creativePower,milestones,fresh,readSeedBank,tankWaste,stockDensity,seedAvailability,plantCrop,seedBankSummary,readCropJournal,recordCrop,tendMatureBeds,cropJournalSummary,atNight,cropLight,lampEnabled,budget,advance,cropHarvestOutlook,nextHarvestOutlook,overnightOutlook,stats,loopConditions,nightPumpWarning,powerSummary};
if(typeof module!=='undefined')module.exports=api;
else root.sunwellSystems=api;
})(globalThis);
