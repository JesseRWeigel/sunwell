const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync(require.resolve('../dist/index.html'),'utf8');

test('Stewardship mirrors feedback without announcing it twice',()=>{
 const paragraphs=html.match(/<p\b[^>]*>/g);
 const mirror=paragraphs.find(x=>x.includes('id="farm-notice"'));
 const global=paragraphs.find(x=>x.includes('id="notice"'));
 assert.ok(mirror);
 assert.doesNotMatch(mirror,/\b(?:role|aria-live)=/);
 assert.match(global,/\brole="status"/);
});

test('Creative and guide feedback is visible, except during the uncluttered watch view',()=>{
 const vm=require('node:vm');
 const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
 const fieldStatus=source.slice(source.indexOf('function fieldStatus(){'),source.indexOf('function setMode(next)'));
 const g=require('../dist/greenhouse.js'),s=require('../dist/systems.js');
 for(const [mode,watch,guided,hidden] of [
   ['creative',false,false,false],['creative',false,true,false],
   ['creative',true,false,true],['steward',false,false,true],['steward',true,false,true]
 ]){
  const classes=new Set(['sr-only']);
  const elements=new Map();
  const $=id=>{
   if(!elements.has(id))elements.set(id,{id,setAttribute(){},removeAttribute(){},classList:{toggle(name,value){assert.equal(id,'notice');if(value)classes.add(name);else classes.delete(name);}}});
   return elements.get(id);
  };
  const document={body:{classList:{contains:name=>name==='guided'&&guided}},querySelector:()=>$('over')};
  vm.runInNewContext(fieldStatus+'\nfieldStatus();',{
    $, document,mode,watch,board:Array(40).fill(null),farm:s.fresh(),advanceHours:6,
    habitats:{creative:'mountain',steward:'mountain'},sim:s,loops:g.loops,describeAdvance:g.describeAdvance,previewCreativeGrowth:g.previewCreativeGrowth,forecast:$('farm-next')
  });
  assert.equal(classes.has('sr-only'),hidden,`${mode}, watch ${watch}, guide ${guided}`);
 }
});
