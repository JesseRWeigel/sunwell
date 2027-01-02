const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const sim=require('../dist/systems.js'),game=require('../dist/greenhouse.js');
const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');

function fixture({mode='steward',charge=120,connected=false,deferClose=false,advanceHours=6,hour=18,achieved={loop:false,harvest:false,night:false}}={}){
 const board=Array(40).fill(null);
 board[17]=game.item('bed','lettuce',1);
 board[14]=game.item('battery','starter');
 board[13]=game.item('solar','silicon');
 if(connected){for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[18,'filter','clay'],[30,'tank','goldfish'],[31,'pipe','copper'],[38,'bed','lettuce'],[39,'filter','clay']])board[i]=game.item(t,v);}
 const farm={...sim.fresh(),hour,charge,seedBank:{basil:1},achieved};
 const disk=new Map([
  ['sunwell-workshop-1',JSON.stringify({mode,advanceHours,habitats:{creative:'mountain',steward:'mountain'}})],
  ['sunwell-workshop-1-farm',JSON.stringify({board,farm})],
  ['sunwell-sandbox-1',JSON.stringify(board)]
 ]);
 const nodes=new Map(),writes=[],focuses=[];
 let refreshes=0;
 const queuedCloses=[];
 const doc={body:{classList:{contains:()=>false}},activeElement:null,
  createElement:()=>({append(){},setAttribute(){},before(){}}),
  getElementById(id){
   if(!nodes.has(id))nodes.set(id,{append(){},before(){},setAttribute(){},querySelector(){return null;},
    focus(){doc.activeElement=this;},showModal(){this.open=true;},close(value){this.open=false;if(value!==undefined)this.returnValue=value;if(deferClose)queuedCloses.push(()=>this.onclose?.());else this.onclose?.();},
    choose(value){let prevented=false;const e={submitter:{value},preventDefault(){prevented=true;}};this.onsubmit?.(e);if(!prevented)this.close(value);},
    escape(){let prevented=false;this.oncancel?.({preventDefault(){prevented=true;}});if(!prevented)this.close();}});
   return nodes.get(id);
  }};
 const scene=doc.getElementById('scene');
 const tiles=Array.from({length:40},(_,i)=>({focus(){focuses.push(i);doc.activeElement=this;}}));
 scene.querySelector=selector=>tiles[Number(/data-tile="(\d+)"/.exec(selector)?.[1])]??null;
 const store={getItem:k=>disk.get(k)??null,setItem(k,v){disk.set(k,v);writes.push(k);}};
 const definitions=source.slice(source.indexOf('const W=8'),source.indexOf('function starter()'));
 const state=source.slice(source.indexOf('const $=id=>'),source.indexOf('const center='));
 const pick=source.slice(source.indexOf('function pick('),source.indexOf("S.addEventListener('click'"));
 const undo=source.slice(source.indexOf("$('undo').onclick"),source.indexOf("$('grow').onclick"));
 const locked=source.slice(source.indexOf('const locked='),source.indexOf('function listStats('));
 const api=new Function('document','localStorage','sim','window','loops','starter','cropStatus','refresh','previewCreativeGrowth','energy',`
  ${definitions}${state}${locked}
  const setPreview=()=>{};
  ${pick}${undo}
  return {
   arm(t,v=''){tool=t;variant=v;}, click(i,keyboard=false){if(keyboard)document.activeElement=S.querySelector('[data-tile="'+i+'"]');pick(i,keyboard);},
   undo(){ $('undo').onclick(); }, reload(){loadMode();},
   snapshot(){return {board,farm,selected,focus,undos:undo.length};},
   setWatch(value){watch=value;}
  };
 `)(doc,store,sim,{},game.loops,()=>Array(40).fill(null),game.cropStatus,()=>{refreshes++;return false;},game.previewCreativeGrowth,game.energy);
 const modal=doc.getElementById('replacement-dialog');
 return {api,modal,nodes,writes,focuses,disk,flushClose(){while(queuedCloses.length)queuedCloses.shift()();},refreshes:()=>refreshes};
}
test('occupied mature crop needs an explicit decision; cancelling or Escape cannot spend seeds or alter the save',()=>{
 const {api,modal,nodes,writes}=fixture();
 const before=structuredClone(api.snapshot());
 api.arm('bed','basil');
 api.click(17,true);
 assert.equal(modal.open,true);
 assert.match(nodes.get('replacement-title').textContent,/Replace Lettuce/);
 assert.match(nodes.get('replacement-detail').textContent,/Basil.*mature.*harvest.*seed packet/i);
 assert.deepEqual(api.snapshot(),before);
 assert.equal(writes.length,0);
 modal.choose('cancel');
 assert.deepEqual(api.snapshot(),before);
 api.click(17,true);modal.escape(); // native Escape leaves returnValue unchanged unless reset
 assert.deepEqual(api.snapshot(),before);
 assert.equal(writes.length,0);
 api.reload();
 assert.deepEqual(api.snapshot(),before);
});
test('confirming intentionally replaces once, consumes one packet, saves, and Undo restores the grown crop and bank',()=>{
 const {api,modal,writes,focuses,disk}=fixture();
 const before=structuredClone(api.snapshot());
 api.arm('bed','basil');
 api.click(17,true);modal.choose('replace');
 assert.deepEqual(api.snapshot().board[17],game.item('bed','basil',0));
 assert.deepEqual(api.snapshot().farm.seedBank,{});
 assert.equal(api.snapshot().undos,1);
 assert.equal(writes.length,1);
 assert.equal(focuses.at(-1),17);
 assert.equal(JSON.parse(disk.get('sunwell-workshop-1-farm')).board[17].v,'basil');
 api.undo();
 assert.deepEqual(api.snapshot().board,before.board);
 assert.deepEqual(api.snapshot().farm,before.farm);
 assert.equal(api.snapshot().undos,0);
 api.reload();
 assert.deepEqual(api.snapshot().board,before.board);
 assert.deepEqual(api.snapshot().farm,before.farm);
});
test('charged battery replacement names the actual storage loss, preserves on cancel, and restores charge on Undo',()=>{
 const {api,modal,nodes,writes}=fixture();
 api.arm('solar','silicon');
 api.click(14);
 assert.match(nodes.get('replacement-detail').textContent,/120 → 0 Wh/);
 assert.equal(api.snapshot().farm.charge,120);
 modal.choose('cancel');
 assert.equal(writes.length,0);
 api.click(14);modal.choose('replace');
 assert.equal(api.snapshot().farm.charge,0);
 api.undo();assert.equal(api.snapshot().farm.charge,120);
 api.reload();assert.equal(api.snapshot().farm.charge,120);
});
test('empty build, same-part no-op, explicit Remove, and Creative replacement remain usable',()=>{
 const {api,modal,writes}=fixture();
 api.arm('solar','silicon');
 api.click(13);
 assert.notEqual(modal.open,true);assert.equal(writes.length,0);
 api.click(2);
 assert.notEqual(modal.open,true);assert.equal(writes.length,1);
 api.arm('erase');api.click(17);
 assert.notEqual(modal.open,true);assert.equal(api.snapshot().board[17],null);
 const creative=fixture({mode:'creative'});
 creative.api.arm('pipe','copper');creative.api.click(17);
 assert.equal(creative.modal.open,true);
 creative.modal.choose('replace');
 assert.equal(creative.api.snapshot().board[17].t,'pipe');
 assert.equal(creative.api.snapshot().undos,1);
});
test('locked and seed-unavailable choices do not open a replacement; watch mode never edits',()=>{
 const {api,modal,writes}=fixture();
 api.arm('battery','bank');api.click(17);
 assert.notEqual(modal.open,true);
 // Add a nursery lettuce is unavailable because the mature lettuce already occupies another tile.
 api.arm('bed','lettuce');api.click(14);
 assert.notEqual(modal.open,true);
 api.setWatch(true);api.arm('solar','silicon');api.click(17);
 assert.notEqual(modal.open,true);assert.equal(writes.length,0);
});
test('Escape after a successful replacement never repeats its previous return value',()=>{
 const {api,modal,writes}=fixture();
 api.arm('solar','silicon');api.click(17);modal.choose('replace');api.undo();
 assert.equal(modal.returnValue,'replace');
 const restored=structuredClone(api.snapshot()),count=writes.length;
 api.click(17);modal.escape();
 assert.deepEqual(api.snapshot(),restored);assert.equal(writes.length,count);
});
test('a stale pending replacement cannot overwrite the layout after the tool changes',()=>{
 const {api,modal,writes}=fixture();
 const before=structuredClone(api.snapshot());
 api.arm('solar','silicon');api.click(17);assert.equal(modal.open,true);
 api.arm('pipe','copper');modal.choose('replace');
 assert.deepEqual(api.snapshot(),before);assert.equal(writes.length,0);
 api.click(17);modal.choose('replace');assert.equal(api.snapshot().board[17].t,'pipe');
});
test('confirmation is an accessible native dialog with the safe choice initially focused',()=>{
 const html=fs.readFileSync(require.resolve('../dist/index.html'),'utf8');
 const dialog=html.slice(html.indexOf('<dialog id="replacement-dialog"'),html.indexOf('</dialog>',html.indexOf('<dialog id="replacement-dialog"')));
 assert.match(dialog,/aria-labelledby="replacement-title" aria-describedby="replacement-detail"/);
 assert.match(dialog,/<form method="dialog"/);
 assert.match(dialog,/<button type="submit" value="cancel" autofocus>Keep existing part<\/button>/);
 assert.match(dialog,/<button id="replacement-confirm" type="submit" value="replace">/);
});

