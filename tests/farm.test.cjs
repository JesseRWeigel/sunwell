const {test}=require('node:test');
const assert=require('node:assert/strict');
const g=require('../dist/greenhouse.js'),s=require('../dist/systems.js');
function make({fish='goldfish',filter='clay',bed='lettuce',battery=false,lamps=0}={}){
 const a=Array(40).fill(null);
 for(const [i,t,v] of [[9,'tank',fish],[10,'pipe','copper'],[17,'bed',bed],[18,'filter',filter],[13,'solar','silicon']])a[i]=g.item(t,v);
 if(battery)a[14]=g.item('battery','starter');
 for(let j=0;j<lamps;j++)a[24+j]=g.item('lamp','amber');
 return a;
}
test('a basic 2×2 loop powers and grows lettuce, but opening a pipe leaves the bed dry',()=>{
 const a=make(), state=s.fresh(), working=g.loops(a);
 assert.equal(s.budget(a,working,state).nutrients,6);
 assert.equal(s.advance(a,working,state,'mountain').layout[17].g,.30);
 a[10]=null;
 assert.equal(s.advance(a,g.loops(a),state,'mountain').layout[17].g,0);
});
test('waste overload and crop demand reduce growth; a stronger filter helps',()=>{
 const a=make({fish:'trout',bed:'tomato'}), state=s.fresh();
 let b=s.budget(a,g.loops(a),state);
 assert.equal(b.waste,12);assert.equal(b.filter,8);assert.equal(b.nutrients,8);
 assert.equal(b.tileStats.get(17).factor,8/12);
 a[18]=g.item('filter','moving');
 b=s.budget(a,g.loops(a),state);
 assert.equal(b.nutrients,12);assert.equal(b.tileStats.get(17).factor,1);
 a[9]=g.item('tank','goldfish');
 b=s.budget(a,g.loops(a),state);
 assert.equal(b.tileStats.get(17).factor,.75);
});
test('disconnected loop cannot borrow a neighboring loop’s unused capacity',()=>{
 const a=make({fish:'trout'});
 for(const [i,t,v] of [[15,'tank','goldfish'],[14,'pipe','copper'],[22,'filter','moving'],[23,'bed','lettuce']])a[i]=g.item(t,v);
 const b=s.budget(a,g.loops(a),s.fresh());
 assert.equal(b.tileStats.get(17).room,8);
 assert.equal(b.tileStats.get(23).room,16);
 assert.equal(b.filter,24);assert.equal(b.waste,18);
});
test('daylight charges the battery; 120 Wh runs a 20 W pump six hours',()=>{
 const a=make({battery:true}),water=g.loops(a);
 let state=s.advance(a,water,s.fresh(),'mountain',6).next;
 assert.equal(state.charge,280);
 state={...state,hour:18,charge:120};
 let stepped=s.advance(a,water,state,'mountain');
 assert.equal(stepped.next.charge,0);assert.equal(stepped.stalled,0);
 assert.equal(s.advance(a,water,stepped.next,'mountain').stalled,6);
 assert.equal(stepped.next.achieved.night,undefined);
});
test('lanterns do not consume a battery too low for the pump; a full night unlocks next parts',()=>{
 const a=make({battery:true,lamps:1}),water=g.loops(a);
 let state={...s.fresh(),hour:18,charge:5};
 let b=s.budget(a,water,state);
 assert.equal(b.lampsOn,false);assert.equal(b.nextCharge,5);
 a[24]=null;
 const {next}=s.advance(a,water,{...state,charge:280},'mountain',12);
 assert.equal(next.achieved.night,true);
 assert.equal(next.charge,40);assert.equal(next.hour,6);
});
test('habitats alter light and applicable species, not construction',()=>{
 const a=make({fish:'tilapia'}),water=g.loops(a),f=s.fresh();
 const coast=s.budget(a,water,f,'coast'), mountain=s.budget(a,water,f,'mountain');
 assert.equal(coast.solar,100);assert.equal(mountain.solar,85);
 assert.ok(coast.tileStats.get(17).factor>mountain.tileStats.get(17).factor);
 assert.equal(g.energy(g.starter()),3);
});
test('overnight outlook matches the real timeline and does not change the farm',()=>{
 const a=make({battery:true}),state={...s.fresh(),hour:18,charge:280},water=g.loops(a);
 const before=structuredClone({a,state});
 assert.deepEqual(s.overnightOutlook(a,water,state,'mountain'),{current:true,hours:12,powered:12,dawnCharge:40});
 assert.deepEqual({a,state},before);
 a[24]=g.item('lamp','amber');
 assert.deepEqual(s.overnightOutlook(a,water,state,'mountain'),{current:true,hours:12,powered:11,dawnCharge:0});
 const played=s.advance(a,water,state,'mountain',12);
 assert.equal(played.next.charge,0);
 assert.equal(played.next.achieved.night,undefined);
});
test('daylight recharge, partial nights, and unconnected loops are represented honestly',()=>{
 const a=make({battery:true}),water=g.loops(a);
 assert.deepEqual(s.overnightOutlook(a,water,{...s.fresh(),hour:17},'mountain'),{current:false,hours:12,powered:3,dawnCharge:5});
 assert.deepEqual(s.overnightOutlook(a,water,{...s.fresh(),hour:17},'coast'),{current:false,hours:12,powered:4,dawnCharge:0});
 assert.deepEqual(s.overnightOutlook(a,water,{...s.fresh(),hour:4,charge:20},'coast'),{current:true,hours:2,powered:1,dawnCharge:0});
 a[10]=null;
 assert.equal(s.overnightOutlook(a,g.loops(a),s.fresh(),'mountain'),null);
});
function expandedGreenhouse(columns){
 const a=Array(40).fill(null);
 for(let y=0;y<5;y++)for(let x=0;x<columns;x++)a[g.key(x,y)]=g.item('pipe','copper');
 if(columns)for(const [i,t,v] of [[0,'tank','goldfish'],[1,'filter','clay'],[8,'bed','lettuce']])a[i]=g.item(t,v);
 for(const [i,t,v] of [[30,'tank','goldfish'],[31,'pipe','copper'],[38,'bed','lettuce'],[39,'filter','clay'],[37,'solar','silicon']])a[i]=g.item(t,v);
 return a;
}
test('dense disconnected pipes cannot starve an independent aquaponics loop',()=>{
 for(const columns of [0,4,5]){
   const a=expandedGreenhouse(columns),water=g.loops(a);
   assert.equal(water.groups.length,columns?2:1,`west block width ${columns}`);
   const {layout}=s.advance(a,water,s.fresh(),'mountain');
   assert.equal(layout[38].g,.30);
   if(columns)assert.equal(layout[8].g,.30);
 }
});
test('on a dense board an actual open return remains dry and an intact one still runs',()=>{
 const a=expandedGreenhouse(5);a[31]=null;
 const water=g.loops(a);
 assert.equal(water.groups.length,1);
 assert.equal(water.wet.has(38),false);
 const {layout}=s.advance(a,water,s.fresh(),'mountain');
 assert.equal(layout[38].g,0);
 assert.equal(layout[8].g,.30);
});

test('inspection distinguishes loss of power from a broken return and locates local growth limits',()=>{
 const a=make(),f=s.fresh();
 const condition=(board,tile,state=f,habitat='mountain')=>{
  const b=s.budget(board,g.loops(board),state,habitat);
  return s.loopConditions(b.tileStats.get(tile),b.pumpOn);
 };
 assert.deepEqual(condition(a,9),['Balanced loop.']);
 assert.match(condition(a,9,{...f,hour:18})[0],/closed, but the pump is off/);
 const broken=a.slice();broken[10]=null;
 assert.match(condition(broken,9)[0],/No filtered return loop/);
 const warm=make({fish:'trout',bed:'tomato'});
 assert.match(condition(warm,9,f,'coast').join(' '),/Fish waste exceeds.*temperature slows/);
 assert.match(condition(make({bed:'tomato'}),9)[0],/Not enough nutrients/);
});

