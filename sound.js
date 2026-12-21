/* Brain Brawl sound engine. Files in snd/ are made by audio/make_sounds.py.
   Main way: Web Audio, told to behave like media so an iPhone on silent still plays it.
   Backup way: plain <audio> elements, for phones where Web Audio stays quiet. */
window.SND=(function(){
 const DIR="snd/",V=window.BB_SNDV?"?v="+window.BB_SNDV:"";
 const LOOPS={menu:16.55172,board:18.46154,think:19.2,hype:14.54545},LS=.25;
 const FX="tap lock pick ok no timeup tick5 tick4 tick3 tick2 tick1 extra hint count go start fill whoosh double jackpot spin jackwin streak life lost over join bet scores final win".split(" ");
 const get=(k,d)=>{try{const v=localStorage.getItem("bb_snd_"+k);return v==null?d:JSON.parse(v)}catch(e){return d}},put=(k,v)=>{try{localStorage.setItem("bb_snd_"+k,JSON.stringify(v))}catch(e){}};
 const cfg={mute:get("mute",false),mus:get("mus",2),fx:get("fx",3),cd:get("cd",true),eng:get("eng","auto")};
 const MV=[0,.55,1.1,2],FV=[0,.35,.65,1];
 const iOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(/Mac/.test(navigator.platform||"")&&navigator.maxTouchPoints>1);
 const touch=iOS||/Android/.test(navigator.userAgent);
 const AC=window.AudioContext||window.webkitAudioContext,OC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 let ctx=null,busM,busF,cur=null,node=null,ducked=false,stale=false,gest=false,bad=0,auto="web",lastTick=null,joined=false;
 const buf={},wait={};
 const useHtml=()=>!AC||cfg.eng==="backup"||auto==="html";
 const musOn=()=>!cfg.mute&&cfg.mus>0&&!joined,fxOn=()=>!cfg.mute&&cfg.fx>0;
 function session(){try{if(navigator.audioSession)navigator.audioSession.type=cfg.mute?"auto":"playback"}catch(e){}}
 session();
 /* ---- load */
 const url=n=>DIR+n+".mp3"+V;let dec=null;
 function load(n){if(buf[n])return Promise.resolve(buf[n]);if(wait[n])return wait[n];if(!AC)return Promise.reject();
  return wait[n]=fetch(url(n)).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(a=>new Promise((res,rej)=>{dec=dec||new OC(1,1,44100);const p=dec.decodeAudioData(a,res,rej);if(p&&p.catch)p.catch(rej)})).then(b=>buf[n]=b).catch(e=>{delete wait[n];throw e})}
 async function preload(){for(const n of ["tap","ok","no","tick5","tick4","tick3","tick2","tick1","timeup","m_menu"])await load(n).catch(()=>{});for(const n of FX)await load(n).catch(()=>{});for(const n in LOOPS)await load("m_"+n).catch(()=>{})}
 if(AC)setTimeout(preload,60);
 /* ---- Web Audio */
 function mk(){session();if(ctx){const o=ctx;o.onstatechange=null;try{o.close().catch(()=>{})}catch(e){}node=null}
  ctx=new AC();const c=ctx.createDynamicsCompressor();c.threshold.value=-8;c.ratio.value=6;c.attack.value=.003;c.release.value=.18;c.connect(ctx.destination);
  busM=ctx.createGain();busF=ctx.createGain();busM.gain.value=musLevel();busF.gain.value=FV[cfg.fx];busM.connect(c);busF.connect(c);
  ctx.onstatechange=()=>{if(ctx&&ctx.state==="running")drive()};stale=false}
 const musLevel=()=>musOn()?MV[cfg.mus]*(ducked?.2:1):0;
 function drive(){ /* make what plays match what should play */
  if(useHtml())return hMusic();hStop();
  if(!ctx)return;busF.gain.value=FV[cfg.fx];busM.gain.setTargetAtTime(musLevel(),ctx.currentTime,ducked?.05:.25);
  const want=musOn()?cur:null;if(node&&node.n===want)return;
  if(node){const o=node;node=null;o.g.gain.setTargetAtTime(0,ctx.currentTime,.12);try{o.s.stop(ctx.currentTime+.8)}catch(e){}}
  if(!want||ctx.state!=="running")return;const b=buf["m_"+want];if(!b){load("m_"+want).then(()=>{if(cur===want)drive()}).catch(()=>{});return}
  const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;s.loop=true;s.loopStart=LS;s.loopEnd=LS+LOOPS[want];g.gain.value=0;g.gain.setTargetAtTime(1,ctx.currentTime,.15);s.connect(g);g.connect(busM);s.start(0,LS);node={n:want,s,g}}
 function wPlay(n,o){const b=buf[n];if(!b){load(n).then(()=>{if(performance.now()-o.at<350)wPlay(n,o)}).catch(()=>{});return}
  if(ctx.state!=="running"){try{ctx.resume().then(()=>{if(performance.now()-o.at<500)wPlay(n,o)}).catch(()=>{})}catch(e){}return}
  const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;if(o.rate)s.playbackRate.value=o.rate;g.gain.value=o.v==null?1:o.v;s.connect(g);g.connect(busF);s.start(ctx.currentTime+(o.when||0));if(o.tick)lastTick={s,g};window.__sndLog&&window.__sndLog.push([n,Math.round(performance.now())])}
 /* ---- plain audio elements */
 const pool=[];let hm=null,hReady=false;
 const SIL="data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
 function el(){const a=document.createElement("audio");a.preload="auto";a.setAttribute("playsinline","");a.setAttribute("x-webkit-airplay","deny");try{a.disableRemotePlayback=true}catch(e){}return a}
 function hUnlock(){if(hReady)return;hReady=true;for(let i=0;i<5;i++){const a=el();a.src=url("tap");a.muted=true;const p=a.play();if(p)p.then(()=>{if(a.dataset.n)return;a.pause();a.muted=false}).catch(()=>{hReady=false});pool.push(a)}hm=el();hm.loop=true}
 function hPlay(n,o){if(!pool.length)return;const a=pool.find(a=>a.paused||a.ended)||pool[0];pool.push(pool.splice(pool.indexOf(a),1)[0]);const go=()=>{a.dataset.n=n;a.muted=false;if(!a.src.includes(url(n)))a.src=url(n);try{a.currentTime=0}catch(e){}a.volume=Math.min(1,FV[cfg.fx]*(o.v==null?1:o.v));const p=a.play();if(p)p.catch(()=>{});if(o.tick)lastTick={a};window.__sndLog&&window.__sndLog.push([n,Math.round(performance.now()),"html"])};o.when?setTimeout(go,o.when*1000):go()}
 function hMusic(){if(!hm)return;const want=musOn()&&!ducked&&!document.hidden?cur:null;if(!want){hm.pause();return}if(hm.dataset.n!==want){hm.dataset.n=want;hm.src=url("m_"+want)}hm.volume=Math.min(1,MV[cfg.mus]/1.1);if(hm.paused){const p=hm.play();if(p)p.catch(()=>{})}}
 function hStop(){if(hm&&!hm.paused)hm.pause()}
 /* ---- unlock: every tap makes sure sound is really running */
 function unlock(ev){gest=true;const real=!ev||ev.type!=="touchend";if(cfg.mute&&!ctx)return;
  if(useHtml()){hUnlock();hMusic();return}
  try{if(!ctx||stale||ctx.state==="closed")mk();if(ctx.state!=="running"){const p=ctx.resume();if(p&&p.catch)p.catch(()=>{})}
   const s=ctx.createBufferSource();s.buffer=ctx.createBuffer(1,1,22050);s.connect(ctx.destination);s.start(0);drive();
   if(!real)return;const c=ctx,t0=c.currentTime;clearTimeout(unlock.t);unlock.t=setTimeout(()=>{if(c!==ctx||document.hidden)return;if(ctx.state==="running"&&ctx.currentTime>t0){bad=0;return}bad++;stale=true;if(bad>=2)auto="html"},900);
  }catch(e){auto="html";hUnlock()}}
 ["touchend","click","keydown"].forEach(e=>window.addEventListener(e,unlock,{capture:true,passive:true}));
 document.addEventListener("visibilitychange",()=>{
  if(document.hidden){if(touch){if(ctx&&ctx.state==="running")ctx.suspend().catch(()=>{});hStop();if(iOS)stale=true}}
  else{session();if(gest&&!cfg.mute){if(!useHtml()&&ctx)ctx.resume().then(drive).catch(()=>{});else drive()}}});
 window.addEventListener("pagehide",hStop);
 function play(n,o){o=Object.assign({},typeof o==="number"?{v:o}:o,{at:performance.now()});if(!fxOn()||!gest)return;try{if(useHtml())hPlay(n,o);else if(ctx)wPlay(n,o)}catch(e){}}
 function hush(){const t=lastTick;lastTick=null;if(!t)return;try{if(t.a)t.a.pause();else{t.g.gain.setTargetAtTime(0,ctx.currentTime,.02);t.s.stop(ctx.currentTime+.15)}}catch(e){}}
 return {cfg,iOS,play,hush,
  /* background music: menu, board, think, hype or null */
  music(n){cur=n;ducked=false;drive()},
  duck(b){if(ducked===!!b)return;ducked=!!b;drive()},
  tick(sec){if(!cfg.cd)return;this.duck(true);play("tick"+Math.max(1,Math.min(5,sec)),{tick:1})},
  set(k,v){cfg[k]=v;put(k,v);if(k==="eng"){auto="web";bad=0;stale=true;hStop();unlock()}session();if(cfg.mute){hush();hStop()}drive()},
  /* a phone that joined someone's game: no music, the big screen has it */
  joined(b){joined=!!b;drive()},
  /* fresh start on iPhones, called from the Start button */
  fresh(){if(iOS&&!useHtml())stale=true;unlock()},
  /* short demo: music, right answer, then the countdown */
  test(cb){unlock();const was=cur;const seq=[[0,"start"],[1700,"ok"],[2900,"tick3"],[3900,"tick2"],[4900,"tick1"],[5900,"timeup"]];const ids=seq.map(([t,n])=>setTimeout(()=>play(n),t+120));cur=cur||"menu";drive();const end=setTimeout(()=>{cur=was;drive();cb&&cb()},6900);return()=>{ids.forEach(clearTimeout);clearTimeout(end)}},
  state(){return{eng:useHtml()?"backup":"main",ctx:ctx?ctx.state:"none",t:ctx?ctx.currentTime:0,cur,playing:node?node.n:hm&&!hm.paused?hm.dataset.n:null,ducked,loaded:Object.keys(buf).length,gest,level:busM?busM.gain.value:0}},
  _ctx(){return ctx},_bus(){return{busM,busF}}};
})();
