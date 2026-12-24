const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync(require.resolve('../dist/index.html'),'utf8');
const css=fs.readFileSync(require.resolve('../dist/hud.css'),'utf8');

test('the title, display controls and status share a responsive header before the scene',()=>{
 const header=html.slice(html.indexOf('<div class="game-chrome">'),html.indexOf('<div class="garden"'));
 assert.match(header,/class="game-title"/);
 for(const id of ['watch','motion','music','fullscreen','phase','flow']) {
   assert.match(header,new RegExp('id="'+id+'"'));
 }
 assert.match(css,/#game \.game-chrome\{[^}]*display:grid/);
 assert.match(css,/#game \.view-label\{[^}]*position:relative;inset:auto;grid-column:1\/-1/);
 assert.match(css,/@media \(max-width:780px\)\{[\s\S]*?\.game-chrome\{position:relative;inset:auto/);
});
