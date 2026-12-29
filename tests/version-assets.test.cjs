'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync,readdirSync,copyFileSync,readFileSync,appendFileSync,writeFileSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {versionAssets}=require('../scripts/version-assets.cjs');
const dist=join(__dirname,'../dist');
const refs=html=>[...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css)(?:\?v=[a-f0-9]{16})?)"/g)].map(m=>m[1]);

function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'sunwell-assets-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 for(const file of readdirSync(dist).filter(f=>f==='index.html'||/\.(?:js|css)$/.test(f)))copyFileSync(join(dist,file),join(dir,file));
 return dir;
}

test('Pages output gives every local script and stylesheet one reproducible release key without changing bytes or source HTML',t=>{
 const dir=fixture(t),source=readFileSync(join(dist,'index.html'),'utf8'),html=join(dir,'index.html');
 const sourceRefs=refs(source),original=new Map(sourceRefs.map(file=>[file,readFileSync(join(dir,file))]));
 const {version,files}=versionAssets(dir);
 assert.match(version,/^[a-f0-9]{16}$/);
 assert.equal(sourceRefs.length,15);
 assert.deepEqual(files,sourceRefs);
 const stamped=readFileSync(html,'utf8');
 assert.deepEqual(refs(stamped),sourceRefs.map(file=>file+'?v='+version));
 assert.equal(stamped.replaceAll('?v='+version,''),source);
 assert.equal(readFileSync(join(dist,'index.html'),'utf8'),source);
 for(const [file,bytes] of original)assert.deepEqual(readFileSync(join(dir,file)),bytes);
 assert.equal(versionAssets(dir).version,version);
 assert.equal(readFileSync(html,'utf8'),stamped,'stamping again does not stack query strings');
 // One model change invalidates the entire group, not just that model.
 appendFileSync(join(dir,'systems.js'),'\n// new release\n');
 const newVersion=versionAssets(dir).version;
 assert.notEqual(newVersion,version);
 assert.deepEqual(refs(readFileSync(html,'utf8')),sourceRefs.map(file=>file+'?v='+newVersion));
});

test('an external script is unchanged and a missing local script fails before writing HTML',t=>{
 const dir=fixture(t),html=join(dir,'index.html');
 const source=readFileSync(html,'utf8')+'\n<script src="https://example.invalid/vendor.js"></script>\n';
 writeFileSync(html,source);
 versionAssets(dir);
 assert.match(readFileSync(html,'utf8'),/src="https:\/\/example.invalid\/vendor\.js"/);
 const bad=source+'\n<script src="missing.js"></script>';
 writeFileSync(html,bad);
 assert.throws(()=>versionAssets(dir),/ENOENT/);
 assert.equal(readFileSync(html,'utf8'),bad);
});

test('versioned asset URLs resolve to unchanged static files from the Pages root and a cache-busted page reload',t=>{
 const dir=fixture(t);const {version,files}=versionAssets(dir);
 const outputRefs=refs(readFileSync(join(dir,'index.html'),'utf8'));
 for(const page of ['https://jesserweigel.github.io/sunwell/','https://jesserweigel.github.io/sunwell/index.html?qa=reload']){
  assert.deepEqual(outputRefs.map(ref=>new URL(ref,page).pathname),files.map(file=>'/sunwell/'+file));
  for(const ref of outputRefs){
   const url=new URL(ref,page);
   assert.equal(url.search,'?v='+version);
   const file=url.pathname.slice('/sunwell/'.length);
   assert.deepEqual(readFileSync(join(dir,file)),readFileSync(join(dist,file)));
  }
 }
});
