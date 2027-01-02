'use strict';
(()=>{
const sim=typeof module!=='undefined'?require('./systems.js'):window.sunwellSystems;
const W=8,H=5,X=164,Y=164,C=84,R=68;
const names={inspect:'Inspect',tank:'Fish tank',pipe:'Pipe',filter:'Biofilter',bed:'Grow bed',solar:'Solar',battery:'Battery',lamp:'Lamp',erase:'Remove'};
const data={tank:{goldfish:['Goldfish','Hardy ornamental fish. A forgiving first tank.','#f5a556'],tilapia:['Tilapia','Warm-water fish. Crops grow faster in the coastal greenhouse.','#dccab0'],trout:['Rainbow trout','Cool-water fish that like strong flow. A compact biofilter helps this demo’s trout loop thrive.','#efa7a4']},pipe:{copper:['Copper finish','Visible warm-colored pipe over a food-safe liner.','#aa603e'],blue:['Recycled blue','Reclaimed plastic with a blue finish.','#486c83'],glass:['Clear return','A transparent inspection section.','#628178']},filter:{clay:['Clay media','A porous medium gives bacteria room to turn fish waste into plant nutrients.','#bf805e'],moving:['Moving bed','An aerated, compact biofilter with floating media.','#77a8a2']},bed:{lettuce:['Lettuce','Quick leafy greens. A forgiving crop for the first loop.','#aed368'],basil:['Basil','A warm-loving herb you can snip and regrow.','#76ac5b'],tomato:['Tomato','A slower crop with high light and nutrient needs.','#ed8473'],flower:['Nasturtium','Edible orange flowers for color around the greenhouse.','#f3a04d']},solar:{silicon:['Salvaged silicon','Sturdy opaque panels. A good all-round source of power.','#435979'],glass:['Solar glass','Lets light into the greenhouse but makes less power.','#6eaaa5'],tandem:['Tandem tile','Speculative high-output tile for a future greenhouse.','#685c8b']},battery:{starter:['Cell rack','Stores daytime surplus for the pump after dark.','#8cbca3'],bank:['Stacked bank','A higher-capacity rack of replaceable cells.','#95baef']},lamp:{amber:['Amber lantern','A soft evening light that supports nearby crops in Stewardship.','#f7c76d'],jade:['Jade lantern','A cool green glow that supports nearby crops in Stewardship.','#abe6ab']}};
const item=(t,v,g=0)=>({t,v,g}); const key=(x,y)=>y*W+x;
const samePart=(o,t,v)=>!!o&&o.t===t&&o.v===v;
// Relocation is one atomic layout change. Rebuilding a mature crop or
// removing a charged rack first would reset growth or discard stored energy.
function movePart(board,from,to,allowSwap=false){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||from>=board.length||to<0||to>=board.length||!board[from]||from===to||(!allowSwap&&board[to]!==null))return null;
 const next=board.slice();next[to]=next[from];next[from]=board[to];return next;
}
function starter(){const a=Array(W*H).fill(null);for(const [x,y,t,v,g] of [[1,1,'tank','goldfish'],[2,1,'pipe','copper'],[3,1,'filter','clay'],[4,1,'pipe','copper'],[4,2,'bed','lettuce',.57],[4,3,'pipe','copper'],[3,3,'pipe','copper'],[2,3,'bed','flower',.86],[1,3,'pipe','copper'],[1,2,'pipe','copper'],[6,0,'solar','silicon'],[7,0,'solar','glass'],[6,3,'lamp','amber'],[0,4,'lamp','jade']])a[key(x,y)]=item(t,v,g);return a}
// The overlook is a separate, read-only composition; it never replaces a player's layout.
function overlook(){
 const a=Array(W*H).fill(null);
 const places=[
  // A broad copper loop wraps the western cistern; its return stair-steps
  // around a pocket of paving rather than mirroring the trout beds.
  [0,0,'tank','goldfish'],[1,0,'pipe','copper'],[2,0,'bed','flower',1],[3,0,'filter','clay'],
  [3,1,'pipe','copper'],[3,2,'bed','lettuce',1],[2,2,'pipe','copper'],
  [2,3,'pipe','glass'],[1,3,'bed','basil',.92],[0,3,'pipe','copper'],[0,2,'pipe','copper'],[0,1,'pipe','glass'],
  [1,1,'lamp','jade'],[0,4,'solar','glass'],[1,4,'solar','silicon'],[3,3,'lamp','amber'],
  // The cooler eastern circuit climbs toward the windows. Its heavy
  // filter sits beside the lower trout tank and two clear returns.
  [5,1,'bed','tomato',1],[6,1,'pipe','blue'],[7,1,'bed','flower',.95],
  [7,2,'pipe','glass'],[7,3,'tank','trout'],[7,4,'pipe','glass'],[6,4,'filter','moving'],
  [5,4,'pipe','blue'],[5,3,'bed','lettuce',1],[5,2,'pipe','blue'],
  [6,3,'lamp','amber'],[7,0,'lamp','jade'],[6,0,'solar','tandem']
 ];
 for(const [x,y,t,v,g] of places)a[key(x,y)]=item(t,v,g);
 return a;
}
const dirs=[[-1,0],[1,0],[0,-1],[0,1]];
function neighbors(i){return dirs.map(([dx,dy])=>[i%W+dx,Math.floor(i/W)+dy]).filter(([x,y])=>x>=0&&x<W&&y>=0&&y<H).map(([x,y])=>key(x,y));}
const watery=o=>o&&['tank','pipe','filter','bed'].includes(o.t);
function loops(a,habitat='mountain'){const wet=new Set(), growth=new Map(), links=new Map();
 // A bridge (the only edge joining two parts of the pipe network) cannot
 // participate in a closed return. Find these edges before exploring paths.
 // Excluding them also keeps a dense system from consuming the search cap
 // of a separate return simply because the two share a dead-end branch.
 const discovered=new Map(),low=new Map(),bridges=new Set();
 const edge=(i,j)=>Math.min(i,j)*a.length+Math.max(i,j);
 let order=0;
 function findBridges(i,parent){
  discovered.set(i,++order);low.set(i,order);
  for(const j of neighbors(i)){
   if(!watery(a[j])||j===parent)continue;
   if(!discovered.has(j)){
    findBridges(j,i);
    low.set(i,Math.min(low.get(i),low.get(j)));
    if(low.get(j)>discovered.get(i))bridges.add(edge(i,j));
   }else low.set(i,Math.min(low.get(i),discovered.get(j)));
  }
 }
 for(let i=0;i<a.length;i++)if(watery(a[i])&&!discovered.has(i))findBridges(i,-1);
 const linked=a.map((o,i)=>watery(o)?neighbors(i).filter(j=>watery(a[j])&&!bridges.has(edge(i,j))):[]);
 // Keep path searches bounded without letting an independent return
 // consume the allowance of another. Tanks in the same system share the cap.
 const componentByTile=new Map();
 function componentAt(start){
  const existing=componentByTile.get(start);
  if(existing)return existing;
  const component={remaining:26000},tiles=[start];
  componentByTile.set(start,component);
  for(const i of tiles)for(const j of linked[i]){
   if(componentByTile.has(j))continue;
   componentByTile.set(j,component);tiles.push(j);
  }
  return component;
 }
 // A dense network can spend the component-wide cap before a neighboring,
 // complete tank/filter/bed loop is visited. Remember every eligible tank.
 const starts=[];
 for(let id=0;id<a.length;id++)if(a[id]?.t==='tank'){
  const start=linked[id].filter(j=>a[j].t!=='tank');
  if(start.length>=2)starts.push({id,start});
 }
 function findReturns({id,start},allowance,maxLength){
  const path=[id],seen=new Set([id]);
  function walk(i,filter,bed,moving){if(--allowance.remaining<0)return;path.push(i);seen.add(i); if(a[i].t==='filter'){filter=true;moving=moving||a[i].v==='moving';}if(a[i].t==='bed')bed=true;
   for(const j of linked[i]){if(j===id){if(path.length>=4&&filter&&bed){for(const [k,p] of path.entries()){wet.add(p);if(!links.has(p))links.set(p,new Set());links.get(p).add(path[(k+1)%path.length]);links.get(p).add(path[(k+path.length-1)%path.length]);if(a[p].t==='bed')growth.set(p,Math.max(growth.get(p)||0,sim.habitats[habitat].temperatures[a[id].v]*(a[id].v==='trout'&&!moving?.6:1)));}}}
   else if(path.length<maxLength&&!seen.has(j)&&watery(a[j])&&a[j].t!=='tank'&&allowance.remaining>0)walk(j,filter,bed,moving);}
   path.pop();seen.delete(i);}
  for(const k of start)if(allowance.remaining>0)walk(k,false,false,false);
 }
 for(const start of starts)findReturns(start,componentAt(start.id),a.length);
 // If the full search exhausted its allowance, guarantee compact returns for
 // every tank in that component. Eight tiles includes 2×2, 2×3, 2×4 and
 // 3×3 perimeter loops. The extra search is bounded by path length; ordinary
 // fully explored components do not pay for it.
 for(const start of starts)if(componentAt(start.id).remaining<=0)
  findReturns(start,{remaining:Infinity},8);
 const groups=[], visited=new Set();
 for(const i of wet)if(!visited.has(i)){
  const group=[i];visited.add(i);
  for(const j of group)for(const k of links.get(j))if(!visited.has(k)){visited.add(k);group.push(k);}
  groups.push(group);
 }
 return {wet,growth,groups,links};}
function energy(a){return a.reduce((n,o)=>n+(o?.t==='solar'?sim.creativePower[o.v]:0),0);}
function mature(a,habitat='mountain',water=loops(a,habitat)){const power=energy(a);return a.map((o,i)=>o?.t==='bed'&&o.g<1&&water.growth.has(i)&&power>0?{...o,g:Math.min(1,o.g+sim.creativeGrowth[o.v]*water.growth.get(i)*Math.min(1,power/2))}:o);}
const cropStatus=g=>g>=1?'Mature and ready to harvest':Math.min(99,Math.round(g*100))+'% grown';
function describeAdvance(board,{layout,next,stalled},water=loops(board),hours=6){
 const span=hours+(hours===1?' hour':' hours');
 if(!water.wet.size)return 'Next '+span+': No filtered return loop · '+next.charge+' Wh left in storage.';
 const growing=layout.filter((o,i)=>o?.t==='bed'&&o.g>board[i].g).length;
 return 'Next '+span+': '+(growing===0?'no crops grow':growing===1?'1 bed grows':growing+' beds grow')+
  (stalled?' · circulation off for '+stalled+' of '+span:'')+' · '+next.charge+' Wh left in storage.';
}
// Creative growth is click-based. Share the exact projected result between
// the workbench and the click handler so a blocked crop never looks mature.
function previewCreativeGrowth(board,habitat){
 const water=loops(board,habitat),layout=mature(board,habitat,water),powered=energy(board)>0;
 let immature=0,growing=0,ready=0,disconnected=0;
 for(const [i,part] of board.entries())if(part?.t==='bed'&&part.g<1){
  immature++;
  if(layout[i].g>part.g){growing++;if(layout[i].g>=1)ready++;}
  if(!water.wet.has(i))disconnected++;
 }
 let outcome=!immature?(board.some(o=>o?.t==='bed')?'No immature beds. Inspect a mature bed to harvest or collect seeds.':'No crops planted. Add a grow bed.'):
  (growing?growing+' bed'+(growing===1?' grows':'s grow')+' · '+ready+(ready===1?' becomes':' become')+' mature.':'No crops grow.');
 if(immature&&!powered&&disconnected<immature)outcome+=' Add solar to circulate water.';
 if(disconnected)outcome+=' '+disconnected+' immature bed'+(disconnected===1?' needs a':'s need a')+' filtered return loop.';
 return {layout,outcome,growing};
}
if(typeof module!=='undefined')module.exports={starter,overlook,loops,neighbors,energy,mature,item,key,describeAdvance,samePart,cropStatus,movePart,previewCreativeGrowth};
if(typeof document!=='undefined'){
const $=id=>document.getElementById(id), S=$('scene'), storeKey='sunwell-sandbox-1',settingsKey='sunwell-workshop-1',farmStoreKey=settingsKey+'-farm';
const forecast=document.createElement('p');
forecast.id='farm-next';
$('farm-outlook').before(forecast);
let board=starter(),tool='inspect',variant='',selected=-1,focus=0,undo=[],watch=false,showcase=false,light=.97;
const valid=a=>Array.isArray(a)&&a.length===W*H&&a.every(o=>!o||(Object.hasOwn(data,o.t)&&Object.hasOwn(data[o.t],o.v)&&Number.isFinite(o.g)));
const pendingSaves=new Map();
// Remember the durable layout from which this tab is working. A failed
// browser write retains its original baseline, including across mode switches.
const layoutBaselines=new Map(),habitatBaselines=new Map();
// Habitat changes belong to the same workbench as its layout. Keep them
// pending separately from ordinary preferences until that layout is saved.
const pendingHabitats=new Map();
let pendingSettings={};
const isLayoutKey=k=>k===storeKey||k===farmStoreKey;
const workbenchFor=k=>k===storeKey?'creative':'steward';
const diskSettings=()=>{
 try{const raw=localStorage.getItem(settingsKey);try{return JSON.parse(raw)||{};}catch{return {};}}
 catch{return undefined;}
};
const savedHabitat=(settings,k)=>Object.hasOwn(sim.habitats,settings?.habitats?.[workbenchFor(k)])?settings.habitats[workbenchFor(k)]:'mountain';
const diskSnapshot=k=>{try{return localStorage.getItem(k);}catch{return undefined;}};
const layoutSaveStatus=k=>{
 if(!isLayoutKey(k))return null;
 const snapshot=diskSnapshot(k),settings=diskSettings();
 if(!layoutBaselines.has(k)||!habitatBaselines.has(k)||snapshot===undefined||settings===undefined)return 'unverified';
 if(snapshot!==layoutBaselines.get(k)||savedHabitat(settings,k)!==habitatBaselines.get(k))return 'conflict';
 return null;
};
const layoutConflict=k=>!!layoutSaveStatus(k);
const saveWarning=document.createElement('p'), saveStatus=document.createElement('span'), retrySave=document.createElement('button');
saveWarning.hidden=true;saveStatus.setAttribute('role','status');
retrySave.type='button';retrySave.setAttribute('data-save-retry','');retrySave.textContent='Retry saving';
saveWarning.append(saveStatus,retrySave);
S.before(saveWarning);
function showSaveStatus(){
 const dirty=pendingSaves.size>0||pendingHabitats.size>0||Object.keys(pendingSettings).length>0;
 if(!dirty&&document.activeElement===retrySave)(S.querySelector('[tabindex="0"]')||$('watch')).focus();
 saveWarning.hidden=!dirty;
 const statuses=[...pendingSaves.keys(),...pendingHabitats.keys()].map(layoutSaveStatus);
 const conflict=statuses.includes('conflict'),unverified=statuses.includes('unverified');
 const message=conflict?'Another tab saved a newer greenhouse. Retry will not overwrite it; your unsaved changes are only in this tab. Reload to see the newer greenhouse (your unsaved changes will be lost). ':unverified?'Unable to verify the saved greenhouse. Changes are only in this tab; retry will save only if the original saved layout can be verified. Reload to recover the saved greenhouse (unsaved changes will be lost). ':dirty?'Some changes are saved only in this tab for now. Closing or reloading can lose them. ':'';
 if(saveStatus.textContent!==message)saveStatus.textContent=message;
}
const read=k=>{if(k===settingsKey)return {...diskSettings(),...pendingSettings};if(pendingSaves.has(k))return pendingSaves.get(k);try{return JSON.parse(localStorage.getItem(k));}catch{return null;}};
const write=(k,v,keepPending=true)=>{
 if(layoutConflict(k)){
  if(keepPending)pendingSaves.set(k,v);
  showSaveStatus();return false;
 }
 try{
  const encoded=JSON.stringify(v);
  localStorage.setItem(k,encoded);
  if(isLayoutKey(k))layoutBaselines.set(k,encoded);
  pendingSaves.delete(k);
 }
 catch{if(keepPending)pendingSaves.set(k,v);showSaveStatus();return false;}
 showSaveStatus();
 return true;
};
retrySave.onclick=()=>{
 for(const [k,v] of Array.from(pendingSaves))write(k,v);
 for(const k of pendingHabitats.keys())persistHabitat(k);
 if(Object.keys(pendingSettings).length)saveSettings({});
};
const savedSettings=read(settingsKey);
let paused=savedSettings?.paused===true;
const clockSteps=[1,6,12,24];
let advanceHours=clockSteps.includes(savedSettings?.advanceHours)?savedSettings.advanceHours:6;
let mode=savedSettings?.mode==='steward'?'steward':'creative';
let habitats={creative:'mountain',steward:'mountain'};
for(const k of Object.keys(habitats))if(Object.hasOwn(sim.habitats,savedSettings?.habitats?.[k]))habitats[k]=savedSettings.habitats[k];
let farm=sim.fresh();
// Undo is session-local, but switching workbenches should not discard it.
const undoHistory=new Map();
const modeSnapshot=()=>JSON.stringify(read(mode==='creative'?storeKey:settingsKey+'-farm'));
function loadMode(){
 const k=mode==='creative'?storeKey:farmStoreKey;
 if(!pendingSaves.has(k)&&!pendingHabitats.has(k)){
  const snapshot=diskSnapshot(k);
  if(snapshot!==undefined)layoutBaselines.set(k,snapshot);
  else layoutBaselines.delete(k);
  const settings=diskSettings();
  if(settings!==undefined){
   const habitat=savedHabitat(settings,k);
   habitatBaselines.set(k,habitat);
   // Render and simulate using the exact habitat we captured as the baseline.
   habitats[mode]=habitat;
  }
  else habitatBaselines.delete(k);
 }
 // Parse the exact snapshot we established as the baseline, not a second
 // storage read that could fail or see a concurrent write.
 let loaded=pendingSaves.get(k);
 if(!pendingSaves.has(k)){try{loaded=JSON.parse(layoutBaselines.get(k));}catch{loaded=null;}}
 if(mode==='creative'){board=valid(loaded)?loaded:starter();}
 else {
  const previous=loaded;
  board=valid(previous?.board)?previous.board:Array(W*H).fill(null);
  const f=previous?.farm;
  farm=Number.isInteger(f?.hour)&&f.hour>=0&&f.hour<24&&Number.isFinite(f.charge)&&Number.isInteger(f.day)&&f.day>0?{
   hour:f.hour,day:f.day,charge:Math.max(0,f.charge),nightHours:Number.isInteger(f.nightHours)?Math.min(12,Math.max(0,f.nightHours)):0,
   achieved:Object.fromEntries(Object.keys(sim.milestones).map(k=>[k,f.achieved?.[k]===true])),journal:sim.readCropJournal(f.journal),seedBank:sim.readSeedBank(f.seedBank)
  }:sim.fresh();
 }
 // A first-use guide must be based on the same snapshot as the board.
 // Do not start it automatically if storage could not be read.
 return mode==='steward'||!layoutBaselines.has(k)||valid(loaded);
}
const hasSave=loadMode();
// Keep the snapshot this workbench actually loaded or wrote. A passive mode
// switch must not overwrite newer edits made in a second tab.
let currentSnapshot=modeSnapshot();
const save=(habitatChanged=false)=>{
 const k=mode==='creative'?storeKey:farmStoreKey;
 if(habitatChanged){
  if(habitats[mode]===habitatBaselines.get(k))pendingHabitats.delete(k);
  else pendingHabitats.set(k,habitats[mode]);
 }
 const payload=mode==='creative'?board:{board,farm};
 write(k,payload);
 currentSnapshot=JSON.stringify(payload);
 persistHabitat(k);
};
// Rebase pending preference changes on the latest settings. The habitat of
// an unsaved workbench must never leak into a mode, clock or scenery write.
const flushSettings=(habitatChange={})=>{
 const latest=diskSettings();
 if(latest===undefined){showSaveStatus();return false;}
 const value={
  mode:pendingSettings.mode??(['creative','steward'].includes(latest.mode)?latest.mode:mode),
  habitats:{creative:savedHabitat(latest,storeKey),steward:savedHabitat(latest,farmStoreKey),...habitatChange},
  paused:pendingSettings.paused??(typeof latest.paused==='boolean'?latest.paused:paused),
  advanceHours:pendingSettings.advanceHours??(clockSteps.includes(latest.advanceHours)?latest.advanceHours:advanceHours)
 };
 if(!write(settingsKey,value,false))return false;
 pendingSettings={};showSaveStatus();return true;
};
const saveSettings=patch=>{pendingSettings={...pendingSettings,...patch};return flushSettings();};
function persistHabitat(k){
 if(!pendingHabitats.has(k)||pendingSaves.has(k)||layoutConflict(k))return;
 const habitat=pendingHabitats.get(k);
 if(flushSettings({[workbenchFor(k)]:habitat})){
  habitatBaselines.set(k,habitat);pendingHabitats.delete(k);showSaveStatus();
 }
}
const notice=msg=>{$('notice').textContent=msg;$('farm-notice').textContent=mode==='steward'?msg:'';};
const commit=(next,msg,nextFarm=farm,nextHabitat=habitats[mode])=>{
 const habitatChanged=nextHabitat!==habitats[mode];
 undo.push({board,farm,habitat:habitats[mode]});if(undo.length>50)undo.shift();
 habitats[mode]=nextHabitat;
 const water=loops(next);
 if(mode==='steward'){
  const b=sim.budget(next,water,nextFarm,habitats.steward);
  nextFarm={...nextFarm,charge:b.charge,
   achieved:{...nextFarm.achieved,loop:!!nextFarm.achieved.loop||(b.pumpOn&&water.wet.size>0)}};
 }
 board=next;farm=nextFarm;save(habitatChanged);refresh();notice(msg);
};
const center=i=>[X+(i%W+.5)*C,Y+(Math.floor(i/W)+.5)*R];const rect=(x,y,w,h,r,fill,stroke='none')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'"/>';
const ellipse=(x,y,rx,ry,c,attr='')=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+c+'" '+attr+'/>';
const line=(x,y,a,b,c,w,attr='')=>'<path d="M'+x+' '+y+'L'+a+' '+b+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" '+attr+'/>';
function coast(){
 const ripples=Array.from({length:24},(_,i)=>{const x=(i*239)%995,y=67+(i*37)%100;return '<path d="M'+x+' '+y+'q19 -4 42 0t28 0" opacity="'+(.12+i%5*.07)+'"/>';}).join('');
 return `<g class="coastal-details"><linearGradient id="tide-sky" x2="0" y2="1"><stop stop-color="#84aaa4"/><stop offset="1" stop-color="#e6c397"/></linearGradient>
 <linearGradient id="tide-sea" x2="0" y2="1"><stop stop-color="#557f87"/><stop offset="1" stop-color="#1b4b53"/></linearGradient>
 <rect width="1000" height="620" fill="url(#tide-sea)"/><path d="M0 0H1000V73H0Z" fill="url(#tide-sky)"/>
 <path d="M0 71l41-9 41 3 67-19 61 24 90 4H0zM644 73l76-18 35 3 19-12 39 9 29 16 45 2z" fill="#38646a"/>
 <g class="coastal-ripple" fill="none" stroke="#e1d8b7">${ripples}</g>
 <path d="M109 142Q511 121 895 145L937 547Q512 591 69 545Z" fill="#405653" stroke="#5b7371" stroke-width="8"/>
 <path d="M132 153Q519 134 873 154L900 527Q510 559 105 528Z" fill="#897b60" stroke="#b7a184" stroke-width="5"/>
 <path d="M130 150H873M102 533Q516 564 901 532" fill="none" stroke="#d5bf8b" stroke-width="4" stroke-dasharray="13 6"/>
 <path d="M921 150v-34h14v35M919 117l9-12 9 12M923 127h10" fill="#f4dfad" stroke="#3a5b55" stroke-width="3"/>
 <path d="M32 176q22-31 59-27l15 38-17 24-55 14zM934 334l33-22 33 13v94l-40-13z" fill="#546960" stroke="#819184" stroke-width="3"/></g>`;
}
function backdrop(showcase){return `<defs>
<radialGradient id="pool" cx=".36" cy=".23"><stop stop-color="#70d6c1"/><stop offset=".53" stop-color="#208f86"/><stop offset="1" stop-color="#103d44"/></radialGradient>
<linearGradient id="night-air" x2="9%" y2="100%">
 <stop stop-color="#161b43" stop-opacity=".78"/><stop offset=".39" stop-color="#172743" stop-opacity=".52"/><stop offset=".73" stop-color="#122c3b" stop-opacity=".51"/><stop offset="1" stop-color="#0d162d" stop-opacity=".79"/>
</linearGradient>
<radialGradient id="dusk-horizon" cx=".09" cy=".26" r=".72">
 <stop stop-color="#ffc77d" stop-opacity=".53"/><stop offset=".38" stop-color="#fca576" stop-opacity=".23"/><stop offset="1" stop-color="#d67a86" stop-opacity="0"/>
</radialGradient>
<radialGradient id="moon-veil" cx=".69" cy=".08" r=".78">
 <stop stop-color="#a4c9f1" stop-opacity=".32"/><stop offset=".48" stop-color="#7ca6ce" stop-opacity=".14"/><stop offset="1" stop-color="#718ab6" stop-opacity="0"/>
</radialGradient>
<radialGradient id="pool-amber">
 <stop stop-color="#ffe3a4" stop-opacity=".52"/><stop offset=".33" stop-color="#f7bd6c" stop-opacity=".37"/><stop offset=".7" stop-color="#df8d47" stop-opacity=".13"/><stop offset="1" stop-color="#d78444" stop-opacity="0"/>
</radialGradient>
<radialGradient id="pool-jade">
 <stop stop-color="#d7fbd4" stop-opacity=".43"/><stop offset=".33" stop-color="#9cdcb3" stop-opacity=".31"/><stop offset=".69" stop-color="#5ebb98" stop-opacity=".12"/><stop offset="1" stop-color="#43a595" stop-opacity="0"/>
</radialGradient>
<radialGradient id="wick-amber">
 <stop stop-color="#fff3ca" stop-opacity=".98"/><stop offset=".23" stop-color="#ffdd94" stop-opacity=".66"/><stop offset="1" stop-color="#ffc266" stop-opacity="0"/>
</radialGradient>
<radialGradient id="wick-jade">
 <stop stop-color="#edffe7" stop-opacity=".98"/><stop offset=".23" stop-color="#c6ffc8" stop-opacity=".66"/><stop offset="1" stop-color="#78dfaf" stop-opacity="0"/>
</radialGradient>
<linearGradient id="brass" x2="0%" y2="100%"><stop stop-color="#f9daa4"/><stop offset=".48" stop-color="#ae7750"/><stop offset="1" stop-color="#4e382d"/></linearGradient>
<radialGradient id="damp-stone"><stop stop-color="#294b42" stop-opacity=".69"/><stop offset=".56" stop-color="#3b5a47" stop-opacity=".38"/><stop offset="1" stop-color="#465b42" stop-opacity="0"/></radialGradient>
<radialGradient id="water-glass" cx=".31" cy=".20"><stop stop-color="#e9ffee" stop-opacity=".44"/><stop offset=".42" stop-color="#81f4cf" stop-opacity=".10"/><stop offset="1" stop-color="#0e3440" stop-opacity=".37"/></radialGradient>
<linearGradient id="wood" x2="0%" y2="100%"><stop stop-color="#cf9a64"/><stop offset=".24" stop-color="#926442"/><stop offset="1" stop-color="#533a2a"/></linearGradient>
<linearGradient id="floor" x2="0%" y2="100%"><stop stop-color="#8d825d"/><stop offset=".38" stop-color="#aa9260"/><stop offset="1" stop-color="#736449"/></linearGradient>
<linearGradient id="glass" x2="100%" y2="100%"><stop stop-color="#d8f0d1" stop-opacity=".73"/><stop offset=".43" stop-color="#91d9b9" stop-opacity=".15"/><stop offset="1" stop-color="#13252f" stop-opacity=".68"/></linearGradient>
<radialGradient id="leaf" cx=".28" cy=".27"><stop stop-color="#ecf0a4"/><stop offset=".30" stop-color="#9ebe63"/><stop offset=".72" stop-color="#426844"/><stop offset="1" stop-color="#214a3d"/></radialGradient>
<radialGradient id="vignette"><stop offset=".55" stop-color="#102826" stop-opacity="0"/><stop offset="1" stop-color="#081b1a" stop-opacity=".55"/></radialGradient>
<pattern id="pavers" width="84" height="34" patternUnits="userSpaceOnUse"><path d="M0 0H84M0 17H84M0 34H84M0 0V17M42 17V34" stroke="#433629" opacity=".14" fill="none"/><path d="M1 1H84M1 18H84" stroke="#ffedb6" opacity=".15" fill="none"/></pattern>
<clipPath id="floorclip"><rect x="160" y="160" width="680" height="348" rx="20"/></clipPath>
<filter id="soft"><feGaussianBlur stdDeviation="5"/></filter>
</defs>
${!showcase&&habitats[mode]==='coast'?coast():'<rect width="1000" height="620" fill="#2d584a"/><image href="terrace.webp" width="1000" height="620" preserveAspectRatio="xMidYMid slice"/>'}
<rect width="1000" height="620" fill="url(#vignette)" pointer-events="none"/>
<rect x="145" y="150" width="716" height="376" rx="28" fill="#191e18" opacity=".10" filter="url(#soft)"/>
<rect x="156" y="156" width="688" height="360" rx="23" fill="#3d3727" fill-opacity=".12" stroke="#655641" stroke-width="2"/>
<rect x="160" y="160" width="680" height="348" rx="20" fill="url(#floor)" fill-opacity=".14" stroke="#dcc58f" stroke-opacity=".25" stroke-width="1.5"/>
<rect x="160" y="160" width="680" height="348" rx="20" fill="url(#pavers)"/>
<g clip-path="url(#floorclip)" opacity=".043"><path d="M95 498L380 101h39L150 519zM251 522L605 104h45L305 530zM578 547L888 170h50L629 546z" fill="#ffeb9e"/></g>
${showcase?'':window.sunwellTerraceStone?.walk||''}
<g class="build-guides" stroke="#f2deac" fill="none" stroke-width="1.2">${Array.from({length:W-1},(_,j)=>Array.from({length:H-1},(_,k)=>{const x=X+(j+1)*C,y=Y+(k+1)*R;return '<path d="M'+(x-2)+' '+y+'h4m-2 -2v4"/>'}).join('')).join('')}</g>`; }
const pipeMaterials={
 copper:['#493326','#80523b','#bc8155','#f1bd82','#724831'],
 blue:['#273f49','#44677a','#6895a1','#b2d4cf','#47656a'],
 glass:['#234d48','#438071','#7db9a1','#cdf9d9','#496553']
};
function plumbing(x,y,a,b,material,wet){
 const [edge,mid,upper,sheen,collar]=pipeMaterials[material];
 const dx=a-x,dy=b-y,d=Math.hypot(dx,dy);
 if(!d)return ['', ''];
 const u=dx/d,v=dy/d;
 let body=line(x,y+4,a,b+4,'#252219',15,'opacity=".30"')
 +line(x,y,a,b,edge,12.2)+line(x,y-.7,a,b-.7,mid,9.8)
 +line(x,y-2,a,b-2,upper,6.4)+line(x,y-3.1,a,b-3.1,sheen,1.12,'opacity=".75"');
 const t=d>30?.70:.66,cx=x+dx*t,cy=y+dy*t;
 if(d>21)body+=`<g transform="translate(${cx} ${cy}) rotate(${Math.atan2(dy,dx)*180/Math.PI})">`
 +rect(-3.1,-7.4,6.2,15,1.8,edge)+rect(-2.1,-6.3,4.3,12.1,1.2,collar)
 +line(-1.1,-5,-1.1,4.7,sheen,.87,'opacity=".63"')+line(1.6,-5,1.6,4.7,upper,.85)
 +'</g>';
 const stream=wet?line(x+u*2,y+v*2-.9,a,b-.9,'#b7f7ca',1.55,'class="running" opacity=".88"'):'';
 return [body,stream];
}
function pavingDetail(){
 let s='';
 for(let i=0;i<104;i++){
  const x=168+(i*197%662),y=170+(i*97%328),a=(i*37%10)/20;
  s+=ellipse(x,y,1+(i%6)*.54,.40+(i%4)*.21,i%3?'#574735':'#fae5af',`opacity="${(.16+a*.27).toFixed(2)}"`);
 }
 return '<g pointer-events="none" aria-hidden="true" clip-path="url(#floorclip)">'+s+'</g>';
}
const stoneDetail=pavingDetail();
const art=(name,x,y,width,height,cls='',rest='')=>'<image class="tile-art '+cls+'" x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" href="art/'+name+'.webp" preserveAspectRatio="none" '+rest+'/>';
function fish(x,y,color,cls,scale=1){return `<g transform="translate(${x} ${y})${scale===1?'':' scale('+scale+')'}"><g class="fish ${cls}">
<path d="M-6 0q-6-1-9-5q1 4-1 9q6-1 10-4Z" fill="${color}" fill-opacity=".8"/>
<path d="M-10 .6Q-2-5 3-4q6 0 7 4q-1 4-7 4q-7-.3-13-3.4Z" fill="${color}"/>
<path d="M-3-1.7q4-1.4 8 .2" stroke="#fff6cb" stroke-width=".9" stroke-linecap="round" fill="none" opacity=".83"/>
<path d="M1 1l-4 4l5-1Z" fill="#ffe1a0" opacity=".65"/><circle cx="5.8" cy="-1" r=".85" fill="#263e35"/></g></g>`;}
function sprite(i,o,wet,idSuffix=""){const [x,y]=center(i),color=data[o.t][o.v][2];let s='';
 const shadow=(rx,ry,dy=16)=>ellipse(x,y+dy,rx,ry,'#30251d','class="cast-shadow" filter="url(#soft)"')+ellipse(x,y+dy,rx*.74,ry*.56,'#31271f','opacity=".36"');
 if(o.t==='tank'){
  const mx=x, my=y-10;
  s=shadow(33,15,19)+art('tank',x-38,y-33,76,60)+`<clipPath id="water-${i}${idSuffix}"><ellipse cx="${mx}" cy="${my}" rx="28.2" ry="17.1"/></clipPath><g clip-path="url(#water-${i}${idSuffix})" class="tank-surface">`
  +ellipse(mx,my,29,18,'url(#water-glass)')
  +`<path d="M${mx-30} ${my+3}q9-19 19-19h9q-15 12-23 23zm18 10q17-18 27-27h4q-18 16-24 26z" fill="#e7ffe9" opacity=".21" class="tank-skylight"/>`
  +ellipse(mx-4,my-3,20,7.2,'none','class="ripples" stroke="#d2fce9" stroke-width=".85"')+fish(mx-8,my,color,'a',.86)+fish(mx+7,my-3,color,'b',.86)+(sim.stockDensity(o)===1?fish(mx+2,my+4,color,'c',.86):'')+ellipse(mx+8,my-6,16,4,'none','class="ripples surface-glint" stroke="#d1ffe0" stroke-width=".42"')
  +(wet?`<g class="tank-return"><ellipse cx="${mx+16}" cy="${my-3}" rx="7" ry="4"/><ellipse cx="${mx+16}" cy="${my-3}" rx="7" ry="4" class="second"/></g>`:'')+'</g>';
 }
 if(o.t==='filter')s=shadow(26,13,15)+art('filter',x-28,y-32,56,59,o.v==='moving'?'moving-filter':'');
 if(o.t==='bed'){
  s=shadow(34,12,16)+art('bed',x-36,y-23,72,47);
  if(o.v==='lettuce')s+=art('lettuce',x-36,y-32,72,56,'breeze-crop',`opacity="${Math.max(0,(o.g-.24)/.76).toFixed(2)}"`);
  if(o.v!=='lettuce'&&window.sunwellPlantcraft)s+=window.sunwellPlantcraft.crop(o.v,x,y-5,o.g,i);
  if((o.v!=='lettuce'&&!window.sunwellPlantcraft)||(o.v==='lettuce'&&o.g<.62))for(let j=0;j<8;j++){
    const a=x-22+(j%4)*14.5,b=y-12+Math.floor(j/4)*10,size=1.4+o.g*(o.v==='tomato'?7:5.8);
    s+=`<g class="breeze-crop" style="--sway-delay:-${(i%8+j)*.31}s" opacity="${o.v==='lettuce'?Math.min(1,(.64-o.g)*4).toFixed(2):1}">`;
    for(let k=0;k<5;k++){const angle=k*72+j*23;s+=ellipse(a,b-size*.54,size*.51,size*.82,'url(#leaf)','transform="rotate('+angle+' '+a+' '+b+')"');}
    if(o.g>.49&&(o.v==='flower'||o.v==='tomato')){const rr=o.v==='flower'?2.7:2.5;s+=ellipse(a-2.4,b-2.3,rr,rr*.85,color)+ellipse(a+2,b,rr,rr*.85,color)+ellipse(a,b,1.1,1.1,'#f6dc86');}
    s+='</g>';
  }
 }
 if(o.t==='solar')s=shadow(34,12,17)+art('solar',x-36,y-20,72,39,o.v==='glass'?'solar-glass':o.v==='tandem'?'solar-tandem':'');
 if(o.t==='battery'){
  s=shadow(29,13,15)+rect(x-28,y-19,56,34,7,'#213b36','#879978')+rect(x-24,y-22,48,8,3,'#b19a72')+rect(x-20,y-9,40,14,3,color);
  s+=line(x-10,y-8,x-10,y+4,'#3f6651',2)+line(x,y-8,x,y+4,'#3f6651',2)+line(x+10,y-8,x+10,y+4,'#3f6651',2)+ellipse(x+21,y-15,2,2,'#f5d391');
 }
 if(o.t==='lamp')s=shadow(15,9,14)+art('lamp',x-18,y-29,36,45,o.v==='jade'?'jade-lamp':'');
 return '<g pointer-events="none">'+s+'</g>';}
const showcaseBoard=overlook(),currentBoard=()=>board;
function evening(lamps,wet,board){
 const grade='<g aria-hidden="true" pointer-events="none">'
  +'<rect id="night" width="1000" height="620" fill="url(#night-air)"/>'
  +'<rect class="dusk-horizon" width="1000" height="620" fill="url(#dusk-horizon)"/>'
  +'<rect class="moon-veil" width="1000" height="620" fill="url(#moon-veil)"/></g>';
 const lights=lamps.map(([x,y,v])=>{
  const core=v==='jade'?'#ddffdc':'#fff3ca';
  return '<g class="terrace-lantern" data-lantern-phase="'+(x*.091+y*.044).toFixed(3)+'">'
   +ellipse(x,y+14,87,57,'url(#pool-'+v+')','class="terrace-light-pool"')
   +ellipse(x,y-13,30,29,'url(#wick-'+v+')','class="terrace-light-halo"')
   +ellipse(x,y-13,3,4.1,core,'class="terrace-light-wick"')+'</g>';
 }).join('');
 let reflections='';
 for(const i of wet){
  if(board[i].t!=='tank')continue;
  const [x,y]=center(i);
  let nearest=null,dist=164;
  for(const lamp of lamps){
   const d=Math.hypot(lamp[0]-x,lamp[1]-y);
   if(d<dist){dist=d;nearest=lamp;}
  }
  if(!nearest)continue;
  const g=nearest[2]==='jade'?'#bdf6cd':'#ffd492';
  const a=(1-dist/190).toFixed(2);
  const dx=Math.sign(nearest[0]-x)*10;
  reflections+='<g class="terrace-reflection" clip-path="url(#water-'+i+')" opacity="'+a+'">'
   +line(x+dx-9,y-13,x+dx+7,y-13,g,2.1,'class="glint-main"')
   +line(x+dx-4,y-9,x+dx+8,y-9,g,1.35,'class="glint-small"')
   +line(x+dx-7,y-5,x+dx+1,y-5,g,1,'class="glint-main"')+'</g>';
 }
 return grade+(window.terraceLifeMarkup?.()||'')+'<g class="terrace-lighting" pointer-events="none" aria-hidden="true">'+lights+reflections+'</g>';
}
const normalTerrain=window.sunwellPlantcraft?.ground(false)||'';
const overlookTerrain=window.sunwellPlantcraft?.ground(true)||'';
function svg(){const board=showcase?showcaseBoard:currentBoard();const l=loops(board),b=!showcase&&mode==='steward'?sim.budget(board,l,farm,habitats.steward):null,powered=b?b.pumpOn:energy(board)>0;let s=backdrop(showcase),flow='';
 s+=(showcase||habitats[mode]==='mountain'?(window.sunwellCourtyard||'')+stoneDetail:'')+(showcase?overlookTerrain:normalTerrain);
 // Damp halos fall below hardware, not on top of the painted stone or art.
 if(powered)for(const i of l.wet){const o=board[i], [x,y]=center(i);
  s+=ellipse(x,y+16,o.t==='pipe'?25:42,o.t==='pipe'?10:16,'url(#damp-stone)','pointer-events="none"');
 }
 s+=window.sunwellTerraceStone?.foundations(board,center)||'';
 let pipes='', fittings='';
 for(let i=0;i<board.length;i++){
  const o=board[i];if(!watery(o))continue;
  const [x,y]=center(i), ns=neighbors(i).filter(j=>watery(board[j]));
  const mat=o.t==='pipe'?o.v:'copper', wet=powered&&l.wet.has(i);
  for(const j of ns){const [a,b]=center(j),[body,current]=plumbing(x,y,(x+a)/2,(y+b)/2,mat,powered&&l.links.get(i)?.has(j));
   pipes+=body;flow+=current;
  }
  if(o.t==='pipe'){
   if(!ns.length){const [body]=plumbing(x-25,y,x+25,y,mat,false);pipes+=body;}
   const [edge,mid,upper,sheen]=pipeMaterials[mat];
   fittings+=ellipse(x,y+4,12,8,'#252219','opacity=".4"')+ellipse(x,y,9,7,edge)+ellipse(x,y-1,7.2,5.5,mid)+ellipse(x,y-2,5.3,3.3,upper)+ellipse(x-1.7,y-3,2.8,.7,sheen,'opacity=".8"');
   if(wet)fittings+=ellipse(x+1,y-.9,2.1,1.25,'#b9f5cf','class="refill-indicator"');
  }
 }
 s+='<g pointer-events="none" aria-hidden="true">'+pipes+flow+fittings+'</g>';
 for(let i=0;i<board.length;i++)if(board[i])s+=sprite(i,board[i],powered&&l.wet.has(i));
 const lamps=(b?b.lampsOn:powered)?board.flatMap((o,i)=>o?.t==='lamp'&&(!b||sim.lampEnabled(o))?[[...center(i),o.v]]:[]):[];
 s+=evening(lamps,l.wet,board);
 // Watch is a non-editable view, even if a build tool was active on entry.
 if(!watch)for(let i=0;i<board.length;i++){const [x,y]=center(i),o=board[i];s+='<rect class="tile '+(i===selected?'sel':'')+'" x="'+(x-C/2+3)+'" y="'+(y-R/2+3)+'" width="'+(C-6)+'" height="'+(R-6)+'" rx="8" tabindex="'+(i===focus?0:-1)+'" data-tile="'+i+'" role="button" aria-label="'+(o?data[o.t][o.v][0]:'Empty tile')+', row '+(Math.floor(i/W)+1)+', column '+(i%W+1)+'"/>'}
 s+='<g class="placement-preview" aria-hidden="true" pointer-events="none"></g>';
 const life=S.querySelector('.terrace-life');
 S.innerHTML=s;
 window.sunwellTerraceView?.reconcileEntry();
 const fresh=S.querySelector('.terrace-life');if(life&&fresh)fresh.replaceWith(life);
 const beds=board.filter((o,i)=>o?.t==='bed'&&l.wet.has(i)).length;
 $('flow').textContent=!board.some(o=>o?.t==='tank')?'No fish tank yet':!l.wet.size?'No filtered return loop':!powered?(b?.darkness?'Pump off · '+sim.nightPumpWarning(b).label:'Pump off · add solar'):'Pump running · '+beds+(beds===1?' bed supplied':' beds supplied');
 tint();
}
function tint(){
 const f=(1+Math.sin(light))/2,dark=1-f;
 const night=$('night');
 if(night)night.style.opacity=String(.02+dark*.88);
 S.style.setProperty('--scene-dusk',String(dark));
 S.style.setProperty('--horizon-strength',String(Math.pow(Math.sin(Math.PI*f),2)*.78));
 S.style.setProperty('--moon-strength',String(dark*dark*.68));
 S.style.setProperty('--lamp-strength',String(.035+.965*Math.pow(dark,1.65)));
 S.style.setProperty('--shadow-x',Math.round(Math.cos(light)*13)+'px');
 S.style.setProperty('--shadow-y',Math.round(3+dark*8)+'px');
 S.style.setProperty('--shadow-opacity',String(.19+f*.24));
 const still=reduced.matches;
 S.querySelectorAll('.terrace-lantern').forEach(el=>{
  const phase=Number(el.dataset.lanternPhase);
  el.style.opacity=String(still?.98:.955+.026*Math.sin(light*37+phase)+.013*Math.sin(light*19+phase*.63));
 });
 S.querySelectorAll('.terrace-reflection .glint-main, .terrace-reflection .glint-small').forEach((el,i)=>{el.style.setProperty('--glint-shift',(still?0:Math.sin(light*38+i*1.7)*2.2).toFixed(2)+'px');});
 const name=showcase?'Mountain Overlook':sim.habitats[habitats[mode]].name;
 const phase=name+' · '+(!showcase&&mode==='steward'?(sim.atNight(farm.hour)?'night':'daylight'):(f<.22?'night':f<.56?'twilight':'daylight'));
 if($('phase').textContent!==phase)$('phase').textContent=phase;
}
let previewTile = null;
function drawPlacement(){
 const view = S.querySelector('.placement-preview');
 if(!view)return;
 const tile = previewTile;
 const guided = document.body.classList.contains('guided');
 const target = tile === null ? null : S.querySelector('[data-tile="'+tile+'"]');
 if(!target||watch||tool==='inspect'||(guided&&!target.classList.contains('lesson-tile'))){
  if(view.hasChildNodes())view.replaceChildren();
  return;
 }
 const existing=board[tile], erase=tool==='erase';
 if(tool==='move'){
  if(!movePart(board,selected,tile,true)){view.replaceChildren();return;}
  const [x,y]=center(tile);
  view.innerHTML='<rect class="placement-pad" x="'+(x-38)+'" y="'+(y-30)+'" width="76" height="60" rx="9"/>';
  return;
 }
 if((mode==='steward'&&tool==='bed'&&!sim.seedAvailability(board,farm,variant).source)||(erase?!existing:samePart(existing,tool,variant))){if(view.hasChildNodes())view.replaceChildren();return;}
 const [x,y]=center(tile);
 const shape='<rect class="placement-pad '+(erase||existing?'replacing':'')+'" x="'+(x-38)+'" y="'+(y-30)+'" width="76" height="60" rx="9"/>';
 let mock='',joins='';
 if(!erase){
  const piece=item(tool,variant);
  if(watery(piece)){
   const adjacent=neighbors(tile).filter(j=>watery(board[j]));
   for(const j of adjacent){
    const [nx,ny]=center(j);
    const dx=nx-x,dy=ny-y;
    joins+='<path class="possible-join" d="M'+(x+dx*.32)+' '+(y+dy*.32)+'L'+(x+dx*.68)+' '+(y+dy*.68)+'"/>';
    if(tool==='pipe')mock+=plumbing(x,y,x+dx*.29,y+dy*.29,variant,false)[0];
   }
  }
  if(tool==='pipe'){
   if(!mock)mock=plumbing(x-24,y,x+24,y,variant,false)[0];
  }else mock=sprite(tile,piece,false,'-preview');
 }else mock='<path class="removal-cross" d="M'+(x-9)+' '+(y-9)+'l18 18m0-18-18 18"/>';
 view.innerHTML=shape+joins+'<g class="mock-piece">'+mock+'</g>';
}
function setPreview(tile){previewTile=tile;drawPlacement();}
S.addEventListener('pointerover',e=>{if(e.pointerType!=='touch'&&e.target.matches('[data-tile]'))setPreview(+e.target.dataset.tile);});
S.addEventListener('pointerleave',()=>setPreview(null));
S.addEventListener('focusin',e=>{if(e.target.matches('[data-tile]'))setPreview(+e.target.dataset.tile);});
S.addEventListener('focusout',e=>{if(e.target.matches('[data-tile]'))setPreview(null);});
const field=$('field-dialog');
const locked=(t,v)=>mode==='steward'&&sim.rules[t]?.[v]?.unlock&&!farm.achieved[sim.rules[t][v].unlock];
function listStats(lines,cls){
 const ul=document.createElement('ul');if(cls)ul.className=cls;
 for(const line of lines){const li=document.createElement('li');li.textContent=line;ul.append(li);}
 return ul;
}
function thumbnail(t,v){
 const [x,y]=center(0);
 const h=document.createElement('div');h.className='card-art';
 const piece=item(t,v,1);
 const plumbingArt=t==='pipe'?plumbing(x-23,y,x+23,y,v,false)[0]:'';
 // Keep the shared swim cycle within the catalog illustration at both extremes.
 const fishArt=t==='tank'?('<g>'+ellipse(x,y-4,39,22,'#236d6d')+fish(x-10,y-8,data[t][v][2],'a',.65)+fish(x+10,y+1,data[t][v][2],'b',.65)+'</g>'):'';
 h.innerHTML='<svg width="100%" height="100%" viewBox="'+(x-48)+' '+(y-39)+' 96 78" aria-hidden="true">'+(plumbingArt||fishArt||sprite(0,piece,false,'-catalog'))+'</svg>';
 return h;
}
// Bring the visible placement area back after the catalog restores focus to its opener.
function focusPlacementBoard(){
 const target=S.querySelector('[tabindex="0"]');
 if(!target)return;
 target.focus({preventScroll:true});
 const bounds=S.getBoundingClientRect();
 if(bounds.top>=0&&bounds.bottom<=window.innerHeight)return;
 const region=bounds.height<=window.innerHeight?S:target;
 region.scrollIntoView({block:'nearest',inline:'nearest'});
}
// Compare storage and generation options against the current farm, without
// changing its clock, charge, layout, or progression. Power parts are not watery.
function catalogPowerPreview(t,v){
 if(mode!=='steward'||!['solar','battery'].includes(t))return [];
 const empty=board.indexOf(null);
 if(empty<0)return ['No empty tile: replacing a part may change the power outlook.'];
 const water=loops(board),habitat=habitats[mode];
 const before=sim.overnightOutlook(board,water,farm,habitat);
 const candidate=board.slice();candidate[empty]=item(t,v);
 if(!before){
  // A battery can charge before plumbing is finished. Forecast stored
  // energy with the actual hourly model, without implying circulation.
  if(!candidate.some(o=>o?.t==='battery'))return [];
  const original=sim.advance(board,water,farm,habitat,advanceHours).next;
  const projected=sim.advance(candidate,water,farm,habitat,advanceHours).next;
  return ['If added to an empty tile: next '+advanceHours+(advanceHours===1?' hour':' hours')+' (no filtered return loop) · '+Math.round(original.charge)+' → '+Math.round(projected.charge)+' Wh left in storage.'];
 }
 const after=sim.overnightOutlook(candidate,water,farm,habitat);
 return ['If added to an empty tile: '+(after.current?'until dawn':'tonight')+' '+before.powered+' → '+after.powered+' of '+after.hours+' hours of circulation · '+after.dawnCharge+' Wh left at dawn.'];
}
function openCatalog(t){
 if(!data[t]||field.open)return;
 $('field-title').textContent='Choose '+names[t].toLowerCase();
 $('field-cards').replaceChildren();
 for(const [v,[label,desc]] of Object.entries(data[t])){
  const card=document.createElement('article'),h=document.createElement('h3'),p=document.createElement('p'),btn=document.createElement('button');
  card.className='part-card';h.textContent=label;p.textContent=desc;
  card.append(thumbnail(t,v),h,p,listStats([...sim.stats(t,v,habitats[mode],mode),...catalogPowerPreview(t,v)]));
  const reason=sim.rules[t][v].unlock;
  if(locked(t,v)){
   const tip=document.createElement('p');tip.className='unlock';tip.textContent='Unlock: '+sim.milestones[reason]+'.';card.append(tip);
  }
  const seeds=mode==='steward'&&t==='bed'?sim.seedAvailability(board,farm,v):null;
  if(seeds&&!locked(t,v)){
   const tip=document.createElement('p');tip.className='unlock';
   tip.textContent=seeds.source==='bank'?seeds.packets+' spare seed packet'+(seeds.packets===1?'':'s')+' available.':seeds.source==='nursery'?'Free nursery start for your first bed of this crop.':'Collect seeds from a mature '+label+' bed to expand.';
   card.append(tip);
  }
  btn.type='button';btn.disabled=!!locked(t,v)||!!(seeds&&!seeds.source);btn.textContent=locked(t,v)?'Not unlocked':btn.disabled?'Collect seeds first':'Build '+label;
  btn.onclick=()=>{tool=t;variant=v;toolUI();field.close();notice('Choose a tile for '+label+'.');drawPlacement();focusPlacementBoard();};
  card.append(btn);$('field-cards').append(card);
 }
 field.showModal();
}
function palette(){for(const [t,name] of Object.entries(names)){
 const b=document.createElement('button');b.type='button';b.dataset.tool=t;b.textContent=name;b.setAttribute('aria-pressed',String(t==='inspect'));
 b.onclick=()=>{
  if(data[t]&&!document.body.classList.contains('guided')){openCatalog(t);return;}
  const same=tool===t;tool=t;if(!same||!data[t]?.[variant])variant=Object.keys(data[t]||{})[0]||'';
  toolUI();drawPlacement();
  notice(tool==='inspect'?'Pick a tile to look closer.':tool==='erase'?'Select a tile to remove. Undo puts it back.':'Choose a part, then choose its tile.');
  // Direct actions need the same return to the board as catalog choices.
  // During guided play the lesson retains ownership of focus and camera.
  if(!document.body.classList.contains('guided')&&(tool==='inspect'||tool==='erase'))focusPlacementBoard();
 };
 $('palette').append(b);
}}
function toolUI(){
 S.classList.toggle('building',tool!=='inspect');
 $('palette').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===tool)));
 const part=data[tool]?.[variant]?.[0], choose=$('variant'), hint=$('placement-hint');
 choose.hidden=!data[tool];
 choose.textContent=part?'Change '+part:'Browse parts';
 choose.setAttribute('aria-label',part?'Change '+part+' in the parts catalog':'Browse parts catalog');
 hint.hidden=!part&&tool!=='erase'&&tool!=='move';
 const move=$('move-part'), source=board[selected];
 move.hidden=watch||!source||!['inspect','move'].includes(tool)||document.body.classList.contains('guided');
 move.disabled=false;
 move.textContent=tool==='move'?'Cancel move':'Move / swap '+(source?data[source.t][source.v][0]:'part');
 renderInspectShortcut();
 const seeds=mode==='steward'&&tool==='bed'?sim.seedAvailability(board,farm,variant):null;
 hint.textContent=tool==='move'?'Choose an empty tile to move the selected part, or an occupied tile to swap both parts. Inspect or Escape cancels.':seeds&&!seeds.source?'Collect seeds from a mature '+part+' bed or choose a different part.':part?'Place '+part+' on a tile. Replacing a part needs confirmation. Use West or East beds for larger tiles.':tool==='erase'?'Choose a tile to remove. Undo puts it back.':'';
}
$('move-part').onclick=()=>{
 if(watch||document.body.classList.contains('guided'))return;
 if(tool==='move'){
  tool='inspect';variant='';toolUI();setPreview(null);notice('Move cancelled.');return;
 }
 if(tool!=='inspect'||!board[selected])return;
 const label=data[board[selected].t][board[selected].v][0];
 tool='move';variant='';toolUI();setPreview(null);
 notice('Move '+label+' to an empty tile or swap with an occupied tile. Both parts keep their progress and settings.');
 focusPlacementBoard();
};
function fieldStatus(){
 const isSteward=mode==='steward';
 // Creative and the guide need visible feedback too; Stewardship has its mirror.
 // Keep one live region, and leave the watch view uncluttered.
 $('notice').classList.toggle('sr-only',isSteward||watch);
 $('farm-budget').hidden=!isSteward;
 $('help').hidden=isSteward||document.body.classList.contains('guided');
 $('creative').setAttribute('aria-pressed',String(!isSteward));
 $('steward').setAttribute('aria-pressed',String(isSteward));
 $('clock-step-control').hidden=!isSteward;
 $('clock-step').value=String(advanceHours);
 $('grow').textContent=isSteward?'Advance '+advanceHours+(advanceHours===1?' hour':' hours'):'Let it grow';
 $('grow').title=isSteward?'Advance the farm clock':'Let the plants grow';
 forecast.hidden=true;
 $('grow').removeAttribute('aria-describedby');
 document.querySelector('.game-title .over').textContent=sim.habitats[habitats[mode]].name.toUpperCase();
 const creativeNext=$('creative-next');
 creativeNext.hidden=isSteward||watch||document.body.classList.contains('guided');
 const creativeHarvest=$('creative-harvest-all');
 const creativeReady=board.filter(o=>o?.t==='bed'&&o.g>=1).length;
 creativeHarvest.hidden=creativeNext.hidden||!creativeReady;
 creativeHarvest.disabled=creativeHarvest.hidden;
 creativeHarvest.textContent='Harvest all '+creativeReady+' mature bed'+(creativeReady===1?'':'s');
 if(!isSteward){
  if(!creativeNext.hidden){
   creativeNext.textContent='Next Let it grow: '+previewCreativeGrowth(board,habitats.creative).outcome;
   $('grow').setAttribute('aria-describedby',creativeNext.id);
  }
  return;
 }
 const water=loops(board),b=sim.budget(board,water,farm,habitats.steward);
 if(water.wet.size||b.capacity){
  forecast.textContent=describeAdvance(board,sim.advance(board,water,farm,habitats.steward,advanceHours),water,advanceHours);
  forecast.hidden=false;
  $('grow').setAttribute('aria-describedby',forecast.id);
 }
 const outlook=sim.overnightOutlook(board,water,farm,habitats.steward),outlookLine=$('farm-outlook');
 outlookLine.hidden=!outlook;
 outlookLine.textContent=!outlook?'':(outlook.current?'Until dawn: ':'Tonight: ')+
   outlook.powered+' of '+outlook.hours+' hours of circulation · '+outlook.dawnCharge+' Wh left at dawn.'+
   (outlook.powered<outlook.hours?' Try adding daytime charging or storage, or reducing the load.':'');
 const localFault=[...b.tileStats.values()].find(o=>o.load>o.room||o.need>o.feed);
 const temperatureLimit=[...b.tileStats.values()].some(o=>o.temperature<1);
 const dryTank=board.some((o,i)=>o?.t==='tank'&&!water.wet.has(i));
 const dryFilter=board.some((o,i)=>o?.t==='filter'&&!water.wet.has(i));
 const dryBed=board.some((o,i)=>o?.t==='bed'&&!water.wet.has(i));
 const fmt=(n)=>String(Math.round(n));
 $('farm-clock').textContent='Day '+farm.day+' · '+String(farm.hour).padStart(2,'0')+':00';
 $('farm-power').textContent=sim.powerSummary(b);
 $('farm-charge').textContent=fmt(b.charge)+' / '+b.capacity+' Wh';
 $('farm-meter').max=b.capacity||1;$('farm-meter').value=b.charge;$('farm-meter').hidden=!b.capacity;
 $('farm-water').textContent=b.waste+' waste / '+b.filter+' filtered capacity · '+b.nutrients+' nutrients / '+b.crops+' needed';
 // A newly placed, unpowered tank is not a complete loop. Diagnose missing
 // hardware before telling a new grower to buy more power; otherwise the
 // advice changes to a generic topology warning even if only one part lacks.
 const missingLoopParts=[['tank','fish tank'],['filter','biofilter'],['bed','grow bed']]
  .filter(([type])=>!board.some(o=>o?.t===type)).map(([,label])=>label);
 // A return can pass only one tank; extra tanks cannot replace the fourth
 // watery tile in the smallest loop.
 const waterParts=board.filter(o=>o&&['pipe','filter','bed'].includes(o.t)).length+
  Number(board.some(o=>o?.t==='tank'));
 if(waterParts+missingLoopParts.length<4)missingLoopParts.push('pipe');
 const loopHint=(missingLoopParts.length?'Missing loop parts: '+new Intl.ListFormat('en',{style:'long',type:'conjunction'}).format(missingLoopParts)+'. ':'')+
  'Arrange a tank and pipe above a grow bed and filter in a 2×2 square.'+
  (!b.rated&&!b.charge?' Add a solar panel anywhere.':'');
 $('farm-hint').textContent=!water.wet.size?loopHint:
 !b.pumpOn?(b.darkness?sim.nightPumpWarning(b).hint+' No fish are lost.':'Add solar or reduce the load to restart the pump.'):
 localFault?.load>localFault?.room?'One loop has more fish waste than its filters can process. Upgrade filtration on its closed return path or reduce stocking in the tank inspector.':
 localFault?'One loop is short on nutrients. Use fewer beds or choose fish and filters that supply more.':
 dryTank||dryBed||dryFilter?'Some '+new Intl.ListFormat('en',{style:'long',type:'conjunction'}).format([dryTank?(dryBed||dryFilter?'tanks':'fish tanks'):'',dryBed?'beds':'',dryFilter?'filters':''].filter(Boolean))+' are not connected to a closed filtered return loop.':
 temperatureLimit?'Water and nutrients are balanced, but this habitat’s temperature slows crop growth in at least one loop. Inspect your fish or consider a different habitat.':
 !farm.achieved.harvest?(board.some((o,i)=>o?.t==='bed'&&o.g>=1&&water.wet.has(i))?
 'The loop is balanced. Inspect a mature bed and choose Harvest to unlock new parts, or Collect seeds to expand.':
 'The loop is balanced. Advance time until a crop is mature, then inspect it to harvest.'):
 !farm.achieved.night?(!b.capacity?
 'The loop is balanced. Add a battery anywhere to store daytime solar power for your first overnight milestone.':
 outlook.powered<outlook.hours?
 'The loop is balanced, but the forecast shows a nighttime power shortfall. Try more solar, more storage, or reduce the load.':
 'The loop is balanced. Advance time to keep the pump running overnight; a full night from dusk to dawn unlocks new parts.'):
 'The loop is balanced. Advance time to grow crops and charge batteries during daylight.';
 if(b.unconnectedPump&&(water.wet.size||farm.achieved.loop))$('farm-hint').textContent+=' Disconnected equipment still needs '+b.unconnectedPump+' W: complete its filtered return path or remove unused equipment.';
 const goals=Object.keys(sim.milestones),next=goals.find(k=>!farm.achieved[k]);
 // The outlook forecasts only the remaining hours, not whether earlier
 // hours this night were powered. Explain why a recovered pump may still
 // have to wait for the next full night before unlocking new parts.
 const elapsedNight=farm.hour<6?farm.hour+6:farm.hour>=18?farm.hour-18:0;
 const poweredNight=next==='night'&&elapsedNight>0?Math.min(elapsedNight,farm.nightHours):0;
 const nightProgress=next==='night'&&elapsedNight>0?' · '+poweredNight+' of '+elapsedNight+' elapsed night hours powered'+
   (poweredNight<elapsedNight?'. A full night must start at the next dusk.':'.'):'';
 const matureCount=board.filter(o=>o?.t==='bed'&&o.g>=1).length;
 // Harvesting is available independently of circulation. Keep the first
 // harvest action visible alongside system warnings, even for a dry bed.
 const harvestAction=!farm.achieved.harvest&&matureCount?
  ' Ready now: use Harvest all or harvest one bed to unlock Tilapia and Tomato. Collect seeds instead to expand; collecting seeds does not unlock these parts.':'';
 $('farm-goal').textContent=(goals.filter(k=>farm.achieved[k]).length)+' / 3 milestones · '+(next?sim.milestones[next]:'All parts unlocked')+nightProgress+harvestAction;
 $('farm-ready').textContent=matureCount+' mature bed'+(matureCount===1?'':'s')+' ready';
 for(const id of ['harvest-all','seeds-all'])$(id).disabled=!matureCount||watch||document.body.classList.contains('guided');
 const jump=$('next-harvest'),jumpPreview=$('next-harvest-preview');
 const canJump=!matureCount&&!watch&&!document.body.classList.contains('guided');
 const nextHarvest=canJump?sim.nextHarvestOutlook(board,water,farm,habitats.steward):null;
 jump.disabled=jump.hidden=!nextHarvest;
 jumpPreview.hidden=!nextHarvest;
 jump.textContent=nextHarvest?'Advance to harvest ('+nextHarvest.hours+(nextHarvest.hours===1?' hour)':' hours)'):'Advance to harvest';
 jumpPreview.textContent=nextHarvest?'Day '+nextHarvest.next.day+' · '+String(nextHarvest.next.hour).padStart(2,'0')+':00 · '+nextHarvest.ready+' bed'+(nextHarvest.ready===1?' becomes':'s become')+' mature'+
  (nextHarvest.stalled?' · circulation off for '+nextHarvest.stalled+' of '+nextHarvest.hours+(nextHarvest.hours===1?' hour':' hours'):'')+
  ' · '+nextHarvest.next.charge+' Wh left in storage.':'';
 $('farm-journal').textContent=sim.cropJournalSummary(farm.journal);
 $('farm-seeds').textContent=sim.seedBankSummary(farm);
}
function setMode(next){
 if(mode===next||document.body.classList.contains('guided'))return;
 window.sunwellTutorial?.dismissConfirmation?.();
 undoHistory.set(mode,{snapshot:currentSnapshot,habitat:habitats[mode],undo});
 // A mode switch changes the active workbench, not its settings. Adopt
 // validated saved settings before writing the selected mode so another
 // tab's newer habitat, clock step and scenery preference are preserved.
 const latest=read(settingsKey);
 for(const k of Object.keys(habitats)){
  const key=k==='creative'?storeKey:farmStoreKey;
  if(pendingHabitats.has(key))habitats[k]=pendingHabitats.get(key);
  else if(!pendingSaves.has(key))habitats[k]=savedHabitat(latest,key);
 }
 if(typeof latest?.paused==='boolean')paused=latest.paused;
 if(clockSteps.includes(latest?.advanceHours))advanceHours=latest.advanceHours;
 renderMotion();
 mode=next;saveSettings({mode});loadMode();currentSnapshot=modeSnapshot();
 const history=undoHistory.get(mode);
 // Do not apply an old Undo stack to a layout changed in storage by another tab.
 undo=history?.snapshot===currentSnapshot&&history.habitat===habitats[mode]?history.undo:[];undoHistory.delete(mode);
 selected=-1;focus=0;tool='inspect';variant='';setPreview(null);toolUI();
 $('notice').textContent='Choose a tile or a tool.';
 $('farm-notice').textContent='';refresh();
}
$('creative').onclick=()=>setMode('creative');
$('steward').onclick=()=>setMode('steward');
$('habitat').onclick=()=>{
 $('field-title').textContent='Choose a habitat';$('field-cards').replaceChildren();
 const water=mode==='steward'?loops(board):null;
 const currentCreative=water?null:mature(board,habitats.creative);
 for(const [k,h] of Object.entries(sim.habitats)){
  const card=document.createElement('article'), head=document.createElement('h3'),desc=document.createElement('p'),btn=document.createElement('button');
  card.className='part-card';head.textContent=h.name;desc.textContent=water?h.summary:(k==='mountain'?'Sheltered stone terraces; cool water favors trout over tilapia.':'A sunny coastal terrace; warmer water favors tilapia over trout.')+' Creative solar power is unchanged between habitats.';
  btn.type='button';btn.textContent=k===habitats[mode]?'Current habitat':'Move here';
  btn.onclick=()=>{field.close();if(k!==habitats[mode])commit(board,'Moved to '+h.name+'. Your layout stayed with you; Undo returns you to the earlier habitat.',farm,k);};
  card.append(head,desc);
  if(water){
   // Compare the existing layout under each habitat, before moving it.
   const daytime=sim.budget(board,water,{...farm,hour:8},k);
   const lines=['Daytime solar: '+daytime.solar+' W with your current panels.'];
   // Forecast the actual selected clock step under each habitat, even if
   // only battery storage is installed. Nameplate output alone can hide a
   // sunlight-dependent pump shortfall or different overnight charging.
   if(water.wet.size||daytime.capacity){
    const projected=sim.advance(board,water,farm,k,advanceHours);
    lines.push(describeAdvance(board,projected,water,advanceHours));
   }
   if(water.wet.size){
    const slowed=[...daytime.tileStats].filter(([i,s])=>board[i].t==='bed'&&s.temperature<1).length;
    lines.push(slowed?slowed+' connected bed'+(slowed===1?'':'s')+' slowed by water temperature.':'No connected beds slowed by water temperature.');
    const outlook=sim.overnightOutlook(board,water,farm,k);
    lines.push((outlook.current?'Until dawn: ':'Tonight: ')+outlook.powered+' of '+outlook.hours+' hours of circulation · '+outlook.dawnCharge+' Wh left at dawn.');
   }
   card.append(listStats(lines));
  }else{
   const projected=mature(board,k);
   const immature=board.filter(o=>o?.t==='bed'&&o.g<1).length;
   const growing=projected.filter((o,i)=>o?.t==='bed'&&o.g>board[i].g).length;
   const ready=projected.filter((o,i)=>o?.t==='bed'&&board[i].g<1&&o.g>=1).length;
   let faster=0,slower=0;
   for(const [i,o] of projected.entries())if(o?.t==='bed'){
    const diff=o.g-currentCreative[i].g;
    if(diff>1e-9)faster++;else if(diff< -1e-9)slower++;
   }
   const outcome=growing?growing+' bed'+(growing===1?' grows':'s grow')+' · '+ready+(ready===1?' becomes':' become')+' mature':
    'no crops grow'+(!immature?'; no immature beds':!energy(board)?'; add solar':'; complete a filtered return loop');
   const comparison=k===habitats.creative?'Current habitat.':'Compared with current habitat: '+faster+' bed'+(faster===1?' grows':'s grow')+' faster · '+slower+' slower.';
   card.append(listStats(['Next Let it grow: '+outcome+'.',comparison]));
  }
  card.append(btn);$('field-cards').append(card);
 }
 field.showModal();
};
function renderInspectShortcut(){
 const shortcut=$('inspect-shortcut'), o=board[selected];
 shortcut.hidden=tool!=='inspect'||selected<0;
 shortcut.textContent=shortcut.hidden?'':'Details: '+(o?data[o.t][o.v][0]:'Empty floor')+' ↓';
}
$('inspect-shortcut').onclick=()=>{$('infoTitle').focus({preventScroll:true});$('observe').scrollIntoView({block:'start',inline:'nearest'});};
function detail(){renderInspectShortcut();const o=board[selected];const box=$('observe');box.querySelectorAll('.crop,.inspect-stats').forEach(e=>e.remove());if(selected<0){$('infoTitle').textContent='Your greenhouse';$('info').textContent='Pick a part from the workbench, or inspect a tile.';return;}
 $('infoTitle').textContent=o?data[o.t][o.v][0]:'Empty floor';$('info').textContent=o?data[o.t][o.v][1]:'Pick something from the build palette and place it on this tile.';
 if(o){const info=sim.stats(o.t,o.v,habitats[mode],mode);if(mode==='steward'&&o.t==='lamp'){
  const water=loops(board),habitat=habitats.steward,enabled=sim.lampEnabled(o);
  const on=board.slice(),off=board.slice();
  on[selected]={...o,enabled:true};off[selected]={...o,enabled:false};
  // The switch leaves the hardware in place. Preview both switch positions
  // with the real hourly simulation, including overlap and pump priority.
  const withLamp=sim.advance(on,water,farm,habitat,advanceHours);
  const noLamp=sim.advance(off,water,farm,habitat,advanceHours);
  let more=0,less=0;
  for(const [i,part] of board.entries())if(part?.t==='bed'){
   const diff=withLamp.layout[i].g-noLamp.layout[i].g;
   if(diff>1e-9)more++;else if(diff< -1e-9)less++;
  }
  info.push(enabled?'Enabled · automatically lights at night when sufficient power is available.':'Switched off · no electricity drawn at night.');
  info.push('Next '+advanceHours+(advanceHours===1?' hour':' hours')+' with this lantern enabled vs. switched off: '+more+' bed'+(more===1?' grows':'s grow')+' more, '+less+(less===1?' grows':' grow')+' less.');
  info.push('Storage after '+advanceHours+(advanceHours===1?' hour':' hours')+': '+Math.round(withLamp.next.charge)+' Wh enabled · '+Math.round(noLamp.next.charge)+' Wh switched off.');
  const onNight=sim.overnightOutlook(on,water,farm,habitat),offNight=sim.overnightOutlook(off,water,farm,habitat);
  if(onNight)info.push((onNight.current?'Until dawn':'Tonight')+': '+onNight.powered+' / '+onNight.hours+' hours of circulation enabled · '+offNight.powered+' / '+offNight.hours+' hours switched off.');
 }else if(mode==='steward'&&['solar','battery'].includes(o.t)){
  const habitat=habitats.steward,water=loops(board),without=board.slice();
  without[selected]=null;
  // Removing a rack can discard stored energy above the remaining capacity,
  // and removing a panel can affect the following night even in daylight.
  const installed=sim.budget(board,water,farm,habitat);
  const removed=sim.budget(without,water,farm,habitat);
  if(o.t==='battery'){
   info.push('Removing this rack now: '+installed.capacity+' → '+removed.capacity+' Wh capacity · '+Math.round(installed.charge)+' → '+Math.round(removed.charge)+' Wh stored.');
  }else{
   const daytime={...farm,hour:8};
   info.push('Removing this panel now: '+sim.budget(board,water,daytime,habitat).solar+' → '+sim.budget(without,water,daytime,habitat).solar+' W daytime solar.');
  }
  if(water.wet.size){
   const original=sim.advance(board,water,farm,habitat,advanceHours);
   const projected=sim.advance(without,water,farm,habitat,advanceHours);
   info.push('Next '+advanceHours+(advanceHours===1?' hour':' hours')+': '+(advanceHours-original.stalled)+' → '+(advanceHours-projected.stalled)+' hours of circulation · '+Math.round(original.next.charge)+' → '+Math.round(projected.next.charge)+' Wh left in storage.');
   const before=sim.overnightOutlook(board,water,farm,habitat);
   const after=sim.overnightOutlook(without,water,farm,habitat);
   info.push((before.current?'Until dawn: ':'Tonight: ')+before.powered+' → '+after.powered+' of '+before.hours+' hours of circulation · '+before.dawnCharge+' → '+after.dawnCharge+' Wh left at dawn.');
  }else if(installed.capacity){
   const original=sim.advance(board,water,farm,habitat,advanceHours);
   const projected=sim.advance(without,water,farm,habitat,advanceHours);
   info.push('Next '+advanceHours+(advanceHours===1?' hour':' hours')+': no filtered return loop · '+Math.round(original.next.charge)+' → '+Math.round(projected.next.charge)+' Wh left in storage if removed.');
  }
 }else if(mode==='creative'&&o.t==='solar'){
  // Creative panels share power; losing one can slow a crop without stopping
  // its circulation. Compare the same next-click growth used by the game.
  const habitat=habitats.creative,without=board.slice();without[selected]=null;
  const beforePower=energy(board),afterPower=energy(without),water=loops(board,habitat);
  const original=mature(board,habitat,water),projected=mature(without,habitat,water);
  const slower=board.filter((part,i)=>part?.t==='bed'&&projected[i].g<original[i].g).length;
  info.push('Removing this panel: '+beforePower+' → '+afterPower+' solar power units'+(!afterPower&&water.wet.size?'; circulation stops until solar is added.':'.'));
  if(board.some(part=>part?.t==='bed'))info.push('Next Let it grow if removed: '+slower+' bed'+(slower===1?' grows':'s grow')+' less.');
 }else if(mode==='creative'&&watery(o)){
  const connected=loops(board,habitats.creative).wet.has(selected),powered=energy(board)>0;
  info.push(!connected?'Not part of a filtered return loop.':powered?'Water is circulating through this part.':'Return loop connected. Add solar to circulate water.');
  if(o.t==='bed'&&o.g<1){
   // The catalog gives ideal rates. Preview the actual click with current
   // solar power, fish, filter and habitat, without advancing the farm.
   const projected=mature(board,habitats.creative)[selected].g;
   const before=cropStatus(o.g),after=cropStatus(projected);
   const outcome=!connected?'no growth; complete the filtered return loop':!powered?'no growth; add solar':projected>=1?'ready to harvest':projected===o.g?'no growth':before===after?'slight growth (still '+after+')':before+' → '+after;
   info.push('Next Let it grow: '+outcome+'.');
  }
 }else if(mode==='steward'&&watery(o)){
  const water=loops(board),budget=sim.budget(board,water,farm,habitats.steward),link=budget.tileStats.get(selected);
  info.push(...sim.loopConditions(link,budget.pumpOn));
  if(link)info.push('Loop: '+link.load+' waste / '+link.room+' capacity; '+link.feed+' nutrients delivered / '+link.need+' needed');
  if(!link&&['tank','filter'].includes(o.t)&&sim.rules[o.t][o.v].watts>0){
   // A disconnected pump can consume energy needed by another loop. Preview
   // removal using the actual layout and hourly budget, not an assumed saving.
   const habitat=habitats.steward,without=board.slice();without[selected]=null;
   const remainingWater=loops(without);
   const removed=sim.budget(without,remainingWater,farm,habitat);
   info.push('Disconnected equipment: '+sim.rules[o.t][o.v].watts+' W pump demand. Removing it: '+budget.pump+' → '+removed.pump+' W total pump demand.');
   if(water.wet.size||remainingWater.wet.size){
    const original=sim.advance(board,water,farm,habitat,advanceHours);
    const projected=sim.advance(without,remainingWater,farm,habitat,advanceHours);
    info.push('Next '+advanceHours+(advanceHours===1?' hour':' hours')+': '+(advanceHours-original.stalled)+' → '+(advanceHours-projected.stalled)+' hours of circulation · '+Math.round(original.next.charge)+' → '+Math.round(projected.next.charge)+' Wh left in storage if removed.');
   }else if(budget.capacity){
    const original=sim.advance(board,water,farm,habitat,advanceHours);
    const projected=sim.advance(without,remainingWater,farm,habitat,advanceHours);
    info.push('Next '+advanceHours+(advanceHours===1?' hour':' hours')+': no filtered return loop · '+Math.round(original.next.charge)+' → '+Math.round(projected.next.charge)+' Wh left in storage if removed.');
   }
  }
  if(link){
   // Any part on a return path can break it. Exclude the removed bed itself;
   // the warning describes surviving beds that lose their connection.
   const without=board.slice();without[selected]=null;
   const remaining=loops(without);
   const connected=without.filter((part,i)=>part?.t==='bed'&&water.wet.has(i)).length;
   const lost=without.filter((part,i)=>part?.t==='bed'&&water.wet.has(i)&&!remaining.wet.has(i)).length;
   const habitat=habitats.steward;
   const removed=sim.budget(without,remaining,farm,habitat);
   const label={tank:'tank',filter:'filter',bed:'grow bed',pipe:'pipe'}[o.t];
   info.push('Removing this '+label+': '+(lost?lost+' of '+connected+' connected beds '+(lost===1?'loses its':'lose their')+' filtered return path':o.t==='bed'?'no other connected beds lose their filtered return path':'no connected beds lose their filtered return path')+'.');
   info.push('Disconnected pump demand: '+budget.unconnectedPump+' → '+removed.unconnectedPump+' W.');
   const original=sim.advance(board,water,farm,habitat,advanceHours);
   const projected=sim.advance(without,remaining,farm,habitat,advanceHours);
   info.push('Next '+advanceHours+(advanceHours===1?' hour':' hours')+' if removed: '+(advanceHours-original.stalled)+' → '+(advanceHours-projected.stalled)+' hours of circulation · '+Math.round(original.next.charge)+' → '+Math.round(projected.next.charge)+' Wh left in storage.');
  }
  if(o.t==='tank'){
   const light=sim.stockDensity(o)===.5;
   info.push((light?'Light':'Standard')+' stocking · '+sim.tankWaste(o)+' actual waste units/day. Pump demand unchanged.');
   if(link){
    // Stocking does not change the water topology or electricity demand.
    // Preview the exact inspector action against the current farm, including
    // nutrient shortages, filtration overload, light and battery depletion.
    const alternative=board.slice();alternative[selected]={...o,stock:light?'standard':'light'};
    const habitat=habitats.steward;
    const projectedLoop=sim.budget(alternative,water,farm,habitat).tileStats.get(selected);
    const original=sim.advance(board,water,farm,habitat,advanceHours);
    const projected=sim.advance(alternative,water,farm,habitat,advanceHours);
    let more=0,less=0;
    for(const [i,part] of board.entries())if(part?.t==='bed'){
     const diff=projected.layout[i].g-original.layout[i].g;
     if(diff>1e-9)more++;else if(diff< -1e-9)less++;
    }
    info.push('If '+(light?'returned to standard':'reduced to light')+' stocking now: '+link.load+' → '+projectedLoop.load+' waste units/day · '+link.feed+' → '+projectedLoop.feed+' nutrients delivered/day.');
    info.push('Next '+advanceHours+(advanceHours===1?' hour':' hours')+' with that change: '+more+' bed'+(more===1?' grows':'s grow')+' more, '+less+(less===1?' grows':' grow')+' less.');
   }
  }
  if(o.t==='filter'&&link){
   // A higher-capacity filter may drain storage faster and harm growth
   // elsewhere. Compare a replacement on the same filtered return path.
   const v=o.v==='clay'?'moving':'clay';
   if(!locked('filter',v)){
    const alternative=board.slice();alternative[selected]={...o,v};
    const habitat=habitats.steward;
    const projectedBudget=sim.budget(alternative,water,farm,habitat);
    const projectedLoop=projectedBudget.tileStats.get(selected);
    const original=sim.advance(board,water,farm,habitat,advanceHours);
    const projected=sim.advance(alternative,water,farm,habitat,advanceHours);
    let more=0,less=0;
    for(const [i,part] of board.entries())if(part?.t==='bed'){
     const diff=projected.layout[i].g-original.layout[i].g;
     if(diff>1e-9)more++;else if(diff< -1e-9)less++;
    }
    info.push('Replacing with '+data.filter[v][0]+': '+link.room+' → '+projectedLoop.room+' filtration capacity · '+budget.pump+' → '+projectedBudget.pump+' W pump demand.');
    info.push('Next '+advanceHours+(advanceHours===1?' hour':' hours')+' with that change: '+more+' bed'+(more===1?' grows':'s grow')+' more, '+less+(less===1?' grows':' grow')+' less · '+(advanceHours-original.stalled)+' → '+(advanceHours-projected.stalled)+' hours of circulation.');
   }
  }
  if(o.t==='bed'){
   const light=sim.cropLight(board,selected,budget.darkness,budget.lampsOn);
   info.push(light.label+' · '+Math.round(light.factor*100)+'% light-related growth rate.');
   if(o.g<1){
    // Use the same simulation as Advance time, including darkness and any
    // battery depletion mid-step, rather than multiplying the current rate.
    const projected=sim.advance(board,water,farm,habitats.steward,advanceHours).layout[selected].g;
    const before=cropStatus(o.g),after=cropStatus(projected);
    const outcome=projected>=1?'ready to harvest':projected===o.g?'no growth':before===after?'slight growth (still '+after+')':before+' → '+after;
    info.push('Next '+advanceHours+(advanceHours===1?' hour':' hours')+': '+outcome+'.');
    const harvest=sim.cropHarvestOutlook(board,water,farm,habitats.steward,selected);
    info.push(harvest.hours!==null?
     'Harvest forecast with this layout: Day '+harvest.day+' · '+String(harvest.hour).padStart(2,'0')+':00 (in '+harvest.hours+(harvest.hours===1?' hour':' hours')+').':
     'Harvest forecast with this layout: '+(harvest.grew?'not mature within the next 7 days.':'no growth expected over the next 7 days.'));
   }
  }
 }box.append(listStats(info,'inspect-stats'));}
 if(mode==='steward'&&o?.t==='lamp'){
  const i=selected,enabled=sim.lampEnabled(o);
  const b=document.createElement('button');b.type='button';b.className='crop';b.textContent=enabled?'Switch lantern off':'Enable night light';
  b.onclick=()=>{
   if(board[i]!==o||mode!=='steward')return;
   const restoreFocus=document.activeElement===b;const next=board.slice();next[i]={...o,enabled:!enabled};
   commit(next,enabled?'Lantern switched off. No power will be drawn by it tonight.':'Lantern enabled. It will light at night when sufficient power is available.');
   if(restoreFocus)box.querySelector('button.crop')?.focus({preventScroll:true});
  };box.append(b);
 }
 if(mode==='steward'&&o?.t==='tank'){
  const i=selected,light=sim.stockDensity(o)===.5;
  const b=document.createElement('button');b.type='button';b.className='crop';b.textContent=light?'Return to standard stocking':'Reduce to light stocking';
  b.onclick=()=>{
   if(board[i]!==o||mode!=='steward')return;
   const restoreFocus=document.activeElement===b;const next=board.slice();next[i]={...o,stock:light?'standard':'light'};
   commit(next,light?'Stocking returned to standard.':'Light stocking reduces waste and nutrient supply. Fish move to the nursery; none are lost.');
   if(restoreFocus)box.querySelector('button.crop')?.focus({preventScroll:true});
  };box.append(b);
 }
 if(o?.t==='bed'){
  const p=document.createElement('p');p.className='crop';p.textContent=cropStatus(o.g);box.append(p);
  if(o.g>=1){
   const i=selected;
   for(const [label,g,msg] of [['Harvest',o.v==='basil'?.45:0,'Harvested.'],['Collect seeds',0,mode==='steward'?'Seeds collected: one spare planting packet banked and this bed replanted.':'Seeds collected; fresh starts planted in this bed.']]){
    const b=document.createElement('button');b.className='crop';b.textContent=label;
    b.onclick=()=>{
     const restoreFocus=document.activeElement===b;
     if(board[i]!==o||o.g<1)return;
     const a=board.slice();a[i]={...a[i],g};
     const result=mode==='steward'?sim.tendMatureBeds(board,farm,label==='Harvest'?'harvest':'seeds',[i]):{layout:a,next:farm};
     commit(result.layout,msg,result.next);
     const tile=restoreFocus&&S.querySelector('[data-tile="'+i+'"]');
     if(tile){
      S.querySelector('[tabindex="0"]')?.setAttribute('tabindex','-1');
      focus=i;tile.setAttribute('tabindex','0');focusPlacementBoard();
     }
    };
    box.append(b);
   }
  }
 }
}
function refresh(){
 // Undo can restore progression from before an unlock, leaving a newly locked
 // tool selected. Disarm it before the board and workbench redraw.
 const relocked=!!locked(tool,variant);
 if(relocked){tool='inspect';variant='';previewTile=null;}
 soundtrack.setHabitat(showcase?'mountain':habitats[mode]);if(mode==='steward'&&!showcase)light=(farm.hour-6)*Math.PI/12;svg();toolUI();detail();fieldStatus();$('undo').disabled=!undo.length;window.sunwellTutorial?.render({board,powered:energy(board)>0,wet:loops(board).wet,tool});
 return relocked;
}
function pick(i,keyboard){if(watch||$('replacement-dialog')?.open)return;if(window.sunwellTutorial?.allowPlacement(i,tool)===false)return;
 const hadTileFocus=document.activeElement===S.querySelector('[data-tile="'+i+'"]');
 setPreview(null);
 if(tool==='move'){
  const next=movePart(board,selected,i,true);
  if(!next){notice('Choose a different tile to move or swap, or cancel.');return;}
  const label=data[board[selected].t][board[selected].v][0];
  const swapped=board[i],action=swapped?'Swapped '+label+' and '+data[swapped.t][swapped.v][0]+'.':'Moved '+label+'.';
  let connectionNotice='';
  if(['tank','pipe','filter','bed'].includes(board[selected].t)||['tank','pipe','filter','bed'].includes(swapped?.t)){
   const before=loops(board).wet,after=loops(next).wet;
   let lost=0,restored=0;
   // Compare crop identities, not tile addresses: a relocated bed retains
   // its growth and may either lose or regain its own filtered connection.
   for(const [pos,part] of board.entries())if(part?.t==='bed'){
    const destination=pos===selected?i:pos===i?selected:pos;
    if(before.has(pos)&&!after.has(destination))lost++;
    if(!before.has(pos)&&after.has(destination))restored++;
   }
   if(lost)connectionNotice+=' '+lost+' bed'+(lost===1?' lost its':'s lost their')+' filtered return path. Undo the move or reconnect the loop to resume growth.';
   if(restored)connectionNotice+=' '+restored+' bed'+(restored===1?' regained its':'s regained their')+' filtered return path.';
  }
  // Relocation can change the supply, filtration, temperature or light of
  // a crop even when every loop remains connected. Compare actual projected
  // growth, tracking crop identity through swaps rather than tile addresses.
  if(mode==='steward'&&(watery(board[selected])||watery(swapped)||board[selected].t==='lamp'||swapped?.t==='lamp')&&board.some(part=>part?.t==='bed'&&part.g<1)){
   const habitat=habitats.steward;
   const original=sim.advance(board,loops(board),farm,habitat,advanceHours);
   const projected=sim.advance(next,loops(next),farm,habitat,advanceHours);
   let more=0,less=0;
   for(const [pos,part] of board.entries())if(part?.t==='bed'){
    const destination=pos===selected?i:pos===i?selected:pos;
    const diff=projected.layout[destination].g-original.layout[pos].g;
    if(diff>1e-9)more++;else if(diff< -1e-9)less++;
   }
   if(more||less)connectionNotice+=' Next '+advanceHours+(advanceHours===1?' hour':' hours')+': '+
    [less?less+' bed'+(less===1?' grows':'s grow')+' less':'',more?more+' bed'+(more===1?' grows':'s grow')+' more':''].filter(Boolean).join(' · ')+'.';
  }
  selected=i;focus=i;tool='inspect';variant='';
  commit(next,action+' Progress and settings preserved.'+connectionNotice);
 }else{
  const o=board[i],select=()=>{selected=i;focus=i;};
  if(tool==='inspect'){select();refresh();notice(o?'Inspecting '+data[o.t][o.v][0]+'.':'This space is ready to build.');}
  else if(tool==='erase'&&!o){select();refresh();notice('Already empty.');}
  else if(samePart(o,tool,variant)){select();refresh();notice(data[o.t][o.v][0]+' is already here.');}
  else if(locked(tool,variant)){notice('That part is not unlocked yet.');}
  else{
   const planting=mode==='steward'&&tool==='bed';
   const seeds=planting?sim.seedAvailability(board,farm,variant):null;
   const nextFarm=planting?sim.plantCrop(board,farm,variant):farm;
   if(!nextFarm){select();refresh();notice('Collect seeds from a mature '+data.bed[variant][0]+' bed before adding another.');}
   else{
    const next=board.slice();next[i]=tool==='erase'?null:item(tool,variant);
    const source=seeds?.source==='bank'?' from a banked seed packet':seeds?.source==='nursery'?' from the nursery':'';
    let msg=tool==='erase'?'Removed '+data[o.t][o.v][0]+'.':'Placed '+data[tool][variant][0]+source+'.';
    if(tool==='erase'){
     // Explicit removal stays immediate. Explain irreversible-looking losses
     // promptly so players can recover them with the same Undo transaction.
     if(o.t==='bed'&&o.g>=1)msg+=' Mature crop removed without harvesting or collecting seeds.';
     const habitat=habitats[mode],before=loops(board,habitat),after=loops(next,habitat);
     const lost=next.filter((part,pos)=>part?.t==='bed'&&before.wet.has(pos)&&!after.wet.has(pos)).length;
     if(lost)msg+=' '+lost+' bed'+(lost===1?' lost its':'s lost their')+' filtered return path.';
     if(mode==='steward'&&o.t==='battery'){
      const prior=sim.budget(board,before,farm,habitat).charge,remaining=sim.budget(next,after,farm,habitat).charge;
      if(remaining<prior)msg+=' Stored energy: '+Math.round(prior)+' → '+Math.round(remaining)+' Wh.';
     }
     if(mode==='creative'&&energy(board)>0&&!energy(next)&&after.wet.size)
      msg+=' Water circulation stopped; add solar to resume.';
     msg+=' Undo restores the previous layout and progress.';
    }
    if(o&&tool!=='erase'){
     requestReplacement(i,o,next,nextFarm,seeds,msg,keyboard,hadTileFocus);
     return;
    }
    select();commit(next,msg,nextFarm);
   }
  }
 }
 restorePickFocus(i,keyboard,hadTileFocus);
}
function requestReplacement(i,old,next,nextFarm,seeds,msg,keyboard,hadTileFocus){
 const dialog=$('replacement-dialog');
 if(dialog.open)return;
 // Replacing a piece is a single transaction, not Remove followed by Build.
 // Capture the exact layout/farm being previewed; never spend a seed or trim
 // charge before the player confirms, nor apply a stale pending candidate.
 const previous=board,previousFarm=farm,previousMode=mode,previousTool=tool,previousVariant=variant,previousHabitat=habitats[mode];
 const oldLabel=data[old.t][old.v][0],newLabel=data[tool][variant][0];
 $('replacement-title').textContent='Replace '+oldLabel+'?';
 let detail='This will replace '+oldLabel+' with '+newLabel+'.';
 if(old.t==='bed'){
  detail+=' The existing '+(old.g>=1?'mature crop':('crop ('+cropStatus(old.g)+')'))+' will be removed without harvesting or collecting seeds.';
 }
 // Connected, powered crops can still slow when replacing hardware.
 // Compare only surviving crop identities; a crop planted in the replaced
 // tile is not the same crop and its reset progress is explained above.
 const cropEffect=(before,after)=>{
  let more=0,less=0;
  for(const [pos,part] of board.entries())if(pos!==i&&part?.t==='bed'){
   const difference=after[pos].g-before[pos].g;
   if(difference>1e-9)more++;else if(difference< -1e-9)less++;
  }
  if(less||more)detail+=' Existing crops: '+[less?less+' bed'+(less===1?' grows':'s grow')+' less':'',more?more+' bed'+(more===1?' grows':'s grow')+' more':''].filter(Boolean).join(' · ')+'.';
 };
 if(mode==='steward'){
  // This is the exact replacement, not the inspector's removal-only forecast:
  // a different part can keep a loop intact or alter its power consumption.
  const previousWater=loops(board),nextWater=loops(next);
  const before=sim.budget(board,previousWater,farm,previousHabitat);
  const after=sim.budget(next,nextWater,nextFarm,previousHabitat);
  if(after.charge<before.charge)detail+=' Stored energy will fall from '+Math.round(before.charge)+' → '+Math.round(after.charge)+' Wh.';
  const connected=board.filter((part,pos)=>pos!==i&&part?.t==='bed'&&previousWater.wet.has(pos)).length;
  const lost=board.filter((part,pos)=>pos!==i&&part?.t==='bed'&&previousWater.wet.has(pos)&&!nextWater.wet.has(pos)).length;
  if(lost)detail+=' '+lost+' of '+connected+' existing connected beds '+(lost===1?'loses its':'lose their')+' filtered return path.';
  if(previousWater.wet.size||nextWater.wet.size){
   detail+=' Disconnected pump demand: '+before.unconnectedPump+' → '+after.unconnectedPump+' W.';
   const original=sim.advance(board,previousWater,farm,previousHabitat,advanceHours);
   const projected=sim.advance(next,nextWater,nextFarm,previousHabitat,advanceHours);
   detail+=' Next '+advanceHours+(advanceHours===1?' hour':' hours')+': '+(advanceHours-original.stalled)+' → '+(advanceHours-projected.stalled)+' hours of circulation · '+Math.round(original.next.charge)+' → '+Math.round(projected.next.charge)+' Wh left in storage.';
   cropEffect(original.layout,projected.layout);
  }else if(before.capacity||after.capacity){
   const original=sim.advance(board,previousWater,farm,previousHabitat,advanceHours);
   const projected=sim.advance(next,nextWater,nextFarm,previousHabitat,advanceHours);
   detail+=' Next '+advanceHours+(advanceHours===1?' hour':' hours')+': no filtered return loop · '+Math.round(original.next.charge)+' → '+Math.round(projected.next.charge)+' Wh left in storage.';
  }
 }
 if(mode==='creative'){
  // A replacement can strand existing crops or remove their last solar
  // source. Use Creative's actual click forecast rather than the hourly
  // Stewardship model, and do not count the crop being replaced as stranded.
  const beforeWater=loops(board,previousHabitat),afterWater=loops(next,previousHabitat);
  const connected=board.filter((part,pos)=>pos!==i&&part?.t==='bed'&&beforeWater.wet.has(pos)).length;
  const lost=board.filter((part,pos)=>pos!==i&&part?.t==='bed'&&beforeWater.wet.has(pos)&&!afterWater.wet.has(pos)).length;
  if(lost)detail+=' '+lost+' of '+connected+' existing connected beds '+(lost===1?'loses its':'lose their')+' filtered return path.';
  const before=previewCreativeGrowth(board,previousHabitat),after=previewCreativeGrowth(next,previousHabitat);
  const count=n=>n+' bed'+(n===1?' grows':'s grow');
  if(board.some(part=>part?.t==='bed')||next.some(part=>part?.t==='bed'))
   detail+=' Next Let it grow: '+count(before.growing)+' before · '+count(after.growing)+' after.';
  cropEffect(before.layout,after.layout);
  if(energy(board)>0&&!energy(next)&&afterWater.wet.size)detail+=' Add solar to resume circulation.';
 }
 if(seeds?.source==='bank')detail+=' This uses one banked seed packet.';
 $('replacement-detail').textContent=detail+' Undo restores the previous part and farm state.';
 $('replacement-confirm').textContent='Replace with '+newLabel;
 dialog.returnValue='';
 // Native close events arrive in a later task. Settle explicit player
 // decisions synchronously, so the player can immediately reopen the
 // preview without the previous close event discarding the new choice.
 let settled=false;
 const settle=value=>{
  if(settled)return;
  settled=true;
  dialog.onsubmit=dialog.oncancel=dialog.onclose=null;
  if(dialog.open)dialog.close(value);
  if(value!=='replace'){notice('Replacement cancelled. Existing part kept.');return;}
  if(board!==previous||farm!==previousFarm||mode!==previousMode||tool!==previousTool||variant!==previousVariant||habitats[mode]!==previousHabitat||watch){
   notice('The greenhouse changed. Choose the tile again to replace its part.');return;
  }
  selected=i;focus=i;commit(next,msg,nextFarm);restorePickFocus(i,keyboard,hadTileFocus);
 };
 dialog.onsubmit=event=>{
  event.preventDefault();
  settle(event.submitter?.value==='replace'?'replace':'cancel');
 };
 dialog.oncancel=event=>{event.preventDefault();settle('');};
 // A queued close from an earlier dialog must not settle an open preview.
 // A non-submit programmatic close is cancellation, never authorization.
 dialog.onclose=()=>{if(!dialog.open)settle('');};
 dialog.showModal();
}
function restorePickFocus(i,keyboard,hadTileFocus){
 // Redrawing the board replaces the clicked rect. Restore its focus only
 // if the browser gave it focus, and let the guide own its camera and focus.
 if(!keyboard&&(!hadTileFocus||document.body.classList.contains('guided')))return;
 if(document.body.classList.contains('guided')){
  // Focusing the previous tile after a redraw can reverse the guide's camera move.
  const target=S.querySelector('.lesson-tile');
  if(target){
   S.querySelector('[tabindex="0"]')?.setAttribute('tabindex','-1');
   focus=+target.dataset.tile;
   target.setAttribute('tabindex','0');
   target.focus({preventScroll:true});
   return;
  }
  if(!$('grow').disabled){$('grow').focus();return;}
 }
 S.querySelector('[data-tile="'+i+'"]')?.focus({preventScroll:!keyboard});
}
S.addEventListener('click',e=>{if(e.target.matches('[data-tile]'))pick(+e.target.dataset.tile,false);});
S.addEventListener('sunwell-camera-entry',e=>{focus=e.detail;});
S.addEventListener('keydown',e=>{if(!e.target.matches('[data-tile]'))return;const i=+e.target.dataset.tile;
 if(e.key==='Escape'&&tool!=='inspect'&&!document.body.classList.contains('guided')){
  e.preventDefault();
  $('palette').querySelector('[data-tool="inspect"]').click();
  return;
 }
 if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(i,true);return;}const j={ArrowLeft:i%W?i-1:i,ArrowRight:i%W<W-1?i+1:i,ArrowUp:i>=W?i-W:i,ArrowDown:i+W<W*H?i+W:i}[e.key];if(j===undefined)return;e.preventDefault();S.querySelector('[tabindex="0"]').setAttribute('tabindex','-1');focus=j;const el=S.querySelector('[data-tile="'+j+'"]');el.setAttribute('tabindex','0');el.focus();});
