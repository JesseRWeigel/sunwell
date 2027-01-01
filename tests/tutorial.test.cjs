const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const source=readFileSync(require.resolve('../dist/tutorial.js'),'utf8');

function workshop(mode='creative', prior=null, hasSave=true, initialBoard=Array(40).fill(null)){
 const elements=new Map(), classes=new Set(), resets=[],events=[],cameraTargets=[];
 let active; const workbenchRefreshes=[];
 const node=id=>{
  if(!elements.has(id))elements.set(id,{
   hidden:true,querySelectorAll:()=>[],querySelector:()=>null,setAttribute(){},removeAttribute(){},focus(){active=this;},
   classList:{add:key=>classes.add(key),remove:key=>classes.delete(key),contains:key=>classes.has(key)},
  });
  return elements.get(id);
 };
 let saved=prior?JSON.stringify(prior):null, failWrites=false, failReset=false, layoutConflict=false;
 const tileAttrs=Array.from({length:40},(_,i)=>new Map([['tabindex',i===0?'0':'-1']]));
 const tiles=tileAttrs.map((attrs,i)=>({
  ...node('tile-'+i),classList:{add(){},remove(){}},dataset:{tile:String(i)},setAttribute:(key,value)=>attrs.set(key,value),
  removeAttribute:key=>attrs.delete(key)
 }));
 const tabEntries=()=>tiles.filter((_,i)=>tileAttrs[i].get('tabindex')==='0');
 const scene=node('scene');
 scene.querySelector=selector=>selector==='[tabindex="0"]'?tabEntries()[0]:
  selector==='.lesson-tile'?tiles.find((_,i)=>tileAttrs[i].has('aria-description')):
  tiles[Number(selector.match(/"(\d+)"/)?.[1])];
 const entries=[];
 scene.dispatchEvent=e=>entries.push(e.detail);
 const {window}=vm.runInNewContext(source+'\n;({window});',{
  document:{getElementById:node,addEventListener(){},body:node('body'),get activeElement(){return active;}},
  window:{sunwellTerraceView:{followGuide:i=>cameraTargets.push(i)}},CustomEvent:class{constructor(_,options){this.detail=options.detail;}},localStorage:{getItem:()=>saved,setItem:(_,value)=>{const record=JSON.parse(value);if(failWrites===true||(typeof failWrites==='function'&&failWrites(record)))throw new Error('QuotaExceededError');events.push(['guide',record]);saved=value}},
 });
 const guide=window.sunwellTutorial;
 guide.initialize({hasSave,isValidLayout:a=>Array.isArray(a)&&a.length===40&&a.every(o=>o===null||['tank','pipe','filter','bed','solar','battery','lamp'].includes(o.t)),isCreative:()=>mode==='creative',hasLayoutConflict:()=>layoutConflict,reset:(snapshot,options)=>{events.push(['reset',options]);if(failReset)return false;resets.push({mode,snapshot});return true},choose(){},refreshWorkbench(){workbenchRefreshes.push(classes.has('guided'))}});
 const render=(board=initialBoard)=>guide.render({board,powered:false,wet:new Set(),tool:'inspect'});
 render();
 return {node,guide,events,entries,cameraTargets,workbenchRefreshes,tabEntries:()=>tabEntries().map(tile=>+tile.dataset.tile),failReset(value){failReset=value},setLayoutConflict(value){layoutConflict=value},active:()=>active,classes,resets,render,saved:()=>saved,failWrites(value){failWrites=value},externalWrite(value){saved=value===null?null:JSON.stringify(value)},setMode(value){mode=value}};
}
test('dismissal clears the pending tutorial action as well as its panel',()=>{
 const w=workshop();
 w.node('help').onclick();
 assert.equal(w.node('tutorial').hidden,false);
 w.guide.dismissConfirmation?.();
 assert.equal(w.node('tutorial').hidden,true);
 w.node('lessonNext').onclick();
 assert.deepEqual(w.resets,[]);
});
test('stale start and return cannot change another mode or its guide backup',()=>{
 const previous=Array(40).fill(null);previous[5]={t:'pipe',v:'blue',g:0};
 for(const prior of [null,{active:false,previous}]){
  const w=workshop('creative',prior);
  const old=w.saved();
  w.node('help').onclick();
  w.setMode('steward');
  w.node('lessonNext').onclick();
  w.node('help').onclick();
  w.node('lessonSkip').onclick();
  assert.deepEqual(w.resets,[]);
  assert.equal(w.saved(),old);
 }
});
test('a persisted guide flag cannot activate or write a Stewardship session',()=>{
 const prior={active:true,previous:Array(40).fill(null)};
 const w=workshop('steward',prior);
 assert.equal(w.classes.has('guided'),false);
 assert.equal(w.node('tutorial').hidden,true);
 assert.equal(w.saved(),JSON.stringify(prior));
});

