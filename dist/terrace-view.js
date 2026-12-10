'use strict';
(() => {
  const scene = document.getElementById('scene');
  const switcher = document.getElementById('terrace-view');
  const viewport = matchMedia('(max-width: 620px)');
  const camera = {all:'0 0 1000 620', west:'106 47 372 467', east:'442 47 372 467'};
  const side = index => index % 8 < 4 ? 'west' : 'east';
  let view = 'all', watching = false;

  function sync() {
    const active = viewport.matches && !watching;
    switcher.hidden = !active;
    scene.setAttribute('viewBox', camera[active ? view : 'all']);
    for (const button of switcher.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === view));
    }
  }

  function choose(next) {
    view = next;
    sync();
  }

  function reveal(index) {
    if (viewport.matches && !watching && view !== 'all' && side(index) !== view) choose(side(index));
  }

  switcher.addEventListener('click', event => {
    const button = event.target.closest('button[data-view]');
    if (!button) return;
    choose(button.dataset.view);
    // A keyboard user entering the scene should start on the visible side.
    if (view !== 'all') {
      const current = scene.querySelector('.tile[tabindex="0"]');
      if (current && side(+current.dataset.tile) !== view) {
        const row = Math.floor(+current.dataset.tile / 8);
        const entering = scene.querySelector('[data-tile="' + (row * 8 + (view === 'west' ? 3 : 4)) + '"]');
        current.tabIndex = -1;
        if (entering) {
          entering.tabIndex = 0;
          scene.dispatchEvent(new CustomEvent('sunwell-camera-entry', {detail:+entering.dataset.tile}));
        }
      }
    }
  });

  scene.addEventListener('focusin', event => {
    if (event.target.matches('.tile[data-tile]')) reveal(+event.target.dataset.tile);
  });
  viewport.addEventListener('change', sync);
  window.sunwellTerraceView = {
    setWatching(value) { watching = value; sync(); },
    followGuide: reveal
  };
  sync();
})();
