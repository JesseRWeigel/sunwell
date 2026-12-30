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
