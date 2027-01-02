'use strict';

// Dependency-free browser integration check for the published dist entry point.
// Uses the runner's Chrome, an isolated temporary profile and real CDP touch input.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {mkdtemp, readFile, rm} = require('node:fs/promises');
const {createServer} = require('node:http');
const {tmpdir} = require('node:os');
const {join, resolve, extname, sep} = require('node:path');
const {setTimeout: sleep} = require('node:timers/promises');
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css',
  '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png',
  '.mp3':'audio/mpeg','.ogg':'audio/ogg'};
const root = resolve(__dirname, '../dist');

async function until(fn, label, timeout=10000) {
  const deadline = Date.now()+timeout;
  while (Date.now()<deadline) {
    const value = await fn();
    if (value) return value;
    await sleep(50);
  }
  throw new Error('Timed out: '+label);
}

async function main() {
  const profile = await mkdtemp(join(tmpdir(), 'sunwell-mobile-'));
  const server = createServer(async (req, res) => {
    try {
      const path = resolve(root, '.'+decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
      if (path!==root && !path.startsWith(root+sep)) throw new Error('bad path');
      const file = path===root ? join(root,'index.html') : path;
      const data=await readFile(file);
      res.writeHead(200, {'Content-Type':types[extname(file)] || 'application/octet-stream'});
      res.end(data);
    } catch { res.writeHead(404); res.end(); }
  });
  let chrome, socket, browserErr='';
  const pending = new Map();
  try {
    await new Promise((ready, reject) => server.once('error', reject).listen(0, '127.0.0.1', ready));
    chrome = spawn(process.env.CHROME_BIN || 'google-chrome', [
      '--headless','--disable-background-networking','--disable-gpu','--disable-dev-shm-usage','--mute-audio',
      '--no-first-run','--no-default-browser-check','--remote-debugging-port=0',
      '--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,
      'about:blank'
    ], {stdio:['ignore','ignore','pipe']});
    chrome.stderr.on('data', data => {browserErr=(browserErr+data).slice(-3000);});
    let spawnError;
    chrome.once('error', error => {spawnError=error;});
    const port = await until(async () => {
      if (spawnError) throw spawnError;
      if (chrome.exitCode!==null) throw new Error('Chrome exited: '+browserErr);
      try {return +(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];}
      catch {return +(browserErr.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/)?.[1] || 0);}
    },'Chrome startup',30000).catch(error=>{throw new Error(error.message+'\n'+browserErr);});
    const target = await until(async () => {
      try { return (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json())
        .find(t=>t.type==='page' && t.webSocketDebuggerUrl); }
      catch { return null; }
    }, 'page target');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    let serial=0;
    socket.addEventListener('message', ({data}) => {
      const message=JSON.parse(data);
      const complete=pending.get(message.id);
      if (!complete) return;
      pending.delete(message.id);
      clearTimeout(complete.timer);
      if (message.error) complete.reject(new Error(JSON.stringify(message.error)));
      else complete.resolve(message.result);
    });
    await new Promise((ready,reject) => {
      const timer=setTimeout(()=>reject(new Error('CDP connection timed out')),5000);
      socket.addEventListener('open',()=>{clearTimeout(timer);ready();},{once:true});
      socket.addEventListener('error',()=>{clearTimeout(timer);reject(new Error('CDP connection failed'));},{once:true});
    });
    const call=(method,params={})=>new Promise((resolve,reject)=>{
      const id=++serial;
      const timer=setTimeout(()=>{pending.delete(id);reject(new Error(method+' timed out'));},5000);
      pending.set(id,{resolve,reject,timer});
      socket.send(JSON.stringify({id,method,params}));
    });
    const evaluate=async expression=>{
      const {result,exceptionDetails}=await call('Runtime.evaluate',{expression,returnByValue:true});
      if (exceptionDetails) throw new Error(exceptionDetails.text);
      return result.value;
    };
    const state=()=>evaluate(`({
      width:innerWidth,
      lesson:document.getElementById('lessonTitle')?.textContent,
      hidden:document.getElementById('tutorial')?.hidden,
      switcherHidden:document.getElementById('terrace-view')?.hidden,
      west:document.querySelector('[data-view=west]')?.getAttribute('aria-pressed'),
      east:document.querySelector('[data-view=east]')?.getAttribute('aria-pressed'),
      westDisabled:document.querySelector('[data-view=west]')?.disabled,
      eastDisabled:document.querySelector('[data-view=east]')?.disabled,
      wholeDisabled:document.querySelector('[data-view=all]')?.disabled,
      viewBox:document.getElementById('scene')?.getAttribute('viewBox')
    })`);
    const lesson=async title=>until(async()=>{
      const s=await state();return s.lesson===title?s:null;
    },title);
    const resize=async (width,height)=>{
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
      return until(async()=>{const s=await state();return s.width===width && s.switcherHidden===(width>620)?s:null;},'viewport '+width);
    };
    const point=async selector=>{
      const quoted=JSON.stringify(selector);
      // Scroll only to make a real, in-viewport hit possible; the SVG crop is never changed here.
      return until(async()=>evaluate(`(()=>{
        const el=document.querySelector(${quoted});
        if(!el || el.disabled) return null;
        // A reload may restore its old scroll position after the initial
        // layout appears. Re-align a target on each real hit-test attempt.
        el.scrollIntoView({block:'center',inline:'center'});
        const r=el.getBoundingClientRect();
        const x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);
        const at=document.elementFromPoint(x,y);
        return r.width>0 && r.height>0 && (at===el || el.contains(at)) ? {x,y} : null;
      })()`),'hit-test '+selector,4000);
    };
    const touch=async selector=>{
      const p=await point(selector);
      await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
      await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    const click=async selector=>{
      const p=await point(selector);
      await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});
      await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});
    };
    await call('Page.enable');
    await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
    await lesson('Give your fish a home');
    await touch('#terrace-view [data-view=west]');
    let s=await until(async()=>{const s=await state();return s.west==='true'?s:null;},'West camera');
    assert.equal(s.width,390);
    assert.equal(s.west,'true'); assert.equal(s.eastDisabled,true); assert.equal(s.wholeDisabled,false);
    await touch('#scene [data-tile="9"].lesson-tile'); await lesson('Lay the first pipe');
    await resize(1100,900);
    await click('#scene [data-tile="10"].lesson-tile'); await lesson('Give the water a filter');
    await click('#scene [data-tile="18"].lesson-tile'); await lesson('Plant your first greens');
    await click('#scene [data-tile="17"].lesson-tile'); await lesson('Wake the pump');
    s=await resize(390,844);
    assert.equal(s.east,'true'); assert.equal(s.westDisabled,true);
    assert.equal(s.viewBox,'442 47 372 467');
    await touch('#scene [data-tile="13"].lesson-tile');
    s=await lesson('Watch the leaves unfurl');
    assert.equal(s.westDisabled,false); assert.equal(s.eastDisabled,false);
    await touch('#grow'); await lesson('The loop is alive');
    await touch('#lessonNext');
    await until(async()=> (await state()).hidden===true,'guide hidden');
    assert.equal(await evaluate(`document.querySelector('#creative-next').hidden`),false,'finishing the guide immediately restores the normal growth forecast');
    assert.equal(await evaluate(`document.querySelector('#grow').getAttribute('aria-describedby')`),'creative-next');
    console.log('Sunwell actual Chrome mobile touch smoke passed: 390→1100→390, east crop, solar tap, guide completion.');
    // The direct tools previously left focus and scroll at the mobile palette.
    // Real touch input should return to a visible board tile in both cases.
    await touch('#palette [data-tool="erase"]');
    const toolEntry = () => evaluate(`(()=>{
      const active=document.activeElement;
      if(!active?.matches('.tile[data-tile][tabindex="0"]')) return false;
      const rect=active.getBoundingClientRect();
      return rect.top>=0 && rect.bottom<=innerHeight && rect.left>=0 && rect.right<=innerWidth;
    })()`);
    await until(toolEntry,'Remove returns to visible tile');
    await touch('#palette [data-tool="inspect"]');
    await until(toolEntry,'Inspect returns to visible tile');
    console.log('Sunwell actual Chrome mobile direct tools restore visible board focus.');
    // Start a brand-new Stewardship farm through its real controls. Building
    // solar early must not tell the grower to add more power while the
    // return is missing a bed. The HUD should agree with the workbench.
    await resize(1100,900);
    // Creative cards and inspector must describe the click-based rules
    // rather than the hourly Stewardship budget.
    await click('#palette [data-tool="bed"]');
    assert.match(await evaluate(`document.querySelector('#field-cards').textContent`),/23% of full maturity per Let it grow click/);
    await click('#field-dialog form button');
    await click('#palette [data-tool="inspect"]');
    await click('#scene [data-tile="17"]');
    assert.match(await evaluate(`document.querySelector('#observe .inspect-stats').textContent`),/30% of full maturity per Let it grow click/);
    // Desktop inspector must never cover selectable tiles.
    const blockedTiles=await evaluate(`Array.from(document.querySelectorAll('#scene .tile')).filter(el=>{
      const r=el.getBoundingClientRect();
      const at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return document.querySelector('#observe').contains(at);
    }).map(el=>+el.dataset.tile)`);
    assert.deepEqual(blockedTiles,[], 'Inspector covers tile centers');
    await click('#palette [data-tool="battery"]');
    assert.match(await evaluate(`document.querySelector('#field-cards').textContent`),/Decorative storage in Creative/);
    await click('#field-dialog form button');
    await click('#steward');
    await click('#palette [data-tool="bed"]');
    assert.match(await evaluate(`document.querySelector('#field-cards').textContent`),/25 powered hours/);
    await click('#field-dialog form button');
    const readHint=()=>evaluate(`document.getElementById('farm-hint').textContent`);
    const readFlow=()=>evaluate(`document.getElementById('flow').textContent`);
    const build=async(tool,tile)=>{
      await click('#palette [data-tool="'+tool+'"]');
      await click('#field-cards .part-card:first-child button');
      await click('#scene [data-tile="'+tile+'"]');
    };
    assert.match(await readHint(),/Missing loop parts: fish tank, biofilter, grow bed, and pipe/);
    await build('tank',9);
    assert.match(await readHint(),/Missing loop parts: biofilter, grow bed, and pipe/);
    assert.equal(await readFlow(),'No filtered return loop');
    await build('solar',13);
    assert.equal(await readFlow(),'No filtered return loop');
    await build('pipe',10);
    await build('filter',18);
    assert.match(await readHint(),/^Missing loop parts: grow bed/);
    assert.doesNotMatch(await readHint(),/add solar/i);
    await build('bed',17);
    assert.equal(await readFlow(),'Pump running · 1 bed supplied');
    assert.match(await readHint(),/loop is balanced/);
    assert.match(await evaluate(`document.getElementById('farm-goal').textContent`),/^1 \/ 3 milestones/);
    await click('#undo');
    assert.match(await readHint(),/^Missing loop parts: grow bed/);
    assert.equal(await readFlow(),'No filtered return loop');
    assert.match(await evaluate(`document.getElementById('farm-goal').textContent`),/^0 \/ 3 milestones/);
    console.log('Sunwell actual Chrome first Stewardship return guidance, build, unlock and Undo passed.');
    // Load a deterministic Stewardship farm into the isolated test profile.
    // Verify the real inspector and actual remove/advance/undo actions agree.
    await evaluate(`(()=>{
      const board=Array(40).fill(null);
      for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','clay'],[13,'solar','silicon'],[14,'battery','starter'],[30,'tank','goldfish'],[31,'pipe','copper'],[38,'bed','lettuce'],[39,'filter','clay']])board[i]={t,v,g:0};
      localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'steward',advanceHours:6}));
      localStorage.setItem('sunwell-workshop-1-farm',JSON.stringify({board,farm:{hour:18,day:1,charge:120,nightHours:0,achieved:{loop:true},journal:{},seedBank:{}}}));
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#farm-clock')?.textContent.includes('18:00')`),'Stewardship fixture');
    await click('#scene [data-tile="9"]');
    const readInspector=()=>evaluate(`document.querySelector('#observe .inspect-stats')?.textContent || ''`);
    const inspection=await until(async()=>{const x=await readInspector();return x.includes('Removing this tank')?x:null;},'connected tank removal forecast');
    assert.match(inspection,/1 of 2 connected beds loses its filtered return path/);
    assert.match(inspection,/3 → 6 hours of circulation · 0 → 0 Wh/);
    await click('#palette [data-tool="erase"]');
    await click('#scene [data-tile="9"]');
    assert.match(await evaluate(`document.getElementById('farm-notice').textContent`),/1 bed lost its filtered return path.*Undo/);
    const prediction=await evaluate(`document.getElementById('farm-next').textContent`);
    assert.match(prediction,/1 bed grows · 0 Wh left/);
    await click('#grow');
    assert.match(await evaluate(`document.getElementById('farm-charge').textContent`),/^0 \/ 280 Wh$/);
    await click('#undo'); await click('#undo');
    assert.match(await evaluate(`document.getElementById('farm-charge').textContent`),/^120 \/ 280 Wh$/);
    console.log('Sunwell actual Chrome Stewardship removal forecast, remove, advance and Undo passed.');
    // The actual replacement modal must explain the same effects but
    // preserve the layout on cancellation, then allow a confirmed change.
    await click('#palette [data-tool="solar"]');
    await click('#field-cards .part-card:first-child button');
    await click('#scene [data-tile="9"]');
    const replacement=await until(async()=>evaluate(`document.getElementById('replacement-dialog').open && document.getElementById('replacement-detail').textContent`),'replacement forecast');
    assert.match(replacement,/1 of 2 existing connected beds loses its filtered return path/);
    assert.match(replacement,/3 → 6 hours of circulation · 0 → 0 Wh left in storage/);
    const beforeReplace=await evaluate(`localStorage.getItem('sunwell-workshop-1-farm')`);
    // Exercise both clicks in the same JavaScript turn, before Chrome delivers
    // the first dialog's queued close event. The second choice must survive it.
    assert.deepEqual(await evaluate(`(()=>{
      const dialog=document.getElementById('replacement-dialog');
      const keep=dialog.querySelector('[value="cancel"]');
      const initiallyFocused=document.activeElement===keep;
      keep.click();
      document.querySelector('#scene [data-tile="9"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));
      return {initiallyFocused,open:dialog.open,focused:document.activeElement===keep};
    })()`),{initiallyFocused:true,open:true,focused:true});
    await until(async()=>evaluate(`document.getElementById('replacement-dialog').open`),'immediate replacement reopened');
    // A timer lets the queued close event run; it must not settle the new prompt.
    await sleep(100);
    assert.equal(await evaluate(`document.getElementById('replacement-dialog').open`),true);
    assert.equal(await evaluate(`localStorage.getItem('sunwell-workshop-1-farm')`),beforeReplace);
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await until(async()=>evaluate(`!document.getElementById('replacement-dialog').open && document.getElementById('notice').textContent.includes('Replacement cancelled')`),'Escape cancelled');
    assert.equal(await evaluate(`localStorage.getItem('sunwell-workshop-1-farm')`),beforeReplace);
    await click('#scene [data-tile="9"]');
    await click('#replacement-confirm');
    await until(async()=>evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[9].t==='solar'`),'replacement saved');
    await click('#undo');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[9].t`),'tank');
    assert.equal(await evaluate(`localStorage.getItem('sunwell-workshop-1-farm')`),beforeReplace);
    assert.equal(await evaluate(`document.getElementById('undo').disabled`),true);
    console.log('Sunwell actual Chrome replacement forecast, rapid cancel/reopen, Escape, confirm and single Undo passed.');
    // Inspect a connected crop at dusk and verify its calendar forecast.
    await click('#palette [data-tool="inspect"]');
    await click('#scene [data-tile="17"]');
    const harvest=await until(async()=>{const x=await readInspector();return x.includes('Harvest forecast with this layout')?x:null;},'crop harvest outlook');
    assert.match(harvest,/Harvest forecast with this layout: Day 3 · 09:00 \(in 39 hours\)/);
    await click('#grow');
    const updated=await readInspector();
    assert.match(updated,/Harvest forecast with this layout: Day 3 · 09:00 \(in 33 hours\)/);
    console.log('Sunwell actual Chrome harvest outlook updates with farm clock.');
    // Grow directly to the first available harvest through a real mobile tap,
    // showing the same arrival time as the individual crop outlook, while
    // retaining the ordinary six-hour control and Undo history.
    const beforeJump=await evaluate(`localStorage.getItem('sunwell-workshop-1-farm')`);
    const beforeStep=await evaluate(`document.getElementById('clock-step').value`);
    assert.equal(await evaluate(`document.getElementById('next-harvest').textContent`),'Advance to harvest (33 hours)');
    assert.match(await evaluate(`document.getElementById('next-harvest-preview').textContent`),/Day 3 · 09:00.*2 beds become mature/);
    await resize(390,844);
    await touch('#next-harvest');
    assert.match(await evaluate(`document.getElementById('farm-clock').textContent`),/Day 3 · 09:00/);
    assert.equal(await evaluate(`document.getElementById('farm-ready').textContent`),'2 mature beds ready');
    assert.equal(await evaluate(`document.getElementById('next-harvest').hidden`),true);
    assert.equal(await evaluate(`document.getElementById('harvest-all').disabled`),false);
    assert.equal(await evaluate(`document.getElementById('clock-step').value`),beforeStep);
    await touch('#undo');
    assert.equal(await evaluate(`localStorage.getItem('sunwell-workshop-1-farm')`),beforeJump);
    await resize(1100,900);
    console.log('Sunwell actual Chrome first-harvest fast-forward, mobile tap, and single Undo passed.');

    // A battery alone cannot recharge at dawn. Give actionable advice
    // until solar has been added, then use the normal daybreak instruction.
    await evaluate(`(()=>{
      const board=Array(40).fill(null);
      for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','clay'],[14,'battery','starter']])board[i]={t,v,g:0};
      localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'steward',advanceHours:6}));
      localStorage.setItem('sunwell-workshop-1-farm',JSON.stringify({board,farm:{hour:1,day:2,charge:0,nightHours:0,achieved:{loop:true},journal:{},seedBank:{}}}));
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#farm-clock')?.textContent.includes('01:00')`),'night generation fixture');
    assert.match(await readHint(),/battery is empty.*add solar/i);
    assert.doesNotMatch(await readHint(),/advance time into daylight to recharge/i);
    await click('#palette [data-tool="solar"]');
    await click('#field-cards .part-card:first-child button');
    await click('#scene [data-tile="13"]');
    assert.match(await readHint(),/advance time into daylight to recharge/i);
    await click('#grow'); await click('#grow');
    assert.ok(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).farm.charge>0`));
    console.log('Sunwell actual Chrome nighttime missing-generation guidance and recharge passed.');
    // A 54 W load is above mountain's 51 W glass panel but below coast's
    // 60 W. Compare both habitats before moving, then check actual growth.
    await evaluate(`(()=>{
      const board=Array(40).fill(null);
      for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','clay'],[13,'solar','glass'],[30,'tank','trout']])board[i]={t,v,g:0};
      localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'steward',advanceHours:6}));
      localStorage.setItem('sunwell-workshop-1-farm',JSON.stringify({board,farm:{hour:8,day:1,charge:0,nightHours:0,achieved:{loop:true},journal:{},seedBank:{}}}));
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#farm-clock')?.textContent.includes('08:00')`),'habitat fixture');
    await click('#habitat');
    const cards=await evaluate(`Array.from(document.querySelectorAll('#field-cards .part-card'),card=>card.textContent)`);
    assert.match(cards[0],/Next 6 hours: no crops grow · circulation off for 6 of 6 hours/);
    assert.match(cards[1],/Next 6 hours: 1 bed grows · 0 Wh left/);
    await click('#field-cards .part-card:nth-child(2) button');
    assert.match(await evaluate(`document.querySelector('#farm-next').textContent`),/1 bed grows/);
    await click('#grow');
    assert.ok(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[17].g>0`));
    await click('#undo'); await click('#undo');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1')).habitats.steward`),'mountain');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[17].g`),0);
    console.log('Sunwell actual Chrome habitat forecasts, move, grow, and Undo passed.');
    // A player can charge a battery before building the filtered return
    // loop. Removing/replacing their only panel must preview lost charging.
    const storageFixture=await evaluate(`(()=>{
      const board=Array(40).fill(null);
      for(const [i,t,v] of [[13,'solar','silicon'],[14,'battery','starter']])board[i]={t,v,g:0};
      localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'steward',advanceHours:24}));
      const payload=JSON.stringify({board,farm:{hour:18,day:1,charge:120,nightHours:0,achieved:{},journal:{},seedBank:{}}});
      localStorage.setItem('sunwell-workshop-1-farm',payload);return payload;
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#farm-clock')?.textContent.includes('18:00') && document.querySelector('#scene [data-tile="13"]')?.getAttribute('aria-label')?.includes('Salvaged silicon')`),'storage-only fixture');
    await click('#scene [data-tile="13"]');
    assert.match(await evaluate(`document.querySelector('#observe .inspect-stats').textContent`),/Next 24 hours: no filtered return loop · 280 → 120 Wh left in storage if removed/);
    await click('#palette [data-tool="pipe"]');
    await click('#field-cards .part-card:first-child button');
    await click('#scene [data-tile="13"]');
    assert.match(await evaluate(`document.getElementById('replacement-detail').textContent`),/Next 24 hours: no filtered return loop · 280 → 120 Wh left in storage/);
    await click('#replacement-dialog [value="cancel"]');
    assert.equal(await evaluate(`localStorage.getItem('sunwell-workshop-1-farm')`),storageFixture);
    console.log('Sunwell actual Chrome storage-only removal/replacement previews passed without saving.');
    // An isolated pump still drains a battery; show how its removal would
    // preserve energy without implying that a filtered loop exists.
    const isolatedPump=await evaluate(`(()=>{
      const board=Array(40).fill(null);
      for(const [i,t,v] of [[14,'battery','starter'],[30,'tank','goldfish']])board[i]={t,v,g:0};
      localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'steward',advanceHours:6}));
      const payload=JSON.stringify({board,farm:{hour:18,day:1,charge:120,nightHours:0,achieved:{},journal:{},seedBank:{}}});
      localStorage.setItem('sunwell-workshop-1-farm',payload);return payload;
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#farm-clock')?.textContent.includes('18:00') && document.querySelector('#scene [data-tile="30"]')?.getAttribute('aria-label')?.includes('Goldfish')`),'isolated pump fixture');
    await click('#scene [data-tile="30"]');
    assert.match(await evaluate(`document.querySelector('#observe .inspect-stats').textContent`),/Next 6 hours: no filtered return loop · 0 → 120 Wh left in storage if removed/);
    assert.equal(await evaluate(`localStorage.getItem('sunwell-workshop-1-farm')`),isolatedPump);
    console.log('Sunwell actual Chrome isolated pump storage forecast passed.');
    // Thirty powered daylight hours at 8/12 filtration produce exactly a
    // mature lettuce crop. The old arithmetic stalled at 99% for an hour.
    await evaluate(`(()=>{
      const board=Array(40).fill(null);
      for(const [i,t,v] of [[9,'tank','trout'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','clay'],[13,'solar','silicon']])board[i]={t,v,g:0};
      localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'steward',advanceHours:24}));
      localStorage.setItem('sunwell-workshop-1-farm',JSON.stringify({board,farm:{hour:6,day:1,charge:0,nightHours:0,achieved:{loop:true,night:true},journal:{},seedBank:{}}}));
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#farm-clock')?.textContent.includes('06:00')`),'fractional growth fixture');
    await click('#grow'); await click('#grow');
    await evaluate(`(()=>{const step=document.getElementById('clock-step');step.value='6';step.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await click('#grow');
    assert.match(await evaluate(`document.getElementById('farm-clock').textContent`),/Day 3 · 12:00/);
    assert.match(await evaluate(`document.getElementById('farm-ready').textContent`),/1 mature bed ready/);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[17].g`),1);
    await click('#harvest-all');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).farm.journal.lettuce.harvest`),1);
    await click('#undo');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[17].g`),1);
    // A disconnected mature crop still unlocks the harvest milestone.
    await click('#palette [data-tool="erase"]');
    await click('#scene [data-tile="10"]');
    assert.match(await readHint(),/square/i);
    assert.match(await evaluate(`document.querySelector('#farm-goal').textContent`),/Harvest all.*unlock Tilapia and Tomato.*Collect.*seeds.*does not/i);
    await click('#harvest-all');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).farm.achieved.harvest`),true);
    assert.doesNotMatch(await evaluate(`document.querySelector('#farm-goal').textContent`),/Harvest all/);
    await click('#undo'); await click('#undo');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[17].g`),1);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[10].t`),'pipe');
    await click('#palette [data-tool="inspect"]');
    console.log('Sunwell actual Chrome exact fractional maturity, disconnected harvest guidance, harvest and Undo passed.');

    // Moving a mature crop keeps its progress but can change circulation.
    await click('#scene [data-tile="17"]');
    await click('#move-part');
    await click('#scene [data-tile="19"]');
    assert.match(await evaluate(`document.getElementById('farm-notice').textContent`),/1 bed lost its filtered return path/);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[19].g`),1);
    await click('#move-part');
    await click('#scene [data-tile="17"]');
    assert.match(await evaluate(`document.getElementById('farm-notice').textContent`),/1 bed regained its filtered return path/);
    await click('#undo'); await click('#undo');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[17].g`),1);
    await click('#scene [data-tile="17"]');
    const beforeSwap=await evaluate(`localStorage.getItem('sunwell-workshop-1-farm')`);
    await click('#move-part');
    await click('#scene [data-tile="18"]');
    assert.match(await evaluate(`document.getElementById('farm-notice').textContent`),/Swapped Lettuce and Clay media/);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[18].g`),1);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[17].t`),'filter');
    await click('#undo');
    assert.equal(await evaluate(`localStorage.getItem('sunwell-workshop-1-farm')`),beforeSwap);
    console.log('Sunwell actual Chrome relocation reports lost and regained crop connectivity.');

    // On the narrow viewport, individual crop controls are below the
    // board. After an action the focused tile must be visibly in frame.
    await resize(390,844);
    await touch('#terrace-view [data-view=west]');
    await touch('#scene [data-tile="17"]');
    const cropAction = async (label, key) => {
      const selector=label==='Harvest'?'#observe button.crop:nth-last-child(2)':'#observe button.crop:last-child';
      assert.equal(await evaluate(`document.querySelector(${JSON.stringify(selector)}).textContent`),label);
      // The normal inspector mouse click focuses the action button, then
      // the redraw must restore the web page's visible board entry.
      await click(selector);
      assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).farm.journal.lettuce.${key}`),1);
      await until(toolEntry,label+' returns to visible board');
      assert.equal(await evaluate(`document.activeElement.dataset.tile`),'17');
      await touch('#undo');
    };
    await cropAction('Harvest','harvest');
    await cropAction('Collect seeds','seeds');
    await resize(1100,900);
    console.log('Sunwell actual Chrome mobile individual harvest and seed collection resume visible board focus.');

    // Independent mode histories survive a switch, including the exact
    // farm clock and a Creative placement. Undo must not cross modes.
    await click('#creative');
    const beforeCreative=await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))`);
    assert.equal(beforeCreative[0],null);
    await click('#palette [data-tool="solar"]');
    await click('#field-cards .part-card:first-child button');
    await click('#scene [data-tile="0"]');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1')).at(0).t`),'solar');
    await click('#steward');
    assert.equal(await evaluate(`document.getElementById('undo').disabled`),false);
    await click('#undo');
    assert.match(await evaluate(`document.getElementById('farm-clock').textContent`),/Day 3 · 06:00/);
    await click('#creative');
    assert.equal(await evaluate(`document.getElementById('undo').disabled`),false);
    await click('#undo');
    assert.deepEqual(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))`),beforeCreative);
    assert.equal(await evaluate(`document.getElementById('undo').disabled`),true);
    console.log('Sunwell actual Chrome separate mode Undo histories passed.');
    // Model another tab writing the shared localStorage after a real edit.
    // Merely switching workbenches cannot overwrite that newer layout.
    await click('#palette [data-tool="solar"]');
    await click('#field-cards .part-card:first-child button');
    await click('#scene [data-tile="0"]');
    await evaluate(`(()=>{
      const board=JSON.parse(localStorage.getItem('sunwell-sandbox-1'));
      board[0]=null;board[1]={t:'solar',v:'glass',g:0};
      localStorage.setItem('sunwell-sandbox-1',JSON.stringify(board));
    })()`);
    await click('#steward');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))[1]?.v`),'glass');
    await click('#creative');
    assert.equal(await evaluate(`document.getElementById('undo').disabled`),true);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))[0]`),null);
    console.log('Sunwell actual Chrome mode switch preserves newer stored layout and clears stale Undo.');
    // A changed habitat with unchanged board bytes invalidates old Undo;
    // switching mode must not revert other saved preferences either.
    await click('#palette [data-tool="solar"]');
    await click('#field-cards .part-card:first-child button');
    await click('#scene [data-tile="0"]');
    await click('#steward');
    await evaluate(`(()=>{
      const settings=JSON.parse(localStorage.getItem('sunwell-workshop-1'));
      settings.habitats.creative='coast';settings.paused=true;settings.advanceHours=24;
      localStorage.setItem('sunwell-workshop-1',JSON.stringify(settings));
    })()`);
    await click('#creative');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1')).habitats.creative`),'coast');
    assert.match(await evaluate(`document.querySelector('.game-title .over').textContent`),/TIDEGLASS COAST/);
    assert.equal(await evaluate(`document.body.classList.contains('paused')`),true);
    assert.equal(await evaluate(`document.getElementById('undo').disabled`),true);
    await click('#steward');
    assert.equal(await evaluate(`document.getElementById('clock-step').value`),'24');
    await click('#creative');
    console.log('Sunwell actual Chrome mode switch retains newer habitat, scenery and clock settings.');
    // A setting explicitly changed in this tab must not roll back unrelated
    // preferences that another tab has already persisted.
    await evaluate(`localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'steward',habitats:{creative:'mountain',steward:'coast'},paused:true,advanceHours:12}))`);
    await click('#motion');
    assert.deepEqual(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1'))`),
      {mode:'steward',habitats:{creative:'mountain',steward:'coast'},paused:false,advanceHours:12});
    await click('#steward');
    await evaluate(`localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'creative',habitats:{creative:'coast',steward:'coast'},paused:true,advanceHours:1}))`);
    await evaluate(`(()=>{const el=document.getElementById('clock-step');el.value='6';el.dispatchEvent(new Event('change'));})()`);
    assert.deepEqual(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1'))`),
      {mode:'creative',habitats:{creative:'coast',steward:'coast'},paused:true,advanceHours:6});
    await click('#creative');
    console.log('Sunwell actual Chrome explicit preferences preserve unrelated newer settings.');

    // Creative's ideal rate differs from its real growth. Inspect a cold-
    // water trout/clay loop with only a glass panel in the coast habitat.
    await evaluate(`(()=>{
      const board=Array(40).fill(null);
      for(const [i,t,v] of [[9,'tank','trout'],[10,'pipe','copper'],[17,'bed','basil'],[18,'filter','clay'],[13,'solar','glass']])board[i]={t,v,g:0};
      localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'creative',habitats:{creative:'coast',steward:'mountain'}}));
      localStorage.setItem('sunwell-sandbox-1',JSON.stringify(board));
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#creative')?.getAttribute('aria-pressed')==='true'`),'Creative crop fixture');
    await click('#palette [data-tool="inspect"]');
    await click('#scene [data-tile="17"]');
    assert.match(await readInspector(),/Next Let it grow: 0% grown → 6% grown/);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))[17].g`),0);
    await click('#grow');
    assert.ok(Math.abs(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))[17].g`)-.0552)<1e-10);
    assert.match(await readInspector(),/Next Let it grow: 6% grown → 11% grown/);
    await click('#undo');
    assert.match(await readInspector(),/Next Let it grow: 0% grown → 6% grown/);
    console.log('Sunwell actual Chrome Creative click forecast, growth and Undo passed.');
    await click('#habitat');
    const creativeCards=await evaluate(`Array.from(document.querySelectorAll('#field-cards .part-card'),card=>card.textContent)`);
    assert.doesNotMatch(creativeCards[0],/Rated solar/);
    assert.match(creativeCards[0],/Compared with current habitat: 1 bed grows faster · 0 slower/);
    assert.match(creativeCards[1],/Current habitat/);
    await click('#field-cards .part-card:nth-child(1) button');
    assert.match(await readInspector(),/Next Let it grow: 0% grown → 7% grown/);
    await click('#grow');
    assert.ok(Math.abs(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))[17].g`)-.069)<1e-10);
    await click('#undo');
    await click('#undo');
    assert.match(await readInspector(),/Next Let it grow: 0% grown → 6% grown/);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1')).habitats.creative`),'coast');
    console.log('Sunwell actual Chrome Creative habitat preview, move, growth and Undo passed.');
    // The workbench reveals blocked beds without selecting each one.
    await evaluate(`(()=>{
      const board=JSON.parse(localStorage.getItem('sunwell-sandbox-1'));
      board[17].g=.97;board[39]={t:'bed',v:'lettuce',g:.2};
      localStorage.setItem('sunwell-sandbox-1',JSON.stringify(board));
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#creative')?.getAttribute('aria-pressed')==='true' && !document.querySelector('#creative-next')?.hidden`),'Creative workbench preview');
    const workbench=()=>evaluate(`document.getElementById('creative-next').textContent`);
    assert.match(await workbench(),/1 bed grows.*1 becomes mature.*1 immature bed needs a filtered return loop/);
    assert.equal(await evaluate(`document.getElementById('grow').getAttribute('aria-describedby')`),'creative-next');
    await click('#grow');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))[17].g`),1);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))[39].g`),.2);
    assert.match(await evaluate(`document.getElementById('notice').textContent`),/1 bed grows.*1 becomes mature.*1 immature bed needs a filtered return loop/);
    assert.match(await workbench(),/No crops grow.*1 immature bed needs a filtered return loop/);
    assert.equal(await evaluate(`document.getElementById('creative-harvest-all').hidden`),false);
    const stewardBeforeHarvest=await evaluate(`localStorage.getItem('sunwell-workshop-1-farm')`);
    await click('#creative-harvest-all');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))[17].g`),.45);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))[39].g`),.2);
    assert.equal(await evaluate(`localStorage.getItem('sunwell-workshop-1-farm')`),stewardBeforeHarvest);
    assert.equal(await evaluate(`document.getElementById('creative-harvest-all').hidden`),true);
    await click('#undo');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))[17].g`),1);
    assert.equal(await evaluate(`document.getElementById('creative-harvest-all').hidden`),false);
    await click('#grow'); // no-op shouldn't create an undo step
    await click('#undo');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))[17].g`),.97);
    assert.equal(await evaluate(`document.getElementById('undo').disabled`),true);
    assert.match(await workbench(),/1 bed grows.*1 becomes mature/);
    await click('#steward');
    assert.equal(await evaluate(`document.getElementById('creative-next').hidden`),true);
    assert.equal(await evaluate(`document.getElementById('creative-harvest-all').hidden`),true);
    console.log('Sunwell actual Chrome Creative workbench forecast, partial progress, blocked no-op and Undo passed.');
    // Simulate another tab's explicit write after this tab completes a real
    // growth action. Undo and Retry saving must preserve the newer layout.
    await click('#creative');
    await click('#grow');
    const newerLayout=await evaluate(`(()=>{
      const key='sunwell-sandbox-1',board=JSON.parse(localStorage.getItem(key));
      board[38]={t:'solar',v:'glass',g:0};
      localStorage.setItem(key,JSON.stringify(board));return board;
    })()`);
    assert.equal(newerLayout[17].g,1);
    await click('#undo');
    const retrySelector='button[data-save-retry]';
    const savedCreative=()=>evaluate(`JSON.parse(localStorage.getItem('sunwell-sandbox-1'))`);
    assert.deepEqual(await savedCreative(),newerLayout);
    assert.match(await evaluate(`document.querySelector('${retrySelector}').parentElement.textContent`),/Another tab saved a newer greenhouse/);
    await click(retrySelector);
    assert.deepEqual(await savedCreative(),newerLayout);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#scene [data-tile="38"]')?.getAttribute('aria-label').includes('Solar glass')`),'newer layout after reload');
    assert.equal(await evaluate(`document.querySelector('${retrySelector}').parentElement.hidden`),true);
    assert.deepEqual(await savedCreative(),newerLayout);
    console.log('Sunwell actual Chrome stale Undo and Retry preserve a newer stored layout.');
    // A habitat lives in a different storage record. Undoing a stale habitat
    // move cannot reset the newer tab's habitat even though its board is safe.
    await click('#habitat');
    await click('#field-cards .part-card:nth-child(1) button');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1')).habitats.creative`),'mountain');
    const newestLayout=await evaluate(`(()=>{
      const key='sunwell-sandbox-1',board=JSON.parse(localStorage.getItem(key));
      board[37]={t:'solar',v:'silicon',g:0};localStorage.setItem(key,JSON.stringify(board));return board;
    })()`);
    await click('#undo');
    assert.match(await evaluate(`document.querySelector('.game-title .over').textContent`),/TIDEGLASS COAST/);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1')).habitats.creative`),'mountain');
    assert.deepEqual(await savedCreative(),newestLayout);
    await click(retrySelector);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1')).habitats.creative`),'mountain');
    assert.deepEqual(await savedCreative(),newestLayout);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('.game-title .over')?.textContent==='MOUNTAIN GLASSHOUSE' && document.querySelector('#scene [data-tile="37"]')?.getAttribute('aria-label')?.includes('Salvaged silicon') && document.querySelector('${retrySelector}')?.parentElement.hidden===true`),'newer layout and habitat after reload');
    assert.equal(await evaluate(`document.querySelector('${retrySelector}').parentElement.hidden`),true);
    console.log('Sunwell actual Chrome stale habitat Undo and Retry preserve both the newer layout and habitat.');
    // A tab that has not loaded the latest Creative layout must not
    // save its older version as a recovery copy when starting the guide.
    await click('#help');
    await lesson('Try a guided build?');
    const beforeGuide=await evaluate(`localStorage.getItem('sunwell-guide-1')`);
    const newestGuideLayout=await evaluate(`(()=>{
      const key='sunwell-sandbox-1',board=JSON.parse(localStorage.getItem(key));
      board[36]={t:'lamp',v:'jade',g:0};localStorage.setItem(key,JSON.stringify(board));return board;
    })()`);
    await click('#lessonNext');
    await lesson('Could not save a recovery copy');
    assert.match(await evaluate(`document.getElementById('lessonText').textContent`),/Another tab saved a newer greenhouse.*Reload/);
    assert.equal(await evaluate(`localStorage.getItem('sunwell-guide-1')`),beforeGuide);
    assert.deepEqual(await savedCreative(),newestGuideLayout);
    await click('#lessonSkip');
    await call('Page.reload');
    await until(async()=>evaluate(`document.getElementById('tutorial')?.hidden===true && document.querySelector('#scene [data-tile="36"]')?.getAttribute('aria-label')?.includes('Jade lantern')`),'newer layout after guarded guide start');
    console.log('Sunwell actual Chrome stale guide start cannot save an outdated recovery layout.');
    // The guide recovery copy has its own storage key, independent of the
    // layout. A stale confirmation must not overwrite a newer tab's copy.
    await click('#help');
    await lesson('Try a guided build?');
    const latestGuide=await evaluate(`(()=>{
      const previous=Array(40).fill(null);previous[8]={t:'solar',v:'glass',g:0};
      const record={active:false,previous};localStorage.setItem('sunwell-guide-1',JSON.stringify(record));return record;
    })()`);
    const savedGuide=()=>evaluate(`JSON.parse(localStorage.getItem('sunwell-guide-1'))`);
    await click('#lessonNext');
    await lesson('Could not save a recovery copy');
    assert.match(await evaluate(`document.getElementById('lessonText').textContent`),/Another tab changed.*Reload/);
    assert.deepEqual(await savedGuide(),latestGuide);
    assert.deepEqual(await savedCreative(),newestGuideLayout);
    await click('#lessonSkip');
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#help')?.getAttribute('aria-label')==='Return to earlier greenhouse' && document.querySelector('#scene [data-tile="37"]')?.getAttribute('aria-label')?.includes('Salvaged silicon')`),'newer guide copy after reload');
    await click('#help');
    await lesson('Return to your earlier greenhouse?');
    const finalGuide=await evaluate(`(()=>{
      const record=JSON.parse(localStorage.getItem('sunwell-guide-1'));
      record.previous[7]={t:'pipe',v:'copper',g:0};localStorage.setItem('sunwell-guide-1',JSON.stringify(record));return record;
    })()`);
    await click('#lessonNext');
    await lesson('Could not restore your greenhouse');
    assert.match(await evaluate(`document.getElementById('lessonText').textContent`),/Another tab changed.*Reload/);
    assert.deepEqual(await savedCreative(),newestGuideLayout);
    assert.deepEqual(await savedGuide(),finalGuide);
    await click('#lessonSkip');
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#help')?.getAttribute('aria-label')==='Return to earlier greenhouse' && document.querySelector('#scene [data-tile="37"]')?.getAttribute('aria-label')?.includes('Salvaged silicon')`),'latest guide copy after reload');
    await click('#help');await click('#lessonNext');
    await until(async()=>evaluate(`document.getElementById('tutorial').hidden===true`),'restore current guide backup');
    assert.deepEqual(await savedCreative(),finalGuide.previous);
    assert.deepEqual(await savedGuide(),{active:false,previous:null});
    console.log('Sunwell actual Chrome stale guide start/restore preserves newer recovery copy and reload restores it.');
    // Creative has no farm clock, but a replacement can still strand
    // existing crops or remove their only source of solar power.
    const creativeFixture=await evaluate(`(()=>{
      const board=Array(40).fill(null);
      for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','clay'],[13,'solar','silicon']])board[i]={t,v,g:0};
      localStorage.setItem('sunwell-sandbox-1',JSON.stringify(board));return board;
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#creative-next')?.textContent.includes('1 bed grows') && document.querySelector('#scene [data-tile="13"]')?.getAttribute('aria-label')?.includes('Salvaged silicon')`),'Creative replacement fixture');
    await click('#palette [data-tool="pipe"]');
    await click('#field-cards .part-card:first-child button');
    await click('#scene [data-tile="13"]');
    const creativeReplacement=await until(async()=>evaluate(`document.getElementById('replacement-dialog').open && document.getElementById('replacement-detail').textContent`),'Creative replacement forecast');
    assert.match(creativeReplacement,/Next Let it grow: 1 bed grows before · 0 beds grow after.*Add solar to resume circulation/);
    assert.deepEqual(await savedCreative(),creativeFixture);
    await click('#replacement-dialog [value="cancel"]');
    assert.deepEqual(await savedCreative(),creativeFixture);
    await click('#scene [data-tile="13"]');await click('#replacement-confirm');
    assert.match(await evaluate(`document.querySelector('#creative-next').textContent`),/No crops grow.*Add solar/);
    await click('#undo');
    assert.deepEqual(await savedCreative(),creativeFixture);
    console.log('Sunwell actual Chrome Creative replacement forecast, cancel, confirm and Undo passed.');
    // A weaker solar panel still powers the same count of beds. The
    // replacement must expose the slower crop before the player commits.
    await click('#palette [data-tool="solar"]');
    await click('#field-cards .part-card:nth-child(2) button');
    await click('#scene [data-tile="13"]');
    const weakerPanel=await until(async()=>evaluate(`document.getElementById('replacement-dialog').open && document.getElementById('replacement-detail').textContent`),'solar growth forecast');
    assert.match(weakerPanel,/1 bed grows before · 1 bed grows after.*Existing crops: 1 bed grows less/);
    assert.deepEqual(await savedCreative(),creativeFixture);
    await click('#replacement-confirm');await click('#grow');
    assert.equal((await savedCreative())[17].g,.15);
    await click('#undo');await click('#undo');
    assert.deepEqual(await savedCreative(),creativeFixture);
    console.log('Sunwell actual Chrome weaker solar replacement warns of growth loss and matches the next click.');
    await click('#palette [data-tool="inspect"]');
    await click('#scene [data-tile="13"]');
    const solarRemoval=await evaluate(`document.querySelector('#observe .inspect-stats').textContent`);
    assert.match(solarRemoval,/Removing this panel: 2 → 0 solar power units.*circulation stops/);
    assert.match(solarRemoval,/Next Let it grow if removed: 1 bed grows less/);
    assert.deepEqual(await savedCreative(),creativeFixture);
    await click('#palette [data-tool="erase"]');
    await click('#scene [data-tile="13"]');
    assert.match(await evaluate(`document.getElementById('notice').textContent`),/circulation stopped.*Undo/);
    assert.match(await evaluate(`document.querySelector('#creative-next').textContent`),/No crops grow.*Add solar/);
    await click('#undo');
    assert.deepEqual(await savedCreative(),creativeFixture);
    console.log('Sunwell actual Chrome solar removal inspector predicts stopped circulation and Undo restores it.');
    // Exercise the real music toggle using simulated media promises, without
    // playback: a slow first source must not leave the control silently enabled.
    await evaluate(`(()=>{
      window.sunwellMediaAttempts=[];
      HTMLMediaElement.prototype.play=function(){
        window.sunwellMediaAttempts.push(this.getAttribute('src'));
        if(window.sunwellMediaAttempts.length===1)return new Promise((resolve,reject)=>{window.rejectFirstMedia=reject;});
        return Promise.resolve();
      };
    })()`);
    await click('#music');
    const firstTrack=await evaluate(`window.sunwellMediaAttempts[0]`);
    assert.match(firstTrack,/audio\/(mountain|coast)-01.mp3/);
    await until(async()=>evaluate(`window.sunwellMediaAttempts.length===2`),'music startup recovery',9000);
    assert.equal(await evaluate(`window.sunwellMediaAttempts[1]`),firstTrack.replace('-01.mp3','-02.mp3'));
    await evaluate(`window.rejectFirstMedia(new DOMException('Previous source abandoned','AbortError'))`);
    assert.equal(await evaluate(`document.getElementById('music').getAttribute('aria-pressed')`),'true');
    await click('#music');
    assert.equal(await evaluate(`document.getElementById('music').getAttribute('aria-pressed')`),'false');
    console.log('Sunwell actual Chrome music toggle startup recovery passed (simulated playback).');

    // Native play() can resolve just before buffering stalls a crossfade.
    // Simulate only media time/progress and the deadline, not the player.
    await evaluate(`(()=>{
      window.sunwellMediaAttempts=[];
      window.sunwellClock=Date.now();
      Date.now=()=>window.sunwellClock;
      HTMLMediaElement.prototype.play=function(){
        window.sunwellMediaAttempts.push(this.getAttribute('src'));
        return Promise.resolve();
      };
      for(const deck of [document.getElementById('score'),document.getElementById('score-next')]){
        Object.defineProperty(deck,'currentTime',{value:0,writable:true,configurable:true});
        Object.defineProperty(deck,'duration',{value:30,configurable:true});
        Object.defineProperty(deck,'ended',{value:false,writable:true,configurable:true});
      }
    })()`);
    await click('#music');
    await until(async()=>evaluate(`window.sunwellMediaAttempts.length===1`),'music active stall fixture');
    await evaluate(`window.sunwellClock+=5999;document.getElementById('score').dispatchEvent(new Event('timeupdate'))`);
    assert.equal(await evaluate(`window.sunwellMediaAttempts.length`),1);
    await evaluate(`window.sunwellClock+=1;document.getElementById('score').dispatchEvent(new Event('timeupdate'))`);
    await until(async()=>evaluate(`window.sunwellMediaAttempts.length===2`),'resolved active playback replaced');
    assert.notEqual(await evaluate(`window.sunwellMediaAttempts[0]`),await evaluate(`window.sunwellMediaAttempts[1]`));
    await click('#music');
    assert.equal(await evaluate(`document.getElementById('music').getAttribute('aria-pressed')`),'false');
    console.log('Sunwell actual Chrome recovers from resolved active playback that never advances (simulated media).');
    await evaluate(`window.sunwellMediaAttempts=[]`);
    await click('#music');
    await until(async()=>evaluate(`window.sunwellMediaAttempts.length===1`),'music resumed');
    await evaluate(`(()=>{
      const a=document.getElementById('score');a.currentTime=27;
      a.dispatchEvent(new Event('timeupdate'));
    })()`);
    await until(async()=>evaluate(`window.sunwellMediaAttempts.length===2`),'crossfade requested');
    await evaluate(`(()=>{
      const a=document.getElementById('score'),b=document.getElementById('score-next');
      a.currentTime=30;a.ended=true;
      b.currentTime=.5;b.dispatchEvent(new Event('timeupdate'));
      window.sunwellClock+=5000;b.currentTime=1;b.dispatchEvent(new Event('timeupdate'));
      window.sunwellClock+=5999;b.dispatchEvent(new Event('timeupdate'));
    })()`);
    assert.equal(await evaluate(`window.sunwellMediaAttempts.length`),2);
    await evaluate(`window.sunwellClock+=1;document.getElementById('score-next').dispatchEvent(new Event('timeupdate'))`);
    await until(async()=>evaluate(`window.sunwellMediaAttempts.length===3`),'stalled crossfade replaced');
    assert.notEqual(await evaluate(`window.sunwellMediaAttempts[2]`),await evaluate(`window.sunwellMediaAttempts[1]`));
    await click('#music');
    assert.equal(await evaluate(`document.getElementById('music').getAttribute('aria-pressed')`),'false');
    console.log('Sunwell actual Chrome replaces a stalled crossfade after its last playback progress (simulated media).');
    // Reproduce a one-shot Storage read error during startup. The guide
    // must not clear the durable Creative layout after that read recovers.
    await evaluate(`localStorage.setItem('sunwell-guide-1',JSON.stringify({active:false,previous:null}))`);
    const beforeStartupError=await savedCreative();
    const beforeStartupLabel=await evaluate(`document.querySelector('#scene [data-tile="13"]')?.getAttribute('aria-label')`);
    const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{
      const get=Storage.prototype.getItem;let failed=false;
      Storage.prototype.getItem=function(k){
        if(k==='sunwell-sandbox-1'&&!failed){failed=true;window.sunwellStartupReadFailed=true;throw new DOMException('temporary read error','SecurityError');}
        return get.call(this,k);
      };
    })()`});
    await call('Page.reload');
    await until(async()=>evaluate(`window.sunwellStartupReadFailed===true && document.readyState==='complete' && document.querySelector('#scene [data-tile="0"]')!==null`),'greenhouse startup after transient read');
    assert.deepEqual(await savedCreative(),beforeStartupError);
    assert.equal(await evaluate(`document.body.classList.contains('guided')`),false);
    await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
    await call('Page.reload');
    await until(async()=>evaluate(`!window.sunwellStartupReadFailed && document.readyState==='complete' && document.querySelector('#scene [data-tile="13"]')?.getAttribute('aria-label')===${JSON.stringify(beforeStartupLabel)}`),'saved layout restored after reload');
    assert.deepEqual(await savedCreative(),beforeStartupError);
    console.log('Sunwell actual Chrome preserves the stored greenhouse after a transient startup read error.');
    // The habitat read used for the optimistic baseline must also govern
    // the loaded workbench's scenery and growth if the first settings probe fails.
    await evaluate(`localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'creative',habitats:{creative:'coast',steward:'mountain'}}))`);
    const habitatProbe=await call('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{
      const get=Storage.prototype.getItem;let failed=false;
      Storage.prototype.getItem=function(k){
        if(k==='sunwell-workshop-1'&&!failed){failed=true;window.sunwellHabitatReadFailed=true;throw new DOMException('temporary read error','SecurityError');}
        return get.call(this,k);
      };
    })()`});
    await call('Page.reload');
    await until(async()=>evaluate(`window.sunwellHabitatReadFailed===true && document.readyState==='complete' && document.querySelector('#scene [data-tile="0"]')!==null`),'greenhouse startup after settings read failure');
    assert.equal(await evaluate(`document.querySelector('.game-title .over').textContent`),'TIDEGLASS COAST');
    assert.deepEqual(await savedCreative(),beforeStartupError);
    await call('Page.removeScriptToEvaluateOnNewDocument',{identifier:habitatProbe.identifier});
    console.log('Sunwell actual Chrome uses the recovered saved habitat after a transient settings read error.');

    // Moving the same lantern out of reach changes crop growth despite
    // identical power consumption and unchanged current crop progress.
    const lanternFixture=await evaluate(`(()=>{
      const board=Array(40).fill(null);
      for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','lettuce'],[18,'filter','clay'],[13,'solar','silicon'],[14,'battery','starter'],[16,'lamp','amber']])board[i]={t,v,g:0};
      localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'steward',advanceHours:6}));
      const payload=JSON.stringify({board,farm:{hour:18,day:1,charge:280,nightHours:0,achieved:{loop:true},journal:{},seedBank:{}}});
      localStorage.setItem('sunwell-workshop-1-farm',payload);return payload;
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#farm-clock')?.textContent.includes('18:00') && document.querySelector('#scene [data-tile="16"]')?.getAttribute('aria-label')?.includes('lantern')`),'lantern relocation fixture');
    await click('#scene [data-tile="16"]');
    await click('#move-part');
    await click('#scene [data-tile="39"]');
    assert.match(await evaluate(`document.getElementById('farm-notice').textContent`),/Next 6 hours: 1 bed grows less/);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[17].g`),0);
    await click('#move-part');
    await click('#scene [data-tile="16"]');
    assert.match(await evaluate(`document.getElementById('farm-notice').textContent`),/Next 6 hours: 1 bed grows more/);
    await click('#undo');await click('#undo');
    assert.deepEqual(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board`),JSON.parse(lanternFixture).board);
    console.log('Sunwell actual Chrome lantern moves report reduced and restored crop growth without advancing time.');

    // Swapping fish between intact loops can change nutrient availability
    // and temperature even when both beds remain connected.
    const fishSwapFixture=await evaluate(`(()=>{
      const board=Array(40).fill(null);
      for(const [i,t,v] of [[9,'tank','goldfish'],[10,'pipe','copper'],[17,'bed','tomato'],[18,'filter','moving'],[13,'tank','tilapia'],[14,'pipe','copper'],[21,'bed','tomato'],[22,'filter','moving'],[0,'solar','silicon'],[1,'solar','silicon']])board[i]={t,v,g:0};
      localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'steward',advanceHours:6}));
      const payload=JSON.stringify({board,farm:{hour:8,day:1,charge:0,nightHours:0,achieved:{loop:true,harvest:true},journal:{},seedBank:{}}});
      localStorage.setItem('sunwell-workshop-1-farm',payload);return payload;
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.readyState==='complete' && document.querySelector('#farm-clock')?.textContent.includes('08:00') && document.querySelector('#scene [data-tile="9"]')?.getAttribute('aria-label')?.includes('Goldfish')`),'fish swap fixture');
    await click('#scene [data-tile="9"]');await click('#move-part');await click('#scene [data-tile="13"]');
    assert.match(await evaluate(`document.getElementById('farm-notice').textContent`),/Next 6 hours: 1 bed grows less · 1 bed grows more/);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[17].g`),0);
    await click('#undo');
    assert.deepEqual(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board`),JSON.parse(fishSwapFixture).board);
    console.log('Sunwell actual Chrome intact fish-loop swaps report changed crop growth and preserve time.');

    // Long clock advances must reveal partial pump outages even when a crop
    // reached maturity during the powered portion of the interval.
    await evaluate(`(()=>{
      const board=Array(40).fill(null);
      for(const [i,t,v,g] of [[9,'tank','goldfish',0],[10,'pipe','copper',0],[17,'bed','lettuce',.96],[18,'filter','clay',0],[13,'solar','silicon',0]])board[i]={t,v,g};
      localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'steward',advanceHours:6}));
      localStorage.setItem('sunwell-workshop-1-farm',JSON.stringify({board,farm:{hour:17,day:1,charge:0,nightHours:0,achieved:{loop:true,harvest:true},journal:{},seedBank:{}}}));
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#farm-clock')?.textContent.includes('17:00')`),'dusk clock fixture');
    await click('#grow');
    assert.match(await evaluate(`document.getElementById('farm-notice').textContent`),/1 bed became mature.*Circulation off for 5 of 6 hours/i);
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[17].g`),1);
    await click('#undo');
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[17].g`),.96);
    console.log('Sunwell actual Chrome advance reports both maturity and partial outage.');

    // A ten-tile return should keep growing even when a dead-end pipe
    // connects it to dense plumbing that exhausts the search budget.
    await evaluate(`(()=>{
      const board=Array(40).fill(null);
      for(let y=0;y<5;y++)for(const x of [0,1,2,3,4,6,7])board[y*8+x]={t:'pipe',v:'copper',g:0};
      for(const [i,t,v] of [[0,'tank','goldfish'],[1,'filter','clay'],[8,'bed','lettuce'],[6,'tank','goldfish'],[38,'bed','lettuce'],[39,'filter','clay'],[29,'pipe','copper'],[37,'solar','silicon']])board[i]={t,v,g:0};
      localStorage.setItem('sunwell-workshop-1',JSON.stringify({mode:'steward',advanceHours:6}));
      localStorage.setItem('sunwell-workshop-1-farm',JSON.stringify({board,farm:{hour:8,day:1,charge:0,nightHours:0,achieved:{loop:true},journal:{},seedBank:{}}}));
    })()`);
    await call('Page.reload');
    await until(async()=>evaluate(`document.querySelector('#farm-clock')?.textContent.includes('08:00')`),'long return fixture');
    assert.match(await evaluate(`document.getElementById('flow').textContent`),/2 beds supplied/);
    await click('#grow');
    assert.deepEqual(await evaluate(`[8,38].map(i=>JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[i].g)`),[.30,.30]);
    await click('#undo');
    assert.deepEqual(await evaluate(`[8,38].map(i=>JSON.parse(localStorage.getItem('sunwell-workshop-1-farm')).board[i].g)`),[0,0]);
    console.log('Sunwell actual Chrome long return keeps circulating beside dense plumbing.');














  } finally {
    for (const {timer,reject} of pending.values()) {clearTimeout(timer);reject(new Error('CDP closed'));}
    socket?.close();
    if (chrome && chrome.exitCode===null && chrome.pid) {
      const exited=new Promise(resolve=>chrome.once('exit',resolve));
      chrome.kill();
      await Promise.race([exited,sleep(3000)]);
      if (chrome.exitCode===null && chrome.signalCode===null) chrome.kill('SIGKILL');
    }
    await new Promise(resolve=>server.close(resolve));
    await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
