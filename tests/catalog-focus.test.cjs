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
 const context={sim,board,farm,mode,habitats:{[mode]:habitat},loops:g.loops,item:g.item,field,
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
 assert.doesNotMatch(catalog('battery',board,farm)[0].join(' '),/If added/);
});

function habitatCards(board,farm,mode='steward',habitat='mountain'){
 const fake=()=>({children:[],append(...nodes){this.children.push(...nodes);},replaceChildren(){this.children=[];}});
 const nodes={'field-title':fake(),'field-cards':fake(),'habitat':fake()},field={open:false,showModal(){this.open=true;}};
 const context={sim,board,farm,mode,habitats:{[mode]:habitat},loops:g.loops,field,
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
 assert.equal(habitatCards(board,farm,'creative')[0].length,3);
 const empty=habitatCards(Array(40).fill(null),farm)[0][2].join(' ');
 assert.match(empty,/Daytime solar: 0 W/);
 assert.doesNotMatch(empty,/hours of circulation|water temperature/);
});