test('six-hour preview counts distinct growing beds and reports the battery at the end',()=>{
 const board=make({battery:true}), farm={...s.fresh(),hour:16,charge:0}, water=g.loops(board);
 const before=structuredClone({board,farm});
 const {layout,next,stalled}=s.advance(board,water,farm,'mountain',6);
 const summary=g.describeAdvance(board,{layout,next,stalled});
 assert.equal(summary,'Next 6 hours: 1 bed grows · 50 Wh left in storage.');
 assert.deepEqual({board,farm},before);
 board[17]={...board[17],g:1};
 const mature=s.advance(board,g.loops(board),{...farm,hour:18},'mountain',6);
 assert.equal(g.describeAdvance(board,mature),'Next 6 hours: no crops grow · circulation off for 6 of 6 hours · 0 Wh left in storage.');
});

test('reselecting a built part compares its type and variant, not crop growth',()=>{
 const lettuce=g.item('bed','lettuce',.8);
 assert.equal(g.samePart(lettuce,'bed','lettuce'),true);
 assert.equal(g.samePart(lettuce,'bed','basil'),false);
 assert.equal(g.samePart(g.item('pipe','glass'),'solar','glass'),false);
 assert.equal(g.samePart(null,'bed','lettuce'),false);
});
test('crop status reports maturity only when harvest is available',()=>{
 assert.equal(g.cropStatus(.57),'57% grown');
 assert.equal(g.cropStatus(.997),'99% grown');
 assert.equal(g.cropStatus(1),'Mature and ready to harvest');
});

test('nighttime power guidance distinguishes missing, empty and low batteries',()=>{
 const state={...s.fresh(),hour:1};
 for(const [battery,charge,label] of [[false,0,'battery needed'],[true,0,'battery empty'],[true,10,'low battery charge']]){
  const board=make({battery}),b=s.budget(board,g.loops(board),{...state,charge});
  assert.equal(b.pumpOn,false);
  assert.equal(s.nightPumpWarning(b).label,label);
 }
});

test('adjacent wet tiles do not imply a flowing connection',()=>{
 const a=Array(40).fill(null);
 for(const [i,t,v] of [[0,'pipe','copper'],[1,'tank','goldfish'],[2,'tank','trout'],[3,'pipe','blue'],[8,'filter','clay'],[9,'bed','lettuce'],[10,'bed','basil'],[11,'filter','moving']])a[i]=g.item(t,v);
 const {wet,links,groups}=g.loops(a);
 assert.equal(groups.length,2);
 assert.deepEqual([...wet].sort((a,b)=>a-b),[0,1,2,3,8,9,10,11]);
 assert.equal(links.get(1).has(2),false);
 assert.equal(links.get(9).has(10),false);
 for(const [i,j] of [[0,1],[0,8],[1,9],[8,9],[2,3],[2,10],[3,11],[10,11]]){
  assert.equal(links.get(i).has(j),true);
  assert.equal(links.get(j).has(i),true);
 }
});

test('Steward reports a disconnected fish tank even when the first loop works',()=>{
 const fs=require('node:fs'), vm=require('node:vm');
 const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=source.slice(source.indexOf('function fieldStatus(){'),source.indexOf('function setMode(next)'));
 const board=make(), nodes=new Map();
 const $=id=>{
  if(!nodes.has(id))nodes.set(id,{id,setAttribute(){},removeAttribute(){},classList:{toggle(){}}});
  return nodes.get(id);
 };
 const render=()=>{
  vm.runInNewContext(fn+'\nfieldStatus()',{
   $, mode:'steward', watch:false, board, farm:s.fresh(), advanceHours:6, habitats:{steward:'mountain'},
   sim:s, loops:g.loops, describeAdvance:g.describeAdvance, forecast:$('farm-forecast'),
   document:{body:{classList:{contains:()=>false}},querySelector:()=>$('over')}
  });
  return $('farm-hint').textContent;
 };
 assert.match(render(),/loop is balanced/);
 board[30]=g.item('tank','goldfish');
 assert.match(render(),/Some fish tanks are not connected/);
 board[38]=g.item('bed','lettuce');
 assert.match(render(),/Some tanks and beds are not connected/);
 board[30]=null;
 assert.match(render(),/Some beds are not connected/);
 board[30]=g.item('tank','goldfish');
 board[31]=g.item('pipe','copper');
 board[39]=g.item('filter','clay');
 assert.match(render(),/loop is balanced/);
 board[20]=g.item('filter','moving');
 assert.match(render(),/Some filters are not connected/);
});

test('Steward workbench describes habitat-related growth limits before recommending time advancement',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=source.slice(source.indexOf('function fieldStatus(){'),source.indexOf('function setMode(next)'));
 const board=make({fish:'tilapia',filter:'moving'}),nodes=new Map();
 const $=id=>{
  if(!nodes.has(id))nodes.set(id,{id,setAttribute(){},removeAttribute(){},classList:{toggle(){}}});
  return nodes.get(id);
 };
 const render=(habitat)=>{
  vm.runInNewContext(fn+'\nfieldStatus()',{
   $,mode:'steward',watch:false,board,farm:s.fresh(),advanceHours:6,habitats:{steward:habitat},
   sim:s,loops:g.loops,describeAdvance:g.describeAdvance,forecast:$('farm-forecast'),
   document:{body:{classList:{contains:()=>false}},querySelector:()=>$('over')}
  });
  return $('farm-hint').textContent;
 };
 assert.equal(s.budget(board,g.loops(board),s.fresh(),'mountain').tileStats.get(17).factor,.8);
 assert.match(render('mountain'),/temperature.*slows.*growth/i);
 assert.match(render('coast'),/loop is balanced/);
 board[30]=g.item('tank','goldfish');
 assert.match(render('mountain'),/not connected/,'an incomplete loop is more actionable');
 board[30]=null;board[18]=g.item('filter','clay');
 assert.match(render('mountain'),/more fish waste/,'waste overload takes priority');
});

test('a compact eastern return still circulates when joined by a branch to dense western plumbing',()=>{
 const board=expandedGreenhouse(5);
 board[29]=g.item('pipe','copper'); // Joins the two systems without closing another return.
 const water=g.loops(board);
 assert.equal(water.groups.length,2);
 assert.equal(water.wet.has(29),false,'the bridge itself is not a return');
 assert.deepEqual([...water.links.get(30)].sort((a,b)=>a-b),[31,38]);
 assert.equal(water.wet.has(38),true);
 assert.equal(s.advance(board,water,s.fresh(),'mountain').layout[38].g,.30);
 assert.equal(s.advance(board,water,s.fresh(),'mountain').layout[8].g,.30);
 const opened=board.slice();opened[31]=null;
 const dry=g.loops(opened);
 assert.equal(dry.groups.length,1);
 assert.equal(dry.wet.has(38),false);
 assert.equal(s.advance(opened,dry,s.fresh(),'mountain').layout[38].g,0);
});

test('the compact fallback also finds six- and eight-tile returns beside dense plumbing',()=>{
 for(const height of [3,4]){
  const board=expandedGreenhouse(5);
  for(let y=5-height;y<5;y++)for(const x of [6,7])board[g.key(x,y)]=g.item('pipe','copper');
  const tank=g.key(6,5-height);
  board[tank]=g.item('tank','goldfish');
  board[38]=g.item('bed','lettuce');
  board[39]=g.item('filter','clay');
  board[29]=g.item('pipe','copper');
  const water=g.loops(board);
  assert.equal(water.groups.length,2,'height '+height);
  assert.equal(water.wet.has(tank),true);
  assert.equal(water.wet.has(38),true);
  assert.equal(s.advance(board,water,s.fresh(),'mountain').layout[38].g,.30);
 }
});

test('power readout distinguishes battery, solar, curtailed and unserved demand without changing the farm',()=>{
 const a=make({battery:true,lamps:1}),water=g.loops(a);
 const show=(hour,charge)=>s.powerSummary(s.budget(a,water,{...s.fresh(),hour,charge}));
 assert.equal(show(8,0),'20 of 20 W supplied · solar 85 W · charging 65 W');
 assert.equal(show(18,280),'26 of 26 W supplied · battery 26 W');
 assert.equal(show(18,20),'20 of 26 W supplied · battery 20 W · lamps off');
 assert.equal(show(18,5),'0 of 26 W supplied · pump and lamps off');
 assert.equal(show(8,280),'20 of 20 W supplied · solar 85 W');
 assert.equal(s.powerSummary(s.budget(Array(40).fill(null),g.loops([]),s.fresh())),'No equipment drawing power');
});

