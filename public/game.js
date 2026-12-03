import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const socket = io();
const $ = id => document.getElementById(id);
let myId=null, roomCode=null, isHost=false, myTeam=null, roomState=null;
let renderer, scene, camera, clock, localMonkey, remoteMonkeys=new Map(), keys={}, yaw=0, pitch=0, pointerLocked=false;
let lastMove=0, gameActive=false, paintballs=[], timerStart=0, chatOpen=false;
let position=new THREE.Vector3(0,0,7);

function getSkin(){
  return {fur:$("fur").value,shirt:$("shirt").value,accessory:$("accessory").value,set:$("set").value};
}
function applySet(skin){
  const sets={
    banana:{fur:"#d5a45c",shirt:"#e5bd36",accessory:"cap"},
    pirate:{fur:"#9b6845",shirt:"#222222",accessory:"bandana"},
    space:{fur:"#777777",shirt:"#e8e8e8",accessory:"helmet"},
    king:{fur:"#9b6845",shirt:"#e5bd36",accessory:"crown"}
  };
  return skin.set!=="none" ? {...skin,...sets[skin.set]} : skin;
}
function makeMonkey(skin, team="blue"){
  skin=applySet(skin||{});
  const group=new THREE.Group();
  const fur=new THREE.MeshStandardMaterial({color:skin.fur||"#9b6845",roughness:.9});
  const shirt=new THREE.MeshStandardMaterial({color:skin.shirt||"#3979dc",roughness:.8});
  const dark=new THREE.MeshStandardMaterial({color:"#38251f",roughness:1});
  const cream=new THREE.MeshStandardMaterial({color:"#e8c9a4",roughness:1});
  const white=new THREE.MeshStandardMaterial({color:"#fff"});
  const black=new THREE.MeshStandardMaterial({color:"#17131a"});
  function ball(parent,mat,x,y,z,sx,sy,sz){
    const m=new THREE.Mesh(new THREE.SphereGeometry(1,12,10),mat);
    m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;parent.add(m);return m;
  }
  // corpo, cabeça e membros exagerados
  ball(group,shirt,0,1.05,0,.43,.55,.29);
  ball(group,fur,0,1.83,0,.55,.56,.48);
  ball(group,fur,-.51,1.83,0,.19,.25,.19);
  ball(group,fur,.51,1.83,0,.19,.25,.19);
  ball(group,cream,0,1.64,.36,.34,.23,.18);
  ball(group,dark,0,1.69,.51,.09,.055,.035);
  ball(group,white,-.19,1.94,.39,.13,.15,.08);
  ball(group,white,.19,1.94,.39,.13,.15,.08);
  ball(group,black,-.17,1.94,.46,.055,.07,.035);
  ball(group,black,.21,1.94,.46,.055,.07,.035);
  ball(group,fur,-.25,.55,0,.16,.48,.17);
  ball(group,fur,.25,.55,0,.16,.48,.17);
  ball(group,fur,-.57,1.12,0,.14,.43,.14);
  ball(group,fur,.57,1.12,0,.14,.43,.14);
  // cauda curvada simples
  const tail=new THREE.Mesh(new THREE.TorusGeometry(.24,.055,6,14,Math.PI*1.45),fur);
  tail.position.set(0,.78,-.34);tail.rotation.x=Math.PI/2;group.add(tail);
  const accent=new THREE.MeshStandardMaterial({color:team==="blue"?"#4389ee":"#ef5a61"});
  const band=new THREE.Mesh(new THREE.TorusGeometry(.34,.045,6,18),accent);
  band.position.y=1.42;group.add(band);
  const acc=skin.accessory;
  if(acc==="cap"||acc==="helmet"||acc==="crown"){
    const mat=new THREE.MeshStandardMaterial({color:acc==="crown"?"#f4cb43":acc==="helmet"?"#647c91":"#e34b4b",metalness:acc==="helmet"?.45:0});
    ball(group,mat,0,2.28,0,.48,.13,.43);
    if(acc==="crown") for(let i=-1;i<=1;i++) ball(group,mat,i*.23,2.43,0,.07,.17,.07);
  }
  if(acc==="glasses"){
    const lens=new THREE.MeshStandardMaterial({color:"#1b2538",metalness:.4,roughness:.2});
    ball(group,lens,-.18,1.94,.48,.17,.09,.045);ball(group,lens,.18,1.94,.48,.17,.09,.045);
  }
  if(acc==="bandana"){
    const bandana=new THREE.MeshStandardMaterial({color:"#b52e45"});
    ball(group,bandana,0,2.15,0,.54,.12,.47);
  }
  // lançador de tinta cartunesco, sem detalhes realistas
  const blaster=new THREE.Group();
  const tube=new THREE.Mesh(new THREE.CylinderGeometry(.075,.09,.48,10),new THREE.MeshStandardMaterial({color:"#f5cb4d"}));
  tube.rotation.x=Math.PI/2;tube.position.set(.42,1.25,.28);blaster.add(tube);
  const grip=new THREE.Mesh(new THREE.BoxGeometry(.12,.24,.13),dark);grip.position.set(.42,1.08,.25);blaster.add(grip);
  group.add(blaster);
  group.userData.blaster=blaster;
  return group;
}

