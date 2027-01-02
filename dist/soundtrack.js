'use strict';
((root)=>{
const playlists={
 mountain:['audio/mountain-01.mp3','audio/mountain-02.mp3','audio/mountain-03.mp3','audio/mountain-04.mp3'],
 coast:['audio/coast-01.mp3','audio/coast-02.mp3','audio/coast-03.mp3'],
};
function createSoundtrack({media,button,habitat='mountain',report=()=>{},fadeSeconds=3,volume=.63}){
 const legacy=media[0].canPlayType('audio/ogg; codecs="vorbis"')?'after-the-rain.ogg':'after-the-rain.mp3';
 const catalogs={...playlists,fallback:[legacy]};
 const decks=media.map(el=>({el,track:null}));
 let target=Object.hasOwn(playlists,habitat)?habitat:'fallback', active=decks[0], fade=null, opening=null, startupDeadline=null, enabled=false, primed=false, generation=0, timer=null;
 const failed=new Set();
 let activeProgress=0,activeDeadline=null;
 function watchActive(){activeProgress=active.el.currentTime;activeDeadline=Date.now()+6000;}
 // Some versions of iOS ignore script-controlled media volume. Keep a single
 // opted-in deck on those browsers rather than playing two tracks at full level.
 let canFade=decks.every(({el})=>{
  try{el.volume=0;return el.volume===0;}catch{return false;}
 });
 function level(deck,value){if(canFade)deck.el.volume=value;}
 function trackAt(list,index){
  const src=catalogs[list][index];
  return {list,index,src};
 }
 function pick(from,skipped){
  const list=catalogs[target], offset=from?.list===target?from.index+1:0;
  for(let step=0;step<list.length;step++){
   const track=trackAt(target,(offset+step)%list.length);
   if(!failed.has(track.src)&&!skipped?.has(track.src))return track;
  }
  const fallback=trackAt('fallback',0);
  return !failed.has(fallback.src)&&!skipped?.has(fallback.src)?fallback:null;
 }
 function setStatus(){
  const label=enabled?'Mute music':'Unmute music';
  button.setAttribute('aria-pressed',String(enabled));
  button.setAttribute('aria-label',label);
  button.title=label;
 }
 function load(deck,track){
  if(deck.track?.src===track.src&&!deck.el.error)return;
  deck.el.pause();
  deck.track=track;
  deck.el.preload='auto';
  deck.el.src=track.src;
 }
 function restart(deck){ if(deck.el.currentTime>0)deck.el.currentTime=0; }
 function other(){ return decks.find(deck=>deck!==active); }
 function prepare(){
  if(!canFade)return;
  const next=pick(active.track);
  if(next&&next.src!==active.track.src)load(other(),next);
 }
 function stop(){
  enabled=false; ++generation; primed=false; fade=null; opening=null; startupDeadline=null;activeDeadline=null;
  clearInterval(timer);timer=null;
  for(const deck of decks){deck.el.pause();level(deck,0);}
  setStatus();
 }
 function unavailable(){stop();report('Music could not play. Try unmuting again.');}
 function complete(next){
  const previous=active;
  active=next;fade=null;watchActive();
  previous.el.pause();previous.el.volume=0;
  active.el.volume=volume;
  // Setting the same source again isn't necessary, but the old deck may be reused at wrap.
  if(active.track.list!==target&&pick(active.track)?.src!==active.track.src)tick();
  else prepare();
 }
 function advance(skipped=new Set()){
  if(!enabled||!primed||fade)return;
  const track=pick(active.track,skipped);
  if(!track){unavailable();return;}
  if(!canFade||track.src===active.track.src){
   if(active.el.ended||active.el.error||track.list!==active.track.list)playActive(track);
   return;
  }
  const id=generation;
  const next=other();
  load(next,track);restart(next);next.el.volume=0;
  const transition={next,start:null,length:fadeSeconds,outgoing:active.el.volume,deadline:Date.now()+6000,skipped};fade=transition;opening=null;
  Promise.resolve(next.el.play()).then(()=>{
   if(id!==generation||fade!==transition)return;
   transition.start=transition.lastTime=next.el.currentTime;
   transition.deadline=Date.now()+6000;
   const left=active.el.duration-active.el.currentTime;
   if(!active.el.ended&&Number.isFinite(left)&&left>0)transition.length=Math.min(fadeSeconds,Math.max(.5,left));
   tick();
  },error=>{
   if(id!==generation||fade!==transition)return;
   next.el.pause();fade=null;
   if(!active.el.ended&&!active.el.error)active.el.volume=volume;
   if(error?.name==='NotAllowedError'){
    // Autoplay permission may be per element even when volume is writable.
    canFade=false;tick();return;
   }
   failed.add(track.src);
   advance(skipped);
  });
 }
 function tick(){
  if(!enabled)return;
  // A stalled initial play() otherwise leaves the opted-in music button
  // active forever without a track. Invalidate late settlements before
  // advancing to another source, just as for an abandoned crossfade.
  if(!primed){
   if(startupDeadline===null||Date.now()<startupDeadline)return;
   ++generation;startupDeadline=null;
   failed.add(active.track.src);
   active.el.pause();level(active,0);
   const replacement=pick(active.track);
   if(replacement)playActive(replacement);else unavailable();
   return;
  }
  if(fade){
   // Resolved play() does not guarantee the playback clock keeps moving.
   // Reset the deadline only on actual incoming media progress.
   if(fade.start!==null&&fade.next.el.currentTime>fade.lastTime){
    fade.lastTime=fade.next.el.currentTime;
    fade.deadline=Date.now()+6000;
   }
   if(Date.now()>=fade.deadline){
    const {next,skipped}=fade;
    fade=null;
    skipped.add(next.track.src);
    skipped.add(active.track.src);
    // Cancel pending native playback before reusing the deck. The old
    // promise's handlers also verify transition identity.
    next.el.pause();level(next,0);
    level(active,volume);
    advance(skipped);
    return;
   }
   if(fade.start===null)return;
   const part=Math.min(1,Math.max(0,(fade.next.el.currentTime-fade.start)/fade.length));
   active.el.volume=fade.outgoing*(1-part);
   fade.next.el.volume=volume*part;
   if(part>=1)complete(fade.next);
   return;
  }
  if(opening!==null){
   const part=Math.min(1,Math.max(0,(active.el.currentTime-opening)/fadeSeconds));
   active.el.volume=volume*part;
   if(part>=1)opening=null;
  }
  const el=active.el;
  // play() may resolve but the media clock can still stall (including
  // after the opening fade). Avoid leaving an opted-in soundtrack silent.
  // Reset only when playback progresses, not on repeated media events.
  if(el.currentTime>activeProgress)watchActive();
  if(!el.ended&&!el.error&&activeDeadline!==null&&Date.now()>=activeDeadline){
   failed.add(active.track.src);
   const replacement=pick(active.track);
   active.el.pause();level(active,0);
   if(replacement)playActive(replacement);else unavailable();
   return;
  }
  const next=pick(active.track);
  const switching=active.track.list!==target&&next?.list===target;
  if(switching||el.ended||(canFade&&next?.src!==active.track.src&&el.duration-el.currentTime<=fadeSeconds))advance();
 }
 function setHabitat(key){
  const list=Object.hasOwn(playlists,key)?key:'fallback';
  if(target===list)return;
  target=list;
  if(enabled){
   // A pending first play has no audible track to preserve. Replace its source
   // rather than waiting for the old promise to settle before changing habitats.
   if(!primed&&active.track?.list!==target){
    ++generation;
    const track=pick(null);
    if(track)playActive(track);else unavailable();
    return;
   }
   // A slow play() must not hold the new habitat behind the old request.
   // Clear the transition first so either late promise outcome is ignored.
   if(fade?.start===null&&fade.next.track.list!==target){
    const pending=fade.next;
    fade=null;
    pending.el.pause();
    level(pending,0);
    level(active,volume);
   }
   prepareIfIdle();tick();
  }
 }
 function prepareIfIdle(){if(primed&&!fade)prepare();}
 function playActive(track){
  primed=false;opening=null;activeDeadline=null;startupDeadline=Date.now()+6000;
  const id=generation;
  load(active,track);
  if(active.el.ended)restart(active);
  level(active,0);
  Promise.resolve(active.el.play()).then(()=>{
   if(id!==generation)return;
   primed=true;startupDeadline=null;watchActive();opening=canFade?active.el.currentTime:null;
   prepare();tick();
  },error=>{
   if(id!==generation)return;
   // An opt-in blocked by the browser isn't an unavailable file and must remain muted.
   if(error?.name==='NotAllowedError'||error?.name==='AbortError'){unavailable();return;}
   failed.add(active.track.src);
   const replacement=pick(active.track);
   if(!replacement){unavailable();return;}
   playActive(replacement);
  });
 }
 function start(){
  failed.clear();enabled=true;++generation;setStatus();
  const selected=active.track?.list===target?active.track:pick(null);
  playActive(selected);
  timer=setInterval(tick,100);
 }
 button.addEventListener('click',()=>enabled?stop():start());
 for(const deck of decks){
  for(const event of ['ended','timeupdate','durationchange'])deck.el.addEventListener(event,()=>{if(deck===active||deck===fade?.next)tick();});
  deck.el.addEventListener('error',()=>{
   if(!enabled||!primed||!deck.track||!deck.el.error)return;
   failed.add(deck.track.src);
   if(deck===fade?.next){const {skipped}=fade;fade=null;deck.el.pause();if(!active.el.ended&&!active.el.error)active.el.volume=volume;advance(skipped);}
   else if(deck===active){advance();}
   else if(!fade){prepare();}
  });
 }
 setStatus();
 return {setHabitat,stop};
}
const api={createSoundtrack,playlists};
if(typeof module!=='undefined')module.exports=api; else root.sunwellSoundtrack=api;
})(typeof window!=='undefined'?window:globalThis);