test('a disconnected filter cannot balance a working loop and inspection says why',()=>{
 const a=make({fish:'trout'});a[19]=g.item('filter','moving');
 const b=s.budget(a,g.loops(a),s.fresh());
 assert.equal(b.tileStats.get(9).room,8);
 assert.equal(b.tileStats.has(19),false);
 assert.match(s.loopConditions(b.tileStats.get(9),b.pumpOn)[0],/closed return path/);
});

test('creative crop growth follows the selected habitat for tilapia and trout',()=>{
 const warm=make({fish:'tilapia'});
 assert.ok(Math.abs(g.mature(warm,'mountain')[17].g-.24)<1e-9);
 assert.ok(Math.abs(g.mature(warm,'coast')[17].g-.30)<1e-9);
 const cool=make({fish:'trout',filter:'moving'});
 assert.ok(Math.abs(g.mature(cool,'mountain')[17].g-.30)<1e-9);
 assert.ok(Math.abs(g.mature(cool,'coast')[17].g-.24)<1e-9);
});
test('creative trout gets the moving-bed benefit anywhere on its actual return path',()=>{
 const a=Array(40).fill(null);
 // Both directions encounter a clay filter after the moving-bed filter.
 for(const [i,t,v] of [[0,'tank','trout'],[1,'filter','clay'],[2,'pipe','copper'],
 [10,'bed','lettuce'],[18,'filter','moving'],[17,'pipe','copper'],[16,'pipe','copper'],[8,'filter','clay'],[7,'solar','silicon']])a[i]=g.item(t,v);
 assert.ok(Math.abs(g.mature(a,'mountain')[10].g-.30)<1e-9);
 a[18]=g.item('pipe','copper');
 a[19]=g.item('filter','moving'); // branch, not a filtered return
 assert.ok(Math.abs(g.mature(a,'mountain')[10].g-.18)<1e-9);
});

test('crop journal counts harvest and seed collection independently without retroactive claims',()=>{
 const legacy={...s.fresh(),achieved:{harvest:true},journal:undefined};
 assert.deepEqual(s.readCropJournal(legacy.journal),{});
 const first=s.recordCrop(legacy,'basil','harvest'),second=s.recordCrop(first,'basil','seeds');
 const third=s.recordCrop(second,'lettuce','harvest');
 assert.deepEqual(third.journal,{lettuce:{harvest:1,seeds:0},basil:{harvest:1,seeds:1}});
 assert.equal(third.achieved.harvest,true);
 assert.deepEqual(first.journal,{basil:{harvest:1,seeds:0}});
 assert.equal(legacy.journal,undefined);
 assert.equal(s.recordCrop(s.fresh(),'basil','seeds').achieved.harvest,undefined);
 assert.match(s.cropJournalSummary(third.journal),/Basil: 1 harvest, 1 seed collection/);
 assert.deepEqual(s.readCropJournal({invalid:{harvest:99},basil:{harvest:-1,seeds:2},tomato:{harvest:2.5,seeds:'4'}}),{basil:{harvest:0,seeds:2}});
 const a=make(), advanced=s.advance(a,g.loops(a),third,'mountain');
 assert.deepEqual(advanced.next.journal,third.journal);
});

test('nursery starts and collectible seed packets allow recovery and expansion without historical seed grants',()=>{
 const board=Array(40).fill(null),legacy={...s.fresh(),seedBank:undefined,achieved:{harvest:true},journal:{lettuce:{harvest:5,seeds:3}}};
 assert.deepEqual(s.readSeedBank(legacy.seedBank),{});
 assert.equal(s.seedAvailability(board,legacy,'lettuce').source,'nursery');
 assert.equal(s.plantCrop(board,legacy,'lettuce'),legacy);
 board[17]=g.item('bed','lettuce',1);
 assert.equal(s.plantCrop(board,legacy,'lettuce'),null);
 const harvest=s.recordCrop(legacy,'lettuce','harvest');
 assert.deepEqual(harvest.seedBank,{});
 const seeds=s.recordCrop(legacy,'lettuce','seeds');
 assert.deepEqual(seeds.seedBank,{lettuce:1});
 assert.equal(seeds.journal.lettuce.seeds,4);
 const planted=s.plantCrop(board,seeds,'lettuce');
 assert.deepEqual(planted.seedBank,{});
 assert.deepEqual(seeds.seedBank,{lettuce:1}); // undo snapshots stay intact
 assert.equal(s.plantCrop(board,planted,'lettuce'),null);
 assert.equal(s.plantCrop(board,planted,'basil'),planted);
 board[17]=null;
 assert.equal(s.plantCrop(board,planted,'lettuce'),planted);
 assert.equal(s.plantCrop(board,planted,'not-a-crop'),null);
 assert.deepEqual(s.readSeedBank({lettuce:2,basil:-1,tomato:2.5,flower:'1',invalid:7}),{lettuce:2});
 assert.match(s.seedBankSummary(seeds),/Lettuce: 1/);
});

test('supplemental lights make an actual local night growth difference with pump priority',()=>{
 const a=make({battery:true}),state={...s.fresh(),hour:18,charge:280};
 const project=(board,charge=280,hour=18)=>s.advance(board,g.loops(board),{...state,charge,hour},'mountain',1);
 assert.ok(Math.abs(project(a).layout[17].g-.025)<1e-9);
 a[24]=g.item('lamp','amber'); // two tile steps
 assert.ok(Math.abs(project(a).layout[17].g-.05)<1e-9);
 assert.equal(project(a).next.charge,254);
 a[25]=g.item('lamp','jade');
 assert.ok(Math.abs(project(a).layout[17].g-.05)<1e-9);
 assert.equal(project(a).next.charge,248);
 assert.ok(Math.abs(project(a,20).layout[17].g-.025)<1e-9);
 assert.equal(project(a,20).next.charge,0);
 assert.equal(project(a,19).layout[17].g,0);
 a[24]=null;a[25]=null;a[39]=g.item('lamp','amber');
 assert.ok(Math.abs(project(a).layout[17].g-.025)<1e-9);
 assert.ok(Math.abs(project(a,280,8).layout[17].g-.05)<1e-9);
 const wrap=Array(40).fill(null);wrap[7]=g.item('lamp','amber');
 assert.equal(s.cropLight(wrap,8,true,true).factor,.5);
 assert.equal(s.cropLight(wrap,15,true,true).factor,1);
});

test('light stocking can relieve overload but lowers crop nutrient supply, with the same pump',()=>{
 const a=make({fish:'trout',bed:'tomato'}),state=s.fresh();
 const before=s.budget(a,g.loops(a),state);
 assert.equal(before.waste,12);assert.equal(before.tileStats.get(17).factor,8/12);
 a[9]={...a[9],stock:'light'};
 const after=s.budget(a,g.loops(a),state);
 assert.equal(after.waste,6);assert.equal(after.nutrients,6);assert.equal(after.pump,before.pump);
 assert.equal(after.tileStats.get(17).factor,.75);
 a[17]=g.item('bed','lettuce');
 assert.equal(s.budget(a,g.loops(a),state).tileStats.get(17).factor,1);
 a[9]={...a[9],stock:'standard'};
 assert.equal(s.budget(a,g.loops(a),state).tileStats.get(17).factor,8/12);
 assert.equal(s.stockDensity({stock:'bogus'}),1);
});