function setupPreview(){
  const canvas=$("preview");
  const r=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
  r.setPixelRatio(Math.min(devicePixelRatio,2));r.setSize(canvas.clientWidth,canvas.clientHeight,false);
  const s=new THREE.Scene();const c=new THREE.PerspectiveCamera(35,canvas.clientWidth/canvas.clientHeight,.1,50);c.position.set(3,2.8,5);c.lookAt(0,1.2,0);
  s.add(new THREE.HemisphereLight(0xffffff,0x65708a,2));
  const l=new THREE.DirectionalLight(0xffffff,2);l.position.set(3,6,4);s.add(l);
  let monkey=makeMonkey(getSkin());s.add(monkey);
  function animate(){requestAnimationFrame(animate);monkey.rotation.y+=.006;r.render(s,c)}
  animate();
  ["fur","shirt","accessory","set"].forEach(id=>$(id).addEventListener("change",()=>{s.remove(monkey);monkey=makeMonkey(getSkin());s.add(monkey)}));
}

function notice(text){$("notice").textContent=text}
function skinPayload(){return getSkin()}
function createOrJoin(kind){
  const name=$("playerName").value.trim()||"Macaco", skin=skinPayload();
  if(kind==="create") socket.emit("room:create",{name,skin},handleJoin);
  else socket.emit("room:join",{code:$("roomCode").value,name,skin},handleJoin);
}
function handleJoin(result){
  if(!result?.ok){notice(result?.error||"Não foi possível entrar.");return}
  roomCode=result.code;myId=result.id;isHost=true;
  $("home").classList.add("hidden");$("room").classList.remove("hidden");$("codeLabel").textContent=roomCode;
  $("roomNotice").textContent="Sala criada! Compartilhe o código com seus amigos.";
}
$("createBtn").onclick=()=>createOrJoin("create");
$("joinBtn").onclick=()=>createOrJoin("join");
$("copyBtn").onclick=async()=>{try{await navigator.clipboard.writeText(roomCode);$("roomNotice").textContent="Código copiado!"}catch{$("roomNotice").textContent="Código: "+roomCode}};
$("startBtn").onclick=()=>socket.emit("match:start");

