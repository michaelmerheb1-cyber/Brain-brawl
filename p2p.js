/* Brain Brawl peer-to-peer rooms (PeerJS). Same calls as the page's room API. */
window.BB_P2P=(function(){
 const PREFIX="brainbrawl-v1-";
 function mkRoom(){
  const L=new Set();let me={};let others=new Map();let peer=null;
  const notify=()=>{const ps=api.peers();L.forEach(f=>{try{f({peers:ps,joined:[],left:[],updated:[]})}catch(e){}})};
  const api={
   peers(){return [{peer:"me",isMe:true,sameTab:true,kind:"viewer",guest:false,presence:me},...[...others.entries()].map(([id,o])=>({peer:id,isMe:false,sameTab:false,kind:"viewer",guest:false,presence:o.p||{}}))]},
   onPeers(f){L.add(f);setTimeout(notify,0);return()=>L.delete(f)},
   connected(){return !!peer&&!peer.disconnected},
   leave(){try{peer&&peer.destroy()}catch(e){}L.clear();return Promise.resolve()}
  };
  return {api,L,get me(){return me},set me(v){me=v},others,notify,setPeer(p){peer=p}};
 }
 function opened(p,ms){return new Promise((res,rej)=>{const t=setTimeout(()=>rej({code:"upstream_error"}),ms);p.on("open",id=>{clearTimeout(t);res(id)});p.on("error",e=>{clearTimeout(t);rej({code:e&&e.type||"upstream_error"})})})}
 async function host(code){
  const r=mkRoom();const peer=new Peer(PREFIX+code);r.setPeer(peer);await opened(peer,12000);
  const send=()=>{for(const o of r.others.values()){try{o.c.open&&o.c.send({t:"p",p:r.me})}catch(e){}}};
  peer.on("connection",c=>{const o={c,p:{}};r.others.set(c.peer,o);
   c.on("open",()=>{try{c.send({t:"p",p:r.me})}catch(e){}});
   c.on("data",d=>{if(d&&d.t==="p"&&d.p&&typeof d.p==="object"){o.p=Object.freeze(Object.assign({},d.p));r.notify()}});
   const gone=()=>{if(r.others.get(c.peer)===o){r.others.delete(c.peer);r.notify()}};c.on("close",gone);c.on("error",gone)});
  r.api.presence=patch=>{r.me=Object.freeze(Object.assign({},r.me,patch));send();return Promise.resolve()};
  return r.api;
 }
 async function player(code){
  const r=mkRoom();const peer=new Peer();r.setPeer(peer);await opened(peer,12000);
  const c=peer.connect(PREFIX+code,{reliable:true});
  await new Promise((res,rej)=>{const t=setTimeout(()=>rej({code:"not_found"}),9000);c.on("open",()=>{clearTimeout(t);res()});peer.on("error",e=>{clearTimeout(t);rej({code:e&&e.type||"not_found"})})});
  const o={c,p:{}};r.others.set("host",o);
  c.on("data",d=>{if(d&&d.t==="p"&&d.p&&typeof d.p==="object"){o.p=Object.freeze(Object.assign({},d.p));r.notify()}});
  c.on("close",()=>{o.p={};r.notify()});
  r.api.presence=patch=>{r.me=Object.freeze(Object.assign({},r.me,patch));try{c.open&&c.send({t:"p",p:r.me})}catch(e){}return Promise.resolve()};
  return r.api;
 }
 return {join(name){const code=String(name).replace(/^bb-/,"").toUpperCase();return window.__bbRole==="host"?host(code):player(code)}};
})();
