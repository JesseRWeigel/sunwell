const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
const helper=source.slice(source.indexOf('function focusPlacementBoard(){'),source.indexOf('function openCatalog('));
function placement(bounds,viewport,targetExists=true){
 const calls=[];
 const target={focus(opts){calls.push(['focus',opts.preventScroll]);},scrollIntoView(opts){calls.push(['tile',opts.block,opts.inline]);}};
 const S={querySelector:()=>targetExists?target:null,getBoundingClientRect:()=>bounds,scrollIntoView(opts){calls.push(['scene',opts.block,opts.inline]);}};
 vm.runInNewContext(helper+'\nfocusPlacementBoard();',{S,window:{innerHeight:viewport}});
 return calls;
}
test('catalog return scrolls the scene when it fits, or the focused tile when it does not',()=>{
 assert.deepEqual(placement({top:-50,bottom:180,height:230},640),[['focus',true],['scene','nearest','nearest']]);
 assert.deepEqual(placement({top:100,bottom:330,height:230},640),[['focus',true]]);
 assert.deepEqual(placement({top:-80,bottom:780,height:860},640),[['focus',true],['tile','nearest','nearest']]);
 assert.deepEqual(placement({},640,false),[]);
});

const sim=require('../dist/systems.js'),g=require('../dist/greenhouse.js');
function catalog(t,board,farm,mode='steward',habitat='mountain'){
 const fake=()=>({children:[],append(...nodes){this.children.push(...nodes);},replaceChildren(){this.children=[];}});
 const cards=fake(),title=fake(),field={open:false,showModal(){}};
 const context={sim,board,farm,mode,advanceHours:6,habitats:{[mode]:habitat},loops:g.loops,item:g.item,field,
  data:{battery:{starter:['Cell rack',''],bank:['Stacked bank','']},solar:{silicon:['Salvaged silicon',''],glass:['Solar glass',''],tandem:['Tandem tile','']}},
  names:{battery:'Battery',solar:'Solar'},$:id=>id==='field-cards'?cards:title,
  document:{createElement:fake},thumbnail:fake,listStats:lines=>Array.from(lines),locked:()=>false};
 const start=source.indexOf('function openCatalog(');
 // Include dedicated forecast helper when present, but execute the real catalog entrypoint.
 const forecast=source.indexOf('function catalogPowerPreview(');
 vm.runInNewContext(source.slice(forecast>=0?forecast:start,source.indexOf('function palette(){'))+'\nopenCatalog('+JSON.stringify(t)+');',context);
 return cards.children.map(card=>card.children[3]);
}
test('Stewardship power cards forecast actual connected-loop circulation before placement',()=>{
 const board=Array(40).fill(null);
 for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','clay'],[13,'solar','silicon']])board[i]=g.item(t,v);
 const farm={...sim.fresh(),hour:17},before=structuredClone({board,farm});
 const cards=catalog('battery',board,farm);
 assert.match(cards[0].join(' '),/If added to an empty tile: tonight 0 → 3 of 12 hours of circulation/);
 assert.match(cards[0].join(' '),/5 Wh left at dawn/);
 assert.deepEqual({board,farm},before);
 // A new battery does not magically charge during an already-dark hour.
 assert.match(catalog('battery',board,{...farm,hour:18})[0].join(' '),/until dawn 0 → 0 of 12 hours/);
 // Solar cannot extend tonight's run without storage.
 assert.match(catalog('solar',board,farm)[0].join(' '),/tonight 0 → 0 of 12 hours/);
 board[14]=g.item('battery','starter');
 assert.match(catalog('solar',board,farm)[0].join(' '),/tonight 3 → 7 of 12 hours.*10 Wh left at dawn/);
 assert.match(catalog('solar',board,farm,'steward','coast')[0].join(' '),/tonight 4 → 9 of 12 hours/);
 const full=board.map(o=>o||g.item('lamp','amber'));
 assert.match(catalog('battery',full,farm)[0].join(' '),/No empty tile/);
 assert.doesNotMatch(catalog('battery',board,farm,'creative')[0].join(' '),/If added/);
 board[10]=null;
 assert.match(catalog('battery',board,farm)[0].join(' '),/If added to an empty tile:.*Wh left in storage/);
});

