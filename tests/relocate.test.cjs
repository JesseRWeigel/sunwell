const test=require('node:test');
const assert=require('node:assert/strict');
const {movePart,item,loops}=require('../dist/greenhouse.js');
const s=require('../dist/systems.js');

test('moving a grown crop preserves its growth without requiring or spending an expansion seed',()=>{
 const board=Array(40).fill(null);
 board[17]=item('bed','lettuce',1);
 const farm=s.fresh();
 assert.equal(s.plantCrop(board,farm,'lettuce'),null,'rebuilding a second bed requires a seed');
 const moved=movePart(board,17,18);
 assert.equal(moved[17],null);
 assert.equal(moved[18],board[17]);
 assert.equal(moved[18].g,1);
 assert.equal(board[18],null);
 assert.equal(board[17].g,1);
 assert.deepEqual(farm,s.fresh());
});
test('moving a charged battery keeps its 280 Wh capacity and stored energy',()=>{
 const board=Array(40).fill(null);
 for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','clay'],[13,'solar','silicon'],[14,'battery','starter']])board[i]=item(t,v);
 const farm={...s.fresh(),hour:18,charge:280};
 const erased=board.slice();erased[14]=null;
 assert.equal(s.budget(erased,loops(erased),farm).charge,0,'removal would discard the stored charge');
 const moved=movePart(board,14,15);
 assert.deepEqual(s.budget(moved,loops(moved),farm),s.budget(board,loops(board),farm));
 assert.equal(s.overnightOutlook(moved,loops(moved),farm,'mountain').powered,12);
});
test('move does not overwrite a different part, erase the source, or mutate board on invalid input',()=>{
 const board=Array(40).fill(null);
 board[0]={...item('tank','goldfish'),stock:'light'};
 board[1]={...item('lamp','amber'),enabled:false};
 const before=structuredClone(board);
 for(const [from,to] of [[0,0],[0,1],[2,3],[-1,3],[0,40],[0,1.2]])assert.equal(movePart(board,from,to),null);
 const moved=movePart(board,0,2);
 assert.equal(moved[2].stock,'light');
 const movedLamp=movePart(board,1,2);
 assert.equal(movedLamp[2].enabled,false);
 assert.deepEqual(board,before);
});

const fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
const pick=src.slice(src.indexOf('function pick('),src.indexOf("S.addEventListener('click'"));
const commit=src.slice(src.indexOf('const commit='),src.indexOf('const center='));
const undo=src.slice(src.indexOf("$('undo').onclick"),src.indexOf("$('grow').onclick"));
test('real tile action relocates crops atomically or swaps with occupied targets, saves and undoes once',()=>{
 const board=Array(40).fill(null);
 board[17]={...item('bed','lettuce',1)};
 board[18]=item('filter','clay');board[14]=item('battery','starter');
 const farm={...s.fresh(),hour:18,charge:120,seedBank:{lettuce:1}};
 const messages=[],saves=[],button={};
 const c=vm.createContext({board,farm,tool:'move',variant:'',selected:17,focus:17,undo:[],mode:'steward',watch:false,
   habitats:{steward:'mountain'},advanceHours:6,sim:s,loops,movePart,watery:o=>o&&['tank','pipe','filter','bed'].includes(o.t),data:{bed:{lettuce:['Lettuce']},filter:{clay:['Clay']}},
   $:()=>button,window:{},S:{querySelector:()=>null},document:{activeElement:{},body:{classList:{contains:()=>false}}},
   setPreview(){},refresh(){},save(){saves.push(structuredClone({board:c.board,farm:c.farm}));},notice(msg){messages.push(msg)}
 });
 vm.runInContext(commit+pick+undo+'\npick(18,false)',c);
 assert.match(messages.at(-1),/Swapped Lettuce and Clay/);
 assert.equal(c.selected,18);
 assert.equal(c.board[18],board[17]);assert.equal(c.board[17],board[18]);
 assert.equal(c.undo.length,1);assert.equal(saves.length,1);
 vm.runInContext('$("undo").onclick()',c);
 assert.equal(c.board,board);assert.equal(c.farm,farm);
 c.selected=17;c.tool='move';saves.length=0;
 vm.runInContext('pick(19,false)',c);
 assert.equal(c.tool,'inspect');assert.equal(c.selected,19);
 assert.equal(c.board[17],null);assert.equal(c.board[19],board[17]);
 assert.equal(c.farm.charge,120);assert.equal(c.farm.seedBank.lettuce,1);assert.equal(c.farm.hour,18);
 assert.equal(c.undo.length,1);assert.equal(saves.length,1);
 assert.equal(saves[0].board[19].g,1);
 vm.runInContext('$("undo").onclick()',c);
 assert.equal(c.board,board);assert.equal(c.farm,farm);assert.equal(c.undo.length,0);
 assert.equal(saves.length,2);assert.equal(saves[1].board[17].g,1);
});

