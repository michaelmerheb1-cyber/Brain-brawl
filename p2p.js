/* Brain Brawl peer-to-peer rooms (PeerJS). Same calls as the page's room API.
   Host = the TV/laptop page. Players = phones. Phones reconnect by themselves. */
window.BB_P2P=(function(){
 const PREFIX="brainbrawl-v2-";
 const OPTS=Object.assign({debug:0,config:{iceServers:[
  {urls:["stun:stun.l.google.com:19302","stun:stun1.l.google.com:19302"]},
  {urls:"stun:stun.cloudflare.com:3478"},
  {urls:["turn:openrelay.metered.ca:80","turn:openrelay.metered.ca:443","turn:openrelay.metered.ca:443?transport=tcp"],username:"openrelayproject",credential:"openrelayproject"}
 ]}},window.BB_PEER_OPTS||{});
 function mkRoom(){
  const L=new Set();let me={};const others=new Map();let peer=null;let state="ok";
  const notify=()=>{const ps=api.peers();L.forEach(f=>{try{f({peers:ps,joined:[],left:[],updated:[]})}catch(e){}})};
  const api={
   peers(){return [{peer:"me",isMe:true,sameTab:true,kind:"viewer",guest:false,presence:me},...[...others.entries()].map(([id,o])=>({peer:id,isMe:false,sameTab:false,kind:"viewer",guest:false,presence:o.p||{}}))]},
   onPeers(f){L.add(f);setTimeout(notify,0);return()=>L.delete(f)},
   connected(){return state==="ok"},
   status(){return state},
   leave(){state="left";try{peer&&peer.destroy()}catch(e){}L.clear();return Promise.resolve()}
  };
  return {api,L,get me(){return me},set me(v){me=v},others,notify,get peer(){return peer},set peer(p){peer=p},get state(){return state},set state(s){state=s}};
 }
 function opened(p,ms){return new Promise((res,rej)=>{const t=setTimeout(()=>rej({code:"upstream_error"}),ms);p.on("open",id=>{clearTimeout(t);res(id)});p.on("error",e=>{clearTimeout(t);rej({code:e&&e.type||"upstream_error"})})})}
 const safeSend=(c,d)=>{try{c&&c.open&&c.send(d)}catch(e){}};
 async function host(code){
  const r=mkRoom();const peer=new Peer(PREFIX+code,OPTS);r.peer=peer;await opened(peer,15000);
  const send=()=>{for(const o of r.others.values())safeSend(o.c,{t:"p",p:r.me})};
  peer.on("disconnected",()=>{if(r.state!=="left")setTimeout(()=>{try{peer.reconnect()}catch(e){}},1500)});
  peer.on("connection",c=>{const o={c,p:{},last:Date.now()};r.others.set(c.peer,o);
   c.on("open",()=>safeSend(c,{t:"p",p:r.me}));
   c.on("data",d=>{o.last=Date.now();if(!r.others.has(c.peer)&&c.open)r.others.set(c.peer,o);if(d&&d.t==="p"&&d.p&&typeof d.p==="object"){o.p=Object.freeze(Object.assign({},d.p));r.notify()}else if(d&&d.t==="ping")safeSend(c,{t:"pong"})});
   const gone=()=>{if(r.others.get(c.peer)===o){r.others.delete(c.peer);r.notify()}};c.on("close",gone);c.on("error",gone)});
  /* drop phones that stopped answering pings */
  setInterval(()=>{for(const [id,o] of r.others){if(o.c&&(!o.c.open||Date.now()-o.last>13000)){r.others.delete(id);r.notify()}}},2000);
  r.api.presence=patch=>{r.me=Object.freeze(Object.assign({},r.me,patch));send();return Promise.resolve()};
  return r.api;
 }
 async function player(code){
  const r=mkRoom();const o={c:null,p:{}};r.others.set("host",o);
  let tries=0,last=Date.now();
  const connect=()=>new Promise((res,rej)=>{
   if(!r.peer||r.peer.destroyed){r.peer=new Peer(OPTS)}
   const peer=r.peer;
   const go=()=>{const c=peer.connect(PREFIX+code,{reliable:true});let done=false;
    const t=setTimeout(()=>{if(!done){done=true;try{c.close()}catch(e){}rej({code:"not_found"})}},10000);
    c.on("open",()=>{if(done)return;done=true;clearTimeout(t);o.c=c;last=Date.now();r.state="ok";safeSend(c,{t:"p",p:r.me});res()});
    c.on("data",d=>{last=Date.now();if(d&&d.t==="p"&&d.p&&typeof d.p==="object"){o.p=Object.freeze(Object.assign({},d.p));r.notify()}});
    c.on("close",()=>{if(o.c===c)lost()});c.on("error",()=>{if(o.c===c)lost()});
    peer.once("error",e=>{if(!done){done=true;clearTimeout(t);rej({code:e&&e.type||"not_found"})}});
   };
   if(peer.open)go();else{opened(peer,15000).then(go,rej)}
  });
  let busy=false;
  const lost=async()=>{if(r.state==="left"||busy)return;busy=true;r.state="lost";o.c=null;r.notify();
   while(r.state!=="left"){tries++;try{if(r.peer&&r.peer.disconnected&&!r.peer.destroyed){try{r.peer.reconnect()}catch(e){}}if(tries%3===0){try{r.peer.destroy()}catch(e){}r.peer=null}await connect();tries=0;break}catch(e){await new Promise(z=>setTimeout(z,Math.min(6000,1000+tries*700)))}}
   busy=false;r.notify()};
  await connect();
  window.__bbDrop=()=>{try{o.c&&o.c.close()}catch(e){}};
  /* keepalive: if the host goes quiet (phone slept), reconnect */
  setInterval(()=>{if(r.state!=="ok")return;safeSend(o.c,{t:"ping"});if(Date.now()-last>12000)lost()},4000);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&r.state==="ok"&&(!o.c||!o.c.open))lost()});
  r.api.presence=patch=>{r.me=Object.freeze(Object.assign({},r.me,patch));safeSend(o.c,{t:"p",p:r.me});return Promise.resolve()};
  return r.api;
 }
 return {join(name){const code=String(name).replace(/^bb-/,"").toUpperCase();return window.__bbRole==="host"?host(code):player(code)}};
})();
