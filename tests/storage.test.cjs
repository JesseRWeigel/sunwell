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
  const setPreview=()=>{},toolUI=()=>{},refresh=()=>{};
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
