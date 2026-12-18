const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
const handler=source.slice(source.indexOf("S.addEventListener('keydown'"),source.indexOf("$('variant').onclick"));
function escape(tool,guided,onTile=true) {
 let keydown, clicked=0,prevented=0;
 const S={addEventListener(name,fn){assert.equal(name,'keydown');keydown=fn;}};
 const $=id=>{assert.equal(id,'palette');return {querySelector(selector){assert.equal(selector,'[data-tool="inspect"]');return {click(){clicked++}}}}};
 const document={body:{classList:{contains(name){assert.equal(name,'guided');return guided;}}}};
 vm.runInNewContext(handler,{S,$,document,tool,W:8,H:5});
 keydown({key:'Escape',target:{matches:()=>onTile,dataset:{tile:'9'}},preventDefault(){prevented++}});
 return [clicked,prevented];
}
test('Escape on a board tile disarms a build tool without interrupting the guide',()=>{
 assert.deepEqual(escape('erase',false),[1,1]);
 assert.deepEqual(escape('tank',false),[1,1]);
 assert.deepEqual(escape('erase',true),[0,0]);
 assert.deepEqual(escape('inspect',false),[0,0]);
 assert.deepEqual(escape('erase',false,false),[0,0]);
});