test('Steward replacement previews exact surviving crop connections, wasted pump demand and clock step without editing',()=>{
 const {api,modal,nodes,writes}=fixture({connected:true});
 const before=structuredClone(api.snapshot());
 api.arm('solar','silicon');api.click(9);
 const text=nodes.get('replacement-detail').textContent;
 assert.match(text,/1 of 2 existing connected beds loses its filtered return path/);
 assert.match(text,/Disconnected pump demand: 0 → 0 W/);
 assert.match(text,/Next 6 hours: 3 → 6 hours of circulation · 0 → 0 Wh left in storage/);
 assert.deepEqual(api.snapshot(),before);assert.equal(writes.length,0);
 modal.choose('cancel');
 api.arm('solar','silicon');api.click(10);
 assert.match(nodes.get('replacement-detail').textContent,/Disconnected pump demand: 0 → 20 W/);
 modal.choose('replace');
 assert.equal(api.snapshot().board[10].t,'solar');
 api.undo();assert.deepEqual(api.snapshot().board,before.board);assert.deepEqual(api.snapshot().farm,before.farm);
 const creative=fixture({mode:'creative',connected:true});
 creative.api.arm('solar','silicon');creative.api.click(9);
 assert.doesNotMatch(creative.nodes.get('replacement-detail').textContent,/hours of circulation|Disconnected pump demand/);
});

