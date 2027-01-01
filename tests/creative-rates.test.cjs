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

test('Creative habitat cards compare next-click growth, not an inactive hourly solar budget',()=>{
 const vm=require('node:vm');
 const handler=source.slice(source.indexOf("$('habitat').onclick="),source.indexOf('function renderInspectShortcut'));
 const board=Array(40).fill(null);
 for(const [i,t,v,growth] of [[9,'tank','trout'],[10,'pipe','copper'],[17,'bed','basil',.9],[18,'filter','moving'],[13,'solar','glass']])board[i]=g.item(t,v,growth);
 const render=()=>{
  const node=()=>({children:[],textContent:'',append(...children){this.children.push(...children)},replaceChildren(){this.children=[]}});
  const nodes={'habitat':node(),'field-title':node(),'field-cards':node()};
  vm.runInNewContext(handler+"\n$('habitat').onclick()",{$:id=>nodes[id],document:{createElement:node},mode:'creative',board,farm:sim.fresh(),habitats:{creative:'coast'},sim,loops:g.loops,mature:g.mature,energy:g.energy,listStats:lines=>({lines}),field:{showModal(){}}});
  return nodes['field-cards'].children.map(card=>[card.children[1].textContent,...(card.children.find(x=>x.lines)?.lines||[])].join(' '));
 };
 const original=structuredClone(board);
 const [mountain,coast]=render();
 assert.doesNotMatch(mountain,/Rated solar/);
 assert.match(mountain,/Next Let it grow: 1 bed grows · 1 becomes mature/);
 assert.match(mountain,/1 bed grows faster.*0.*slower/);
 assert.match(coast,/Next Let it grow: 1 bed grows · 0 become mature/);
 assert.match(coast,/Current habitat/);
 assert.deepEqual(board,original);
 board[17].g=.915; // both cap at maturity
 assert.match(render()[0],/1 becomes mature/);
 assert.match(render()[1],/1 becomes mature/);
 board[13]=null;
 assert.match(render()[0],/no crops grow.*solar/);
 board[13]=g.item('solar','glass');board[10]=null;
 assert.match(render()[0],/no crops grow.*filtered return/);
});

test('Creative workbench previews exactly which plants can grow and why others cannot',()=>{
 const vm=require('node:vm');
 const field=source.slice(source.indexOf('function fieldStatus(){'),source.indexOf('function setMode(next)'));
 const handler=source.slice(source.indexOf("$('grow').onclick="),source.indexOf("$('clock-step').onchange="));
 const board=Array(40).fill(null);
 for(const [i,t,v,growth] of [[9,'tank','trout'],[10,'pipe','copper'],[17,'bed','basil',.97],[18,'filter','clay'],[13,'solar','glass'],[39,'bed','lettuce',.2]])board[i]=g.item(t,v,growth);
 const nodes=new Map(),$=id=>{
  if(!nodes.has(id))nodes.set(id,{id,textContent:'',attributes:{},setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]},classList:{toggle(){}}});
  return nodes.get(id);
 };
 const document={body:{classList:{contains:name=>name==='guided'&&ctx.guided}},querySelector:()=>$('over')};
 const commits=[];
 const ctx={$,document,mode:'creative',watch:false,guided:false,board,farm:sim.fresh(),advanceHours:6,habitats:{creative:'coast',steward:'mountain'},sim,
  loops:g.loops,mature:g.mature,energy:g.energy,describeAdvance:g.describeAdvance,previewCreativeGrowth:g.previewCreativeGrowth,forecast:$('farm-next'),
  notice(msg){$('notice').textContent=msg},commit(next,msg){commits.push({next,msg})}};
 vm.runInNewContext(field+'\n'+handler,ctx);
 const render=()=>{ctx.fieldStatus();return $('creative-next').textContent};
 const original=structuredClone(board);
 assert.match(render(),/1 bed grows.*1 becomes mature.*1 immature bed needs a filtered return loop/i);
 assert.equal($('creative-next').hidden,false);
 assert.equal($('grow').attributes['aria-describedby'],'creative-next');
 assert.deepEqual(board,original);
 $('grow').onclick();
 assert.deepEqual(commits[0].next,g.mature(board,'coast'));
 assert.match(commits[0].msg,/1 bed grows.*1 becomes mature.*1 immature bed needs a filtered return loop/i);
 board[13]=null;
 assert.match(render(),/no crops grow.*add solar.*1 immature bed needs a filtered return loop/i);
 $('grow').onclick();
 assert.equal(commits.length,1,'no-op must not create an undo or commit');
 assert.match($('notice').textContent,/no crops grow.*add solar.*1 immature bed needs a filtered return loop/i);
 board[13]=g.item('solar','glass');board[17].g=1;board[39].g=1;
 assert.match(render(),/no immature beds.*harvest/i);
 ctx.guided=true;render();assert.equal($('creative-next').hidden,true);
 assert.equal($('grow').attributes['aria-describedby'],undefined);
 ctx.guided=false;ctx.watch=true;render();assert.equal($('creative-next').hidden,true);
});

test('Creative solar inspector forecasts partial growth loss and stopping circulation before Remove',()=>{
 const vm=require('node:vm');
 const fn=source.slice(source.indexOf('function detail(){'),source.indexOf('function refresh(){'));
 const board=Array(40).fill(null);
 for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','basil'],[18,'filter','clay'],[13,'solar','glass'],[14,'solar','glass']])board[i]=g.item(t,v);
 const inspect=()=>{
  let lines;
  const box={querySelectorAll:()=>[],append(){}};
  vm.runInNewContext(fn+'\ndetail()',{
   $:()=>box,board,mode:'creative',selected:13,habitats:{creative:'mountain'},sim,loops:g.loops,energy:g.energy,mature:g.mature,
   watery:o=>['tank','pipe','filter','bed'].includes(o.t),renderInspectShortcut(){},data:{solar:{glass:['Glass solar','Panel']}},
   listStats:info=>{lines=Array.from(info);return {};},document:{createElement:()=>({})}
  });
  return lines.join(' ');
 };
 const before=structuredClone(board);
 assert.match(inspect(),/Removing this panel: 2 → 1 solar power units/);
 assert.match(inspect(),/Next Let it grow if removed: 1 bed grows less/);
 assert.doesNotMatch(inspect(),/circulation stops/);
 assert.deepEqual(board,before);
 board[14]=null;
 assert.match(inspect(),/Removing this panel: 1 → 0 solar power units.*circulation stops/);
 assert.match(inspect(),/Next Let it grow if removed: 1 bed grows less/);
 board[17].g=1;
 assert.match(inspect(),/0 beds grow less/);
 board[10]=null;
 assert.doesNotMatch(inspect(),/circulation stops/);
});