test('growth hands guide focus to Build freely only when growth held focus',()=>{
 for(const control of ['grow','lessonSkip']){
  const w=workshop('creative',{active:true});
  const board=Array(40).fill(null);
  for(const [tile,t] of [[9,'tank'],[10,'pipe'],[18,'filter'],[17,'bed'],[13,'solar']])board[tile]={t,g:0};
  const snapshot={board,powered:true,wet:new Set([9,10,18,17]),tool:'solar'};
  w.guide.render(snapshot);
  w.node(control).focus();
  board[17].g=.1;
  w.guide.render(snapshot);
  assert.equal(w.node('grow').disabled,true);
  assert.equal(w.active(),w.node(control==='grow'?'lessonNext':control));
  w.node('lessonSkip').focus();
  w.guide.render(snapshot);
  assert.equal(w.active(),w.node('lessonSkip'));
 }
});

test('guide confirmation focuses the safe choice, and returning focuses Help again',()=>{
 const prior={active:false,previous:Array(40).fill(null)};
 const w=workshop('creative',prior);
 w.node('help').focus();
 w.node('help').onclick();
 assert.equal(w.active(),w.node('lessonSkip'));
 w.node('lessonNext').onclick();
 assert.equal(w.resets.length,1);
 assert.equal(w.active(),w.node('help'));
});


test('a failed recovery write leaves the greenhouse untouched and allows retry',()=>{
 const w=workshop();
 const board=Array(40).fill(null);
 board[5]={t:'tank',v:'goldfish',g:0};
 w.guide.render({board,powered:false,wet:new Set(),tool:'inspect'});
 w.node('help').onclick();
 w.failWrites(true);
 w.node('lessonNext').onclick();
 assert.deepEqual(w.resets,[]);
 assert.equal(w.saved(),null);
 assert.equal(w.node('tutorial').hidden,false);
 assert.match(w.node('lessonText').textContent,/unchanged/);
 assert.equal(w.active(),w.node('lessonSkip'));
 w.failWrites(false);
 w.node('lessonNext').onclick();
 assert.equal(w.resets.length,1);
 assert.deepEqual(JSON.parse(w.saved()),{active:true,previous:board});
});

test('failed guide backup can be dismissed without replacing the saved greenhouse',()=>{
 const w=workshop();
 w.node('help').onclick();
 w.failWrites(true);
 w.node('lessonNext').onclick();
 w.node('lessonSkip').onclick();
 assert.deepEqual(w.resets,[]);
 assert.equal(w.node('tutorial').hidden,true);
 assert.equal(w.active(),w.node('help'));
});

test('first-visit guide can start without replacing an existing greenhouse',()=>{
 const w=workshop('creative',null,false);
 assert.equal(w.resets.length,1);
 assert.deepEqual(JSON.parse(w.saved()),{active:true,previous:null});
});


const recoveryBoard=()=>Array.from({length:40},(_,i)=>i===5?{t:'tank',v:'goldfish',g:0}:null);

test('a failed layout write keeps the guide recovery copy until retry succeeds',()=>{
 const previous=recoveryBoard();
 const w=workshop('creative',{active:false,previous});
 w.node('help').onclick();
 w.failReset(true);
 w.node('lessonNext').onclick();
 assert.deepEqual(w.resets,[]);
 assert.deepEqual(JSON.parse(w.saved()),{active:false,previous});
 assert.match(w.node('lessonText').textContent,/unchanged/);
 assert.equal(w.active(),w.node('lessonSkip'));
 w.failReset(false);
 w.node('lessonNext').onclick();
 assert.equal(w.resets.length,1);
 assert.equal(JSON.stringify(w.resets[0].snapshot),JSON.stringify(previous));
 assert.deepEqual(JSON.parse(w.saved()),{active:false,previous:null});
 assert.deepEqual(w.events.map(([kind,value])=>[kind,kind==='guide'?!!value.previous:value?.requireSave]),[
  ['guide',true],['reset',true],['guide',true],['reset',true],['guide',false]
 ]);
});

