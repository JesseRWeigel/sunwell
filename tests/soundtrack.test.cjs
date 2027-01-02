'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createSoundtrack,playlists}=require('../dist/soundtrack.js');

class Medium extends EventTarget{
  constructor(){super();this.paused=true;this.volume=1;this.duration=30;this.currentTime=0;this.ended=false;this.error=null;this.attempts=0;}
  canPlayType(){return 'probably';}
  get src(){return this.url;}
  set src(url){this.url=url;this.currentTime=0;this.ended=false;this.error=null;}
  play(){this.attempts++;if(this.onPlay)return this.onPlay();this.paused=false;this.ended=false;return Promise.resolve();}
  pause(){this.paused=true;}
  time(value){this.currentTime=value;if(value<this.duration)this.ended=false;this.dispatchEvent(new Event('timeupdate'));}
  fail(){this.error={code:4};this.dispatchEvent(new Event('error'));}
}
class Button extends EventTarget{
  attrs={};
  setAttribute(key,value){this.attrs[key]=value;}
  click(){this.dispatchEvent(new Event('click'));}
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));

function setup(t,habitat){
  const media=[new Medium(),new Medium()],button=new Button(),notices=[];
  const player=createSoundtrack({media,button,habitat,report:msg=>notices.push(msg)});
  t.after(()=>player.stop());
  return {media,button,player,notices};
}
test('opt-in only, fades onto each mountain track before wrapping',async t=>{
  const {media,button}=setup(t);
  assert.ok(media.every(el=>!el.src&&el.paused));
  assert.equal(button.attrs['aria-pressed'],'false');
  button.click();await flush();
  assert.equal(media[0].src,playlists.mountain[0]);
  assert.equal(media[1].src,playlists.mountain[1]);
  assert.equal(button.attrs['aria-pressed'],'true');
  let i=0;
  for(const expected of [...playlists.mountain.slice(1),playlists.mountain[0]]){
    const from=media[i],next=media[1-i];
    from.time(27);await flush();
    assert.equal(next.src,expected);
    assert.equal(next.paused,false);
    next.time(1.5);
    assert.equal(from.volume,.315);
    assert.equal(next.volume,.315);
    next.time(3);
    assert.equal(from.paused,true);
    assert.equal(next.volume,.63);
    i=1-i;
  }
});
test('switches habitat only with playback enabled and starts its own playlist',async t=>{
  const {media,button,player}=setup(t);
  player.setHabitat('coast');
  assert.ok(media.every(el=>!el.src&&el.paused));
  button.click();await flush();
  assert.equal(media[0].src,playlists.coast[0]);
  media[0].time(8);
  player.setHabitat('mountain');await flush();
  assert.equal(media[1].src,playlists.mountain[0]);
  assert.equal(media[1].paused,false);
  media[1].time(3);
  assert.equal(media[0].paused,true);
  assert.equal(media[0].src,playlists.mountain[1]);
});
test('mute silences both decks during a pending crossfade without stale completion',async t=>{
  const {media,button}=setup(t);
  button.click();await flush();
  let resolve;
  media[1].onPlay=()=>new Promise(done=>{resolve=done;media[1].paused=false;});
  media[0].time(27);
  assert.equal(media[1].paused,false);
  button.click();resolve();await flush();
  assert.ok(media.every(el=>el.paused&&el.volume===0));
  assert.equal(button.attrs['aria-pressed'],'false');
  media[1].onPlay=null;
  button.click();await flush();
  assert.equal(media[0].paused,false);
  assert.equal(media[0].src,playlists.mountain[0]);
});
test('blocked first play keeps music muted rather than playing another file',async t=>{
  const {media,button,notices}=setup(t);
  media[0].onPlay=()=>Promise.reject(new DOMException('Gesture required','NotAllowedError'));
  button.click();await flush();
  assert.equal(media[0].attempts,1);
  assert.ok(media.every(el=>el.paused));
  assert.equal(button.attrs['aria-pressed'],'false');
  assert.match(notices[0],/could not play/i);
});
test('unavailable habitat tracks fall back to the original soundtrack; that track repeats',async t=>{
  const {media,button}=setup(t,'coast');
  media[0].onPlay=()=>{
    if(media[0].src.startsWith('audio/'))return Promise.reject(new DOMException('Could not decode','NotSupportedError'));
    media[0].paused=false;media[0].ended=false;
    return Promise.resolve();
  };
  button.click();await flush();
  assert.equal(media[0].attempts,playlists.coast.length+1);
  assert.equal(media[0].src,'after-the-rain.ogg');
  assert.equal(button.attrs['aria-pressed'],'true');
  media[0].ended=true;media[0].paused=true;media[0].currentTime=30;
  media[0].dispatchEvent(new Event('ended'));await flush();
  assert.equal(media[0].attempts,playlists.coast.length+2);
  assert.equal(media[0].currentTime,0);
});
test('skips a failed preloaded track without silencing the current one',async t=>{
  const {media,button}=setup(t,'coast');
  button.click();await flush();
  media[0].time(8);
  media[1].fail();
  assert.equal(media[1].src,playlists.coast[2]);
  assert.equal(media[0].paused,false);
  assert.equal(media[0].volume,.63);
  media[0].time(27);await flush();
  assert.equal(media[1].paused,false);
});
test('a browser with hardware-only volume uses one media element for all tracks', async t=>{
  const media=[new Medium(),new Medium()],button=new Button();
  for(const el of media)Object.defineProperty(el,'volume',{get:()=>1,set:()=>{}});
  const player=createSoundtrack({media,button});
  t.after(()=>player.stop());
  button.click();await flush();
  assert.equal(media[0].src,playlists.mountain[0]);
  assert.equal(media[1].src,undefined);
  media[0].time(28);await flush();
  assert.equal(media[0].src,playlists.mountain[0]);
  media[0].ended=true;media[0].paused=true;
  media[0].dispatchEvent(new Event('ended'));await flush();
  assert.equal(media[0].src,playlists.mountain[1]);
  assert.equal(media[1].attempts,0);
  player.setHabitat('coast');await flush();
  assert.equal(media[0].src,playlists.coast[0]);
  button.click();
  assert.ok(media.every(el=>el.paused));
});
test('a blocked second deck switches to same-element playback at the track end', async t=>{
  const {media,button,notices}=setup(t);
  button.click();await flush();
  media[0].time(7);
  media[1].onPlay=()=>Promise.reject(new DOMException('Second deck blocked','NotAllowedError'));
  media[0].time(27);await flush();
  assert.equal(media[0].src,playlists.mountain[0]);
  assert.equal(media[0].volume,.63);
  media[0].ended=true;media[0].paused=true;
  media[0].dispatchEvent(new Event('ended'));await flush();
  assert.equal(media[0].src,playlists.mountain[1]);
  assert.equal(media[0].paused,false);
  assert.equal(button.attrs['aria-pressed'],'true');
  assert.deepEqual(notices,[]);
});
test('switching habitats supersedes a stalled crossfade, ignoring stale settlements',async t=>{
  for(const settle of ['resolve','reject']){
    const {media,button,player,notices}=setup(t);
    const [outgoing,next]=media;
    button.click();await flush();
    let settleStale;
    next.onPlay=()=>{
      if(next.src===playlists.mountain[1]){
        return new Promise((resolve,reject)=>{settleStale=()=>settle==='resolve'?resolve():reject(new DOMException('Abandoned','AbortError'));});
      }
      next.paused=false;
      return Promise.resolve();
    };
    outgoing.time(27);
    assert.equal(next.attempts,1);
    player.setHabitat('coast');
    outgoing.paused=true;outgoing.ended=true;outgoing.time(30);
    await flush();
    assert.equal(next.src,playlists.coast[0]);
    assert.equal(next.attempts,2);
    settleStale();await flush();
    next.time(3);
    assert.equal(next.paused,false);
    assert.equal(next.volume,.63);
    assert.equal(outgoing.src,playlists.coast[1]);
    assert.equal(button.attrs['aria-pressed'],'true');
    assert.deepEqual(notices,[]);
    player.stop();
  }
});
test('habitat switches replace a stalled first playback and ignore its stale failure',async t=>{
  const {media,button,player,notices}=setup(t);
  let rejectMountain;
  media[0].onPlay=()=>{
    if(media[0].src===playlists.mountain[0])return new Promise((_,reject)=>{rejectMountain=reject;});
    media[0].paused=false;
    return Promise.resolve();
  };
  button.click();
  assert.equal(media[0].src,playlists.mountain[0]);
  player.setHabitat('coast');
  await flush();
  assert.equal(media[0].src,playlists.coast[0]);
  rejectMountain(new DOMException('Previous source canceled','AbortError'));
  await flush();
  media[0].time(3);
  assert.equal(media[0].paused,false);
  assert.equal(media[0].volume,.63);
  assert.equal(button.attrs['aria-pressed'],'true');
  assert.deepEqual(notices,[]);
});

