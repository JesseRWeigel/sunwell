'use strict';

const steps = [
  {tool:'tank', tile:9, title:'Give your fish a home', text:'Place the goldfish tank on the glowing square.'},
  {tool:'pipe', tile:10, title:'Lay the first pipe', text:'Place the copper pipe beside the tank. Touching pieces connect on their own.'},
  {tool:'filter', tile:18, title:'Give the water a filter', text:'Place the clay biofilter below the pipe. It turns fish waste into food for plants.'},
  {tool:'bed', tile:17, title:'Plant your first greens', text:'Place the lettuce bed on the last corner. Now the water has a path back to the fish.'},
  {tool:'solar', tile:13, title:'Wake the pump', text:'Place the solar panel on the glowing square to send water around your loop.'}
];
const icons = {inspect:'inspect',tank:'fish',pipe:'pipe',filter:'filter',bed:'bed',solar:'solar',battery:'battery',lamp:'lamp',erase:'erase'};
const names = {inspect:'Inspect',tank:'Fish',pipe:'Pipe',filter:'Filter',bed:'Plants',solar:'Solar',battery:'Battery',lamp:'Light',erase:'Remove'};

if(typeof module !== 'undefined') module.exports = {steps, currentStep, hasFlow};

function currentStep(board) {
  return steps.findIndex(({tile,tool}) => board[tile]?.t !== tool);
}
function hasFlow({powered,wet}) {
  return powered && steps.slice(0,-1).every(({tile}) => wet.has(tile));
}