$('variant').onclick=()=>openCatalog(tool);
$('undo').onclick=()=>{
 if(!undo.length)return;
 if(tool==='move'){tool='inspect';variant='';previewTile=null;}
 const returnToBoard=undo.length===1&&document.activeElement===$('undo');
 const previous=undo.pop(),habitatChanged=habitats[mode]!==previous.habitat;
 ({board,farm}=previous);
 habitats[mode]=previous.habitat;
 save(habitatChanged);
 const relocked=refresh();notice(relocked?'Undid the last change. That part is locked again; choose another tool.':habitatChanged?'Returned to '+sim.habitats[habitats[mode]].name+'.':'Undid the last change.');
 // The final undo disables its button; resume at the visible board entry.
 if(returnToBoard)S.querySelector('.tile[tabindex="0"]')?.focus({preventScroll:true});
};
$('grow').onclick=()=>{
 if(mode==='steward'){
  const water=loops(board),next=sim.advance(board,water,farm,habitats.steward,advanceHours);
  const dry=board.filter((o,i)=>o?.t==='bed'&&o.g<1&&!water.wet.has(i)).length;
  const message=!water.wet.size?'Time passed. No filtered return loop.'+(board.some(o=>o?.t==='battery')?' Stored energy: '+Math.round(farm.charge)+' → '+next.next.charge+' Wh.':''):next.grown?'Time passed. Connected crops grew.':next.stalled?'Time passed. Check pump power and the return loop.':dry?'Time passed.':'Time passed. No crops needed growth.';
  const warning=dry===1?' An immature bed is not connected to a filtered return loop.':dry?' '+dry+' immature beds are not connected to filtered return loops.':'';
  const ready=next.layout.filter((o,i)=>o?.t==='bed'&&o.g>=1&&board[i].g<1).length;
  const harvest=ready?' '+ready+' bed'+(ready===1?'':'s')+' became mature.':'';
  // A long advance may grow crops in daylight and lose power at night.
  // Report both outcomes, rather than letting growth hide the interruption.
  const outage=water.wet.size&&next.stalled?' Circulation off for '+next.stalled+' of '+advanceHours+(advanceHours===1?' hour.':' hours.'):'';
  commit(next.layout,message+harvest+outage+warning,next.next);return;
 }
 const {layout,outcome,growing}=previewCreativeGrowth(board,habitats.creative);if(!growing){notice(outcome);return;}commit(layout,outcome);};
