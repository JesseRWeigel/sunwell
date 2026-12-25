const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
const handler=source.slice(source.indexOf('function renderInspectShortcut(){'),source.indexOf('function detail(){'));
test('inspection shortcut follows selection, mode and board changes, and explicitly jumps to details',()=>{
 const elements={};
 const calls=[];
 const $=id=>elements[id]??=(id==='infoTitle'?{focus:opts=>calls.push(['focus',opts.preventScroll])}:id==='observe'?{scrollIntoView:opts=>calls.push(['scroll',opts.block,opts.inline])}:{});
 const context=vm.createContext({$, board:[{t:'tank',v:'goldfish'},null],data:{tank:{goldfish:['Goldfish']}},selected:-1,tool:'inspect'});
 vm.runInContext(handler+'\nrenderInspectShortcut();',context);
 assert.equal($('inspect-shortcut').hidden,true);
 for(const [selected,tool,label] of [[0,'inspect','Details: Goldfish ↓'],[1,'inspect','Details: Empty floor ↓'],[0,'tank',''],[-1,'inspect','']]){
   context.selected=selected; context.tool=tool;vm.runInContext('renderInspectShortcut()',context);
   assert.equal($('inspect-shortcut').hidden,!label);
   assert.equal($('inspect-shortcut').textContent,label);
 }
 assert.deepEqual(calls,[]);
 $('inspect-shortcut').onclick();
 assert.deepEqual(calls,[['focus',true],['scroll','start','nearest']]);
});
