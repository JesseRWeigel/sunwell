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
