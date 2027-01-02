const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const sim=require('../dist/systems.js'),game=require('../dist/greenhouse.js');
const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');
const html=fs.readFileSync(require.resolve('../dist/index.html'),'utf8');

function fixture(savedHours,mode='steward'){
 const board=Array(40).fill(null);
 for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','clay'],[13,'solar','silicon'],[14,'battery','starter']])board[i]=game.item(t,v);
 const farm={...sim.fresh(),hour:17,charge:0};
 const disk=new Map([
  ['sunwell-workshop-1',JSON.stringify({mode,advanceHours:savedHours})],
  ['sunwell-workshop-1-farm',JSON.stringify({board,farm})],
  ['sunwell-sandbox-1',JSON.stringify(board)]
 ]);
 const nodes=new Map(),writes=[];
 const $=id=>{
  if(!nodes.has(id))nodes.set(id,{id,append(){},before(){},setAttribute(){},removeAttribute(){},focus(){document.activeElement=this;},classList:{toggle(){}},querySelector(){return null;}});
  return nodes.get(id);
 };
 const document={getElementById:$,createElement:()=>({append(){},setAttribute(){}}),body:{classList:{contains:()=>false}},querySelector:()=>$('over')};
 const localStorage={getItem:k=>disk.get(k),setItem(k,v){writes.push(k);disk.set(k,v);}};
 const definitions=source.slice(source.indexOf('const W=8'),source.indexOf('function starter()'));
 const state=source.slice(source.indexOf('const $=id=>'),source.indexOf('const center='));
 const handlers=source.slice(source.indexOf("$('grow').onclick"),source.indexOf("const viewToggle="));
 assert.ok(handlers.includes("$('clock-step').onchange"),'missing clock selection handler');
 const field=source.slice(source.indexOf('function fieldStatus(){'),source.indexOf('function setMode(next)'));
 return {nodes,writes,disk,document,api:new Function('document','localStorage','sim','loops','starter','describeAdvance','mature','previewCreativeGrowth',
  `${definitions}${state}${field}
  function refresh(){fieldStatus();}
  ${handlers}
  fieldStatus();
  return {forecast(){return forecast.textContent;},select(v){$('clock-step').value=v;$('clock-step').onchange();},
   grow(){$('grow').onclick();},jump(){$('next-harvest').onclick();},render(){fieldStatus();},snapshot(){return {board,farm,undos:undo.length,advanceHours};},
   inspectMode(m){mode=m;fieldStatus();}};
 `)(document,localStorage,sim,game.loops,()=>Array(40).fill(null),game.describeAdvance,game.mature,game.previewCreativeGrowth)};
}