$('next-harvest').onclick=()=>{
 if(mode!=='steward'||watch||document.body.classList.contains('guided'))return;
 const water=loops(board),result=sim.nextHarvestOutlook(board,water,farm,habitats.steward);
 if(!result)return;
 const restoreFocus=document.activeElement===$('next-harvest');
 const span=result.hours+(result.hours===1?' hour':' hours');
 commit(result.layout,'Advanced '+span+' to harvest. '+result.ready+' bed'+(result.ready===1?'':'s')+' became mature.'+
  (result.stalled?' Circulation off for '+result.stalled+' of '+span+'.':''),result.next);
 if(restoreFocus)$('harvest-all').focus({preventScroll:true});
};
$('clock-step').onchange=()=>{
 const hours=Number($('clock-step').value);
 if(mode!=='steward'||watch||!clockSteps.includes(hours)||hours===advanceHours){$('clock-step').value=String(advanceHours);return;}
 advanceHours=hours;saveSettings({advanceHours});refresh();
};
const viewToggle=$('showcase');
function setShowcase(on){
 showcase=watch&&on;if(!showcase&&mode==='steward')light=(farm.hour-6)*Math.PI/12;
 viewToggle.textContent=showcase?'My greenhouse':'Visit the overlook';
 soundtrack.setHabitat(showcase?'mountain':habitats[mode]);
 S.setAttribute('aria-label',showcase?'Example greenhouse with grown plants and swimming fish':'Playable greenhouse floor plan');
 svg();
}
viewToggle.onclick=()=>setShowcase(!showcase);
$('watch').onclick=()=>{if(tool==='move'){tool='inspect';variant='';}watch=!watch;document.body.classList.toggle('watching',watch);setPreview(null);viewToggle.hidden=!watch;window.sunwellTerraceView?.setWatching(watch);if(!watch&&showcase)setShowcase(false);refresh();$('watch').setAttribute('aria-pressed',String(watch));$('watch').setAttribute('aria-label',watch?'Back to building':'Watch greenhouse');$('watch').title=$('watch').getAttribute('aria-label');};
function tendAll(action,button,expectedMode='steward'){
 if(mode!==expectedMode||watch||document.body.classList.contains('guided'))return;
 const result=sim.tendMatureBeds(board,farm,action);
 if(!result.count)return;
 const restoreFocus=document.activeElement===button;
 const beds=result.count+' mature bed'+(result.count===1?'':'s');
 commit(result.layout,action==='harvest'?'Harvested '+beds+'.':'Collected seeds from '+beds+'; '+result.count+' spare packet'+(result.count===1?'':'s')+' banked.',mode==='steward'?result.next:farm);
 if(restoreFocus)$('grow').focus({preventScroll:true});
}
$('harvest-all').onclick=()=>tendAll('harvest',$('harvest-all'));
$('seeds-all').onclick=()=>tendAll('seeds',$('seeds-all'));
$('creative-harvest-all').onclick=()=>tendAll('harvest',$('creative-harvest-all'),'creative');
const motion=$('motion');
function renderMotion(){
 document.body.classList.toggle('paused',paused);
 motion.setAttribute('aria-pressed',String(paused));
 motion.setAttribute('aria-label',paused?'Resume scenery':'Pause scenery');
 motion.title=motion.getAttribute('aria-label');
}
motion.onclick=()=>{paused=!paused;renderMotion();saveSettings({paused});};
renderMotion();
const soundtrack=window.sunwellSoundtrack.createSoundtrack({
 media:[$('score'),$('score-next')], button:$('music'), habitat:habitats[mode],
 report:notice
});
const reduced=matchMedia('(prefers-reduced-motion: reduce)');let last=performance.now();
setInterval(()=>{const now=performance.now(),dt=Math.min(1000,now-last);last=now;
 if(paused||document.hidden||reduced.matches||(mode==='steward'&&!showcase))return;
 light+=dt/29000;tint();
},240);
palette();toolUI();
window.sunwellTutorial?.initialize({
 hasSave,isValidLayout:valid,isCreative:()=>mode==='creative',hasLayoutConflict:()=>layoutConflict(storeKey),refreshWorkbench:fieldStatus,
 reset(snapshot,{requireSave=false}={}){
  if(mode!=='creative'||(requireSave&&!valid(snapshot)))return false;
  const next=valid(snapshot)?snapshot.slice():Array(W*H).fill(null);
  if(requireSave&&!write(storeKey,next,false))return false;
  // A fresh guide must start with the default part, not the previously armed variant.
  board=next;undo=[];selected=-1;focus=0;tool='inspect';variant='';previewTile=null;
  if(!requireSave)save();else currentSnapshot=JSON.stringify(board);
  refresh();
  return true;
 },
 choose(t){$('palette').querySelector('[data-tool="'+t+'"]')?.click()}
});
refresh();
}
})();