if(typeof document !== 'undefined') (() => {
  const get = id => document.getElementById(id);
  const guide = get('tutorial'), status = get('notice'), grow = get('grow');
  const guideKey = 'sunwell-guide-1';
  let api, last, step = -1, active = false, confirming = false, doneHint = false, previous = null, chosen = null;

  // A guide's recovery copy is separate from the working layout. A stale
  // tab must not replace or clear a newer recovery copy, even if its own
  // layout write would be rejected by the workbench's conflict guard.
  let guideBaseline;
  function read() {
    try { guideBaseline=localStorage.getItem(guideKey); return JSON.parse(guideBaseline); }
    catch { return null; }
  }
  function guideConflict() {
    try { return localStorage.getItem(guideKey)!==guideBaseline; }
    catch { return false; }
  }
  function remember(nextActive=active, nextPrevious=previous) {
    try {
      const current=localStorage.getItem(guideKey);
      if(current!==guideBaseline) return false;
      const encoded=JSON.stringify({active:nextActive,previous:nextPrevious});
      localStorage.setItem(guideKey,encoded);
      guideBaseline=encoded;
    }
    catch { return false; }
    return true;
  }
  function setupIcons() {
    get('palette').querySelectorAll('button').forEach(b => {
      const tool = b.dataset.tool, name = b.textContent;
      b.title = name;
      b.setAttribute('aria-label',name);
      b.innerHTML = '<svg aria-hidden="true"><use href="#i-'+icons[tool]+'"></use></svg><span>'+names[tool]+'</span>';
      b.addEventListener('click', () => {chosen = tool;});
    });
  }
  function display(title, text, count, button, skip='Skip guide') {
    guide.hidden = false;
    for(const [id,s] of [['lessonTitle',title],['lessonText',text],['lessonCount',count]]) {
      const node = get(id);
      if(node.textContent !== s) node.textContent = s;
    }
    get('lessonNext').hidden = !button;
    if(button) get('lessonNext').textContent = button;
    get('lessonSkip').textContent = skip;
  }
  function dismissConfirmation() {
    if(!confirming) return;
    confirming=false;
    guide.hidden=true;
  }
  function setBoardEntry(tile) {
    const scene=get('scene');
    scene.querySelector('[tabindex="0"]')?.setAttribute('tabindex','-1');
    tile.setAttribute('tabindex','0');
    scene.dispatchEvent(new CustomEvent('sunwell-camera-entry',{detail:+tile.dataset.tile}));
  }
  function clearHighlights(){
    get('scene').querySelectorAll('.lesson-tile').forEach(tile => {tile.classList.remove('lesson-tile');tile.removeAttribute('aria-description');});
    grow.classList.remove('lesson-action');
  }
  function finish() {
    active=false;
    confirming=false;
    doneHint=false;
    step=-1;
    chosen=null;
    clearHighlights();
    window.sunwellTerraceView?.followGuide(null);
    guide.hidden=true;
    document.body.classList.remove('guided');
    get('help').hidden=false;
    get('farm-options').hidden=false;
    grow.disabled=false;
    get('variant').disabled=false;
    get('palette').querySelectorAll('button').forEach(b=>b.disabled=false);
    api.choose('inspect');
    // HUD gating depends on the guided class, so its prior render is stale.
    api.refreshWorkbench();
    remember();
  }
  function begin(keep) {
    if(!api.isCreative?.()||api.hasLayoutConflict?.()) return false;
    const backup=keep?last?.board?.map(o=>o?{...o}:null):previous;
    // Store the recovery copy before replacing the working layout.
    if(keep&&(!backup||!remember(true,backup))) return false;
    previous=backup;
    active=true;
    confirming=false;
    doneHint=false;
    step=-1;
    chosen=null;
    if(!keep) remember();
    api.reset();
    return true;
  }
  function restore() {
    if(!api.isCreative?.()||!previous||api.hasLayoutConflict?.()) return false;
    // Leave an inactive recovery copy on disk until the old layout is durable.
    if(!remember(false,previous)||!api.reset(previous,{requireSave:true})) return false;
    previous=null;
    finish();
    status.textContent='Back in your earlier greenhouse.';
    return true;
  }
  function updateHelp() {
    const h = get('help');
    h.title = previous?'Return to earlier greenhouse':'Start a guided build';
    h.setAttribute('aria-label',h.title);
  }

  window.sunwellTutorial = {
    initialize(bridge) {
      api=bridge;
      setupIcons();
      const old = read();
      if(api.isValidLayout(old?.previous)) previous=old.previous;
      updateHelp();
      if(!api.hasSave) begin(false);
      else if(api.isCreative?.()&&old?.active) active=true;

      get('help').onclick=() => {
        if(!api.isCreative?.()) return;
        confirming=true;
        if(previous) display('Return to your earlier greenhouse?', 'This guided build will be replaced by the greenhouse you saved before starting.', 'FIELD GUIDE', 'Return to earlier greenhouse', 'Stay here');
        else display('Try a guided build?', 'Start with a bare floor. You can return to this greenhouse from the guide button afterward.', 'FIELD GUIDE', 'Start guide', 'Stay here');
        // The confirmation precedes Help in tab order. Keep the decision reachable.
        get('lessonSkip').focus();
      };
      get('lessonNext').onclick=() => {
        if(!api.isCreative?.()) return;
        if(confirming) {
          if(previous) {
            if(!restore()) {
              display('Could not restore your greenhouse', api.hasLayoutConflict?.()?'Another tab saved a newer greenhouse. This greenhouse is unchanged. Reload to see the latest saved layout, or stay here.':guideConflict()?'Another tab changed the guide recovery copy. This greenhouse is unchanged. Reload to see the latest saved guide, or stay here.':'This greenhouse is unchanged and your earlier recovery copy is still available. Retry when browser storage is available, or stay here.', 'FIELD GUIDE', 'Retry returning to earlier greenhouse', 'Stay here');
              get('lessonSkip').focus();
              return;
            }
            updateHelp();
            get('help').focus();
          } else {
            if(!begin(true)) {
              display('Could not save a recovery copy', api.hasLayoutConflict?.()?'Another tab saved a newer greenhouse. This greenhouse is unchanged. Reload to see the latest saved layout, or stay here.':guideConflict()?'Another tab changed the guide recovery copy. Your greenhouse is unchanged. Reload to see the latest saved guide, or stay here.':'Your greenhouse is unchanged. Retry when browser storage is available, or stay here.', 'FIELD GUIDE', 'Retry starting guide', 'Stay here');
              get('lessonSkip').focus();
              return;
            }
            updateHelp();
            const scene=get('scene');
            const target=scene.querySelector('.lesson-tile');
            if(target) {
              setBoardEntry(target);
              target.focus();
            } else get('lessonSkip').focus();
          }
        }
        else if(doneHint) {finish();get('palette').querySelector('[data-tool="inspect"]')?.focus();}
      };
      get('lessonSkip').onclick=() => {
        if(!api.isCreative?.()) return;
        if(confirming) {dismissConfirmation();get('help').focus();return;}
        finish();
        status.textContent='Build freely. Nothing spoils while you’re away.';
        get('palette').querySelector('[data-tool="inspect"]')?.focus();
      };
    },
    dismissConfirmation,
    render(snapshot) {
      if(!api.isCreative?.()) return;
      last=snapshot;
      if(!active) return;
      document.body.classList.add('guided');
      get('farm-options').hidden=true;
      get('help').hidden=true;
      get('variant').disabled=true;
      clearHighlights();
      const next=currentStep(snapshot.board);
      if(next !== -1) {
        const s=steps[next];
        grow.disabled=true;
        get('palette').querySelectorAll('button').forEach(b => b.disabled=b.dataset.tool!==s.tool);
        if(next!==step || chosen!==s.tool) api.choose(s.tool);
        const stepChanged=next!==step;
        if(stepChanged) window.sunwellTerraceView?.followGuide(s.tile);
        step=next;
        doneHint=false;
        const target=get('scene').querySelector('[data-tile="'+s.tile+'"]');
        if(target) {
          target.classList.add('lesson-tile');
          target.setAttribute('aria-description','Guide target for this step');
          // Tab should reach the task on first visit and after a reload, without moving focus.
          if(stepChanged) setBoardEntry(target);
        }
        display(s.title,s.text,'FIRST WATER LOOP  '+(next+1)+' / '+(steps.length+1));
      } else if(hasFlow(snapshot)) {
        window.sunwellTerraceView?.followGuide(null);
        step=steps.length;
        const planted=snapshot.board[17]?.g>0;
        const handOffFocus=planted && !doneHint && document.activeElement===grow;
        grow.disabled=planted;
        get('palette').querySelectorAll('button').forEach(b=>b.disabled=true);
        if(planted) {
          doneHint=true;
          display('The loop is alive', 'Try a second bed or add a lamp. Or switch to the eye icon and just watch the fish.', 'YOUR GREENHOUSE', 'Build freely');
          if(handOffFocus) get('lessonNext').focus();
        } else {
          doneHint=false;
          grow.classList.add('lesson-action');
          display('Watch the leaves unfurl','Tap Let it grow. This garden runs at your pace.','FIRST WATER LOOP  6 / 6');
        }
      } else {
        window.sunwellTerraceView?.followGuide(null);
        step=steps.length;
        grow.disabled=true;
        display('The pump hasn’t started','Undo a piece and try placing it again. You can also skip the guide and build freely.','FIRST WATER LOOP');
      }
    },
    allowPlacement(i, tool) {
      if(!active) return true;
      const s=steps[step];
      if(s && i===s.tile && s.tool===tool) return true;
      status.textContent=s?'Try the glowing tile for this step.':'Your first loop is built. Try Let it grow.';
      const tile=s&&get('scene').querySelector('[data-tile="'+s.tile+'"]');
      if(tile?.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) tile.animate([{opacity:.35},{opacity:1}],{duration:470,iterations:2});
      return false;
    }
  };

  const fs = get('fullscreen'), game = get('game');
  const fullscreenActive=()=>document.fullscreenElement===game || game.classList.contains('pseudo-fullscreen');
  function syncFullscreen() {
    const on=fullscreenActive();
    fs.setAttribute('aria-pressed',String(on));
    fs.setAttribute('aria-label',on?'Exit full screen':'Full screen');
    fs.title=fs.getAttribute('aria-label');
  }
  fs.onclick=async()=>{
    if(game.classList.contains('pseudo-fullscreen')) game.classList.remove('pseudo-fullscreen');
    else if(document.fullscreenElement===game) {
      try {await document.exitFullscreen();} catch { status.textContent='The browser did not exit full screen.'; }
    } else {
      try { if(!game.requestFullscreen) throw Error(); await game.requestFullscreen(); }
      catch { game.classList.add('pseudo-fullscreen');status.textContent='Expanded inside this browser window. Press Escape to exit.'; }
    }
    syncFullscreen();
  };
  document.addEventListener('fullscreenchange',syncFullscreen);
  document.addEventListener('keydown',e=>{
    // Let the part/habitat picker or replacement decision close before Escape can exit the expanded view.
    if(!e.defaultPrevented && e.key==='Escape' && game.classList.contains('pseudo-fullscreen') && !get('field-dialog').open&&!get('replacement-dialog').open){
      game.classList.remove('pseudo-fullscreen');
      syncFullscreen();
      fs.focus();
    }
  });
})();
