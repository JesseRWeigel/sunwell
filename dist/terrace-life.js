(()=> {
'use strict';
// Coordinates in the untransformed 1000 × 620 image plane; pass image-specific anchors.
const base = {
  // Baked terrace.webp is 3:2, centered and sliced into a 1000 × 620 scene.
  waterfall: [
    {x:61,y:58,width:13,height:55,drift:12,opacity:.86},
    {x:83,y:116,width:13,height:42,drift:12,opacity:.79},
    {x:97,y:155,width:17,height:85,drift:6,opacity:.71},
    {x:22,y:184,width:15,height:76,drift:16,opacity:.66},
    {x:36,y:257,width:17,height:117,drift:9,opacity:.74},
    {x:108,y:429,width:13,height:36,drift:-2,opacity:.64},
    {x:896,y:427,width:15,height:42,drift:3,opacity:.61}
  ],
  sky: {x:220,y:8,width:630,height:105},
  breeze: [[101,502],[194,560],[759,562],[913,462],[836,126],[165,134]],
  fireflies: [[116,501],[163,548],[197,575],[831,572],[908,554],[949,498],[905,466],[966,458],[184,139],[824,130]],
  lamps: [[205,111,33],[504,110,36],[817,111,34],[77,522,35],[923,522,38],[984,478,32]]
};
const n=(v,f)=>Number.isFinite(+v) && v!==null && v!=='' ? +v : f;
const xy=(p)=>[n(p?.[0],0),n(p?.[1],0)];
const fixed=(v)=>Math.round(v*100)/100;
const flares=(list,id)=>list.map((p,i)=>{
  const [x,y]=xy(p), size=n(p?.[2],27);
  return `<ellipse cx="${x}" cy="${y}" rx="${size}" ry="${fixed(size*.64)}" fill="url(#${id}-lamp)" opacity="${i%2?.44:.68}"/><circle cx="${x}" cy="${y}" r="1.8" fill="#ffe7a1" opacity=".87"/>`;
}).join('');
function cascade(water,id,index) {
  const {x,y,width,height,drift,opacity}={...base.waterfall,...water};
  const w=Math.max(1,n(width,19)), h=Math.max(2,n(height,109)), d=n(drift,3), start=-(w*.5);
  const path=`M${start} 0 Q${fixed(start+d*.22)} ${fixed(h*.54)} ${fixed(start+d-w*.13)} ${h} H${fixed(start+d+w*1.18)} Q${fixed(start+w+d*.25)} ${fixed(h*.48)} ${fixed(start+w)} 0Z`;
  let streaks='',pearl='';
  for(let j=0;j<9;j++){
    const a=start+(j+.45)*w/9, extent=h*(.23+(j*23%12)/28);
    const lines=`M ${fixed(a)} 0 Q ${fixed(a+d*.23)} ${fixed(h*.54)} ${fixed(a+d)} ${h}`;
    streaks+=`<path class="tl-stream" style="--tl-delay:${fixed(-.17*j)}s;--tl-duration:${fixed(.73+j*.061)}s" d="${lines}" fill="none" stroke="${j%3===0?'#fff8dc':'#c5f9ef'}" stroke-opacity="${j%3===0?.62:.37}" stroke-width="${fixed(Math.max(.58,w/24))}" stroke-linecap="round" stroke-dasharray="${fixed(Math.min(27,extent))} 52" stroke-dashoffset="${-j*11}"/>`;
    pearl+=`<circle class="tl-foam" style="--tl-delay:${fixed(-.27*j)}s" cx="${fixed(d+(j-4)*w*.14)}" cy="${fixed(h+((j*7)%5)-2)}" r="${fixed(.56+(j%3)*.32)}" fill="#e8f8ec"/>`;
  }
  return `<g class="tl-cascade" transform="translate(${n(x,742)} ${n(y,212)})" opacity="${Math.max(0,Math.min(1,n(opacity,.75)))}">
  <defs><clipPath id="${id}-water-${index}"><path d="${path}"/></clipPath></defs>
  <path d="${path}" fill="url(#${id}-water)" opacity=".36"/>
  <g clip-path="url(#${id}-water-${index})">${streaks}</g>
  <ellipse cx="${d}" cy="${h+2}" rx="${fixed(w*.73)}" ry="${fixed(Math.min(4,w*.17))}" fill="#d6f7e9" opacity=".29"/>
  ${pearl}
  </g>`;
}
function terraceLifeMarkup(options={}) {
  const id=/^[a-z][\w-]*$/i.test(options.id || '')?options.id:'terrace-life';
  const width=n(options.width,1000), height=n(options.height,620), sky={...base.sky,...options.sky};
  const landscape=`translate(${n(options.x,0)} ${n(options.y,0)}) scale(${fixed(width/1000)} ${fixed(height/620)})`;
  const sX=n(sky.x,85),sY=n(sky.y,67),sW=n(sky.width,830),sH=n(sky.height,94);
  const waterfalls=options.waterfall===false?[]:Array.isArray(options.waterfall)?options.waterfall:options.waterfall?[options.waterfall]:base.waterfall;
  const birds=options.birds===false?'':`<g class="tl-bird-flight" style="--tl-flight-width:${fixed(sW*1.2)}px">
      <path class="tl-bird" d="M-9-1 Q-5-6 0 1 Q5-5 9-2" transform="translate(0 0)" fill="none"/>
      <path class="tl-bird" d="M-9-1 Q-5-6 0 1 Q5-5 9-2" transform="translate(-21 10) scale(.79)" fill="none"/>
      <path class="tl-bird" d="M-9-1 Q-5-6 0 1 Q5-5 9-2" transform="translate(-33 -4) scale(.65)" fill="none"/>
    </g>`;
  return `<g class="terrace-life" aria-hidden="true" focusable="false" transform="${landscape}">
    <defs>
      <linearGradient id="${id}-water" x2="0" y2="1"><stop stop-color="#f7ffe3"/><stop offset=".53" stop-color="#b5f0e7"/><stop offset="1" stop-color="#deffef"/></linearGradient>
      <radialGradient id="${id}-lamp"><stop stop-color="#ffd785" stop-opacity=".72"/><stop offset="1" stop-color="#ffc669" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}-fly"><stop stop-color="#fbffa9" stop-opacity=".56"/><stop offset="1" stop-color="#e8fb68" stop-opacity="0"/></radialGradient>
      <clipPath id="${id}-sky"><rect x="${sX}" y="${sY}" width="${sW}" height="${sH}"/></clipPath>
    </defs>
    <g class="tl-distant" clip-path="url(#${id}-sky)">
      <g transform="translate(${fixed(sX+sW*.31)} ${fixed(sY+sH*.40)})">
        <g class="tl-cloud tl-cloud-one" fill="#fff0c6" opacity=".27"><path d="M-86 5C-76-1-62-3-54-1C-52-12-37-14-26-10C-14-19 6-18 13-10C28-11 33-7 38-4C54-7 66-4 79 1Q39 7-9 7Q-39 9-86 5Z"/></g>
        <g class="tl-cloud tl-cloud-two" fill="#f9efd8" opacity=".21"><path d="M135 23Q163 17 175 18Q186 9 195 15Q201 7 216 14Q231 10 239 18Q263 15 281 20Q247 25 206 25Q158 27 135 23Z"/></g>
      </g>
      <g transform="translate(${fixed(sX-45)} ${fixed(sY+sH*.6)})">${birds}</g>
    </g>
    ${waterfalls.map((w,i)=>cascade(w,id,i)).join('')}
    <g class="tl-breezes">${(options.breeze ?? base.breeze).map((p,i)=>{const [x,y]=xy(p);return `<g transform="translate(${x} ${y})"><path class="tl-leaf" style="--tl-delay:${-i*5.17}s" d="M-2 0 q3-3 6-1 q-2 3-6 1" fill="${i%2?'#d5d88c':'#b8d898'}"/></g>`}).join('')}</g>
    <g class="tl-night" opacity="0">
      ${flares(options.lamps ?? base.lamps,id)}
      ${(options.fireflies ?? base.fireflies).map((p,i)=>{const [x,y]=xy(p), duration=5.4+(i*3%7)*.76;return `<g transform="translate(${x} ${y})"><g class="tl-firefly" style="--tl-delay:${fixed(-i*1.49)}s;--tl-duration:${fixed(duration)}s"><circle r="${i%2?9:7}" fill="url(#${id}-fly)"/><circle r="${i%2?1.55:1.14}" fill="#fff6a0"/></g></g>`}).join('')}
    </g>
  </g>`;
}
window.terraceLifeMarkup=terraceLifeMarkup;
if (typeof document !== 'undefined') {
  const sync=()=>document.documentElement.classList.toggle('terrace-life-hidden',document.hidden);
  document.addEventListener('visibilitychange',sync);
  sync();
}
})();
