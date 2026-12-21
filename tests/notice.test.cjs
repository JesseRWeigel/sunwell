const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync(require.resolve('../dist/index.html'),'utf8');

test('Stewardship mirrors feedback without announcing it twice',()=>{
 const paragraphs=html.match(/<p\b[^>]*>/g);
 const mirror=paragraphs.find(x=>x.includes('id="farm-notice"'));
 const global=paragraphs.find(x=>x.includes('id="notice"'));
 assert.ok(mirror);
 assert.doesNotMatch(mirror,/\b(?:role|aria-live)=/);
 assert.match(global,/\brole="status"/);
});