test('advance feedback distinguishes mature beds from immature beds outside a working loop',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const handler=src.slice(src.indexOf("$('grow').onclick"),src.indexOf('const viewToggle='));
 const board=make(),grow={},jump={},clock={};
 let result;
 const run=()=>{
  vm.runInNewContext(handler+'\n$("grow").onclick();',{
   $:id=>id==='grow'?grow:id==='next-harvest'?jump:clock, mode:'steward',board,farm:s.fresh(),habitats:{steward:'mountain'},advanceHours:6,sim:s,loops:g.loops,
   commit:(layout,message,next)=>{result={layout,message,next};}
  });
  return result;
 };
 board[17].g=1;
 assert.match(run().message,/No crops needed growth/);
 board[38]=g.item('bed','lettuce');
 const blocked=run();
 assert.equal(blocked.layout[38].g,0);
 assert.match(blocked.message,/immature.*not connected/i);
 board[17].g=0;
 const mixed=run();
 assert.ok(mixed.layout[17].g>0);
 assert.equal(mixed.layout[38].g,0);
 assert.match(mixed.message,/Connected crops grew.*immature.*not connected/i);
});

test('Steward crop inspector previews this bed’s next six hours using the same farm clock and power budget',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=src.slice(src.indexOf('function detail(){'),src.indexOf('function refresh(){'));
 const board=make({battery:true});
 board[17].g=.5;
 const farm={...s.fresh(),hour:18,charge:120};
 const before=structuredClone({board,farm});
 const nodes=new Map();
 const $=id=>{
  if(!nodes.has(id))nodes.set(id,{querySelectorAll:()=>[],append(){}});
  return nodes.get(id);
 };
 let info;
 const inspect=(habitat='mountain',mode='steward',selected=17)=>{
  info=null;
  vm.runInNewContext(fn+'\ndetail()',{
   $,board,farm,mode,selected,habitats:{steward:habitat,creative:habitat},sim:s,loops:g.loops,energy:g.energy,mature:g.mature,
   advanceHours:6,cropStatus:g.cropStatus,watery:o=>['tank','pipe','filter','bed'].includes(o.t),
   renderInspectShortcut(){},data:{bed:{lettuce:['Lettuce','Quick greens']}},
   listStats:lines=>{info=Array.from(lines);return {};},
   document:{createElement:()=>({})}
  });
  return info;
 };
 assert.match(inspect().join(' '),/Next 6 hours: 50% grown → 65% grown/);
 assert.match(inspect().join(' '),/Harvest forecast with this layout: Day 2 · 13:00 \(in 19 hours\)/);
 assert.deepEqual({board,farm},before);
 board[24]=g.item('lamp','amber');
 assert.match(inspect().join(' '),/Next 6 hours: 50% grown → 70% grown/); // four lit hours; remaining charge cannot run the pump
 farm.charge=19;
 assert.match(inspect().join(' '),/Next 6 hours: no growth/);
 farm.charge=280;board[17].g=.95;
 assert.match(inspect().join(' '),/Next 6 hours: ready to harvest/);
 board[10]=null;
 assert.match(inspect().join(' '),/Next 6 hours: no growth/);
 assert.match(inspect().join(' '),/Harvest forecast with this layout: no growth expected over the next 7 days/);
 assert.doesNotMatch(inspect('mountain','creative').join(' '),/Next 6 hours|Harvest forecast/);
});

test('balanced Stewardship guidance teaches harvesting and the next overnight milestone',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=source.slice(source.indexOf('function fieldStatus(){'),source.indexOf('function setMode(next)'));
 const board=make(),nodes=new Map();
 const $=id=>{
  if(!nodes.has(id))nodes.set(id,{id,setAttribute(){},removeAttribute(){},classList:{toggle(){}}});
  return nodes.get(id);
 };
 const render=(farm)=>{
  vm.runInNewContext(fn+'\nfieldStatus()',{
   $,mode:'steward',watch:false,board,farm,advanceHours:6,habitats:{steward:'mountain'},
   sim:s,loops:g.loops,describeAdvance:g.describeAdvance,forecast:$('farm-forecast'),
   document:{body:{classList:{contains:()=>false}},querySelector:()=>$('over')}
  });
  return $('farm-hint').textContent;
 };
 const fresh={...s.fresh(),achieved:{loop:true}};
 assert.match(render(fresh),/advance time.*mature/i);
 board[17].g=1;
 assert.match(render(fresh),/inspect.*harvest.*seed/i);
 const harvested={...fresh,achieved:{loop:true,harvest:true}};
 board[17].g=0;
 assert.match(render(harvested),/add.*battery/i);
 board[14]=g.item('battery','starter');
 assert.match(render(harvested),/advance time.*overnight/i);
 // At midnight, remaining hours may forecast healthy circulation while the
 // six elapsed hours were not all powered. This night cannot unlock the part.
 const interrupted={...harvested,hour:0,charge:280,nightHours:2};
 render(interrupted);
 assert.match($('farm-outlook').textContent,/Until dawn: 6 of 6 hours/);
 assert.match($('farm-goal').textContent,/2 of 6 elapsed night hours powered.*next dusk/i);
 assert.equal(s.advance(board,g.loops(board),interrupted,'mountain',6).next.achieved.night,undefined);
 const uninterrupted={...interrupted,nightHours:6};
 render(uninterrupted);
 assert.match($('farm-goal').textContent,/6 of 6 elapsed night hours powered/i);
 assert.doesNotMatch($('farm-goal').textContent,/next dusk/i);
 assert.equal(s.advance(board,g.loops(board),uninterrupted,'mountain',6).next.achieved.night,true);
 // At dusk the previous night's counter has not been reset by Advance yet.
 render({...interrupted,hour:18,nightHours:10});
 assert.doesNotMatch($('farm-goal').textContent,/10 of|next dusk/i);
 render({...uninterrupted,achieved:{...uninterrupted.achieved,night:true}});
 assert.doesNotMatch($('farm-goal').textContent,/elapsed night hours/i);
 board[13]=g.item('solar','glass');
 board[15]=g.item('tank','goldfish');
 // An actual disconnected tank is more pressing than milestone advice.
 assert.match(render(harvested),/not connected/i);
 board[15]=null;
 board[24]=g.item('lamp','amber');board[25]=g.item('lamp','jade');
 assert.match(render(harvested),/more storage|reduce.*load|more solar/i);
 assert.match(render({...harvested,achieved:{loop:true,harvest:true,night:true}}),/loop is balanced/i);
});

test('Steward lantern inspector compares real next-step crop growth and battery charge with and without that lantern',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=src.slice(src.indexOf('function detail(){'),src.indexOf('function refresh(){'));
 const board=make({battery:true,lamps:1});
 const farm={...s.fresh(),hour:18,charge:280};
 let info,children,change;
 const inspect=(selected=24,mode='steward')=>{
  children=[];change=null;
  const node={querySelectorAll:()=>[],append(el){children.push(el);}};
  vm.runInNewContext(fn+'\ndetail()',{
   $:()=>node,board,farm,mode,selected,habitats:{steward:'mountain',creative:'mountain'},sim:s,loops:g.loops,energy:g.energy,
   advanceHours:6,cropStatus:g.cropStatus,watery:o=>['tank','pipe','filter','bed'].includes(o.t),
   renderInspectShortcut(){},data:{lamp:{amber:['Amber lantern','Light'],jade:['Jade lantern','Light']}},
   listStats:lines=>{info=Array.from(lines);return {};}, document:{createElement:()=>({}),activeElement:null}, commit:(next,msg)=>{change={next,msg};}
  });
  return info.join(' ');
 };
 const before=structuredClone({board,farm});
 assert.match(inspect(),/Next 6 hours with this lantern enabled vs\. switched off: 1 bed grows more, 0 grow less/);
 assert.match(inspect(),/124 Wh enabled · 160 Wh switched off/);
 assert.deepEqual({board,farm},before);
 assert.match(inspect(),/Until dawn: 11 \/ 12 hours of circulation enabled · 12 \/ 12 hours switched off/);
 let button=children.find(el=>el.className==='crop');
 assert.equal(button.textContent,'Switch lantern off');button.onclick();
 assert.equal(change.next[24].enabled,false);
 assert.equal(change.next[24].t,'lamp');
 assert.deepEqual({board,farm},before);
 board[24]=change.next[24];
 assert.match(inspect(),/Switched off · no electricity drawn/);
 button=children.find(el=>el.className==='crop');
 assert.equal(button.textContent,'Enable night light');button.onclick();
 assert.equal(change.next[24].enabled,true);
 board[24]=change.next[24];
 // Doubled coverage cannot benefit the same bed twice, and still consumes charge.
 board[25]=g.item('lamp','jade');
 assert.match(inspect(),/0 beds grow more, 0 grow less/);
 assert.match(inspect(),/88 Wh enabled · 124 Wh switched off/);
 // This second lantern tips the pump into an outage and hurts the bed.
 farm.charge=156;
 assert.match(inspect(),/0 beds grow more, 1 grows less/);
 farm.hour=8;
 assert.match(inspect(),/0 beds grow more, 0 grow less/);
 assert.match(inspect(),/280 Wh enabled · 280 Wh switched off/);
 assert.doesNotMatch(inspect(24,'creative'),/Next 6 hours/);
 assert.equal(children.some(el=>el.className==='crop'),false);
});

