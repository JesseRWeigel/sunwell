const test=require('node:test');
const fs=require('node:fs');
const assert=require('node:assert/strict');

function run(src) {
 const section=src.slice(src.indexOf("const $=id=>"),src.indexOf("const notice=msg"));
 const switcher=src.slice(src.indexOf("function setMode(next)"),src.indexOf("$('creative').onclick"));
 const node=()=>({before(){},append(){},setAttribute(){},querySelector(){return null;}});
 const elems=new Map(), doc={createElement:node,getElementById(id){if(!elems.has(id))elems.set(id,node());return elems.get(id);},body:{classList:{contains:()=>false}}};
 const disk=new Map();let failing=false;
 const localStorage={getItem:k=>disk.get(k)??null,setItem(k,v){if(failing)throw Error('QuotaExceededError');disk.set(k,v);}};
 const state=new Function('document','localStorage','window',`
  const W=1,H=1,starter=()=>[null],data={tank:{goldfish:['Goldfish']},bed:{lettuce:['Lettuce']},lamp:{jade:['Jade lantern']}};
  const sim={habitats:{mountain:{}},fresh:()=>({day:1,hour:0,charge:0}),milestones:{},readCropJournal:v=>v||{},readSeedBank:v=>v||{}};
  const setPreview=()=>{},toolUI=()=>{},refresh=()=>{},renderMotion=()=>{};
  ${section}
  ${switcher}
  return {edit(o,d){board=[o];farm={...farm,day:d};save();},setMode,snapshot:()=>({board,farm}),requiredLayout:a=>write(storeKey,a,false),warning:()=>typeof saveWarning==='undefined'?null:!saveWarning.hidden,retry:()=>typeof retrySave!=='undefined'&&retrySave.onclick()};
 `)(doc,localStorage,{});
 const a={t:'tank',v:'goldfish',g:0}, b={t:'bed',v:'lettuce',g:.5};
 function eq(x,y){if(JSON.stringify(x)!==JSON.stringify(y))throw Error(JSON.stringify([x,y]));}
 state.edit(a,1);state.setMode('steward');eq(state.snapshot().board,[null]);state.setMode('creative');eq(state.snapshot().board,[a]);
 failing=true;state.edit(b,1);state.setMode('steward');eq(state.snapshot().board,[null]);state.edit(a,4);state.setMode('creative');eq(state.snapshot().board,[b]);state.setMode('steward');eq(state.snapshot().board,[a]);eq(state.snapshot().farm.day,4);eq(state.warning(),true);
 state.retry();eq(state.warning(),true);failing=false;state.retry();eq(state.warning(),false);
 eq(JSON.parse(disk.get('sunwell-sandbox-1')),[b]);eq(JSON.parse(disk.get('sunwell-workshop-1-farm')).farm.day,4);
 failing=true;eq(state.requiredLayout([a]),false);eq(state.warning(),false);
 failing=false;state.retry();eq(JSON.parse(disk.get('sunwell-sandbox-1')),[b]);
 eq(state.requiredLayout([a]),true);eq(JSON.parse(disk.get('sunwell-sandbox-1')),[a]);
 // A switched-off installed lantern is saved in Stewardship only and reloads
 // with its exact switch position. Creative's independent layout is retained.
 const lantern={t:'lamp',v:'jade',g:0,enabled:false};
 state.setMode('steward');state.edit(lantern,7);state.setMode('creative');
 eq(state.snapshot().board,[a]);state.setMode('steward');
 eq(state.snapshot().board,[lantern]);eq(state.snapshot().farm.day,7);
 eq(JSON.parse(disk.get('sunwell-workshop-1-farm')).board,[lantern]);
 return 'all assertions passed';
}

