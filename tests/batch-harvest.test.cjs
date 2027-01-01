const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const g=require('../dist/greenhouse.js'),sim=require('../dist/systems.js');
const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
function farmFixture(){
 const board=Array(40).fill(null);
 for(const [i,t,v,progress] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','lettuce',1],[18,'filter','clay'],[13,'solar','silicon'],[14,'battery','starter'],[24,'bed','basil',1],[25,'bed','flower',.6],[26,'bed','lettuce',1]])board[i]=g.item(t,v,progress);
 const farm={...sim.fresh(),hour:18,charge:120,seedBank:{lettuce:2},journal:{basil:{harvest:3,seeds:0}}};
 return {board,farm};
}
test('batch harvest matches sequential inspector rules, preserving immutable history, time and nonmature beds',()=>{
 const {board,farm}=farmFixture(),before=structuredClone({board,farm});
 const result=sim.tendMatureBeds(board,farm,'harvest');
 assert.equal(result.count,3);
 assert.equal(result.layout[17].g,0);
 assert.equal(result.layout[24].g,.45);
 assert.equal(result.layout[25],board[25]);
 assert.equal(result.layout[14],board[14]);
 assert.deepEqual(result.next.journal,{lettuce:{harvest:2,seeds:0},basil:{harvest:4,seeds:0}});
 assert.deepEqual(result.next.seedBank,farm.seedBank);
 assert.equal(result.next.achieved.harvest,true);
 let single={layout:board,next:farm};
 for(const i of [17,24,26])single=sim.tendMatureBeds(single.layout,single.next,'harvest',[i]);
 assert.deepEqual(result.layout,single.layout);assert.deepEqual(result.next,single.next);
 assert.deepEqual({board,farm},before);
});
test('batch seeds bank one packet per mature bed and do not unlock harvest; repeated no-op does not clone',()=>{
 const {board,farm}=farmFixture();const result=sim.tendMatureBeds(board,farm,'seeds');
 assert.equal(result.count,3);assert.equal(result.layout[24].g,0);
 assert.deepEqual(result.next.seedBank,{lettuce:4,basil:1});
 assert.deepEqual(result.next.journal,{lettuce:{harvest:0,seeds:2},basil:{harvest:3,seeds:1}});
 assert.equal(result.next.achieved.harvest,undefined);
 const noop=sim.tendMatureBeds(result.layout,result.next,'seeds');
 assert.equal(noop.count,0);assert.equal(noop.layout,result.layout);assert.equal(noop.next,result.next);
});
test('actual batch controls commit and save once, focus Advance, and Undo restores the entire batch',()=>{
 const {board,farm}=farmFixture();const nodes=new Map(),messages=[],saves=[];let guided=false,focus=0;
 const $=id=>{if(!nodes.has(id))nodes.set(id,{focus(){focus++}});return nodes.get(id)};
 const c=vm.createContext({board,farm,tool:'inspect',undo:[],mode:'steward',watch:false,habitats:{steward:'mountain'},sim,loops:g.loops,$,
 document:{activeElement:$('seeds-all'),body:{classList:{contains:()=>guided}}},S:{querySelector:()=>null},
 refresh(){},save(){saves.push(structuredClone({board:c.board,farm:c.farm}))},notice(msg){messages.push(msg)}});
 const commit=src.slice(src.indexOf('const commit='),src.indexOf('const center='));
 const undo=src.slice(src.indexOf("$('undo').onclick"),src.indexOf("$('grow').onclick"));
 const batch=src.slice(src.indexOf('function tendAll('),src.indexOf("const motion="));
 vm.runInContext(commit+undo+batch,c);
 c.watch=true;$('seeds-all').onclick();c.watch=false;guided=true;$('seeds-all').onclick();guided=false;c.mode='creative';$('seeds-all').onclick();c.mode='steward';
 assert.equal(saves.length,0);
 $('seeds-all').onclick();assert.equal(saves.length,1);assert.equal(c.undo.length,1);assert.equal(focus,1);
 assert.match(messages.at(-1),/3 mature beds.*3 spare packets banked/);
 $('harvest-all').onclick();assert.equal(saves.length,1);
 $('undo').onclick();assert.equal(saves.length,2);assert.equal(c.board,board);assert.equal(c.farm,farm);
});

test('individual harvest and seed collection return to a visible board entry after the inspector redraw',()=>{
 const fn=src.slice(src.indexOf('function detail(){'),src.indexOf('function refresh(){'));
 const board=Array(40).fill(null);board[17]=g.item('bed','lettuce',1);
 for(const action of ['Harvest','Collect seeds']){
  const buttons=[],tile={setAttribute(){},focus(){throw Error('focus without restoring the visible region');}};
  const box={querySelectorAll:()=>[],append(node){if(node?.onclick)buttons.push(node)}};
  const nodes={observe:box,infoTitle:{},info:{}};
  let visibleCalls=0;
  const context={board:board.slice(),farm:sim.fresh(),mode:'creative',selected:17,focus:0,
   habitats:{creative:'mountain'},sim,watery:()=>false,renderInspectShortcut(){},cropStatus:g.cropStatus,
   data:{bed:{lettuce:['Lettuce','']}},listStats:()=>({}),$:id=>nodes[id],
   document:{activeElement:null,createElement:()=>({})},
   S:{querySelector:selector=>selector==='[data-tile="17"]'?tile:null},
   commit(next){context.board=next},focusPlacementBoard(){visibleCalls++;}};
  vm.runInNewContext(fn+'\ndetail()',context);
  const control=buttons.find(b=>b.textContent===action);assert.ok(control);
  context.document.activeElement=control;control.onclick();
  assert.equal(context.board[17].g,0);
  assert.equal(context.focus,17);
  assert.equal(visibleCalls,1);
 }
});

test('Creative batch harvest resets mature crops and regrows basil, without touching Stewardship or time',()=>{
 const {board,farm}=farmFixture();
 const nodes=new Map(),messages=[],saves=[];let guided=false;
 const $=id=>{if(!nodes.has(id))nodes.set(id,{focus(){}});return nodes.get(id)};
 const c=vm.createContext({board,farm,tool:'inspect',undo:[],mode:'creative',watch:false,habitats:{creative:'mountain'},sim,loops:g.loops,$,
 document:{activeElement:$('creative-harvest-all'),body:{classList:{contains:()=>guided}}},S:{querySelector:()=>null},
 refresh(){},save(){saves.push(structuredClone(c.board))},notice(msg){messages.push(msg)}});
 const commit=src.slice(src.indexOf('const commit='),src.indexOf('const center='));
 const undo=src.slice(src.indexOf("$('undo').onclick"),src.indexOf("$('grow').onclick"));
 const batch=src.slice(src.indexOf('function tendAll('),src.indexOf("const motion="));
 vm.runInContext(commit+undo+batch,c);
 assert.equal(typeof $('creative-harvest-all').onclick,'function');
 c.watch=true;$('creative-harvest-all').onclick();c.watch=false;
 guided=true;$('creative-harvest-all').onclick();guided=false;
 assert.equal(saves.length,0);
 $('creative-harvest-all').onclick();
 assert.equal(c.board[17].g,0);
 assert.equal(c.board[24].g,.45);
 assert.equal(c.board[25].g,.6);
 assert.equal(c.board[26].g,0);
 assert.equal(c.farm,farm);
 assert.equal(saves.length,1);assert.equal(c.undo.length,1);
 assert.match(messages.at(-1),/Harvested 3 mature beds/);
 $('creative-harvest-all').onclick();assert.equal(saves.length,1);
 $('undo').onclick();assert.equal(c.board,board);assert.equal(c.farm,farm);
});