test('Steward tank inspector previews the consequences of stocking changes before committing',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=src.slice(src.indexOf('function detail(){'),src.indexOf('function refresh(){'));
 const board=make({fish:'trout',bed:'tomato'}),farm=s.fresh();
 const inspect=(mode='steward')=>{
  const children=[];let lines,change;
  const box={querySelectorAll:()=>[],append(el){children.push(el);}};
  vm.runInNewContext(fn+'\ndetail()',{
   $:()=>box,board,farm,mode,selected:9,habitats:{steward:'mountain',creative:'mountain'},sim:s,loops:g.loops,energy:g.energy,
   advanceHours:6,cropStatus:g.cropStatus,watery:o=>['tank','pipe','filter','bed'].includes(o.t),
   renderInspectShortcut(){},data:{tank:{trout:['Rainbow trout','Cool-water fish'],goldfish:['Goldfish','Hardy fish']}},
   listStats:info=>{lines=Array.from(info);return {};},document:{createElement:()=>({}),activeElement:null},
   commit:(next,msg,nextFarm)=>{change={next,msg,nextFarm};}
  });
  return {lines,click:()=>{children.find(el=>el.className==='crop')?.onclick();return change;}};
 };
 const original=structuredClone({board,farm});
 const preview=inspect();
 assert.match(preview.lines.join(' '),/If reduced to light stocking now: 12 → 6 waste units\/day.*8 → 6 nutrients delivered\/day/);
 assert.match(preview.lines.join(' '),/Next 6 hours with that change: 1 bed grows more, 0 grow less/);
 assert.deepEqual({board,farm},original,'preview never changes farm state');
 const applied=preview.click();
 assert.equal(applied.next[9].stock,'light');
 assert.equal(s.budget(applied.next,g.loops(applied.next),farm).tileStats.get(9).load,6);
 const previousGrowth=s.advance(board,g.loops(board),farm,'mountain',6).layout[17].g;
 const appliedGrowth=s.advance(applied.next,g.loops(applied.next),farm,'mountain',6).layout[17].g;
 assert.ok(appliedGrowth>previousGrowth);
 board[9]=applied.next[9];
 assert.match(inspect().lines.join(' '),/If returned to standard stocking now: 6 → 12 waste units\/day.*6 → 8 nutrients delivered\/day/);
 assert.match(inspect().lines.join(' '),/0 beds grow more, 1 grows less/);
 // A balanced loop can instead lose growth when reducing stocking.
 board[9]=g.item('tank','goldfish');
 assert.match(inspect().lines.join(' '),/0 beds grow more, 1 grows less/);
 board[17].g=1;
 assert.match(inspect().lines.join(' '),/0 beds grow more, 0 grow less/,'a mature crop stays mature under either stocking level');
 board[17].g=0;
 // When the pump is off these are current delivered nutrients, not potential.
 farm.hour=18;
 assert.match(inspect().lines.join(' '),/0 → 0 nutrients delivered\/day/);
 assert.match(inspect().lines.join(' '),/0 beds grow more, 0 grow less/);
 board[10]=null;
 assert.doesNotMatch(inspect().lines.join(' '),/nutrients delivered\/day|Next 6 hours with that change/);
 assert.doesNotMatch(inspect('creative').lines.join(' '),/If reduced|Next 6 hours with that change/);
});

test('Steward filter inspector shows filtration gains against extra power and actual six-hour crop outcomes',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=src.slice(src.indexOf('function detail(){'),src.indexOf('function refresh(){'));
 const board=make({fish:'trout',bed:'tomato',battery:true}),farm={...s.fresh(),achieved:{loop:true}};
 const inspect=(mode='steward')=>{
  let lines;
  const box={querySelectorAll:()=>[],append(){}};
  vm.runInNewContext(fn+'\ndetail()',{
   $:()=>box,board,farm,mode,selected:18,habitats:{steward:'mountain',creative:'mountain'},sim:s,loops:g.loops,energy:g.energy,
   advanceHours:6,watery:o=>['tank','pipe','filter','bed'].includes(o.t),renderInspectShortcut(){},
   data:{filter:{clay:['Clay media','Filter'],moving:['Moving bed','Filter']}},
   listStats:info=>{lines=Array.from(info);return {};},document:{createElement:()=>({})},
   locked:(t,v)=>mode==='steward'&&s.rules[t][v].unlock&&!farm.achieved[s.rules[t][v].unlock]
  });
  return lines.join(' ');
 };
 const original=structuredClone({board,farm});
 assert.match(inspect(),/Replacing with Moving bed: 8 → 16 filtration capacity · 34 → 42 W pump demand/);
 assert.match(inspect(),/Next 6 hours with that change: 1 bed grows more, 0 grow less · 6 → 6 hours of circulation/);
 assert.deepEqual({board,farm},original);
 // More filtration is not necessarily better: at night the pump loses an hour
 // and a lightly stocked goldfish loop gets no benefit from extra capacity.
 board[9]=g.item('tank','goldfish');board[17]=g.item('bed','lettuce');
 farm.hour=18;farm.charge=120;
 assert.match(inspect(),/Next 6 hours with that change: 0 beds grow more, 1 grows less · 6 → 4 hours of circulation/);
 board[18]=g.item('filter','moving');
 assert.match(inspect(),/Replacing with Clay media: 16 → 8 filtration capacity · 28 → 20 W pump demand/);
 assert.match(inspect(),/Next 6 hours with that change: 1 bed grows more, 0 grow less · 4 → 6 hours of circulation/);
 board[18]=g.item('filter','clay');farm.achieved={};
 assert.doesNotMatch(inspect(),/Replacing with/);
 farm.achieved={loop:true};board[10]=null;
 assert.doesNotMatch(inspect(),/Replacing with/);
 board[10]=g.item('pipe','copper');
 assert.doesNotMatch(inspect('creative'),/Replacing with/);
});

test('Steward power inspector predicts losing a panel or storage rack without changing the farm',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=src.slice(src.indexOf('function detail(){'),src.indexOf('function refresh(){'));
 const board=make({battery:true}),farm={...s.fresh(),hour:18,charge:120};
 const inspect=(selected,mode='steward')=>{
  let lines;
  const box={querySelectorAll:()=>[],append(){}};
  vm.runInNewContext(fn+'\ndetail()',{
   $:()=>box,board,farm,mode,selected,habitats:{steward:'mountain',creative:'mountain'},sim:s,loops:g.loops,energy:g.energy,
   advanceHours:6,watery:o=>['tank','pipe','filter','bed'].includes(o.t),renderInspectShortcut(){},
   data:{solar:{silicon:['Salvaged silicon','Solar']},battery:{starter:['Cell rack','Battery']}},
   listStats:info=>{lines=Array.from(info);return {};},document:{createElement:()=>({})}
  });
  return lines.join(' ');
 };
 const original=structuredClone({board,farm});
 assert.match(inspect(14),/Removing this rack now: 280 → 0 Wh capacity · 120 → 0 Wh stored/);
 assert.match(inspect(14),/Next 6 hours: 6 → 0 hours of circulation/);
 assert.match(inspect(14),/Until dawn: 6 → 0 of 12 hours of circulation/);
 assert.match(inspect(13),/Removing this panel now: 85 → 0 W daytime solar/);
 assert.match(inspect(13),/Next 6 hours: 6 → 6 hours of circulation/);
 assert.deepEqual({board,farm},original);
 farm.hour=8;farm.charge=0;
 assert.match(inspect(13),/Next 6 hours: 6 → 0 hours of circulation/);
 assert.match(inspect(13),/Tonight: 12 → 0 of 12 hours of circulation/);
 // If another rack remains, charge is preserved up to the surviving capacity.
 board[15]=g.item('battery','starter');farm.charge=400;
 assert.match(inspect(14),/560 → 280 Wh capacity · 400 → 280 Wh stored/);
 assert.doesNotMatch(inspect(14,'creative'),/Removing this rack now/);
 board[10]=null;
 assert.doesNotMatch(inspect(14),/hours of circulation/);
});

