/* Painted masonry follows the greenhouse, not the invisible building grid. */
(()=>{
'use strict';
const trim=v=>Math.round(v*10)/10;
const rnd=k=>{const t=Math.sin(k*33.781+27.41)*43941.571;return t-Math.floor(t);};
const path=(d,fill,stroke='none',sw=1,opacity=1)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round"/>`;
const spot=(x,y,rx,ry,fill,opacity)=>`<ellipse cx="${trim(x)}" cy="${trim(y)}" rx="${trim(rx)}" ry="${trim(ry)}" fill="${fill}" opacity="${opacity}"/>`;

function stone(x,y,w,h,k,pal){
 const a=trim(w*.4+rnd(k)*w*.09), b=trim(h*.39+rnd(k+7)*h*.08);
 const d=`M${trim(x-a)} ${trim(y+b*.16)} l${trim(w*.10)} ${trim(-b*.97)} ${trim(w*.27)} ${trim(-b*.31)} ${trim(w*.36)} ${trim(b*.25)} ${trim(w*.16)} ${trim(b*.71)} ${trim(-w*.05)} ${trim(b*.81)} ${trim(-w*.42)} ${trim(b*.26)} ${trim(-w*.39)} ${trim(-b*.28)}Z`;
 let s=path(d,'#332d27','none',1,.58).replace('<path','<path transform="translate(0 2.8)"');
 s+=path(d,pal[k%pal.length],'#584a38',.8,.93);
 s+=path(`M${trim(x-a+w*.11)} ${trim(y-b*.67)} q${trim(w*.30)} ${trim(-b*.45)} ${trim(w*.66)} ${trim(-b*.04)}`,'none','#e2c79a',.8,.55);
 for(let j=0;j<3;j++)s+=spot(x+(rnd(k*7+j)-.5)*w*.56,y+(rnd(k*7+19+j)-.5)*h*.43,1.1+rnd(k+j)*1.8,.42,j===0?'#ead8ac':'#66523c',.44);
 return s;
}
function moss(x,y,k){
 let out='';
 for(let i=0;i<11;i++){
  const px=x+(rnd(k*31+i)-.5)*28, py=y+(rnd(k*11+i+9)-.5)*12;
  out+=spot(px,py,.8+rnd(k+i)*3.5,.5+rnd(k+i+7)*1.05,['#4e6342','#607950','#7a8956','#a1a35c'][i%4],.62);
 }
 return out;
}
function paving(){
 const elevation=x=>415+13*Math.cos((x-170)/107)+17*Math.sin((x-262)/117);
 const d=Array.from({length:43},(_,i)=>{const x=164+i*16;return (i?'L':'M')+x+' '+trim(elevation(x));}).join('');
 let out=path(d,'none','#51483b',32,.21)+path(d,'none','#c7aa76',25,.26);
 const palette=['#9d8c6f','#ae9975','#8b816a','#ac9a81','#9b886e'];
 // A terraced seam of staggered hand-set stones has no relation to the tiles.
 for(let row=0;row<2;row++){
  for(let j=0;j<16;j++){
   const x=171+j*44+row*20+(rnd(j+row*39)-.5)*8;
   const y=elevation(x)+row*14-7+(rnd(j+5)-.5)*7;
   out+=stone(x,y,35+rnd(j+row)*12,12+rnd(j+8)*5,j+row*27,palette);
   if(j%4===1)out+=moss(x+14,y+7,j+row*31);
  }
 }
 for(const [x,y,k] of [[175,204,3],[816,216,7],[167,325,8],[835,305,11],[186,495,19],[803,496,28],[308,500,32],[708,503,37]])out+=moss(x,y,k);
 // A brass runoff grate and little runnels connect to the downhill stone lip.
 out+=path('M689 474q28 3 48 -8t44 -11M206 217q-29 7 -39 26','none','#5d7762',1.6,.7);
 out+=path('M695 474l17 -1 16 -6 5 2 -16 8 -20 1Z','#484333','#ab9165',.85,.94);
 for(let i=0;i<7;i++)out+=path(`M${701+i*3.8} ${475-i*.66}l2 -2.8`,'none','#d6b578',.68,.72);
 return '<g class="terrace-masonry" aria-hidden="true" pointer-events="none" clip-path="url(#floorclip)">'+out+'</g>';
}
const walk=paving();
function foundations(board,center){
 let out='';
 for(let i=0;i<board.length;i++){
  const o=board[i];if(!o||o.t==='pipe')continue;
  const [x,y]=center(i), ty=y+16, w=o.t==='lamp'?19:o.t==='filter'?29:40;
  const d=`M${x-w} ${ty+3}l8 -7 ${w*2-17} -2 9 7 -5 9 -${w*2-10} 1Z`;
  out+=`<g class="terrace-footing" data-footing="${i}">`+spot(x,ty+4,w+1,10,'#2d3829',.47)
       +path(d,'#726c55','#514a38',1,.95)
       +path(`M${x-w+6} ${ty+1}l${w*2-13} -2`,'none','#bdad82',1,.66)
       +spot(x-w+6,ty+4,1.4,1,'#cead73',.7)+spot(x+w-6,ty+4,1.4,1,'#cead73',.7)+'</g>';
 }
 return '<g class="terrace-foundations" aria-hidden="true" pointer-events="none" clip-path="url(#floorclip)">'+out+'</g>';
}
window.sunwellTerraceStone={walk,foundations};
})();