test('workbench offers accessible 1, 6, 12 and 24 hour controls, hidden initially in Creative',()=>{
 assert.match(html,/<label[^>]*id="clock-step-control"[^>]*hidden/);
 assert.match(html,/<select id="clock-step"[^>]*>[\s\S]*<option value="1">1 hour<\/option>[\s\S]*<option value="6" selected>6 hours<\/option>[\s\S]*<option value="12">12 hours<\/option>[\s\S]*<option value="24">24 hours<\/option>[\s\S]*<\/select>/);
});
test('one hour from 17:00 stops exactly at dusk; displayed forecast uses the same budget',()=>{
 const {api,nodes,writes,disk}=fixture(undefined);
 const before=structuredClone(api.snapshot());
 assert.equal(before.advanceHours,6);
 api.select('1');
 assert.equal(nodes.get('grow').textContent,'Advance 1 hour');
 assert.match(api.forecast(),/Next 1 hour: 1 bed grows.*65 Wh left/);
 assert.deepEqual(api.snapshot().board,before.board);
 assert.deepEqual(api.snapshot().farm,before.farm);
 assert.equal(api.snapshot().undos,0);
 assert.deepEqual(writes,['sunwell-workshop-1']);
 assert.equal(JSON.parse(disk.get('sunwell-workshop-1')).advanceHours,1);
 assert.equal(fixture(JSON.parse(disk.get('sunwell-workshop-1')).advanceHours).api.snapshot().advanceHours,1);
 api.grow();
 const actual=api.snapshot();
 assert.equal(actual.farm.hour,18);assert.equal(actual.farm.charge,65);assert.equal(actual.undos,1);
});
test('12 and 24 hour steps match direct hourly simulation; invalid preference defaults to six',()=>{
 for(const h of [12,24]){
  const {api,nodes}=fixture(h),before=structuredClone(api.snapshot());
  assert.equal(before.advanceHours,h);
  assert.match(api.forecast(),new RegExp('Next '+h+' hours:'));
  api.grow();
  const direct=sim.advance(before.board,game.loops(before.board),before.farm,'mountain',h);
  assert.deepEqual(api.snapshot().board,direct.layout);assert.deepEqual(api.snapshot().farm,direct.next);
 }
 for(const invalid of [0,7,'12',null])assert.equal(fixture(invalid).api.snapshot().advanceHours,6);
});
test('Creative retains Let it grow and hides the time-step preference; invalid selections never change storage',()=>{
 const {api,nodes,writes}=fixture(24,'creative');
 assert.equal(nodes.get('clock-step-control').hidden,true);
 assert.equal(nodes.get('grow').textContent,'Let it grow');
 api.select('1');assert.equal(writes.length,0);
 api.inspectMode('steward');
 assert.equal(nodes.get('clock-step-control').hidden,false);
 assert.equal(nodes.get('grow').textContent,'Advance 24 hours');
 api.select('999');assert.equal(api.snapshot().advanceHours,24);assert.equal(writes.length,0);
});

test('one-hour and day-long crop inspection forecasts use the selected interval',()=>{
 const vm=require('node:vm');
 const fn=source.slice(source.indexOf('function detail(){'),source.indexOf('function refresh(){'));
 const {api}=fixture(6),{board,farm}=api.snapshot(),before=structuredClone({board,farm});
 const inspect=(selected,advanceHours)=>{
  let lines;
  const box={querySelectorAll:()=>[],append(){}};
  vm.runInNewContext(fn+'\ndetail()',{
   $:()=>box,board,farm,mode:'steward',selected,habitats:{steward:'mountain'},sim,loops:game.loops,energy:game.energy,
   advanceHours,watery:o=>['tank','pipe','filter','bed'].includes(o.t),renderInspectShortcut(){},cropStatus:game.cropStatus,
   data:{bed:{lettuce:['Lettuce','']},battery:{starter:['Cell rack','']}},listStats:info=>{lines=Array.from(info);return {};},document:{createElement:()=>({})}
  });
  return lines.join(' ');
 };
 assert.match(inspect(17,1),/Next 1 hour: 0% grown → 5% grown/);
 const actual=sim.advance(board,game.loops(board),farm,'mountain',24);
 const end=game.cropStatus(actual.layout[17].g);
 assert.ok(inspect(17,24).includes('Next 24 hours: 0% grown → '+end));
 assert.match(inspect(14,24),/Next 24 hours: 15 → 12 hours of circulation/);
 assert.deepEqual({board,farm},before);
});

test('power inspector forecasts charge lost by removing solar before plumbing is built',()=>{
 const vm=require('node:vm'), fn=source.slice(source.indexOf('function detail(){'),source.indexOf('function refresh(){'));
 const board=Array(40).fill(null);board[13]=game.item('solar','silicon');board[14]=game.item('battery','starter');
 const farm={...sim.fresh(),hour:18,charge:120},before=structuredClone({board,farm});
 let lines;
 const box={querySelectorAll:()=>[],append(){}};
 vm.runInNewContext(fn+'\ndetail()',{
  $:()=>box,board,farm,mode:'steward',selected:13,habitats:{steward:'mountain'},sim,loops:game.loops,energy:game.energy,
  advanceHours:24,watery:o=>false,renderInspectShortcut(){},cropStatus:game.cropStatus,
  data:{solar:{silicon:['Salvaged silicon','']}},listStats:info=>{lines=Array.from(info);return {};},document:{createElement:()=>({})}
 });
 assert.match(lines.join(' '),/Next 24 hours: no filtered return loop · 280 → 120 Wh left in storage/);
 assert.deepEqual({board,farm},before);
});

