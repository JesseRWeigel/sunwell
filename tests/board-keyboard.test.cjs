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

const pickHandler=source.slice(source.indexOf('function pick('),source.indexOf("S.addEventListener('click'"));
const noticeHandler=source.slice(source.indexOf('const notice=msg'),source.indexOf('const commit='));
function inspect({keyboard=false, guided=false, pointerFocused=true, mode='creative', tool='inspect'}={}) {
 const outside={}, oldTile={}, body={classList:{contains:name=>name==='guided'&&guided}};
 const document={activeElement:pointerFocused?oldTile:outside,body};
 let replacementCalls=0, guideCalls=0;
 const replacement={focus(){replacementCalls++;document.activeElement=this}};
 const next={dataset:{tile:'10'},setAttribute(){},focus(){guideCalls++;document.activeElement=this}};
 let tile=oldTile;
 const S={querySelector(selector){
  if(selector==='[data-tile="9"]')return tile;
  if(selector==='.lesson-tile')return next;
  return null;
 }};
 const feedback={notice:{textContent:'Placed Goldfish.'},'farm-notice':{textContent:'Placed Goldfish.'}};
 const scope={S,document,window:{},watch:false,tool,mode,board:[],selected:0,focus:0,
  $:id=>feedback[id],setPreview(){},refresh(){
   if(document.activeElement===oldTile)document.activeElement=body;
   tile=replacement;
  }};
 vm.runInNewContext(noticeHandler+pickHandler+'\npick(9,'+keyboard+');',scope);
 if(mode==='steward')return Object.values(feedback).map(node=>node.textContent);
 return {replacementCalls,guideCalls,keptOutside:document.activeElement===outside};
}
test('Tile redraw preserves pointer focus without taking over the guide or stealing unrelated focus',()=>{
 assert.deepEqual(inspect(),{replacementCalls:1,guideCalls:0,keptOutside:false});
 assert.deepEqual(inspect({pointerFocused:false}),{replacementCalls:0,guideCalls:0,keptOutside:true});
 assert.deepEqual(inspect({guided:true}),{replacementCalls:0,guideCalls:0,keptOutside:false});
 assert.deepEqual(inspect({keyboard:true,guided:true}),{replacementCalls:0,guideCalls:1,keptOutside:false});
});

test('Stewardship refreshes both feedback surfaces when tile inspection or removal changes no layout',()=>{
 assert.deepEqual(inspect({mode:'steward'}),['This space is ready to build.','This space is ready to build.']);
 assert.deepEqual(inspect({mode:'steward',tool:'erase'}),['Already empty.','Already empty.']);
});