test('the inspector move control starts and cancels placement without mutating progress; guided and watch views ignore it',()=>{
 const board=Array(40).fill(null);board[17]=item('bed','lettuce',.6);
 const move={},messages=[];let ui=0,preview=0,focus=0,guided=false;
 const context=vm.createContext({
  tool:'inspect',variant:'',selected:17,board,watch:false,data:{bed:{lettuce:['Lettuce']}},
  $:id=>{assert.equal(id,'move-part');return move;},document:{body:{classList:{contains:()=>guided}}},
  toolUI(){ui++},setPreview(v){assert.equal(v,null);preview++},
  focusPlacementBoard(){focus++},notice(msg){messages.push(msg)}
 });
 const handler=src.slice(src.indexOf("$('move-part').onclick"),src.indexOf('function fieldStatus(){'));
 vm.runInContext(handler,context);
 move.onclick();assert.equal(context.tool,'move');assert.equal(context.selected,17);assert.equal(focus,1);
 move.onclick();assert.equal(context.tool,'inspect');assert.match(messages.at(-1),/cancelled/);
 assert.equal(ui,2);assert.equal(preview,2);assert.equal(board[17].g,.6);
 context.watch=true;move.onclick();assert.equal(context.tool,'inspect');
 context.watch=false;guided=true;move.onclick();assert.equal(context.tool,'inspect');
 guided=false;context.selected=0;move.onclick();assert.equal(context.tool,'inspect');
 context.board=Array(40).fill(item('bed','lettuce',.6));context.selected=17;move.onclick();assert.equal(context.tool,'move','a filled terrace can still rearrange parts');
});

test('a move reports lost and restored filtered connections including a relocated crop itself',()=>{
 const board=Array(40).fill(null);
 for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','clay']])board[i]=item(t,v);
 board[17].g=.7;
 const messages=[];
 const c=vm.createContext({board,farm:s.fresh(),tool:'move',variant:'',selected:17,focus:17,undo:[],mode:'steward',watch:false,
   habitats:{steward:'mountain'},advanceHours:6,sim:s,loops,movePart,watery:o=>o&&['tank','pipe','filter','bed'].includes(o.t),data:{bed:{lettuce:['Lettuce']}},
   $:()=>({}),window:{},S:{querySelector:()=>null},document:{activeElement:{},body:{classList:{contains:()=>false}}},
   setPreview(){},refresh(){},save(){},notice(msg){messages.push(msg)}
 });
 vm.runInContext(commit+pick+'\npick(19,false)',c);
 assert.equal(c.board[19].g,.7);
 assert.match(messages.at(-1),/1 bed lost its filtered return path/);
 vm.runInContext("tool='move';pick(17,false)",c);
 assert.equal(c.board[17].g,.7);
 assert.match(messages.at(-1),/1 bed regained its filtered return path/);
 assert.equal(c.undo.length,2);
});

test('moving a night lantern reports the actual change to nearby crop growth without spending time',()=>{
 const board=Array(40).fill(null);
 for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','clay'],[13,'solar','silicon'],[14,'battery','starter'],[16,'lamp','amber']])board[i]=item(t,v);
 const farm={...s.fresh(),hour:18,charge:280};
 const messages=[];
 const c=vm.createContext({board,farm,tool:'move',variant:'',selected:16,focus:16,undo:[],mode:'steward',watch:false,
   habitats:{steward:'mountain'},advanceHours:6,sim:s,loops,movePart,watery:o=>o&&['tank','pipe','filter','bed'].includes(o.t),data:{lamp:{amber:['Amber lantern']}},
   $:()=>({}),window:{},S:{querySelector:()=>null},document:{activeElement:{},body:{classList:{contains:()=>false}}},
   setPreview(){},refresh(){},save(){},notice(msg){messages.push(msg)}
 });
 vm.runInContext(commit+pick+'\npick(39,false)',c);
 const before=s.advance(board,loops(board),farm,'mountain',6);
 const after=s.advance(c.board,loops(c.board),farm,'mountain',6);
 assert.ok(after.layout[17].g<before.layout[17].g);
 assert.match(messages.at(-1),/Next 6 hours: 1 bed grows less/);
 assert.equal(c.board[17].g,0);assert.equal(c.farm.hour,18);assert.equal(c.farm.charge,280);
 vm.runInContext("tool='move';pick(16,false)",c);
 assert.match(messages.at(-1),/Next 6 hours: 1 bed grows more/);
});

test('swapping fish tanks reports growth changes when both loops remain connected',()=>{
 const board=Array(40).fill(null);
 for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','tomato'],[18,'filter','moving'],[13,'tank','tilapia'],[14,'pipe','copper'],[21,'bed','tomato'],[22,'filter','moving'],[0,'solar','silicon'],[1,'solar','silicon']])board[i]=item(t,v);
 const farm={...s.fresh(),hour:8};
 const messages=[];
 const c=vm.createContext({board,farm,tool:'move',variant:'',selected:9,focus:9,undo:[],mode:'steward',watch:false,
   habitats:{steward:'mountain'},advanceHours:6,sim:s,loops,movePart,watery:o=>o&&['tank','pipe','filter','bed'].includes(o.t),data:{tank:{goldfish:['Goldfish'],tilapia:['Tilapia']}},
   $:()=>({}),window:{},S:{querySelector:()=>null},document:{activeElement:{},body:{classList:{contains:()=>false}}},
   setPreview(){},refresh(){},save(){},notice(msg){messages.push(msg)}
 });
 vm.runInContext(commit+pick+'\npick(13,false)',c);
 assert.deepEqual(loops(c.board).wet,loops(board).wet);
 const before=s.advance(board,loops(board),farm,'mountain',6);
 const after=s.advance(c.board,loops(c.board),farm,'mountain',6);
 assert.ok(after.layout[17].g>before.layout[17].g);
 assert.ok(after.layout[21].g<before.layout[21].g);
 assert.match(messages.at(-1),/Next 6 hours: 1 bed grows less · 1 bed grows more/);
 assert.equal(c.farm.hour,8);assert.equal(c.board[17].g,0);assert.equal(c.board[21].g,0);
});
