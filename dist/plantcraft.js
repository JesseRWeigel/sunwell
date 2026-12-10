/* Small, reproducible botanical sprites. Seeds affect only artwork. */
(()=>{
'use strict';
const R=(x,n)=>((Math.sin(x*71.731+19.43)*43758.5453)%1+1)%1*n;
const F=x=>Math.round(x*100)/100;
const oval=(x,y,w,h,fill,o=1)=>`<ellipse cx="${F(x)}" cy="${F(y)}" rx="${F(w)}" ry="${F(h)}" fill="${fill}" opacity="${o}"/>`;
const path=(d,fill,stroke='none',width=1,op=1)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" opacity="${op}" stroke-linejoin="round" stroke-linecap="round"/>`;
const petal=(x,y,a,w,h,c,line)=>`<g transform="translate(${F(x)} ${F(y)}) rotate(${F(a)})">`
 +path(`M0 0Q${F(-w)} ${F(-h*.34)} ${F(-w*.44)} ${F(-h*.77)}Q0 ${F(-h*1.17)} ${F(w*.48)} ${F(-h*.77)}Q${F(w)} ${F(-h*.32)} 0 0Z`,c)
 +path(`M0 -1q-.5 ${F(-h*.37)} .6 ${F(-h*.68)}`,'none',line,.42,.59)+'</g>';
function foliage(kind,x,y,scale,seed,bloom){
 let s='',pals={basil:['#325a3e','#507447','#719550','#a7b66b'],tomato:['#314c37','#4a7346','#69894f','#9ca959'],flower:['#375d47','#4e7c54','#739452','#acc274']};
 const colors=pals[kind]||pals.basil;
 for(let j=0;j<11;j++){
  const k=seed*31+j,a=R(k,245)-122,dx=R(k+12,21)-10.5,dy=R(k+37,12)-8,sz=3.1+R(k+5,5.7);
  const color=colors[Math.floor(R(k+52,colors.length))];
  s+=petal(dx,dy,a,sz*.63,sz,color,'#d6d791');
  if(kind==='tomato'&&j%2===0)s+=petal(dx+1.4,dy-1,a+34,sz*.34,sz*.67,colors[(j+1)%4],'#beba7c');
 }
 if(kind==='flower')for(let j=0;j<3;j++){
  const bx=R(seed+j*18,17)-8.5,by=R(seed+j*22,12)-7;
  if(bloom&&(j<2||seed%2)) {
   const hot=j%2?'#e98e39':'#f3a649',rim=j%2?'#ffbd66':'#f8ca6e';
   for(let i=0;i<5;i++)s+=petal(bx,by,i*72+seed,2.55,4.55,i%2?rim:hot,'#fdd48a');
   s+=oval(bx,by,.95,.93,'#9a562b')+oval(bx-.4,by-.5,.46,.43,'#ffe1a0');
  }
 }
 if(kind==='tomato'&&bloom)for(let j=0;j<4;j++){
  const bx=R(seed+j*30+67,17)-8.5,by=R(seed+j*23+71,8)-4,rr=1.6+R(seed+j*17,1.4);
  s+=oval(bx,by,rr,rr*1.09,'#9c483a')+oval(bx-.25,by-.3,rr*.83,rr*.82,j%3?'#e3774e':'#eca65a')
   +oval(bx-.63,by-.87,rr*.23,rr*.18,'#ffe1a0',.72)
   +path(`M${F(bx-1.6)} ${F(by-rr+.4)}l1.7 .6 1.55 -.88`,'none','#527046',.57);
 }
 return `<g transform="translate(${F(x)} ${F(y)}) scale(${F(scale)})">${s}</g>`;
}
function crop(kind,x,y,g,seed){
 if(g<=.06)return '';
 const size=.36+g*.79, points=[[-24,-9],[-9,-12],[8,-12],[23,-9],[-23,0],[-7,-1],[8,0],[24,0]];
 let s='';const stem=kind==='tomato'&&g>.48, top=6+g*13;
 if(stem){
  s+=path(`M-23 4l1 -${F(top+3)}m45 ${F(top+2)}l-2 -${F(top+2)}M-24 ${F(3-top)}l47 1`,'none','#714931',2.25);
  s+=path(`M-23 3l1 -${F(top+2)}m44 ${F(top+1)}l-2 -${F(top+1)}M-22 ${F(3.35-top)}l42 .8`,'none','#ceb07d',.68);
 }
 for(let i=0;i<points.length;i++){
  let [dx,dy]=points[i];
  dx+=R(seed*13+i,4)-2;dy+=R(seed*13+i+40,4)-2;
  if(stem)dy-=top*(i<4?.56:.18);
  s+=foliage(kind,dx,dy,size*(.79+R(seed*17+i,.33)),seed*13+i,g>.51);
 }
 return `<g transform="translate(${F(x)} ${F(y)})"><g class="breeze-crop" style="--sway-delay:-${F(R(seed,5))}s">${s}</g></g>`;
}
function ground(isOverlook){
 const wet='#685b3b',line='#94815a',shade='#483a2e',sun='#d6bd83';
 let s='';
 if(isOverlook){
  // Uneven stepping stones sit in a meandering gravel bed, with planters off to the sides.
  const walk='M560 164C538 212 512 240 521 283C533 323 553 357 537 403C525 445 509 480 527 507';
  s+=path(walk,'none','#514b37',45,.15)+path(walk,'none','#bea579',33,.24);
  const spot=y=>y<283?560-39*Math.sin((y-164)/78):521+20*Math.sin((y-283)/31)-5*Math.sin((y-283)/73);
  for(let i=0;i<96;i++){
   const y=168+i*3.48,x=spot(y)+R(i+240,42)-21;
   s+=oval(x,y,.5+R(i,1.9),.32+R(i+90,.9),i%4?'#756346':'#e8d19d',.29);
  }
  for(let i=0;i<13;i++){
   const y=174+i*26.3,x=spot(y)+R(i+30,8)-4,w=15+R(i*27,7),h=5.9+R(i+66,3.9);
   const chunk=`M${F(x-w)} ${F(y+1)}l2.5 ${F(-h*.83)} ${F(w*.94)} ${F(-h*.27)} ${F(w*.82)} 1.6 2.1 ${F(h*.92)} -4 ${F(h*.71)} ${F(-w*1.34)} ${F(h*.11)}Z`;
   s+=oval(x,y+4,w+1,h*.7,shade,.27)+path(chunk,i%3===0?'#ad9c77':'#a4936d','#867754',.71,.87)
    +path(`M${F(x-w+3)} ${F(y-h*.58)}q${F(w*.7)} -2 ${F(w*1.51)} -1`,'none',sun,1,.79);
   for(let j=0;j<4;j++)s+=oval(x+R(i*37+j,25)-12.5,y+R(i*17+j,8)-3,R(i+j,1.7)+.3,.45,j%2?'#76664e':'#cec095',.56);
  }
  for(const [x,y,k] of [[491,213,2],[567,259,3],[477,365,5],[582,385,7],[464,447,4],[549,491,8]]){
   s+=oval(x,y+6,20,7,shade,.61)+oval(x,y+1,17.7,8.8,'#77674d')+oval(x,y-1,17.7,7.5,'#9d875e')+oval(x-.6,y-2,15.8,6,wet)
    +path(`M${x-15} ${y-3}q15 -10 29 0`,'none',line,1.4)
    +`<g transform="translate(${x} ${y-2})"><g class="breeze-crop" style="--sway-delay:-${k*.41}s">`
    +foliage(k%3===0?'flower':'basil',-5,-1,.92,k+22,true)+foliage(k%3===0?'flower':'basil',5,0,1.12,k+91,true)+'</g></g>';
  }
 }
 // Ground details never obscure buttons and provide anchors even on a new save.
 for(const [x,y,k] of [[173,174,4],[820,173,8],[164,480,14],[832,479,19],[201,505,37],[805,501,13],[267,164,22],[727,164,12]]){
  const broad=k%3===0;
  s+=oval(x,y+4,broad?25:15,broad?8:5,shade,.29)
    +`<g transform="translate(${x} ${y})"><g class="breeze-crop" style="--sway-delay:-${F(R(k,6))}s">`
    +foliage(k%2?'flower':'basil',-3,0,broad?1.32:.86,k,true)
    +foliage('basil',8,-1,broad?1.10:.69,k+124,false)+'</g></g>';
 }
 return '<g class="plantcraft-ground" aria-hidden="true" pointer-events="none">'+s+'</g>';
}
window.sunwellPlantcraft={crop,ground};
})();
