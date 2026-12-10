/* Terrace glazing, damp stone and planted edges. The building grid stays clear. */
(()=>{
'use strict';
const n=(v)=>Math.round(v*100)/100;
const rand=(v)=>{const z=Math.sin(v*934.173+33.618)*17273.813;return z-Math.floor(z);};
const colors=['#294a38','#3e6246','#56794e','#769055','#8c9c59','#b1a465'];
const s=(d,fill,stroke='none',width=1,opacity=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'" opacity="'+opacity+'" stroke-linecap="round"/>';
const oval=(x,y,rx,ry,fill,opacity=1)=>'<ellipse cx="'+n(x)+'" cy="'+n(y)+'" rx="'+n(rx)+'" ry="'+n(ry)+'" fill="'+fill+'" opacity="'+opacity+'"/>';
function fern(x,y,scale,seed) {
 let out='';
 for(let i=0;i<6;i++){
  const angle=-84+i*32+rand(seed+i)*10;
  const len=13+rand(seed+i*11)*12;
  out+='<g transform="rotate('+n(angle)+')">';
  out+=s('M0 2Q3 -8 -1 -'+n(len),'none','#c3b47c',.64,.83);
  for(let j=0;j<7;j++){
   const k=j/8, ry=5+len*.75*k, spread=6*(1-k)+rand(seed+j*13)*2;
   for(const sign of [-1,1]){
    const c=colors[Math.floor(rand(seed+j*93+i*8+sign)*colors.length)];
    out+=s('M1 -'+n(ry)+'q'+n(sign*spread*.78)+' -1 '+n(sign*spread)+' -5q'+n(-sign*spread*.98)+' .2 '+n(-sign*spread)+' 5Z',c);
   }
  }
  out+='</g>';
 }
 return '<g transform="translate('+x+' '+y+') scale('+scale+')"><g class="courtyard-frond" style="--frond-delay:-'+(seed%8)+'s">'+out+'</g></g>';
}
function stonework(){
 let detail='';
 for(let i=0;i<64;i++){
  const x=170+rand(i*5)*658,y=167+rand(i*5+1)*336,w=2+rand(i*5+2)*12;
  const tone=i%3?'#715437':'#fae0a0';
  detail+=s('M'+n(x)+' '+n(y)+'q'+n(w*.60)+' -'+n(rand(i*5+3)*2)+' '+n(w)+' -'+n(rand(i*5+4)*3),'none',tone,.46,i%3?.22:.19);
 }
 return detail;
}
const defs='<defs><filter id="court-penumbra" x="-6%" y="-6%" width="112%" height="112%"><feGaussianBlur stdDeviation="1.8"/></filter>'
 +'<linearGradient id="court-moist"><stop stop-color="#254437" stop-opacity=".47"/><stop offset=".07" stop-color="#365946" stop-opacity=".28"/><stop offset=".18" stop-color="#7cb48c" stop-opacity="0"/><stop offset=".83" stop-color="#7cb48c" stop-opacity="0"/><stop offset=".94" stop-color="#315041" stop-opacity=".27"/><stop offset="1" stop-color="#243c35" stop-opacity=".43"/></linearGradient>'
 +'<linearGradient id="court-sun"><stop stop-color="#ffe4a2" stop-opacity="0"/><stop offset=".30" stop-color="#ffe9a6" stop-opacity=".65"/><stop offset=".58" stop-color="#ffeec4" stop-opacity=".48"/><stop offset="1" stop-color="#fff3bd" stop-opacity="0"/></linearGradient>'
 +'<linearGradient id="court-sheen" x2="0%" y2="100%"><stop stop-color="#c6f7df" stop-opacity="0"/><stop offset=".22" stop-color="#b8f6e6" stop-opacity=".42"/><stop offset=".67" stop-color="#a7dbd7" stop-opacity=".30"/><stop offset="1" stop-color="#bff9d2" stop-opacity="0"/></linearGradient></defs>';
const shadow=s('M156 160h688v350H156z','url(#court-moist)')
 +'<g class="courtyard-glass" filter="url(#court-penumbra)">'
 +s('M182 150h59L160 471v-188zM324 150h63L244 506h-72zM466 150h62L413 506h-70zM616 150h59L582 506h-63zM772 150h42L755 506h-65z','url(#court-sun)')
 +s('M294 153L151 492M440 153L300 509M590 153L469 509M742 153L641 509','none','#4c4639',4,.29)+'</g>';
const sheen='<g class="courtyard-waterlight"><g class="courtyard-waterlight-motion">'
 +s('M165 164q14 73 9 145t2 186m8 -309q9 59 3 102t3 138m631 -250q-11 60 -6 134t-4 188m-7 -294q-9 70 -2 118t-2 115','none','url(#court-sheen)',3.2,.80)
 +s('M165 191l14 11m-13 65 16 14m-13 60 24 17m-23 57 20 16m638 -220 -15 14m15 58 -20 17m20 63 -23 17m22 59 -21 18','none','url(#court-sheen)',1.2,.72)+'</g></g>';
const edges=[[154,277,.69,10],[157,379,.67,17],[153,469,.80,12],[172,516,1.08,21],[189,513,.74,29],[258,517,.89,42],[355,521,.61,53],[681,520,.66,77],[761,518,.86,87],[815,518,1.05,31],[837,493,.96,22],[849,401,.77,25],[851,267,.70,18]];
const foliage=edges.map(([x,y,scale,i])=>oval(x,y+2,15*scale,4*scale,'#213b2d',.42)+fern(x,y,scale,i)).join('');
window.sunwellCourtyard=defs+'<g aria-hidden="true" pointer-events="none"><g clip-path="url(#floorclip)">'+shadow+stonework()+sheen+'</g>'+foliage+'</g>';
})();