test('failed backup cleanup after restoration leaves an inactive guide on reload',()=>{
 const previous=recoveryBoard();
 const w=workshop('creative',{active:true,previous});
 w.failWrites(true);
 w.node('lessonSkip').onclick();
 assert.equal(JSON.parse(w.saved()).active,true);
 w.node('help').onclick();
 w.failWrites(record=>record.previous===null);
 w.node('lessonNext').onclick();
 assert.equal(w.resets.length,1);
 assert.equal(JSON.stringify(w.resets[0].snapshot),JSON.stringify(previous));
 const saved=JSON.parse(w.saved());
 assert.deepEqual(saved,{active:false,previous});
 const reload=workshop('creative',saved);
 assert.deepEqual(reload.resets,[]);
 assert.equal(reload.classes.has('guided'),false);
 assert.equal(reload.node('tutorial').hidden,true);
});

test('an invalid recovery record does not trap the guide or touch the saved greenhouse',()=>{
 const previous=Array(40).fill(null);previous[5]={t:'unknown',v:'invalid',g:0};
 const prior={active:false,previous};
 const w=workshop('creative',prior);
 w.node('help').onclick();
 assert.equal(w.node('lessonTitle').textContent,'Try a guided build?');
 w.node('lessonSkip').onclick();
 assert.deepEqual(w.events,[]);
 assert.equal(w.saved(),JSON.stringify(prior));
 w.node('help').onclick();
 w.node('lessonNext').onclick();
 assert.equal(w.resets.length,1);
 assert.deepEqual(JSON.parse(w.saved()),{active:true,previous:Array(40).fill(null)});
});

test('a fresh or resumed guide puts its first pending step at the board Tab entry without stealing focus',()=>{
 const fresh=workshop('creative',null,false);
 assert.deepEqual(fresh.tabEntries(),[9]);
 assert.deepEqual(fresh.entries,[9]);
 assert.equal(fresh.active(),undefined);
 const board=Array(40).fill(null);
 board[9]={t:'tank'};
 const resumed=workshop('creative',{active:true},true,board);
 assert.deepEqual(resumed.tabEntries(),[10]);
 assert.deepEqual(resumed.entries,[10]);
 assert.equal(resumed.active(),undefined);
 resumed.node('lessonSkip').focus();
 board[10]={t:'pipe'};
 resumed.render(board);
 assert.deepEqual(resumed.tabEntries(),[18]);
 assert.equal(resumed.active(),resumed.node('lessonSkip'));
 assert.deepEqual(workshop().tabEntries(),[0]);
});

test('undoing growth resets the completion handoff for the next growth',()=>{
 const w=workshop('creative',{active:true});
 const board=Array(40).fill(null);
 for(const [tile,t] of [[9,'tank'],[10,'pipe'],[18,'filter'],[17,'bed'],[13,'solar']])board[tile]={t,g:0};
 const snapshot={board,powered:true,wet:new Set([9,10,18,17]),tool:'solar'};
 w.guide.render(snapshot);
 w.node('grow').focus();
 board[17].g=.1;
 w.guide.render(snapshot);
 assert.equal(w.active(),w.node('lessonNext'));
 board[17].g=0;
 w.guide.render(snapshot);
 assert.equal(w.node('grow').disabled,false);
 w.node('grow').focus();
 board[17].g=.1;
 w.guide.render(snapshot);
 assert.equal(w.node('grow').disabled,true);
 assert.equal(w.active(),w.node('lessonNext'));
});

test('starting a guide with a different tank armed selects the promised goldfish, not the stale variant',()=>{
 const greenhouse=readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const palette=greenhouse.slice(greenhouse.indexOf('function palette(){'),greenhouse.indexOf('function toolUI(){'));
 const reset=greenhouse.slice(greenhouse.indexOf(' reset(snapshot,{requireSave=false}={}){'),greenhouse.indexOf(' choose(t){'));
 const outcome=new Function(`
  const W=8,H=5,data={tank:{goldfish:['Goldfish'],trout:['Rainbow trout']}},names={tank:'Fish tank'};
  let board=Array(40).fill(null),tool='tank',variant='trout',previewTile=5,undo=[],selected=5,focus=5,mode='creative';
  const buttons=new Map(), paletteNode={append:button=>buttons.set(button.dataset.tool,button)};
  const document={body:{classList:{contains:()=>true}},createElement:()=>({dataset:{},setAttribute(){}})};
  const $=()=>paletteNode, valid=Array.isArray, write=()=>false, save=()=>{}, storeKey='test',
   toolUI=()=>{},drawPlacement=()=>{},notice=()=>{};
  const refresh=()=>buttons.get('tank').onclick();
  ${palette}
  palette();
  const bridge={${reset}};
  const previous=Array(40).fill(null);
  const failed=bridge.reset(previous,{requireSave:true});
  const afterFailure={tool,variant,previewTile};
  const success=bridge.reset();
  return {failed,afterFailure,success,tool,variant,previewTile};
 `)();
 assert.deepEqual(outcome,{failed:false,afterFailure:{tool:'tank',variant:'trout',previewTile:5},success:true,tool:'tank',variant:'goldfish',previewTile:null});
});

