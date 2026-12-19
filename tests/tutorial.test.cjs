const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const source=readFileSync(require.resolve('../dist/tutorial.js'),'utf8');

function workshop(mode='creative', prior=null, hasSave=true){
 const elements=new Map(), classes=new Set(), resets=[],events=[];
 let active;
 const node=id=>{
  if(!elements.has(id))elements.set(id,{
   hidden:true,querySelectorAll:()=>[],querySelector:()=>null,setAttribute(){},removeAttribute(){},focus(){active=this;},
   classList:{add:key=>classes.add(key),remove:key=>classes.delete(key),contains:key=>classes.has(key)},
  });
  return elements.get(id);
 };
 let saved=prior?JSON.stringify(prior):null, failWrites=false, failReset=false;
 const {window}=vm.runInNewContext(source+'\n;({window});',{
  document:{getElementById:node,addEventListener(){},body:node('body'),get activeElement(){return active;}},
  window:{},localStorage:{getItem:()=>saved,setItem:(_,value)=>{const record=JSON.parse(value);if(failWrites===true||(typeof failWrites==='function'&&failWrites(record)))throw new Error('QuotaExceededError');events.push(['guide',record]);saved=value}},
 });
 const guide=window.sunwellTutorial;
 guide.initialize({hasSave,isValidLayout:a=>Array.isArray(a)&&a.length===40&&a.every(o=>o===null||['tank','pipe','filter','bed','solar','battery','lamp'].includes(o.t)),isCreative:()=>mode==='creative',reset:(snapshot,options)=>{events.push(['reset',options]);if(failReset)return false;resets.push({mode,snapshot});return true},choose(){}});
 const render=()=>guide.render({board:Array(40).fill(null),powered:false,wet:new Set(),tool:'inspect'});
 render();
 return {node,guide,events,failReset(value){failReset=value},active:()=>active,classes,resets,render,saved:()=>saved,failWrites(value){failWrites=value},setMode(value){mode=value}};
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