test('a stalled track is skipped after the startup deadline and retried on a later circuit', async t=>{
  t.mock.timers.enable({apis:['setInterval','Date']});
  const {media,button,notices}=setup(t);
  const [outgoing,next]=media;
  let settleStale;
  next.onPlay=()=>{
    if(next.src===playlists.mountain[1])return new Promise(resolve=>{settleStale=resolve;});
    next.paused=false;return Promise.resolve();
  };
  button.click();await flush();
  outgoing.time(27);
  assert.equal(next.attempts,1);
  outgoing.ended=true;outgoing.paused=true;outgoing.time(30);
  t.mock.timers.tick(5999);
  assert.equal(next.attempts,1);
  t.mock.timers.tick(1);await flush();
  assert.equal(next.src,playlists.mountain[2]);
  assert.equal(next.attempts,2);
  settleStale();await flush();
  next.time(3);
  assert.equal(next.paused,false);
  assert.equal(next.volume,.63);
  assert.equal(button.attrs['aria-pressed'],'true');
  next.time(27);await flush();outgoing.time(3);
  outgoing.time(27);await flush();next.time(3);
  next.time(27);await flush();
  assert.equal(outgoing.src,playlists.mountain[1]);
  assert.equal(outgoing.paused,false);
  assert.deepEqual(notices,[]);
  button.click();
  assert.ok(media.every(el=>el.paused&&el.volume===0));
});