test('guide tracks the active placement for the camera and releases it on skip or completion',()=>{
 const w=workshop('creative',{active:true});
 assert.equal(w.cameraTargets.at(-1),9);
 const board=Array(40).fill(null);
 for(const [tile,t] of [[9,'tank'],[10,'pipe'],[18,'filter'],[17,'bed']])board[tile]={t,g:0};
 w.render(board);assert.equal(w.cameraTargets.at(-1),13);
 w.node('lessonSkip').onclick();assert.equal(w.cameraTargets.at(-1),null);
 const finished=workshop('creative',{active:true});
 board[13]={t:'solar',g:0};
 finished.guide.render({board,powered:true,wet:new Set([9,10,18,17]),tool:'solar'});
 assert.equal(finished.cameraTargets.at(-1),null);
});


test('a stale guide confirmation cannot replace a newer recovery copy',()=>{
 const w=workshop();
 const original=recoveryBoard();
 w.render(original);
 w.node('help').onclick();
 const newer=Array(40).fill(null);newer[8]={t:'solar',v:'glass',g:0};
 w.externalWrite({active:true,previous:newer});
 w.node('lessonNext').onclick();
 assert.deepEqual(w.resets,[]);
 assert.deepEqual(JSON.parse(w.saved()),{active:true,previous:newer});
 assert.match(w.node('lessonText').textContent,/another tab/i);
 assert.match(w.node('lessonText').textContent,/reload/i);
});

test('an old tab cannot restore or clear a recovery copy changed by another tab',()=>{
 const old=recoveryBoard(), newer=Array(40).fill(null);
 newer[7]={t:'pipe',v:'copper',g:0};
 const w=workshop('creative',{active:false,previous:old});
 w.node('help').onclick();
 w.externalWrite({active:true,previous:newer});
 w.node('lessonNext').onclick();
 assert.deepEqual(w.resets,[]);
 assert.deepEqual(JSON.parse(w.saved()),{active:true,previous:newer});
 assert.match(w.node('lessonText').textContent,/another tab/i);
 const active=workshop('creative',{active:true,previous:old});
 active.externalWrite({active:false,previous:newer});
 active.node('lessonSkip').onclick();
 assert.deepEqual(JSON.parse(active.saved()),{active:false,previous:newer});
});

test('a stale working layout cannot become the guide recovery copy or change existing recovery metadata',()=>{
 const board=recoveryBoard();
 for(const prior of [null,{active:true,previous:board}]){
  const w=workshop('creative',prior,true,board);
  if(prior)w.node('lessonSkip').onclick();
  const before=w.saved();
  w.node('help').onclick();w.setLayoutConflict(true);
  w.node('lessonNext').onclick();
  assert.deepEqual(w.resets,[]);
  assert.equal(w.saved(),before);
  assert.match(w.node('lessonText').textContent,/Another tab saved a newer greenhouse.*Reload/);
 }
});

test('leaving the guide immediately refreshes the regular workbench outside guided mode',()=>{
 const w=workshop('creative',{active:true});
 assert.equal(w.classes.has('guided'),true);
 w.node('lessonSkip').onclick();
 assert.deepEqual(w.workbenchRefreshes,[false]);
 const completed=workshop('creative',{active:true});
 const board=Array(40).fill(null);
 for(const [tile,t] of [[9,'tank'],[10,'pipe'],[18,'filter'],[17,'bed'],[13,'solar']])board[tile]={t,g:.5};
 completed.guide.render({board,powered:true,wet:new Set([9,10,18,17]),tool:'solar'});
 completed.node('lessonNext').onclick();
 assert.deepEqual(completed.workbenchRefreshes,[false]);
});
