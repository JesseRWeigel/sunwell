const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const source=readFileSync(require.resolve('../dist/tutorial.js'),'utf8');

function workshop(mode='creative', prior=null){
 const elements=new Map(), classes=new Set(), resets=[];
 let active;
 const node=id=>{
  if(!elements.has(id))elements.set(id,{
   hidden:true,querySelectorAll:()=>[],querySelector:()=>null,setAttribute(){},removeAttribute(){},focus(){active=this;},
   classList:{add:key=>classes.add(key),remove:key=>classes.delete(key),contains:key=>classes.has(key)},
  });
  return elements.get(id);
 };
 let saved=prior?JSON.stringify(prior):null;
 const {window}=vm.runInNewContext(source+'\n;({window});',{
  document:{getElementById:node,addEventListener(){},body:node('body'),get activeElement(){return active;}},
  window:{},localStorage:{getItem:()=>saved,setItem:(_,value)=>{saved=value}},
 });
 const guide=window.sunwellTutorial;
 guide.initialize({hasSave:true,isCreative:()=>mode==='creative',reset:snapshot=>resets.push({mode,snapshot}),choose(){}});
 const render=()=>guide.render({board:Array(40).fill(null),powered:false,wet:new Set(),tool:'inspect'});
 render();
 return {node,guide,active:()=>active,classes,resets,render,saved:()=>saved,setMode(value){mode=value}};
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