socket.on("room:update",room=>{
  roomState=room;
  if(!myId) return;
  const me=room.players.find(p=>p.id===myId);if(me){myTeam=me.team;isHost=room.players[0]?.id===myId}
  $("startBtn").classList.toggle("hidden",!isHost);
  $("countLabel").textContent=`${room.players.length}/10 jogadores`;
  $("blueList").innerHTML="";$("redList").innerHTML="";
  for(const p of room.players){
    const el=document.createElement("div");el.className="player-card";
    const dot=document.createElement("i");dot.className="dot";dot.style.background=p.team==="blue"?"#4389ee":"#ef5a61";
    const label=document.createElement("span");label.textContent=p.name+(p.id===myId?" (você)":"");
    el.append(dot,label);$(p.team==="blue"?"blueList":"redList").append(el);
  }
});
socket.on("match:started",()=>startGame());
socket.on("player:moved",data=>{
  const m=remoteMonkeys.get(data.id);if(m){m.position.set(data.pos.x,0,data.pos.z);m.rotation.y=data.rot||0}
});
socket.on("tag:scored",data=>{
  $("blueScore").textContent=data.scores.blue;$("redScore").textContent=data.scores.red;
  addFeed(`${data.shooter} marcou tinta em ${data.target}!`);
});
socket.on("chat:message",m=>addChat(m.name,m.text));
socket.on("connect",()=>{});
socket.on("disconnect",()=>notice("Conexão perdida. Recarregue a página para reconectar."));

function addFeed(text){const e=document.createElement("div");e.textContent=text;$("feed").prepend(e);setTimeout(()=>e.remove(),3500)}
function addChat(name,text){const e=document.createElement("div");e.className="chat-message";const b=document.createElement("b");b.textContent=name+": ";e.append(b,document.createTextNode(text));$("chatMessages").append(e);$("chatMessages").scrollTop=$("chatMessages").scrollHeight}