test('battery preparation forecasts and reports stored energy before a loop is built',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const field=source.slice(source.indexOf('function fieldStatus(){'),source.indexOf('function setMode(next)'));
 const grow=source.slice(source.indexOf("$('grow').onclick"),source.indexOf("const viewToggle="));
 const board=Array(40).fill(null);board[13]=g.item('solar','silicon');board[14]=g.item('battery','starter');
 const farm=s.fresh(),nodes=new Map(),messages=[];
 const $=id=>{if(!nodes.has(id))nodes.set(id,{id,setAttribute(){},removeAttribute(){},classList:{toggle(){}}});return nodes.get(id)};
 const context={$,mode:'steward',watch:false,board,farm,advanceHours:6,habitats:{steward:'mountain'},sim:s,loops:g.loops,
  describeAdvance:g.describeAdvance,forecast:$('farm-next'),document:{body:{classList:{contains:()=>false}},querySelector:()=>$('over')},
  commit(layout,msg,next){messages.push({layout,msg,next});}};
 vm.runInNewContext(field+grow+'\nfieldStatus();',context);
 assert.equal($('farm-next').hidden,false);
 assert.match($('farm-next').textContent,/No filtered return loop.*280 Wh left in storage/);
 assert.doesNotMatch($('farm-next').textContent,/circulation off/);
 $('grow').onclick();
 assert.match(messages[0].msg,/No filtered return loop.*0 → 280 Wh/);
 assert.equal(messages[0].next.charge,280);assert.equal(messages[0].next.hour,14);
 assert.equal(farm.charge,0);assert.equal(farm.hour,8);
 context.board=make({battery:true});context.board[10]=null;
 vm.runInNewContext('fieldStatus()',context);assert.match($('farm-next').textContent,/No filtered return loop.*280 Wh/);
 $('grow').onclick();assert.match(messages[1].msg,/No filtered return loop.*0 → 280 Wh/);
 context.board=make({battery:true});context.farm={...farm,hour:18};
 vm.runInNewContext('fieldStatus()',context);assert.match($('farm-next').textContent,/circulation off for 6 of 6 hours/);
 $('grow').onclick();assert.match(messages[2].msg,/Check pump power and the return loop/);
});

test('Steward identifies disconnected equipment that competes for pump power',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=source.slice(source.indexOf('function fieldStatus(){'),source.indexOf('function setMode(next)'));
 const board=make({battery:true}),farm={...s.fresh(),hour:18,charge:20};
 board[30]=g.item('tank','goldfish');
 board[20]=g.item('filter','moving');
 const nodes=new Map(),$=id=>{
  if(!nodes.has(id))nodes.set(id,{id,setAttribute(){},removeAttribute(){},classList:{toggle(){}}});
  return nodes.get(id);
 };
 function render(){
  vm.runInNewContext(fn+'\nfieldStatus()',{$,mode:'steward',watch:false,board,farm,advanceHours:6,
   habitats:{steward:'mountain'},sim:s,loops:g.loops,describeAdvance:g.describeAdvance,
   forecast:$('farm-next'),document:{body:{classList:{contains:()=>false}},querySelector:()=>$('over')}});
 }
 const b=s.budget(board,g.loops(board),farm);
 assert.equal(b.pump,48);assert.equal(b.pumpOn,false);
 assert.equal(b.unconnectedPump,28);
 render();
 assert.match($('farm-power').textContent,/28 W disconnected pump demand/);
 assert.match($('farm-hint').textContent,/28 W.*complete.*remove/i);
 board[30]=null;board[20]=null;
 render();
 assert.doesNotMatch($('farm-power').textContent,/disconnected pump demand/);
 assert.doesNotMatch($('farm-hint').textContent,/28 W/);
 assert.equal(s.budget(board,g.loops(board),farm).pumpOn,true);
 // A passive disconnected clay filter or bed does not create phantom demand.
 board[30]=g.item('filter','clay');board[20]=g.item('bed','basil');
 render();
 assert.doesNotMatch($('farm-power').textContent,/disconnected pump demand/);
 assert.match($('farm-hint').textContent,/not connected/);
 assert.equal(farm.charge,20);
});

test('Steward inspection explains the cost of each disconnected powered part before removal',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=source.slice(source.indexOf('function detail(){'),source.indexOf('function refresh(){'));
 const board=make({battery:true}),farm={...s.fresh(),hour:18,charge:120};
 board[30]=g.item('tank','goldfish');
 board[31]=g.item('filter','moving');
 function inspect(selected,mode='steward'){
  let lines;
  const box={querySelectorAll:()=>[],append(){}};
  vm.runInNewContext(fn+'\ndetail()',{
   $:()=>box,board,farm,mode,selected,habitats:{steward:'mountain',creative:'mountain'},sim:s,loops:g.loops,energy:g.energy,
   advanceHours:6,watery:o=>['tank','pipe','filter','bed'].includes(o.t),renderInspectShortcut(){},
   data:{tank:{goldfish:['Goldfish','Hardy fish']},filter:{moving:['Moving bed','Filter'],clay:['Clay media','Filter']}},
   listStats:info=>{lines=Array.from(info);return {};},document:{createElement:()=>({})},
   locked:()=>false
  });
  return lines.join(' ');
 }
 const before=structuredClone({board,farm});
 assert.match(inspect(30),/Disconnected equipment: 20 W.*Removing it: 48 → 28 W/);
 assert.match(inspect(30),/Next 6 hours: 2 → 4 hours of circulation · 24 → 8 Wh left/);
 assert.match(inspect(31),/Disconnected equipment: 8 W.*Removing it: 48 → 40 W/);
 assert.match(inspect(31),/Next 6 hours: 2 → 3 hours of circulation · 24 → 0 Wh left/);
 assert.deepEqual({board,farm},before);
 assert.doesNotMatch(inspect(30,'creative'),/Disconnected equipment/);
 board[31]=g.item('filter','clay');
 assert.doesNotMatch(inspect(31),/Disconnected equipment/);
 assert.doesNotMatch(inspect(9),/Disconnected equipment/);
 board[10]=null;
 assert.match(inspect(30),/Disconnected equipment: 20 W/);
 assert.doesNotMatch(inspect(30),/hours of circulation/);
 // A tank that cannot circulate water still drains stored power before
 // plumbing is finished. Preview the actual storage saved by removing it.
 const isolated=Array(40).fill(null);
 isolated[14]=g.item('battery','starter');
 isolated[30]=g.item('tank','goldfish');
 board.splice(0,board.length,...isolated);
 assert.match(inspect(30),/Next 6 hours: no filtered return loop · 0 → 120 Wh left in storage if removed/);
 assert.equal(farm.charge,120);
 assert.equal(board[30].t,'tank');
});