test('retains separate unsaved mode layouts and retries browser writes',()=>{
 assert.equal(run(fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8')),'all assertions passed');
});

test('mode switches retain isolated session Undo histories, but discard a stale history after storage changes',()=>{
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const section=src.slice(src.indexOf("const $=id=>"),src.indexOf("const center="));
 const switcher=src.slice(src.indexOf("function setMode(next)"),src.indexOf("$('creative').onclick"));
 const node=()=>({before(){},append(){},setAttribute(){},querySelector(){return null;}});
 const elems=new Map(),doc={createElement:node,getElementById(id){if(!elems.has(id))elems.set(id,node());return elems.get(id);},body:{classList:{contains:()=>false}},activeElement:null};
 const disk=new Map(),localStorage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
 const g=require('../dist/greenhouse.js'),s=require('../dist/systems.js');
 const undoHandler=src.slice(src.indexOf("$('undo').onclick"),src.indexOf("$('grow').onclick"));
 const clockHandler=src.slice(src.indexOf("$('clock-step').onchange"),src.indexOf("const viewToggle="));
 const motionHandler=src.slice(src.indexOf("motion.onclick="),src.indexOf("renderMotion();\nconst soundtrack="));
 const api=new Function('document','localStorage','window','sim','loops','starter',`
  const W=8,H=5,data={tank:{goldfish:1},bed:{lettuce:1}};
  const setPreview=()=>{},toolUI=()=>{},refresh=()=>false,renderMotion=()=>{};
  ${section}
  ${switcher}
  ${undoHandler}
  ${clockHandler}
  const motion=$('motion');${motionHandler}
  return {toggleMotion:()=>motion.onclick(),setClock:hours=>{$('clock-step').value=hours;$('clock-step').onchange();},edit(tile,part){const next=board.slice();next[tile]=part;commit(next,'test edit');},setMode,undo:()=>$('undo').onclick(),snapshot:()=>({board,farm,undos:undo.length,habitat:habitats[mode],paused,advanceHours})};
 `)(doc,localStorage,{},s,g.loops,()=>Array(40).fill(null));
 const tank=g.item('tank','goldfish'),bed=g.item('bed','lettuce');
 api.edit(9,tank);api.setMode('steward');api.edit(17,bed);
 api.setMode('creative');assert.equal(api.snapshot().undos,1);
 api.undo();assert.equal(api.snapshot().board[9],null);
 api.setMode('steward');assert.equal(api.snapshot().undos,1);
 assert.deepEqual(api.snapshot().board[17],bed);
 api.undo();assert.equal(api.snapshot().board[17],null);
 api.edit(18,bed);api.setMode('creative');
 const changed=JSON.parse(disk.get('sunwell-workshop-1-farm'));
 changed.board[18]=null;changed.board[19]=tank;
 disk.set('sunwell-workshop-1-farm',JSON.stringify(changed));
 api.setMode('steward');assert.equal(api.snapshot().undos,0);
 assert.deepEqual(api.snapshot().board[19],tank);
 api.undo();assert.deepEqual(api.snapshot().board[19],tank);
 // Another tab edits the CURRENT mode. Merely visiting the other workbench
 // must not write the stale board over it or keep the obsolete Undo stack.
 api.edit(20,bed);
 const newer=JSON.parse(disk.get('sunwell-workshop-1-farm'));
 newer.board[20]=null;newer.board[21]=tank;
 disk.set('sunwell-workshop-1-farm',JSON.stringify(newer));
 api.setMode('creative');
 assert.deepEqual(JSON.parse(disk.get('sunwell-workshop-1-farm')).board[21],tank);
 api.setMode('steward');
 assert.equal(api.snapshot().undos,0);
 assert.deepEqual(api.snapshot().board[21],tank);
 assert.equal(api.snapshot().board[20],null);
 // A habitat-only change leaves identical layout bytes; its old Undo
 // must still be dropped and a passive mode switch must retain new settings.
 api.edit(22,bed);api.setMode('creative');
 const newerSettings={mode:'steward',habitats:{creative:'mountain',steward:'coast'},paused:true,advanceHours:24};
 disk.set('sunwell-workshop-1',JSON.stringify(newerSettings));
 api.setMode('steward');
 assert.deepEqual(JSON.parse(disk.get('sunwell-workshop-1')),newerSettings);
 assert.equal(api.snapshot().habitat,'coast');
 assert.equal(api.snapshot().paused,true);
 assert.equal(api.snapshot().advanceHours,24);
 assert.equal(api.snapshot().undos,0);
 // Explicit controls change only their intended settings, even if another
 // tab saved preferences while this workbench was open.
 disk.set('sunwell-workshop-1',JSON.stringify({mode:'creative',habitats:{creative:'coast',steward:'mountain'},paused:true,advanceHours:12}));
 api.toggleMotion();
 assert.deepEqual(JSON.parse(disk.get('sunwell-workshop-1')),{mode:'creative',habitats:{creative:'coast',steward:'mountain'},paused:false,advanceHours:12});
 api.setClock(6);
 assert.deepEqual(JSON.parse(disk.get('sunwell-workshop-1')),{mode:'creative',habitats:{creative:'coast',steward:'mountain'},paused:false,advanceHours:6});
 // An explicit Undo after another tab updates the active Stewardship
 // workbench must likewise keep the newer persisted layout intact.
 api.edit(24,tank);
 const latest=JSON.parse(disk.get('sunwell-workshop-1-farm'));
 latest.board[24]=null;latest.board[25]=bed;
 disk.set('sunwell-workshop-1-farm',JSON.stringify(latest));
 api.undo();
 assert.deepEqual(JSON.parse(disk.get('sunwell-workshop-1-farm')),latest);
 assert.equal(api.snapshot().board[24],null);
});

test('stale layout edits and save retries preserve a newer other-tab save',()=>{
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const section=src.slice(src.indexOf("const $=id=>"),src.indexOf("const notice=msg"));
 const switcher=src.slice(src.indexOf("function setMode(next)"),src.indexOf("$('creative').onclick"));
 const node=()=>({before(){},append(){},setAttribute(){},querySelector(){return null;}});
 const elems=new Map(),doc={createElement:node,getElementById(id){if(!elems.has(id))elems.set(id,node());return elems.get(id);},body:{classList:{contains:()=>false}}};
 const disk=new Map();let failing=false;
 const localStorage={getItem:k=>disk.get(k)??null,setItem(k,v){if(failing)throw Error('QuotaExceededError');disk.set(k,v);}};
 const state=new Function('document','localStorage','window',`
  const W=1,H=1,starter=()=>[null],data={tank:{goldfish:1},bed:{lettuce:1}};
  const sim={habitats:{mountain:{}},fresh:()=>({day:1,hour:0,charge:0}),milestones:{},readCropJournal:v=>v||{},readSeedBank:v=>v||{}};
  const setPreview=()=>{},toolUI=()=>{},refresh=()=>{},renderMotion=()=>{};
  ${section}
  ${switcher}
  return {edit(o,d){board=[o];farm={...farm,day:d};save();},setMode,snapshot:()=>({board,farm}),warning:()=>!saveWarning.hidden,status:()=>saveStatus.textContent,retry:()=>retrySave.onclick()};
 `)(doc,localStorage,{});
 const a={t:'tank',v:'goldfish',g:0},b={t:'bed',v:'lettuce',g:.5};
 const key='sunwell-sandbox-1';
 state.edit(a,1);
 // Other tab changes the layout after this one loads.
 disk.set(key,JSON.stringify([b]));
 state.edit(null,1);
 assert.deepEqual(JSON.parse(disk.get(key)),[b]);
 assert.deepEqual(state.snapshot().board,[null]);
 assert.equal(state.warning(),true);
 assert.match(state.status(),/another tab/i);
 state.retry();assert.deepEqual(JSON.parse(disk.get(key)),[b]);
 assert.equal(state.warning(),true);
 // Independent Stewardship layout is still writable.
 state.setMode('steward');state.edit(a,6);
 assert.equal(JSON.parse(disk.get('sunwell-workshop-1-farm')).farm.day,6);
 state.setMode('creative');state.retry();
 assert.deepEqual(JSON.parse(disk.get(key)),[b]);
 assert.deepEqual(state.snapshot().board,[null]);
 // A retry after an ordinary storage error must not overwrite a save
 // that arrived in the meantime, even in a different workbench.
 const farmKey='sunwell-workshop-1-farm';
 state.setMode('steward');failing=true;state.edit(b,7);
 const newer=JSON.parse(disk.get(farmKey));newer.farm.day=8;
 disk.set(farmKey,JSON.stringify(newer));
 failing=false;state.retry();
 assert.deepEqual(JSON.parse(disk.get(farmKey)),newer);
 assert.equal(state.snapshot().farm.day,7);
 assert.match(state.status(),/another tab/i);
});

test('a layout and its chosen habitat remain together when another tab saves or storage temporarily fails',()=>{
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const section=src.slice(src.indexOf("const $=id=>"),src.indexOf("const center="));
 const switcher=src.slice(src.indexOf("function setMode(next)"),src.indexOf("$('creative').onclick"));
 const undoHandler=src.slice(src.indexOf("$('undo').onclick"),src.indexOf("$('grow').onclick"));
 const node=()=>({before(){},append(){},setAttribute(){},querySelector(){return null;}});
 const elems=new Map(),doc={createElement:node,getElementById(id){if(!elems.has(id))elems.set(id,node());return elems.get(id);},body:{classList:{contains:()=>false}},activeElement:null};
 const disk=new Map();let failingKey='';
 const localStorage={getItem:k=>disk.get(k)??null,setItem(k,v){if(k===failingKey)throw Error('QuotaExceededError');disk.set(k,v);}};
 const g=require('../dist/greenhouse.js'),s=require('../dist/systems.js');
 const farmKey='sunwell-workshop-1-farm',settings='sunwell-workshop-1';
 const readSettings=()=>JSON.parse(disk.get(settings));
 const make=()=>new Function('document','localStorage','window','sim','loops','starter',`
  const W=8,H=5,data={tank:{goldfish:1},bed:{lettuce:1}};
  const setPreview=()=>{},toolUI=()=>{},refresh=()=>false,renderMotion=()=>{};
  ${section}
  ${switcher}
  ${undoHandler}
  return {move(h){commit(board,'move',farm,h);},edit(tile,part){const next=board.slice();next[tile]=part;commit(next,'edit');},setMode,undo:()=>$('undo').onclick(),retry:()=>retrySave.onclick(),status:()=>saveStatus.textContent,snapshot:()=>({board,farm,habitat:habitats[mode]})};
 `)(doc,localStorage,{},s,g.loops,()=>Array(40).fill(null));
 const tank=g.item('tank','goldfish'),bed=g.item('bed','lettuce');
 const tab=make();tab.setMode('steward');tab.edit(9,tank);tab.move('coast');
 const saved=JSON.parse(disk.get(farmKey));
 saved.board[10]=bed;
 disk.set(farmKey,JSON.stringify(saved));
 // A stale Undo (a previous habitat move) must not update the other tab's habitat.
 tab.undo();
 assert.equal(readSettings().habitats.steward,'coast');
 assert.deepEqual(JSON.parse(disk.get(farmKey)),saved);
 assert.equal(tab.snapshot().habitat,'mountain');
 assert.match(tab.status(),/another tab/i);
 tab.retry();assert.equal(readSettings().habitats.steward,'coast');
 // A separate tab changed just the habitat, not the layout bytes.
 const second=make();
 disk.set(settings,JSON.stringify({...readSettings(),habitats:{...readSettings().habitats,steward:'mountain'}}));
 second.edit(11,tank);
 assert.deepEqual(JSON.parse(disk.get(farmKey)),saved);
 assert.match(second.status(),/another tab/i);
 // If the layout write fails, the habitat cannot leak into durable settings.
 const third=make();failingKey=farmKey;third.move('coast');
 assert.equal(readSettings().habitats.steward,'mountain');
 assert.equal(third.snapshot().habitat,'coast');
 third.setMode('creative');third.setMode('steward');
 assert.equal(third.snapshot().habitat,'coast');
 assert.equal(readSettings().habitats.steward,'mountain');
 // A successful retry writes both and preserves unrelated preferences.
 disk.set(settings,JSON.stringify({...readSettings(),paused:true,advanceHours:24,habitats:{creative:'coast',steward:'mountain'}}));
 failingKey='';third.retry();
 assert.deepEqual(readSettings(),{mode:'steward',habitats:{creative:'coast',steward:'coast'},paused:true,advanceHours:24});
 assert.equal(third.status(),'');
 // The settings write itself can also fail after the layout succeeds.
 const fourth=make();failingKey=settings;fourth.move('mountain');
 assert.equal(readSettings().habitats.steward,'coast');
 assert.equal(fourth.snapshot().habitat,'mountain');
 assert.match(fourth.status(),/only in this tab/i);
 failingKey='';fourth.retry();
 assert.equal(readSettings().habitats.steward,'mountain');
 assert.equal(fourth.status(),'');
 // Ordinary pending preference writes are not a snapshot of the other
 // workbench's settings. Retry must only reapply the preference we changed.
 const fifth=make();failingKey=settings;fifth.setMode('creative');
 disk.set(settings,JSON.stringify({mode:'steward',habitats:{creative:'mountain',steward:'coast'},paused:true,advanceHours:1}));
 failingKey='';fifth.retry();
 assert.deepEqual(readSettings(),{mode:'creative',habitats:{creative:'mountain',steward:'coast'},paused:true,advanceHours:1});
 assert.equal(fifth.status(),'');
});

test('a failed layout read never lets a blank fallback overwrite an existing greenhouse',()=>{
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const section=src.slice(src.indexOf("const $=id=>"),src.indexOf("const notice=msg"));
 const switcher=src.slice(src.indexOf("function setMode(next)"),src.indexOf("$('creative').onclick"));
 const node=()=>({before(){},append(){},setAttribute(){},querySelector(){return null;}});
 const elems=new Map(),doc={createElement:node,getElementById(id){if(!elems.has(id))elems.set(id,node());return elems.get(id);},body:{classList:{contains:()=>false}}};
 const key='sunwell-sandbox-1',saved=JSON.stringify([{t:'tank',v:'goldfish',g:0}]);
 const disk=new Map([[key,saved]]);let readBlocked=true;
 const storage={getItem(k){if(k===key&&readBlocked)throw Error('read blocked');return disk.get(k)??null;},setItem:(k,v)=>disk.set(k,v)};
 const make=()=>new Function('document','localStorage','window',`
  const W=1,H=1,starter=()=>[null],data={tank:{goldfish:1},bed:{lettuce:1}};
  const sim={habitats:{mountain:{}},fresh:()=>({day:1,hour:0,charge:0}),milestones:{},readCropJournal:v=>v||{},readSeedBank:v=>v||{}};
  const setPreview=()=>{},toolUI=()=>{},refresh=()=>{},renderMotion=()=>{};
  ${section}
  ${switcher}
  return {edit(){board=[{t:'bed',v:'lettuce',g:0}];save();},setMode,retry:()=>retrySave.onclick(),status:()=>saveStatus.textContent};
 `)(doc,storage,{});
 const api=make();
 api.edit();
 assert.equal(disk.get(key),saved);
 assert.match(api.status(),/unable to verify/i);
 readBlocked=false;api.retry();
 assert.equal(disk.get(key),saved);
 api.setMode('steward');api.setMode('creative');api.retry();
 assert.equal(disk.get(key),saved);
 assert.match(api.status(),/unable to verify/i);
 // A transient read failure AFTER a successful load can retry, but only
 // while the original snapshot remains unchanged.
 const recovered=make();readBlocked=true;recovered.edit();
 assert.equal(disk.get(key),saved);
 readBlocked=false;recovered.retry();
 assert.equal(JSON.parse(disk.get(key))[0].t,'bed');
 assert.equal(recovered.status(),'');
 const stale=make();readBlocked=true;stale.edit();
 disk.set(key,saved);readBlocked=false;stale.retry();
 assert.equal(disk.get(key),saved);
 assert.match(stale.status(),/another tab/i);
});

test('the guide never starts from a separate stale existence probe when a saved layout is loaded',()=>{
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const section=src.slice(src.indexOf("const $=id=>"),src.indexOf("const notice=msg"));
 const node=()=>({before(){},append(){},setAttribute(){},querySelector(){return null;}});
 const elems=new Map(),doc={createElement:node,getElementById(id){if(!elems.has(id))elems.set(id,node());return elems.get(id);}};
 const key='sunwell-sandbox-1', saved=JSON.stringify([{t:'tank',v:'goldfish',g:0}]);
 const disk=new Map([[key,saved]]);let first=true;
 const storage={getItem(k){if(k===key&&first){first=false;throw Error('temporary read failure');}return disk.get(k)??null;},setItem:(k,v)=>disk.set(k,v)};
 const state=new Function('document','localStorage',`
  const W=1,H=1,starter=()=>[null],data={tank:{goldfish:1}};
  const sim={habitats:{mountain:{}},fresh:()=>({day:1,hour:0,charge:0}),milestones:{}};
  ${section}
  // The real guide's first-use branch calls reset(), which clears and saves
  // the board when the captured layout passes its conflict guard.
  if(!hasSave&&!layoutConflict(storeKey)){board=[null];save();}
  return {hasSave,board};
 `)(doc,storage);
 assert.equal(disk.get(key),saved);
 assert.equal(state.hasSave,true);
});

test('recovering a habitat read loads the same habitat used for the save baseline',()=>{
 const src=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const section=src.slice(src.indexOf("const $=id=>"),src.indexOf("const notice=msg"));
 const node=()=>({before(){},append(){},setAttribute(){},querySelector(){return null;}});
 const elems=new Map(),doc={createElement:node,getElementById(id){if(!elems.has(id))elems.set(id,node());return elems.get(id);}};
 const key='sunwell-sandbox-1',settings='sunwell-workshop-1';
 const disk=new Map([[key,JSON.stringify([{t:'tank',v:'goldfish',g:0}])],[settings,JSON.stringify({habitats:{creative:'coast'}})]]);
 let first=true;
 const storage={getItem(k){if(k===settings&&first){first=false;throw Error('temporary read failure');}return disk.get(k)??null;},setItem:(k,v)=>disk.set(k,v)};
 const state=new Function('document','localStorage',`
  const W=1,H=1,starter=()=>[null],data={tank:{goldfish:1}};
  const sim={habitats:{mountain:{},coast:{}},fresh:()=>({day:1,hour:0,charge:0}),milestones:{}};
  ${section}
  return {habitat:habitats.creative,baseline:habitatBaselines.get(storeKey),board};
 `)(doc,storage);
 assert.equal(state.baseline,'coast');
 assert.equal(state.habitat,'coast');
 assert.equal(state.board[0].t,'tank');
});
