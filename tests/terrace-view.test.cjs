const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../dist/terrace-view.js'),'utf8');

function terrace() {
 let tiles=[],entry=null,viewBox=null;
 const listeners={},cameraListeners={},viewport={matches:true,addEventListener(k,fn){listeners[k]=fn;}};
 const buttons=['all','west','east'].map(view=>({dataset:{view},setAttribute(){}}));
 const switcher={addEventListener(k,fn){cameraListeners[k]=fn;},querySelectorAll:()=>buttons};
 const scene={
  addEventListener(k,fn){listeners[k]=fn;},setAttribute(k,v){if(k==='viewBox')viewBox=v;},
  querySelector(selector){if(selector.includes('tabindex'))return tiles.find(t=>t.tabIndex===0);
   return tiles[Number(selector.match(/"(\d+)"/)[1])];},
  dispatchEvent(event){entry=event.detail;}
 };
 const document={activeElement:null,getElementById:id=>id==='scene'?scene:switcher};
 const window={};
 const redraw=index=>{tiles=Array.from({length:40},(_,i)=>({dataset:{tile:String(i)},tabIndex:i===index?0:-1,
  focus(){document.activeElement=this;}}));};
 redraw(0);
 vm.runInNewContext(source,{document,window,matchMedia:()=>viewport,CustomEvent:class{constructor(_,o){this.detail=o.detail;}}});
 return {
  redraw,entry:()=>entry,viewBox:()=>viewBox,disabled:view=>!!buttons.find(b=>b.dataset.view===view).disabled,stops:()=>tiles.filter(t=>t.tabIndex===0).map(t=>+t.dataset.tile),
  pick:view=>cameraListeners.click({target:{closest:()=>buttons.find(b=>b.dataset.view===view)}}),
  resize:matches=>{viewport.matches=matches;listeners.change();},camera:window.sunwellTerraceView,document,
  focusTile:i=>tiles[i].focus(),
 };
}
test('redrawing a cropped terrace keeps one keyboard entry on the visible half without stealing focus',()=>{
 const w=terrace();w.pick('east');assert.deepEqual(w.stops(),[4]);
 const control={};w.document.activeElement=control;
 w.redraw(16);w.camera.reconcileEntry();
 assert.deepEqual(w.stops(),[20]);assert.equal(w.entry(),20);
 assert.equal(w.document.activeElement,control);
});
test('restoring a narrow crop moves active tile focus, while whole terrace and watch leave it alone',()=>{
 const w=terrace();w.pick('east');w.resize(false);w.redraw(9);w.focusTile(9);
 assert.deepEqual(w.stops(),[9]);w.resize(true);
 assert.deepEqual(w.stops(),[12]);assert.equal(w.document.activeElement.dataset.tile,'12');
 w.camera.setWatching(true);w.redraw(9);w.camera.reconcileEntry();
 assert.deepEqual(w.stops(),[9]);
 w.camera.setWatching(false);assert.deepEqual(w.stops(),[12]);
 w.pick('all');w.redraw(9);w.camera.reconcileEntry();assert.deepEqual(w.stops(),[9]);
});

test('guided placement cannot be hidden by the opposite mobile camera; clearing the target restores free movement',()=>{
 const w=terrace();w.pick('east');w.camera.followGuide(9);
 assert.equal(w.viewBox(),'106 47 372 467');assert.equal(w.disabled('east'),true);
 w.pick('east');assert.equal(w.viewBox(),'106 47 372 467');
 w.pick('all');assert.equal(w.viewBox(),'0 0 1000 620');
 w.camera.followGuide(13);w.pick('west');
 assert.equal(w.viewBox(),'0 0 1000 620');
 assert.equal(w.disabled('west'),true);assert.equal(w.disabled('east'),false);
 w.pick('east');assert.equal(w.viewBox(),'442 47 372 467');
 w.camera.followGuide(null);w.pick('west');
 assert.equal(w.disabled('west'),false);assert.equal(w.viewBox(),'106 47 372 467');
});
test('narrowing the viewport after the guide advances on desktop reveals the current target',()=>{
 const w=terrace();w.pick('west');w.resize(false);
 w.camera.followGuide(13);w.redraw(13);
 w.resize(true);
 assert.equal(w.viewBox(),'442 47 372 467');
 assert.deepEqual(w.stops(),[13]);
});