test('all subsequent tracks stalling mutes cleanly without retrying the ended track',async t=>{
  t.mock.timers.enable({apis:['setInterval','Date']});
  const {media,button,notices}=setup(t);
  const [outgoing,next]=media,attempted=[];
  next.onPlay=()=>{attempted.push(next.src);return new Promise(()=>{});};
  button.click();await flush();
  outgoing.time(27);
  outgoing.ended=true;outgoing.paused=true;outgoing.time(30);
  for(let i=0;i<4;i++)t.mock.timers.tick(6000);
  assert.deepEqual(attempted,[...playlists.mountain.slice(1),'after-the-rain.ogg']);
  assert.equal(outgoing.attempts,1);
  assert.equal(button.attrs['aria-pressed'],'false');
  assert.ok(media.every(el=>el.paused));
  assert.equal(notices.length,1);
});

test('a stalled initial playback advances to the next available track and ignores late settlement',async t=>{
  t.mock.timers.enable({apis:['setInterval','Date']});
  const {media,button,notices}=setup(t);
  let settle;
  media[0].onPlay=()=>{
    if(media[0].src===playlists.mountain[0])return new Promise((resolve,reject)=>{settle=reject;});
    media[0].paused=false;return Promise.resolve();
  };
  button.click();
  t.mock.timers.tick(5999);assert.equal(media[0].attempts,1);
  t.mock.timers.tick(1);await flush();
  assert.equal(media[0].src,playlists.mountain[1]);
  assert.equal(media[0].attempts,2);
  settle(new DOMException('Abandoned first source','AbortError'));await flush();
  media[0].time(3);
  assert.equal(button.attrs['aria-pressed'],'true');
  assert.equal(media[0].paused,false);
  assert.equal(media[0].volume,.63);
  assert.deepEqual(notices,[]);
});
test('if all initial playback requests stall, the music button returns to muted',async t=>{
  t.mock.timers.enable({apis:['setInterval','Date']});
  const {media,button,notices}=setup(t,'coast');
  const attempted=[];
  media[0].onPlay=()=>{attempted.push(media[0].src);return new Promise(()=>{});};
  button.click();
  for(let i=0;i<4;i++)t.mock.timers.tick(6000);
  assert.deepEqual(attempted,[...playlists.coast,'after-the-rain.ogg']);
  assert.equal(button.attrs['aria-pressed'],'false');
  assert.ok(media.every(el=>el.paused));
  assert.match(notices[0],/could not play/i);
});

test('a resolved crossfade that stops advancing recovers within six seconds of its last playback progress',async t=>{
 t.mock.timers.enable({apis:['setInterval','Date']});
 const {media,button,notices}=setup(t);
 const [outgoing,next]=media;
 button.click();await flush();
 outgoing.time(27);await flush();
 assert.equal(next.src,playlists.mountain[1]);
 next.time(.5);
 outgoing.time(30);outgoing.ended=true;outgoing.paused=true;
 t.mock.timers.tick(5000);
 next.time(1);
 t.mock.timers.tick(5999);
 assert.equal(next.src,playlists.mountain[1]);
 t.mock.timers.tick(1);await flush();
 assert.equal(next.src,playlists.mountain[2]);
 assert.equal(next.paused,false);
 next.time(3);
 assert.equal(next.volume,.63);
 assert.equal(outgoing.paused,true);
 assert.equal(button.attrs['aria-pressed'],'true');
 assert.deepEqual(notices,[]);
});

test('resolved first playback that never advances is replaced, or mutes after all tracks stall', async t=>{
 t.mock.timers.enable({apis:['setInterval','Date']});
 const {media,button,notices}=setup(t,'coast');
 button.click();await flush();
 t.mock.timers.tick(5999);assert.equal(media[0].src,playlists.coast[0]);
 t.mock.timers.tick(1);await flush();
 assert.equal(media[0].src,playlists.coast[1]);
 assert.equal(button.attrs['aria-pressed'],'true');
 for(let i=0;i<3;i++){t.mock.timers.tick(6000);await flush();}
 assert.equal(button.attrs['aria-pressed'],'false');
 assert.ok(media.every(el=>el.paused));
 assert.equal(notices.length,1);
});

test('active track buffering resets its deadline on actual playback progress, then recovers',async t=>{
 t.mock.timers.enable({apis:['setInterval','Date']});
 const {media,button,notices}=setup(t);
 button.click();await flush();
 media[0].time(3);
 t.mock.timers.tick(5000);
 media[0].time(4);
 t.mock.timers.tick(5999);
 assert.equal(media[0].src,playlists.mountain[0]);
 t.mock.timers.tick(1);await flush();
 assert.equal(media[0].src,playlists.mountain[1]);
 media[0].time(3);
 assert.equal(media[0].volume,.63);
 assert.equal(button.attrs['aria-pressed'],'true');
 assert.deepEqual(notices,[]);
});
