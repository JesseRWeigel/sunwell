'use strict';
(() => {
  const scene = document.getElementById('scene');
  const switcher = document.getElementById('terrace-view');
  const viewport = matchMedia('(max-width: 620px)');
  const camera = {all:'0 0 1000 620', west:'106 47 372 467', east:'442 47 372 467'};
  const side = index => index % 8 < 4 ? 'west' : 'east';
  let view = 'all', watching = false, guideTile = null;
  const hidesTarget = next => guideTile !== null && next !== 'all' && next !== side(guideTile);

  // Keep keyboard entry on the visible half after camera, viewport, or board changes.
  function reconcileEntry() {
    if (!viewport.matches || watching || view === 'all') return;
    const current = scene.querySelector('.tile[tabindex="0"]');
    if (!current || side(+current.dataset.tile) === view) return;
    const row = Math.floor(+current.dataset.tile / 8);
    const entering = scene.querySelector('[data-tile="' + (row * 8 + (view === 'west' ? 3 : 4)) + '"]');
    if (!entering) return;
    const hadFocus = document.activeElement === current;
    current.tabIndex = -1;
    entering.tabIndex = 0;
    scene.dispatchEvent(new CustomEvent('sunwell-camera-entry', {detail:+entering.dataset.tile}));
    if (hadFocus) entering.focus({preventScroll:true});
  }

  function sync() {
    const active = viewport.matches && !watching;
    switcher.hidden = !active;
    if (active && hidesTarget(view)) view = side(guideTile);
    scene.setAttribute('viewBox', camera[active ? view : 'all']);
    reconcileEntry();
    for (const button of switcher.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === view));
      button.disabled = active && hidesTarget(button.dataset.view);
      button.title = button.disabled ? 'Finish this guide step to view the other beds' : '';
    }
  }

  function choose(next) {
    if (hidesTarget(next)) return;
    view = next;
    sync();
  }

  function reveal(index) {
    if (viewport.matches && !watching && view !== 'all' && side(index) !== view) choose(hidesTarget(side(index)) ? 'all' : side(index));
  }

  switcher.addEventListener('click', event => {
    const button = event.target.closest('button[data-view]');
    if (!button) return;
    choose(button.dataset.view);
  });

  scene.addEventListener('focusin', event => {
    if (event.target.matches('.tile[data-tile]')) reveal(+event.target.dataset.tile);
  });
  viewport.addEventListener('change', sync);
  window.sunwellTerraceView = {
    setWatching(value) { watching = value; sync(); },
    reconcileEntry,
    // Remember the task even on desktop: a resize must still show it.
    followGuide(index) { guideTile = index; sync(); }
  };
  sync();
})();