test('cancel and immediate re-click reopen atomically without stale close settling the new preview',()=>{
 const {api,modal,writes,flushClose}=fixture({deferClose:true});
 const before=structuredClone(api.snapshot());
 api.arm('bed','basil');api.click(17,true);modal.choose('cancel');api.click(17,true);
 assert.equal(modal.open,true);flushClose();assert.equal(modal.open,true);
 assert.deepEqual(api.snapshot(),before);assert.equal(writes.length,0);
 modal.escape();api.click(17,true);flushClose();assert.equal(modal.open,true);
 assert.deepEqual(api.snapshot(),before);
 modal.choose('replace');assert.equal(api.snapshot().undos,1);flushClose();
 assert.equal(writes.length,1);assert.deepEqual(api.snapshot().farm.seedBank,{});
 api.undo();assert.deepEqual(api.snapshot().board,before.board);assert.deepEqual(api.snapshot().farm,before.farm);
 assert.equal(api.snapshot().undos,0);
});

test('Creative replacement warns when surviving beds lose plumbing or growth power before committing',()=>{
 const {api,modal,nodes,writes}=fixture({mode:'creative',connected:true});
 const before=structuredClone(api.snapshot());
 const detail=()=>nodes.get('replacement-detail').textContent;
 api.arm('solar','silicon');api.click(30);
 assert.match(detail(),/1 of 2 existing connected beds loses its filtered return path/);
 assert.match(detail(),/Next Let it grow: 1 bed grows before · 0 beds grow after/);
 assert.deepEqual(api.snapshot(),before);assert.equal(writes.length,0);
 modal.choose('cancel');
 api.arm('pipe','blue');api.click(13);
 assert.match(detail(),/Next Let it grow: 1 bed grows before · 0 beds grow after/);
 assert.doesNotMatch(detail(),/loses its filtered return path/);
 modal.choose('replace');
 assert.equal(game.previewCreativeGrowth(api.snapshot().board,'mountain').growing,0);
 api.undo();assert.deepEqual(api.snapshot().board,before.board);
 api.arm('pipe','blue');api.click(31);
 assert.doesNotMatch(detail(),/loses its filtered return path/);
 assert.match(detail(),/Next Let it grow: 1 bed grows before · 1 bed grows after/);
});