test('advancing across dusk reports the newly mature crop and actual pump outage',()=>{
 const {api,disk,nodes}=fixture(6);
 // Reuse the real handler through fixture with an hourly step that crosses dusk.
 const before=api.snapshot();
 before.board[17].g=.96;
 before.board[14]=null;
 api.grow();
 const after=api.snapshot();
 assert.equal(after.board[17].g,1);
 assert.equal(after.farm.hour,23);
 assert.match(nodes.get('farm-notice').textContent,/1 bed became mature.*circulation off for 5 of 6 hours/i);
 assert.equal(after.undos,1);
});

test('Stewardship can advance exactly until the earliest harvest, even across an outage and midnight',()=>{
 const {api,nodes,writes,disk,document}=fixture(6);
 const before=structuredClone(api.snapshot());
 before.board[17].g=.9;
 const live=api.snapshot();
 live.board[17].g=.9;
 live.board[14]=null;
 before.board[14]=null;
 api.render();
 const button=nodes.get('next-harvest');
 assert.equal(button.hidden,false);
 assert.equal(button.disabled,false);
 assert.match(button.textContent,/Advance to harvest/);
 const forecast=nodes.get('next-harvest-preview').textContent;
 assert.match(forecast,/Day 2 · 07:00.*1 bed.*circulation off for 12/i);
 assert.deepEqual(api.snapshot(),before,'a forecast does not alter time or crops');
 assert.equal(writes.length,0);
 document.activeElement=button;
 api.jump();
 const expected=sim.advance(before.board,game.loops(before.board),before.farm,'mountain',14);
 assert.deepEqual(api.snapshot().board,expected.layout);
 assert.deepEqual(api.snapshot().farm,expected.next);
 assert.equal(api.snapshot().undos,1);
 assert.equal(api.snapshot().advanceHours,6);
 assert.equal(writes.filter(key=>key==='sunwell-workshop-1-farm').length,1);
 assert.equal(document.activeElement,nodes.get('harvest-all'));
 assert.match(nodes.get('farm-notice').textContent,/14 hours.*1 bed became mature.*12 of 14 hours/i);
 assert.equal(nodes.get('next-harvest').hidden,true);
 api.jump();
 assert.equal(api.snapshot().undos,1,'cannot skip while a crop is ready');
});
test('next-harvest outlook stops at the first mature crop, shares the hourly budget and has a seven-day bound',()=>{
 const {api}=fixture(6);
 const {board,farm}=api.snapshot();
 board[17].g=.7;
 // Another separate, more mature crop ripens first; a disconnected one cannot.
 for(const [i,t,v,g] of [[30,'tank','goldfish'],[31,'pipe','copper'],[38,'bed','lettuce',.99],[39,'filter','clay'],[27,'bed','basil',.999]])board[i]=game.item(t,v,g);
 const water=game.loops(board);
 const before=structuredClone({board,farm});
 const result=sim.nextHarvestOutlook(board,water,farm,'mountain');
 assert.equal(result.hours,1);
 assert.equal(result.ready,1);
 const actual=sim.advance(board,water,farm,'mountain',1);
 assert.deepEqual(result.layout,actual.layout);
 assert.deepEqual(result.next,actual.next);
 assert.equal(result.stalled,actual.stalled);
 assert.deepEqual({board,farm},before);
 board[13]=null;board[14]=null;
 assert.equal(sim.nextHarvestOutlook(board,water,farm,'mountain'),null);
 board[38].g=1;
 assert.equal(sim.nextHarvestOutlook(board,water,farm,'mountain'),null);
});