function startGame(){
  $("room").classList.add("hidden");$("game").classList.remove("hidden");$("teamLabel").textContent=myTeam==="blue"?"EQUIPE AZUL":"EQUIPE VERMELHA";
  $("teamLabel").style.color=myTeam==="blue"?"#80b1ff":"#ff888d";
  initWorld();gameActive=true;timerStart=Date.now();
  $("gameCanvas").addEventListener("click",()=>{if(!chatOpen)$("gameCanvas").requestPointerLock?.()});
  document.addEventListener("pointerlockchange",()=>pointerLocked=document.pointerLockElement===$("gameCanvas"));
  document.addEventListener("mousemove",onMouseMove);
  document.addEventListener("keydown",onKeyDown);document.addEventListener("keyup",e=>keys[e.code]=false);
  $("leaveBtn").onclick=()=>location.reload();
}
function initWorld(){
  const canvas=$("gameCanvas");renderer=new THREE.WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);renderer.shadowMap.enabled=true;
  scene=new THREE.Scene();scene.background=new THREE.Color("#9bb4c5");scene.fog=new THREE.Fog("#9bb4c5",25,58);
  camera=new THREE.PerspectiveCamera(75,canvas.clientWidth/canvas.clientHeight,.1,100);
  clock=new THREE.Clock();
  scene.add(new THREE.HemisphereLight(0xe8f4ff,0x58634d,1.5));
  const sun=new THREE.DirectionalLight(0xffedcf,2.1);sun.position.set(-8,15,7);sun.castShadow=true;scene.add(sun);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(44,44),new THREE.MeshStandardMaterial({color:"#657b59"}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  const grid=new THREE.GridHelper(44,22,"#879c72","#718563");grid.position.y=.02;scene.add(grid);
  // Arena low-poly: caixas coloridas, barricadas e contêineres
  const mats=["#c28a53","#71879a","#9e6558","#a9a36b"].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:1}));
  function block(x,z,w,h,d,mat){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);o.position.set(x,h/2,z);o.castShadow=true;o.receiveShadow=true;scene.add(o)}
  for(let i=-2;i<=2;i++){block(i*7,-8,3,2.8,2,mats[(i+2)%4]);block(i*7,8,3,2.8,2,mats[(i+4)%4])}
  block(-8,0,3,2,7,mats[1]);block(8,0,3,2,7,mats[2]);block(0,-2,2,1.5,5,mats[0]);block(0,5,5,1.2,2,mats[3]);
  for(let i=0;i<8;i++){const x=(Math.random()-.5)*34,z=(Math.random()-.5)*34;if(Math.abs(x)<10&&Math.abs(z)<10)continue;const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.28,2,6),mats[0]);trunk.position.set(x,1,z);scene.add(trunk);const crown=new THREE.Mesh(new THREE.DodecahedronGeometry(1.1,0),new THREE.MeshStandardMaterial({color:"#527d4e"}));crown.position.set(x,2.5,z);scene.add(crown)}
  localMonkey=makeMonkey(getSkin(),myTeam);scene.add(localMonkey);
  position.set(myTeam==="blue"?-14:14,0,0);
  // Outros jogadores
  for(const p of (roomState?.players||[])){if(p.id===myId)continue;const m=makeMonkey(p.skin,p.team);m.position.set(p.team==="blue"?-12:12,0,(Math.random()-.5)*8);scene.add(m);remoteMonkeys.set(p.id,m)}
  animate();
}
function onMouseMove(e){if(!pointerLocked)return;yaw-=e.movementX*.0022;pitch=Math.max(-.5,Math.min(.5,pitch-e.movementY*.0018))}
function onKeyDown(e){
  if(e.code==="Enter"){chatOpen=!chatOpen;$("chatBox").classList.toggle("hidden",!chatOpen);if(chatOpen){document.exitPointerLock?.();$("chatInput").focus()}else $("gameCanvas").requestPointerLock?.();return}
  if(chatOpen)return;keys[e.code]=true;
}
$("chatInput").addEventListener("keydown",e=>{if(e.key==="Enter"){socket.emit("chat:send",$("chatInput").value);$("chatInput").value="";chatOpen=false;$("chatBox").classList.add("hidden");$("gameCanvas").requestPointerLock?.()}});
$("gameCanvas").addEventListener("mousedown",()=>{if(gameActive&&!chatOpen)tryTag()});
function tryTag(){
  let nearest=null,dist=3.2;
  for(const [id,m] of remoteMonkeys){const d=m.position.distanceTo(position);if(d<dist){dist=d;nearest=id}}
  if(nearest)socket.emit("tag:try",{targetId:nearest});
  // efeito visual de bolinha de tinta no cenário
  const ball=new THREE.Mesh(new THREE.SphereGeometry(.12,8,8),new THREE.MeshStandardMaterial({color:myTeam==="blue"?"#4389ee":"#ef5a61"}));
  ball.position.copy(camera.position).add(new THREE.Vector3(Math.sin(yaw),-.1,-Math.cos(yaw)).multiplyScalar(1));scene.add(ball);paintballs.push({mesh:ball,life:1});
}
function animate(){
  if(!gameActive)return;requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.05);
  const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
  const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
  let move=new THREE.Vector3();
  if(keys.KeyW||keys.ArrowUp)move.add(forward);if(keys.KeyS||keys.ArrowDown)move.sub(forward);
  if(keys.KeyD||keys.ArrowRight)move.add(right);if(keys.KeyA||keys.ArrowLeft)move.sub(right);
  if(move.lengthSq())move.normalize().multiplyScalar(7*dt);
  position.add(move);position.x=THREE.MathUtils.clamp(position.x,-20,20);position.z=THREE.MathUtils.clamp(position.z,-20,20);
  localMonkey.position.copy(position);localMonkey.rotation.y=yaw;
  camera.position.set(position.x,1.65,position.z);camera.rotation.order="YXZ";camera.rotation.set(pitch,yaw,0);
  // Mantém o boneco visível em terceira pessoa quando a câmera não está travada.
  localMonkey.visible=!pointerLocked;
  const now=Date.now();if(now-lastMove>50){socket.emit("player:move",{x:position.x,z:position.z,rot:yaw});lastMove=now}
  paintballs=paintballs.filter(p=>{p.life-=dt;p.mesh.position.z-=dt*12;if(p.life<=0){scene.remove(p.mesh);return false}return true});
  const left=Math.max(0,180-Math.floor((now-timerStart)/1000));$("timer").textContent=String(Math.floor(left/60)).padStart(2,"0")+":"+String(left%60).padStart(2,"0");
  renderer.render(scene,camera);
}
window.addEventListener("resize",()=>{
  if(renderer&&camera){const c=$("gameCanvas");renderer.setSize(c.clientWidth,c.clientHeight,false);camera.aspect=c.clientWidth/c.clientHeight;camera.updateProjectionMatrix()}
});
setupPreview();
