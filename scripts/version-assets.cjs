// GitHub Pages may cache an unchanged script URL for ten minutes. Give the
// entire set of classic scripts and styles a content-derived release key, so
// freshly loaded HTML cannot combine, for example, a new UI with an old model.
'use strict';
const {createHash}=require('node:crypto');
const {readFileSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

function versionAssets(dir){
 const htmlPath=join(dir,'index.html'),html=readFileSync(htmlPath,'utf8');
 const assets=new Map();
 const transform=(tag,change)=>{
  const attr=/^<script\b/i.test(tag)?'src':/\brel\s*=\s*(['"])stylesheet\1/i.test(tag)?'href':null;
  if(!attr)return tag;
  return tag.replace(new RegExp('(^|\\s)('+attr+'\\s*=\\s*)(["\'])([^"\']+)\\3','i'),(match,space,name,quote,url)=>{
   // Only our relative executable/style resources; leave remote URLs alone.
   if(/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url))return match;
   const file=url.replace(/\?v=[a-f0-9]{16}$/,'');
   if(!/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:js|css)$/.test(file))
    throw Error('Unsupported local asset URL: '+url);
   if(!assets.has(file))assets.set(file,sha(readFileSync(join(dir,file))));
   return space+name+quote+change(file)+quote;
  });
 };
 const tags=/<(?:script|link)\b[^>]*>/gi;
 html.replace(tags,tag=>transform(tag,file=>file));
 if(!assets.size)throw Error('No local script or stylesheet assets found');
 // All resources share the same key whenever any changes, avoiding partial
 // cache invalidation for freshly fetched HTML. Old cached HTML can
 // still remain until its expiry; this deliberately does not rewrite hosting.
 const version=sha(JSON.stringify([...assets].sort(([a],[b])=>a.localeCompare(b)))).slice(0,16);
 const stamped=html.replace(tags,tag=>transform(tag,file=>file+'?v='+version));
 writeFileSync(htmlPath,stamped);
 return {version,files:[...assets.keys()]};
}

if(require.main===module){
 if(process.argv.length!==3)throw Error('Usage: node scripts/version-assets.cjs <dist-directory>');
 const {version,files}=versionAssets(process.argv[2]);
 console.log('Versioned '+files.length+' scripts and styles for Pages: '+version);
}
module.exports={versionAssets};