function habitatCards(board,farm,mode='steward',habitat='mountain'){
 const fake=()=>({children:[],append(...nodes){this.children.push(...nodes);},replaceChildren(){this.children=[];}});
 const nodes={'field-title':fake(),'field-cards':fake(),'habitat':fake()},field={open:false,showModal(){this.open=true;}};
 const context={sim,board,farm,mode,habitats:{[mode]:habitat},loops:g.loops,mature:g.mature,energy:g.energy,advanceHours:6,describeAdvance:g.describeAdvance,field,
  $:id=>nodes[id],document:{createElement:fake},listStats:lines=>Array.from(lines)};
 const start=source.indexOf("$('habitat').onclick=");
 vm.runInNewContext(source.slice(start,source.indexOf('function renderInspectShortcut(){'))+"\n$('habitat').onclick();",context);
 assert.equal(field.open,true);
 return nodes['field-cards'].children.map(card=>card.children);
}
test('habitat chooser previews the current farm before the player moves it',()=>{
 const board=Array(40).fill(null);
 for(const [i,t,v] of [[9,'tank','tilapia'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','moving'],[13,'solar','silicon'],[14,'battery','starter']])board[i]=g.item(t,v);
 const farm={...sim.fresh(),hour:17},before=structuredClone({board,farm});
 const [mountain,coast]=habitatCards(board,farm);
 assert.match(mountain[2].join(' '),/Daytime solar: 85 W/);
 assert.match(coast[2].join(' '),/Daytime solar: 100 W/);
 assert.match(mountain[2].join(' '),/1 connected bed slowed by water temperature/);
 assert.match(coast[2].join(' '),/No connected beds slowed by water temperature/);
 for(const [card,k] of [[mountain,'mountain'],[coast,'coast']]){
  const outlook=sim.overnightOutlook(board,g.loops(board),farm,k);
  assert.match(card[2].join(' '),new RegExp('Tonight: '+outlook.powered+' of '+outlook.hours+' hours of circulation'));
 }
 assert.deepEqual({board,farm},before);
 const creative=habitatCards(board,farm,'creative')[0];
 assert.match(creative[2].join(' '),/Next Let it grow: 1 bed grows/);
 assert.doesNotMatch(creative[2].join(' '),/Daytime solar|hours of circulation/);
 const empty=habitatCards(Array(40).fill(null),farm)[0][2].join(' ');
 assert.match(empty,/Daytime solar: 0 W/);
 assert.doesNotMatch(empty,/hours of circulation|water temperature/);
});

test('habitat changes participate in Undo without reverting the preceding build',()=>{
 for(const mode of ['creative','steward']){
  const fake=()=>({children:[],append(...nodes){this.children.push(...nodes);},replaceChildren(){this.children=[];}});
  const nodes={'field-title':fake(),'field-cards':fake(),'habitat':fake(),'undo':fake()},field={open:false,showModal(){this.open=true;},close(){this.open=false;}};
  const board=Array(40).fill(null);
  // Three 20 W pumps, one connected loop: a glass panel supplies 51 W
  // in Mountain and exactly 60 W in Coast.
  for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','clay'],[4,'tank','goldfish'],[6,'tank','goldfish']])board[i]=g.item(t,v);
  const next=board.slice();next[13]=g.item('solar','glass');
  const farm=sim.fresh(), saved=[],other=mode==='creative'?'steward':'creative';
  const c=vm.createContext({sim,board,next,farm,mode,tool:'inspect',habitats:{[mode]:'mountain',[other]:'coast'},loops:g.loops,mature:g.mature,energy:g.energy,advanceHours:6,describeAdvance:g.describeAdvance,field,undo:[],
   $:id=>nodes[id],document:{createElement:fake,activeElement:null},listStats:lines=>Array.from(lines),
   save(){saved.push({board:c.board,habitats:{...c.habitats}})},saveSettings(){saved.push({habitats:{...c.habitats}})},
   refresh(){nodes.undo.disabled=c.undo.length===0;return false;},notice(){}});
  const commit=source.slice(source.indexOf('const commit='),source.indexOf('const center='));
  const chooser=source.slice(source.indexOf("$('habitat').onclick="),source.indexOf('function renderInspectShortcut(){'));
  const undoHandler=source.slice(source.indexOf("$('undo').onclick"),source.indexOf("$('grow').onclick"));
  vm.runInContext(commit+chooser+undoHandler+'\ncommit(next,"Placed a panel");',c);
  const beforeMove=c.farm;
  assert.ok(!beforeMove.achieved.loop);
  nodes.habitat.onclick();
  nodes['field-cards'].children[1].children.at(-1).onclick();
  assert.equal(c.habitats[mode],'coast');
  assert.equal(c.undo.length,2,'moving habitat must become the latest undoable change');
  assert.equal(c.board,next);
  assert.equal(c.farm.hour,farm.hour);
  if(mode==='steward')assert.equal(c.farm.achieved.loop,true,'moving to better solar unlocks the powered-loop milestone');
  nodes.habitat.onclick();
  nodes['field-cards'].children[1].children.at(-1).onclick();
  assert.equal(c.undo.length,2,'selecting the current habitat is not a change');
  nodes.undo.onclick();
  assert.equal(c.habitats[mode],'mountain');
  assert.equal(c.habitats[other],'coast');
  assert.equal(c.board,next,'Undo must not remove the previous build');
  assert.equal(c.farm,beforeMove);
  assert.equal(saved.at(-1).habitats[mode],'mountain');
  nodes.undo.onclick();
  assert.equal(c.board,board);
  assert.equal(nodes.undo.disabled,true);
 }
});

test('power cards preview charging before a filtered return loop exists',()=>{
 const board=Array(40).fill(null),farm=sim.fresh();
 board[13]=g.item('solar','silicon');
 const before=structuredClone({board,farm});
 assert.match(catalog('battery',board,farm)[0].join(' '),/If added to an empty tile: next 6 hours.*0 → 280 Wh left in storage/);
 assert.match(catalog('battery',board,{...farm,hour:18})[0].join(' '),/0 → 0 Wh left in storage/);
 assert.doesNotMatch(catalog('solar',board,farm)[0].join(' '),/If added/);
 assert.deepEqual({board,farm},before);
 board[13]=null;board[14]=g.item('battery','starter');
 assert.match(catalog('solar',board,farm)[0].join(' '),/0 → 280 Wh left in storage/);
 board[9]=g.item('tank','goldfish');
 assert.match(catalog('solar',board,{...farm,hour:17})[0].join(' '),/0 → 5 Wh left in storage/);
 assert.doesNotMatch(catalog('solar',board,farm,'creative')[0].join(' '),/If added/);
});

test('Inspect and Remove return focus to the board outside the guide without editing',()=>{
 const palette=source.slice(source.indexOf('function palette(){'),source.indexOf('function toolUI(){'));
 const buttons=[],calls=[];
 const ctx={names:{inspect:'Inspect',erase:'Remove',tank:'Fish tank'},data:{tank:{goldfish:1}},tool:'tank',variant:'goldfish',
  document:{body:{classList:{contains:()=>ctx.guided}},createElement:()=>({dataset:{},setAttribute(){}})},
  $:()=>({append:b=>buttons.push(b)}),toolUI(){},drawPlacement(){},notice(){},
  focusPlacementBoard(){calls.push('board')},openCatalog(t){calls.push(t)},guided:false};
 vm.runInNewContext(palette+'\npalette();',ctx);
 buttons[1].onclick();assert.equal(ctx.tool,'erase');assert.deepEqual(calls,['board']);
 buttons[0].onclick();assert.equal(ctx.tool,'inspect');assert.deepEqual(calls,['board','board']);
 buttons[2].onclick();assert.deepEqual(calls,['board','board','tank']);
 ctx.guided=true;buttons[1].onclick();assert.deepEqual(calls,['board','board','tank']);
});