test('Steward connected part inspector previews which surviving beds lose circulation if a part is removed',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=source.slice(source.indexOf('function detail(){'),source.indexOf('function refresh(){'));
 const board=make({battery:true}),farm={...s.fresh(),hour:18,charge:120};
 for(const [i,t,v] of [[30,'tank','goldfish'],[31,'pipe','copper'],[38,'bed','lettuce'],[39,'filter','clay']])board[i]=g.item(t,v);
 function inspect(selected,mode='steward'){
  let lines;
  const box={querySelectorAll:()=>[],append(){}};
  vm.runInNewContext(fn+'\ndetail()',{
   $:()=>box,board,farm,mode,selected,habitats:{steward:'mountain',creative:'mountain'},sim:s,loops:g.loops,energy:g.energy,
   advanceHours:6,watery:o=>['tank','pipe','filter','bed'].includes(o.t),renderInspectShortcut(){},
   data:{pipe:{copper:['Copper finish','Pipe']},tank:{goldfish:['Goldfish','Fish']},filter:{clay:['Clay media','Filter']},bed:{lettuce:['Lettuce','Crop']}},listStats:info=>{lines=Array.from(info);return {};},document:{createElement:()=>({})},locked:()=>true,cropStatus:g.cropStatus
  });
  return lines.join(' ');
 }
 const before=structuredClone({board,farm});
 assert.match(inspect(10),/Removing this pipe: 1 of 2 connected beds loses its filtered return path/);
 assert.match(inspect(10),/Disconnected pump demand: 0 → 20 W/);
 assert.match(inspect(9),/Removing this tank: 1 of 2 connected beds loses its filtered return path/);
 assert.match(inspect(9),/Next 6 hours if removed: 3 → 6 hours of circulation · 0 → 0 Wh/);
 assert.match(inspect(18),/Removing this filter: 1 of 2 connected beds loses its filtered return path/);
 assert.match(inspect(17),/Removing this grow bed: no other connected beds lose their filtered return path/);
 assert.deepEqual({board,farm},before);
 assert.doesNotMatch(inspect(10,'creative'),/Removing this pipe/);
 board[31]=null;
 assert.match(inspect(10),/1 of 1 connected beds loses its filtered return path/);
 assert.match(inspect(10),/20 → 40 W/);
 board[9]=null;
 assert.doesNotMatch(inspect(10),/Removing this pipe/);
 // A second short return path permits a pipe to be removed without losing a bed.
 board[9]=g.item('tank','goldfish');
 board[8]=g.item('pipe','copper');board[16]=g.item('filter','clay');
 assert.match(inspect(10),/Removing this pipe: no connected beds lose their filtered return path/);
});

test('Stewardship can switch lanterns off without demolishing them, preserving overnight pump power',()=>{
 const a=make({battery:true,lamps:1}),state={...s.fresh(),hour:18,charge:280},water=g.loops(a);
 const original=structuredClone({a,state});
 assert.equal(s.budget(a,water,state).lamps,6,'existing and new lanterns are enabled by default');
 assert.equal(s.overnightOutlook(a,water,state,'mountain').powered,11);
 const off=a.slice();
 off[24]={...off[24],enabled:false};
 const budget=s.budget(off,water,state,'mountain');
 assert.equal(budget.lamps,0);
 assert.equal(budget.lampsOn,false);
 assert.deepEqual(budget.tileStats.get(17).light,{factor:.5,label:'Nearby lantern switched off'});
 assert.equal(s.overnightOutlook(off,water,state,'mountain').powered,12);
 const step=s.advance(off,water,state,'mountain',12);
 assert.equal(step.next.charge,40);
 assert.equal(step.next.achieved.night,true);
 assert.equal(step.layout[24].enabled,false);
 assert.deepEqual({a,state},original,'switch preview does not change the existing farm');
 off[25]=g.item('lamp','jade');
 const mixed=s.budget(off,water,state,'mountain');
 assert.equal(mixed.lamps,6,'a switched-off lantern beside an enabled one does not draw power');
 assert.equal(mixed.tileStats.get(17).light.factor,1);
 const low=s.budget(off,water,{...state,charge:20},'mountain');
 assert.equal(low.tileStats.get(17).light.label,'Nearby lantern is off');
 assert.equal(s.budget(off,water,{...state,hour:8},'mountain').tileStats.get(17).light.factor,1);
});

test('the terrace renderer lights only enabled Stewardship lanterns and keeps switched-off fixtures in view',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=src.slice(src.indexOf('function svg(){'),src.indexOf('function tint(){'));
 const board=make({battery:true,lamps:2});
 board[24]={...board[24],enabled:false};
 board[25]={...board[25],v:'jade'};
 const farm={...s.fresh(),hour:18,charge:280};
 const render=mode=>{
  let lamps,parts=[];
  const scene={querySelector:()=>null};
  vm.runInNewContext(fn+'\nsvg()',{
    mode,farm,habitats:{steward:'mountain',creative:'mountain'},
    currentBoard:()=>board,showcase:false,loops:g.loops,sim:s,energy:g.energy,
    backdrop:()=>'',window:{},stoneDetail:'',overlookTerrain:'',normalTerrain:'',
    center:i=>[i%8,Math.floor(i/8)],ellipse:()=>'',watery:o=>o&&['tank','pipe','filter','bed'].includes(o.t),
    neighbors:g.neighbors,plumbing:()=>['',''],pipeMaterials:{copper:['','','','']},
    sprite:(i,o)=>{parts.push(i);return '';},evening:points=>{lamps=Array.from(points,p=>Array.from(p));return '';},
    watch:true,S:scene,$:()=>({}),tint(){}
  });
  return {lamps,parts};
 };
 const steward=render('steward');
 assert.deepEqual(steward.lamps,[[1,3,'jade']]);
 assert.ok(steward.parts.includes(24),'disabled decoration stays rendered');
 const creative=render('creative');
 assert.deepEqual(creative.lamps,[[0,3,'amber'],[1,3,'jade']]);
});

test('harvest outlook follows the hourly farm clock across nights, storage and interrupted loops',()=>{
 const board=make(),state=s.fresh(),water=g.loops(board);
 const before=structuredClone({board,state});
 // 10 hours of daylight today, then 10 more from dawn tomorrow.
 assert.deepEqual(s.cropHarvestOutlook(board,water,state,'mountain',17),{hours:32,day:2,hour:16,grew:true});
 const forecast=s.cropHarvestOutlook(board,water,state,'mountain',17);
 assert.equal(s.advance(board,water,state,'mountain',forecast.hours).layout[17].g,1);
 assert.ok(s.advance(board,water,state,'mountain',forecast.hours-1).layout[17].g<1);
 assert.deepEqual({board,state},before);
 const stored=make({battery:true,lamps:1});
 const litWater=g.loops(stored),litState={...state,charge:280};
 const lit=s.cropHarvestOutlook(stored,litWater,litState,'mountain',17);
 assert.ok(lit.hours<forecast.hours);
 assert.equal(s.advance(stored,litWater,litState,'mountain',lit.hours).layout[17].g,1);
 assert.ok(s.advance(stored,litWater,litState,'mountain',lit.hours-1).layout[17].g<1);
 board[10]=null;
 assert.deepEqual(s.cropHarvestOutlook(board,g.loops(board),state,'mountain',17),{hours:null,horizon:168,grew:false});
 assert.equal(s.cropHarvestOutlook(board,g.loops(board),state,'mountain',9),null);
 board[17].g=1;
 assert.deepEqual(s.cropHarvestOutlook(board,g.loops(board),state,'mountain',17),{hours:0,day:1,hour:8,grew:false});
});

