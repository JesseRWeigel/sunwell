const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const g=require('../dist/greenhouse.js'),sim=require('../dist/systems.js');
const source=fs.readFileSync(require.resolve('../dist/greenhouse.js'),'utf8');

test('Creative catalog and inspector explain actual click-based growth and decorative power parts',()=>{
 assert.match(sim.stats('bed','basil','mountain','creative').join(' '),/23%.*Let it grow/);
 assert.match(sim.stats('solar','glass','mountain','creative').join(' '),/half.*growth/i);
 assert.match(sim.stats('battery','starter','mountain','creative').join(' '),/decorative/i);
 assert.match(sim.stats('lamp','jade','mountain','creative').join(' '),/decorative/i);
 assert.doesNotMatch(sim.stats('filter','clay','mountain','creative').join(' '),/8 waste/);
 assert.match(sim.stats('tank','trout','coast','creative').join(' '),/20% slower/);
 assert.match(sim.stats('tank','trout','coast','creative').join(' '),/moving bed/i);
 assert.match(sim.stats('bed','basil','mountain').join(' '),/25 powered hours/);
 assert.match(source,/sim\.stats\(t,v,habitats\[mode\],mode\)/);
 assert.match(source,/sim\.stats\(o\.t,o\.v,habitats\[mode\],mode\)/);
 const board=Array(40).fill(null);
 for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','basil'],[18,'filter','clay'],[13,'solar','glass']])board[i]=g.item(t,v);
 assert.equal(g.mature(board)[17].g,.115);
 board[13]=g.item('solar','silicon');
 assert.equal(g.mature(board)[17].g,.23);
});

test('Creative crop inspector forecasts actual growth under current layout and habitat',()=>{
 const vm=require('node:vm');
 const fn=source.slice(source.indexOf('function detail(){'),source.indexOf('function refresh(){'));
 const board=Array(40).fill(null);
 for(const [i,t,v] of [[9,'tank','trout'],[10,'pipe','copper'],[17,'bed','basil'],[18,'filter','clay'],[13,'solar','glass']])board[i]=g.item(t,v);
 const inspect=habitat=>{
  let lines;
  const box={querySelectorAll:()=>[],append(){}};
  vm.runInNewContext(fn+'\ndetail()',{
   $:()=>box,board,mode:'creative',selected:17,habitats:{creative:habitat},sim,loops:g.loops,energy:g.energy,mature:g.mature,
   watery:o=>['tank','pipe','filter','bed'].includes(o.t),renderInspectShortcut(){},data:{bed:{basil:['Basil','Basil']}},
   cropStatus:n=>n>=1?'Mature and ready to harvest':Math.min(99,Math.round(n*100))+'% grown',
   listStats:info=>{lines=Array.from(info);return {};},document:{createElement:()=>({})}
  });
  return lines.join(' ');
 };
 const original=structuredClone(board);
 assert.match(inspect('coast'),/Next Let it grow: 0% grown → 6% grown/);
 assert.match(inspect('mountain'),/Next Let it grow: 0% grown → 7% grown/);
 assert.deepEqual(board,original);
 board[18]=g.item('filter','moving');
 assert.match(inspect('coast'),/Next Let it grow: 0% grown → 9% grown/);
 board[13]=null;
 assert.match(inspect('coast'),/Next Let it grow: no growth.*solar/);
 board[13]=g.item('solar','glass');board[10]=null;
 assert.match(inspect('coast'),/Next Let it grow: no growth.*return loop/);
 board[10]=g.item('pipe','copper');board[17].g=.95;
 assert.match(inspect('coast'),/Next Let it grow: ready to harvest/);
 board[17].g=1;
 assert.doesNotMatch(inspect('coast'),/Next Let it grow:/);
});