test('explicit Remove stays immediate but reports lost crop, stored energy and connection consequences',()=>{
 const steward=fixture();
 steward.api.arm('erase');steward.api.click(17);
 assert.notEqual(steward.modal.open,true);
 assert.match(steward.nodes.get('notice').textContent,/mature crop.*without harvesting/i);
 steward.api.undo();steward.api.click(14);
 assert.match(steward.nodes.get('farm-notice').textContent,/120 → 0 Wh.*Undo/);
 const connected=fixture({connected:true});
 connected.api.arm('erase');connected.api.click(10);
 assert.match(connected.nodes.get('notice').textContent,/1 bed lost its filtered return path.*Undo/);
 const creative=fixture({mode:'creative',connected:true});
 creative.api.arm('erase');creative.api.click(13);
 assert.match(creative.nodes.get('notice').textContent,/circulation stopped.*Undo/);
 creative.api.undo();
 assert.equal(creative.api.snapshot().board[13].t,'solar');
});

test('solar replacement forecasts charging on a battery-only greenhouse before plumbing is built',()=>{
 const {api,modal,nodes,writes}=fixture({advanceHours:24});
 const before=structuredClone(api.snapshot());
 api.arm('pipe','copper');api.click(13);
 assert.equal(modal.open,true);
 assert.match(nodes.get('replacement-detail').textContent,/Next 24 hours: no filtered return loop · 280 → 120 Wh left in storage/);
 assert.deepEqual(api.snapshot(),before);
 assert.equal(writes.length,0);
 modal.choose('cancel');
 assert.deepEqual(api.snapshot(),before);
});

test('Stewardship replacement warns about growth loss even when every loop remains powered',()=>{
 const {api,modal,nodes,writes}=fixture({connected:true,hour:8,achieved:{loop:true,harvest:true,night:true}});
 const before=structuredClone(api.snapshot());
 api.arm('tank','tilapia');api.click(30);
 const candidate=before.board.slice();candidate[30]=game.item('tank','tilapia');
 const original=sim.advance(before.board,game.loops(before.board),before.farm,'mountain',6);
 const projected=sim.advance(candidate,game.loops(candidate),before.farm,'mountain',6);
 assert.equal(original.stalled,0);assert.equal(projected.stalled,0);
 assert.ok(projected.layout[38].g<original.layout[38].g);
 assert.match(nodes.get('replacement-detail').textContent,/Next 6 hours: 6 → 6 hours of circulation/);
 assert.match(nodes.get('replacement-detail').textContent,/Existing crops: 1 bed grows less/);
 assert.deepEqual(api.snapshot(),before);assert.equal(writes.length,0);
 modal.choose('replace');
 assert.equal(api.snapshot().board[38].g,before.board[38].g);
 api.undo();assert.deepEqual(api.snapshot().board,before.board);
});

test('Creative replacement warns about slower or faster growth with unchanged supplied-bed count',()=>{
 const {api,modal,nodes,writes}=fixture({mode:'creative',connected:true});
 const before=structuredClone(api.snapshot());
 api.arm('solar','glass');api.click(13);
 assert.match(nodes.get('replacement-detail').textContent,/1 bed grows before · 1 bed grows after/);
 assert.match(nodes.get('replacement-detail').textContent,/Existing crops: 1 bed grows less/);
 assert.deepEqual(api.snapshot(),before);assert.equal(writes.length,0);
 modal.choose('replace');
 api.arm('solar','silicon');api.click(13);
 assert.match(nodes.get('replacement-detail').textContent,/Existing crops: 1 bed grows more/);
 modal.choose('cancel');
 api.undo();assert.deepEqual(api.snapshot().board,before.board);
});

test('growth comparison excludes the replaced crop itself and omits unchanged growth',()=>{
 const {api,modal,nodes}=fixture({mode:'creative',connected:true});
 const detail=()=>nodes.get('replacement-detail').textContent;
 api.arm('pipe','blue');api.click(31);
 assert.doesNotMatch(detail(),/Existing crops:/);
 modal.choose('cancel');
 api.arm('bed','basil');api.click(38);
 assert.match(detail(),/existing crop/i);
 assert.doesNotMatch(detail(),/Existing crops:/);
});