test('habitat cards predict the actual next step, including power shortfalls and battery-only farms',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const handler=src.slice(src.indexOf("$('habitat').onclick="),src.indexOf('function renderInspectShortcut'));
 const render=(board,farm)=>{
  const makeNode=()=>({children:[],textContent:'',append(...children){this.children.push(...children)},replaceChildren(){this.children=[]}});
  const nodes={'habitat':makeNode(),'field-title':makeNode(),'field-cards':makeNode()};
  vm.runInNewContext(handler+"\n$('habitat').onclick()",{
   $:id=>nodes[id],document:{createElement:makeNode},mode:'steward',board,farm,habitats:{steward:'mountain'},
   advanceHours:6,sim:s,loops:g.loops,describeAdvance:g.describeAdvance,
   listStats:lines=>({lines}),field:{showModal(){}}
  });
  return nodes['field-cards'].children.map(card=>card.children.find(x=>x.lines).lines.join(' '));
 };
 const board=make();board[13]=g.item('solar','glass');board[30]=g.item('tank','trout');
 const farm=s.fresh(), before=structuredClone({board,farm});
 const [mountain,coast]=render(board,farm);
 assert.match(mountain,/Next 6 hours: no crops grow · circulation off for 6 of 6 hours · 0 Wh left/);
 assert.match(coast,/Next 6 hours: 1 bed grows · 0 Wh left/);
 assert.deepEqual({board,farm},before);
 const storage=Array(40).fill(null);storage[13]=g.item('solar','glass');storage[14]=g.item('battery','starter');
 const [mountainStorage,coastStorage]=render(storage,{...s.fresh(),hour:16});
 assert.match(mountainStorage,/Next 6 hours: No filtered return loop · 102 Wh left/);
 assert.match(coastStorage,/Next 6 hours: No filtered return loop · 120 Wh left/);
});
test('crop growth reaches maturity on the mathematically exact powered hour, including fractional filter overload',()=>{
 const board=make({fish:'trout'}),state={...s.fresh(),hour:6},water=g.loops(board);
 // Clay filters provide 8/12 of trout's demand; lettuce gains 1/30
 // per powered daylight hour, with no growth during unpowered nights.
 const before=s.advance(board,water,state,'mountain',53);
 assert.ok(before.layout[17].g<1);
 const exact=s.advance(board,water,state,'mountain',54);
 assert.equal(exact.layout[17].g,1);
 assert.deepEqual(s.cropHarvestOutlook(board,water,state,'mountain',17),{hours:54,day:3,hour:12,grew:true});
 assert.equal(s.tendMatureBeds(exact.layout,exact.next,'harvest').count,1);
 // Splitting across clock-step controls must not change harvest availability.
 let layout=board,next=state;
 for(const h of [24,24,6])({layout,next}=s.advance(layout,water,next,'mountain',h));
 assert.equal(layout[17].g,1);
 assert.deepEqual(next,exact.next);
});

test('Stewardship first-loop guidance names the missing part before suggesting more power',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=source.slice(source.indexOf('function fieldStatus(){'),source.indexOf('function setMode(next)'));
 const board=Array(40).fill(null),nodes=new Map(),farm=s.fresh();
 const $=id=>{
  if(!nodes.has(id))nodes.set(id,{id,setAttribute(){},removeAttribute(){},classList:{toggle(){}}});
  return nodes.get(id);
 };
 const render=()=>{
  vm.runInNewContext(fn+'\nfieldStatus()',{
   $,mode:'steward',watch:false,board,farm,advanceHours:6,habitats:{steward:'mountain'},
   sim:s,loops:g.loops,describeAdvance:g.describeAdvance,forecast:$('farm-next'),
   document:{body:{classList:{contains:()=>false}},querySelector:()=>$('over')}
  });
  return $('farm-hint').textContent;
 };
 const unchanged=structuredClone(farm);
 assert.match(render(),/tank.*filter.*grow bed.*square.*solar/i);
 board[9]=g.item('tank','goldfish');
 assert.match(render(),/missing.*filter.*grow bed/i);
 board[10]=g.item('pipe','copper');board[18]=g.item('filter','clay');
 assert.match(render(),/missing.*grow bed/i);
 // Even a powered open layout needs the final part, not additional solar.
 board[13]=g.item('solar','silicon');
 assert.match(render(),/missing.*grow bed/i);
 assert.doesNotMatch(render(),/add.*solar/i);
 board[17]=g.item('bed','lettuce');
 assert.match(render(),/loop is balanced/i);
 board[13]=null;
 assert.match(render(),/add solar.*restart.*pump/i);
 // A closure is possible without a pipe if there is another watery tile,
 // but a second tank cannot be that fourth piece.
 board[10]=null;board[30]=g.item('tank','goldfish');
 assert.match(render(),/missing.*pipe/i);
 board[30]=null;board[20]=g.item('bed','lettuce');
 assert.doesNotMatch(render(),/missing.*pipe/i);
 board[20]=null;
 board[17]=null;board[10]=null;board[11]=g.item('pipe','copper');board[16]=g.item('bed','lettuce');
 assert.match(render(),/arrange.*square/i);
 assert.deepEqual(farm,unchanged);
});

test('first harvest guidance stays actionable even if the mature crop is disconnected or power is lost',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fn=source.slice(source.indexOf('function fieldStatus(){'),source.indexOf('function setMode(next)'));
 const board=make(),nodes=new Map();
 const farm={...s.fresh(),achieved:{loop:true}};
 const $=id=>{if(!nodes.has(id))nodes.set(id,{id,setAttribute(){},removeAttribute(){},classList:{toggle(){}}});return nodes.get(id)};
 const render=(state=farm)=>vm.runInNewContext(fn+'\nfieldStatus()',{
  $,mode:'steward',watch:false,board,farm:state,advanceHours:6,habitats:{steward:'mountain'},
  sim:s,loops:g.loops,describeAdvance:g.describeAdvance,forecast:$('farm-next'),
  document:{body:{classList:{contains:()=>false}},querySelector:()=>$('over')}
 });
 render();assert.doesNotMatch($('farm-goal').textContent,/Harvest all/);
 board[17].g=1;
 board[10]=null;render();
 assert.match($('farm-hint').textContent,/square/i);
 assert.match($('farm-goal').textContent,/Harvest all.*unlock.*Collect.*seeds.*does not/i);
 assert.equal($('harvest-all').disabled,false);
 assert.equal(s.tendMatureBeds(board,farm,'harvest').next.achieved.harvest,true);
 board[10]=g.item('pipe','copper');board[13]=null;render();
 assert.match($('farm-hint').textContent,/restart the pump/i);
 assert.match($('farm-goal').textContent,/Harvest all/);
 render(s.tendMatureBeds(board,farm,'harvest').next);
 assert.doesNotMatch($('farm-goal').textContent,/Harvest all/);
});

test('nighttime pump guidance does not promise a recharge without adequate daytime generation',()=>{
 const a=make({battery:true}),state={...s.fresh(),hour:1};
 a[13]=null;
 let b=s.budget(a,g.loops(a),state);
 assert.match(s.nightPumpWarning(b).hint,/add solar/i);
 assert.doesNotMatch(s.nightPumpWarning(b).hint,/advance time into daylight to recharge/i);
 a[13]=g.item('solar','glass');a[30]=g.item('tank','trout');
 b=s.budget(a,g.loops(a),state,'mountain');
 assert.equal(b.pump,54);
 assert.equal(b.daylightSolar,51);
 assert.match(s.nightPumpWarning(b).hint,/51 W.*54 W.*more solar.*reduce/i);
 b=s.budget(a,g.loops(a),state,'coast');
 assert.equal(b.daylightSolar,60);
 assert.match(s.nightPumpWarning(b).hint,/advance time into daylight to recharge/i);
 a[14]=null;a[13]=null;
 b=s.budget(a,g.loops(a),state);
 assert.match(s.nightPumpWarning(b).hint,/add solar.*battery/i);
});

test('a long eastern return is not starved by dense western plumbing connected by a dead-end bridge',()=>{
 const board=expandedGreenhouse(5);
 for(let y=0;y<5;y++)for(const x of [6,7])board[g.key(x,y)]=g.item('pipe','copper');
 board[6]=g.item('tank','goldfish');
 board[38]=g.item('bed','lettuce');
 board[39]=g.item('filter','clay');
 const standalone=g.loops(board);
 assert.equal(standalone.groups.length,2);
 assert.equal(s.advance(board,standalone,s.fresh(),'mountain').layout[38].g,.30);
 // The bridge is not on a simple return. It cannot make the ten-tile
 // eastern perimeter lose circulation or lend the two loops nutrients.
 board[29]=g.item('pipe','copper');
 const joined=g.loops(board);
 assert.equal(joined.groups.length,2);
 assert.equal(joined.wet.has(29),false);
 assert.deepEqual([...joined.links.get(6)].sort((a,b)=>a-b),[7,14]);
 assert.equal(s.advance(board,joined,s.fresh(),'mountain').layout[38].g,.30);
 // A bridge must not falsely rescue a genuinely interrupted return.
 board[14]=null;
 const opened=g.loops(board);
 assert.equal(opened.wet.has(6),false);
 assert.equal(opened.wet.has(38),false);
 assert.equal(opened.groups.length,1);
});
