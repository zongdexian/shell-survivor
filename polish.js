'use strict';

// Rendering stays in 390 × 844 logical units; input and physics never use backing pixels.
let renderDensity=1;
const comfort={sound:true,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches};
try{Object.assign(comfort,JSON.parse(localStorage.getItem('shell_survivor_comfort')||'{}'));}catch{}
const feedback={};
function resetFeedback(){
  Object.assign(feedback,{accumulator:0,floaters:[],impacts:[],trails:[],shake:0,hurt:0,combo:0,comboTimer:0,hitSound:0,pickupSound:0,dashCooldown:0,dashTime:0,dashX:0,dashY:0,trailClock:0});
}
resetFeedback();

function configureBattleCanvas(){
  renderDensity=Math.min(window.devicePixelRatio||1,2);
  canvas.width=Math.round(390*renderDensity);canvas.height=Math.round(844*renderDensity);
  ctx.setTransform(renderDensity,0,0,renderDensity,0,0);
  ctx.imageSmoothingEnabled=true;
}
function saveComfort(){try{localStorage.setItem('shell_survivor_comfort',JSON.stringify(comfort));}catch{}}
function syncComfort(){
  for(const [id,key,label] of [['soundToggle','sound','声音'],['motionToggle','motion','震动']]){
    const el=document.getElementById(id);el.textContent=label+' '+(comfort[key]?'开':'关');el.setAttribute('aria-pressed',String(comfort[key]));
  }
}
function toggleSound(){comfort.sound=!comfort.sound;Audio.setMuted(!comfort.sound);saveComfort();syncComfort();}
function toggleMotion(){comfort.motion=!comfort.motion;feedback.shake=0;saveComfort();syncComfort();}
function clearControls(){
  releaseJoystick();for(const key in keys)delete keys[key];
  player.vx=0;player.vy=0;feedback.dashTime=0;
}
function updateJoystickVisual(dx,dy){
  const base=document.getElementById('joystickBase');
  base.style.left=joystick.bx+'px';base.style.top=joystick.by+'px';base.style.display='block';
  const knob=document.getElementById('joystickKnob');knob.style.left=(55+dx)+'px';knob.style.top=(55+dy)+'px';
}
function tryDash(){
  if(gState!=='play'||feedback.dashCooldown>0) return false;
  let dx=joystick.dx+(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
  let dy=joystick.dy+(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0);
  const length=Math.hypot(dx,dy);
  if(length>.05){dx/=length;dy/=length;}else{dx=Math.cos(player.facing);dy=Math.sin(player.facing);}
  Object.assign(feedback,{dashX:dx,dashY:dy,dashTime:.17,dashCooldown:3,trailClock:0});
  player.invincible=Math.max(player.invincible,.23);
  spawnShockwave(player.x,player.y,27,'#a9edce');
  spawnParticles(player.x,player.y,'#a9edce',10,75,.24);
  Audio.dash();updateCombatHUD();return true;
}
function kickCamera(amount){if(comfort.motion)feedback.shake=Math.min(5,Math.max(feedback.shake,amount));}
function addImpact(x,y,color){
  if(feedback.impacts.length<48) feedback.impacts.push({x,y,color:color||'#c9efdd',life:.16});
}
function updateFeedback(delta){
  feedback.shake*=Math.exp(-14*delta);
  for(const key of ['hurt','comboTimer','hitSound','pickupSound']) feedback[key]=Math.max(0,feedback[key]-delta);
  for(const f of feedback.floaters){f.life-=delta;f.y-=22*delta;}
  for(const f of feedback.impacts)f.life-=delta;
  for(const f of feedback.trails)f.life-=delta;
  feedback.floaters=feedback.floaters.filter(f=>f.life>0);
  feedback.impacts=feedback.impacts.filter(f=>f.life>0);
  feedback.trails=feedback.trails.filter(f=>f.life>0);
}
function updateCombatHUD(){
  const rules=getMissionRules();
  const bossLabel=rules.chapter&&rules.bossWaves.includes(wave)?(wave===rules.maxWaves?' · 最终 Boss':' · 小 Boss'):'';
  document.getElementById('combatWave').textContent='WAVE '+String(wave).padStart(2,'0')+' / '+rules.maxWaves+bossLabel;
  document.getElementById('combatKills').textContent='击败 '+killCount;
  const health=clamp(player.hp/player.maxHp,0,1),fill=document.getElementById('combatHealthFill');
  fill.style.width=(health*100)+'%';fill.style.background=health<.3?'#f28f9e':'#a9edce';
  document.getElementById('combatHealthText').textContent=Math.ceil(player.hp)+' / '+Math.round(player.maxHp);
  const dash=document.getElementById('dashBtn');
  dash.classList.toggle('cooling',feedback.dashCooldown>0);
  dash.setAttribute('aria-disabled',String(feedback.dashCooldown>0||gState!=='play'));
  document.getElementById('dashLabel').textContent=feedback.dashCooldown>0?feedback.dashCooldown.toFixed(1)+'s':'冲刺';
  document.getElementById('controlHint').style.opacity=gameTime>10?'0':'.8';
}
function spawnOutsideView(){
  const side=Math.floor(Math.random()*4),hw=CW/2/camZoom+38,hh=CH/2/camZoom+38;
  return side<2?{x:cam.x+(side===0?-hw:hw),y:cam.y+(Math.random()*2-1)*hh}:
    {x:cam.x+(Math.random()*2-1)*hw,y:cam.y+(side===2?-hh:hh)};
}
function initializePolish(){
  const map=document.getElementById('missionMapCanvas');map.width=780;map.height=960;
  renderMissionTab();syncComfort();
  _playerImg.addEventListener('load',()=>{if(gState==='lobby')renderMissionTab();});
  const dash=document.getElementById('dashBtn');
  dash.addEventListener('pointerdown',event=>{event.preventDefault();event.stopPropagation();tryDash();});
  dash.addEventListener('click',event=>{if(event.detail===0)tryDash();});
  function suspend(){clearControls();if(gState==='play')togglePause();Audio.pauseBGM();}
  window.addEventListener('blur',suspend);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
  window.addEventListener('resize',()=>{clearControls();configureBattleCanvas();});
  document.getElementById('controlHint').textContent=matchMedia('(pointer:fine)').matches?'WASD 移动 · 空格冲刺 · Esc 暂停':'拖动空白处移动 · 另一只手点击冲刺';
}

// Shared illustration primitives, rendered locally without external asset requests.
function artCircle(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();}
function artPoly(c,points,fill,stroke){
  c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function artPine(c,x,y,size,color,light){
  c.fillStyle='#13252a';c.fillRect(x-size*.08,y-size*.05,size*.16,size*.4);
  for(let i=0;i<3;i++){
    const yy=y-i*size*.3,w=size*(.64-i*.12);
    artPoly(c,[[x-w,yy],[x,yy-size*.9],[x+w,yy]],color);
    artPoly(c,[[x,yy-size*.9],[x+w,yy],[x,yy-size*.08]],light);
  }
}
function drawMissionIllustration(c,W,H,mission){
  c.save();c.scale(W/390,H/480);
  const desert=mission.id==='hard',ice=mission.id==='boss';
  const sky=c.createLinearGradient(0,0,0,480);
  sky.addColorStop(0,desert?'#252033':ice?'#15213d':'#142637');sky.addColorStop(.65,desert?'#6d5053':ice?'#46658a':'#3e716d');sky.addColorStop(1,'#17252e');
  c.fillStyle=sky;c.fillRect(0,0,390,480);
  for(let i=0;i<65;i++){const x=(i*137.3)%390,y=40+(i*47.7)%220;artCircle(c,x,y,i%5===0?1.2:.6,'#deefe35c');}
  const moon=c.createRadialGradient(280,127,0,280,127,90);moon.addColorStop(0,'#bfe7d326');moon.addColorStop(1,'#bfe7d300');c.fillStyle=moon;c.fillRect(170,22,220,220);
  artCircle(c,280,127,27,desert?'#e5b6a4':'#d2ecde');artCircle(c,270,118,26,desert?'#48404b':'#29434f');
  for(let layer=0;layer<3;layer++){
    const base=235+layer*48;c.beginPath();c.moveTo(0,480);
    for(let x=0;x<=410;x+=10)c.lineTo(x,base+Math.sin(x*.013+layer*2)*28+Math.cos(x*.032)*13);
    c.lineTo(390,480);c.closePath();c.fillStyle=(desert?['#614a50','#463940','#292e35']:ice?['#3c5470','#293e57','#1b2c41']:['#315758','#26484a','#1b3639'])[layer];c.fill();
  }
  for(let i=0;i<16;i++){
    const x=i*29-20,y=295+Math.sin(i*1.2)*25;
    artPine(c,x,y,24+i%4*8,ice?'#29445d':'#1b3f43',ice?'#3c5b74':'#254e50');
  }
  // Stone portal and floating runes frame the original survivor character.
  c.save();c.translate(195,332);c.strokeStyle='#a9edce19';c.lineWidth=22;c.beginPath();c.ellipse(0,0,85,98,0,Math.PI,Math.PI*2);c.stroke();
  c.strokeStyle='#a9edce48';c.lineWidth=2;c.beginPath();c.ellipse(0,0,85,98,0,Math.PI,Math.PI*2);c.stroke();
  for(let i=0;i<9;i++){const a=Math.PI+i*Math.PI/8;c.save();c.translate(Math.cos(a)*85,Math.sin(a)*98);c.rotate(a);c.strokeStyle='#cae8d87a';c.strokeRect(-3,-3,6,6);c.restore();}c.restore();
  c.fillStyle='#11282e';c.beginPath();c.ellipse(195,367,80,19,0,0,Math.PI*2);c.fill();
  c.strokeStyle='#9ee3bd6b';c.lineWidth=1;c.beginPath();c.ellipse(195,364,70,16,0,0,Math.PI*2);c.stroke();
  c.beginPath();c.ellipse(195,364,49,11,0,0,Math.PI*2);c.strokeStyle='#9ee3bd38';c.stroke();
  c.fillStyle='#07141b55';c.beginPath();c.ellipse(195,360,30,8,0,0,Math.PI*2);c.fill();
  if(_playerImg.complete&&_playerImg.naturalWidth){c.save();c.shadowColor='#b6e3cf55';c.shadowBlur=16;c.drawImage(_playerImg,162,260,66,101);c.restore();}
  for(let i=0;i<22;i++){
    const x=25+(i*73.1)%340,y=270+(i*39.7)%160;
    artCircle(c,x,y,i%3===0?2:1,'#bff3c575');
  }
  artPine(c,15,417,85,'#122d32','#1c3d40');artPine(c,367,429,92,'#112930','#1b393d');
  const fade=c.createLinearGradient(0,380,0,480);fade.addColorStop(0,'#14232c00');fade.addColorStop(1,'#14232c');c.fillStyle=fade;c.fillRect(0,380,390,100);
  c.textAlign='center';c.fillStyle='#c9ddd2';c.font='10px sans-serif';c.letterSpacing='3px';c.fillText('一 人 前 行 · 破 晓 而 归',195,425);
  c.fillStyle='#789c98';c.font='7px sans-serif';c.fillText('CHAPTER 0'+(mission.id==='normal'?1:mission.id==='hard'?2:3)+' / INTO THE WILDS',195,444);
  c.restore();
}

const terrainCache=new Map();
function drawGroundTile(tx,ty){
  const variant=((tx*13+ty*7)%8+8)%8,key=currentMission+variant;
  let tile=terrainCache.get(key);
  if(!tile){
    tile=document.createElement('canvas');tile.width=160;tile.height=160;
    const c=tile.getContext('2d');c.scale(2,2);
    const colors=currentMission==='dungeon'?['#303048','#2e3045','#31334b']:currentMission==='hard'?['#382e2a','#3b302a','#352d29']:currentMission==='boss'?['#253644','#273947','#243541']:['#233c39','#253e3b','#243d3a'];
    c.fillStyle=colors[variant%3];c.fillRect(0,0,80,80);
    for(let i=0;i<32;i++){
      const x=(i*29+variant*17)%80,y=(i*43+variant*31)%80;
      c.fillStyle=i%3===0?'#cbe2bd09':'#071e250e';c.fillRect(x,y,2+i%3,1);
      if(i%7===0){c.strokeStyle=currentMission==='boss'?'#87b3c417':'#94b39b19';c.lineWidth=.7;c.beginPath();c.moveTo(x-2,y);c.lineTo(x-3,y-4);c.moveTo(x,y);c.lineTo(x+1,y-5);c.stroke();}
    }
    terrainCache.set(key,tile);
  }
  ctx.drawImage(tile,tx*80,ty*80,80.1,80.1);
}
function drawSceneryProp(d){
  ctx.save();ctx.translate(d.x,d.y);
  ctx.fillStyle='#071d2540';ctx.beginPath();ctx.ellipse(3,d.r*.4,d.r*1.1,d.r*.45,0,0,Math.PI*2);ctx.fill();
  if(d.t===0){
    if(currentMission==='boss'||currentMission==='dungeon'){
      artPoly(ctx,[[-d.r,5],[-d.r*.55,-d.r],[0,-d.r*1.7],[d.r*.7,-d.r*.5],[d.r,6]],'#3d5d6b','#587985');
      artPoly(ctx,[[0,-d.r*1.7],[d.r*.7,-d.r*.5],[d.r,6],[0,3]],'#4c7180');
    }else artPine(ctx,0,0,d.r*1.1,currentMission==='hard'?'#404131':'#264c46',currentMission==='hard'?'#53513c':'#356055');
  }else if(d.t===3){
    artPoly(ctx,[[-d.r,2],[-d.r*.6,-d.r*.5],[d.r*.3,-d.r*.65],[d.r,-1],[d.r*.7,d.r*.35],[-d.r*.65,d.r*.4]],currentMission==='boss'?'#506576':'#4b5e56');
    artPoly(ctx,[[-d.r*.6,-d.r*.5],[d.r*.3,-d.r*.65],[d.r,-1],[0,0]],currentMission==='boss'?'#657b8c':'#5b7165');
  }else{
    for(let i=0;i<3;i++){
      const x=(i-1)*5,y=Math.sin(i*2+d.x)*3;
      ctx.fillStyle='#537c69';ctx.fillRect(x,y,1.5,6);
      ctx.beginPath();ctx.ellipse(x,y,4,2.7,0,Math.PI,Math.PI*2);ctx.fillStyle=d.t===1?'#83a997':'#c6ab8b';ctx.fill();
      artCircle(ctx,x-1,y-1,.8,'#e1eac9a0');
    }
  }
  ctx.restore();
}

const PLAYER_VISUAL_SCALE=2.6;
const creatureCache=new Map();
function creatureSprite(e){
  const kind=e.isBoss?'boss':e.typeId,key=kind+e.color;
  if(creatureCache.has(key))return creatureCache.get(key);
  const sprite=document.createElement('canvas');sprite.width=288;sprite.height=288;
  const c=sprite.getContext('2d');c.scale(4,4);c.translate(36,36);
  const outline='#13202b',color=e.color||'#a99bcd',mini=e.bossTier==='mini';c.lineJoin='round';c.lineCap='round';
  const body=(points,fill=color)=>artPoly(c,points,fill,outline);
  if(kind==='bat'||kind==='batswarm'){
    body([[-5,-3],[-23,-13],[-19,4],[-13,0],[-8,8],[0,5]]);
    body([[5,-3],[23,-13],[19,4],[13,0],[8,8],[0,5]]);
    body([[-7,-4],[-8,-15],[-2,-9],[3,-9],[9,-15],[8,5],[0,11],[-7,5]],'#9688c8');
  }else if(kind==='ghost'||kind==='witch'){
    c.beginPath();c.moveTo(-13,13);c.lineTo(-12,-3);c.bezierCurveTo(-12,-22,12,-22,12,-3);c.lineTo(14,14);c.lineTo(6,10);c.lineTo(0,15);c.lineTo(-5,10);c.closePath();c.fillStyle=kind==='witch'?'#b09cd4':'#c6dfdb';c.fill();c.strokeStyle=outline;c.lineWidth=1.5;c.stroke();
    if(kind==='witch')body([[-20,-7],[-4,-10],[1,-28],[12,-9],[20,-6]],'#7766a5');
  }else if(kind==='skeleton'||kind==='boss'){
    body([[-12,15],[-14,-4],[14,-4],[12,15]],kind==='boss'?(mini?'#77623f':'#754252'):'#597378');
    c.fillStyle=kind==='boss'?(mini?'#dbc69a':'#e9b1bc'):'#d8e0d0';c.beginPath();c.roundRect(-14,-19,28,25,8);c.fill();c.strokeStyle=outline;c.lineWidth=2;c.stroke();
    c.fillStyle=outline;c.fillRect(-5,2,2,7);c.fillRect(3,2,2,7);
    if(kind==='boss'){body([[-14,-16],[-20,-29],[-7,-23],[0,-31],[7,-23],[20,-29],[14,-16]],'#d8bc7e');artCircle(c,0,-22,3,'#fff1b9');}
  }else if(kind==='wolf'||kind==='dragon'||kind==='medusa'){
    body([[-13,12],[-17,-14],[-6,-7],[0,-13],[7,-7],[17,-14],[13,12],[0,19]],kind==='wolf'?'#97abb0':color);
    body([[-9,6],[0,1],[9,6],[0,15]],'#d1cfc2');artCircle(c,0,6,3,outline);
  }else if(kind==='armor'){
    body([[-17,16],[-17,-10],[-7,-20],[7,-20],[17,-10],[17,16]],'#8b9da4');
    body([[-13,-8],[0,-13],[13,-8],[10,9],[0,16],[-10,9]],'#506573');
    c.fillStyle='#c7b6ed';c.fillRect(-10,-5,20,4);c.fillStyle='#b7c6bc';c.fillRect(-2,-16,4,27);
  }else if(kind==='flower'){
    for(let i=0;i<6;i++)artCircle(c,Math.cos(i*Math.PI/3)*12,Math.sin(i*Math.PI/3)*12,8,'#c27d9a');artCircle(c,0,0,10,'#e7c7a4');
  }else{
    c.fillStyle='#496c67';c.beginPath();c.roundRect(-12,0,24,16,5);c.fill();
    c.fillStyle='#91b69c';c.beginPath();c.roundRect(-14,-18,28,26,7);c.fill();c.strokeStyle=outline;c.lineWidth=2;c.stroke();
    body([[-15,-11],[-13,-20],[-4,-23],[10,-20],[14,-12],[3,-15],[-1,-10]],'#45685e');
    c.strokeStyle='#536e63';c.beginPath();c.moveTo(3,2);c.lineTo(9,2);c.stroke();
  }
  if(kind!=='armor'){
    const eyeY=kind==='bat'||kind==='batswarm'?-1:-6;
    artCircle(c,-5,eyeY,2.9,outline);artCircle(c,5,eyeY,2.9,outline);
    artCircle(c,-5.5,eyeY-.6,1,kind==='boss'?'#f8a5b1':'#fff3d0');artCircle(c,4.5,eyeY-.6,1,kind==='boss'?'#f8a5b1':'#fff3d0');
  }
  // Measure the painted silhouette once so transparent padding and wing shapes
  // do not make different species look unintentionally tiny.
  const pixels=c.getImageData(0,0,sprite.width,sprite.height).data;
  let left=sprite.width,top=sprite.height,right=0,bottom=0;
  for(let y=0;y<sprite.height;y++)for(let x=0;x<sprite.width;x++){
    if(pixels[(y*sprite.width+x)*4+3]>16){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  }
  const art={image:sprite,x:left,y:top,width:right-left+1,height:bottom-top+1};
  creatureCache.set(key,art);return art;
}
function creatureVisualSize(e,art){
  const playerHeight=player.r*PLAYER_VISUAL_SCALE*PLAYER_IMG_H/PLAYER_IMG_W;
  const size=playerHeight*(e.isBoss?(e.bossTier==='mini'?2:3):e.isElite?1.45:1);
  const scale=size/Math.max(art.width,art.height);
  return {width:art.width*scale,height:art.height*scale};
}
function drawCreature(e){
  if(!e.alive)return;
  const art=creatureSprite(e),size=creatureVisualSize(e,art);
  ctx.save();ctx.translate(e.x,e.y);
  const phase=shockRingTime*7+(e.breathOffset||0),halfWidth=size.width/2,feet=size.height*.44;
  ctx.fillStyle='#07131c60';ctx.beginPath();ctx.ellipse(0,feet,halfWidth*.9,Math.max(3,size.height*.12),0,0,Math.PI*2);ctx.fill();
  if(e.isElite||e.isBoss){ctx.strokeStyle=(e.glowColor||e.color)+'66';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(0,feet,halfWidth*1.15,size.height*.2,0,0,Math.PI*2);ctx.stroke();}
  ctx.save();ctx.translate(0,Math.sin(phase)*1.1);ctx.rotate(Math.sin(phase)*.055);
  if(e.flashTimer>0){ctx.scale(1.12,.88);ctx.filter='brightness(1.9)';}
  ctx.drawImage(art.image,art.x,art.y,art.width,art.height,-halfWidth,-size.height/2,size.width,size.height);ctx.restore();
  const barY=-size.height/2-9;
  if(e.hp<e.maxHp||e.isBoss||e.isElite){
    const width=Math.max(24,size.width),pct=clamp(e.hp/e.maxHp,0,1);ctx.fillStyle='#0c1422';ctx.fillRect(-width/2,barY,width,e.isBoss?5:3);
    ctx.fillStyle=e.isBoss?'#efa0b3':e.isElite?'#d6b7ec':'#b0d6b0';ctx.fillRect(-width/2,barY,width*pct,e.isBoss?4:2);
  }
  if(e.isElite||e.isBoss){ctx.font='8px sans-serif';ctx.textAlign='center';ctx.fillStyle=e.glowColor||'#edc3c8';ctx.fillText(e.isBoss?(e.isReaper?'终末死神':e.chapterBoss?e.name:'荒野领主'):e.name,0,barY-5);}
  ctx.restore();
}
function drawPlayerGround(){
  ctx.strokeStyle=feedback.dashTime>0?'#d0ffe1':'#a9edce7a';ctx.lineWidth=1;
  ctx.beginPath();ctx.ellipse(0,3,15,8,0,0,Math.PI*2);ctx.stroke();
  const a=player.facing;
  ctx.save();ctx.translate(Math.cos(a)*21,Math.sin(a)*15+3);ctx.rotate(a);
  artPoly(ctx,[[3,0],[-2,-3],[-2,3]],'#c5efcfb3');ctx.restore();
}
function drawCombatWorldFX(){
  for(const trail of feedback.trails){ctx.globalAlpha=trail.life/.22*.35;ctx.fillStyle='#b4f4d5';ctx.beginPath();ctx.ellipse(trail.x,trail.y-8,10,16,0,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
  for(const impact of feedback.impacts){
    const t=impact.life/.16;ctx.globalAlpha=t;ctx.strokeStyle='#f5efd5';ctx.lineWidth=1.4;
    for(let i=0;i<4;i++){const a=i*Math.PI/2+.4,inner=3+(1-t)*6,outer=inner+4*t;ctx.beginPath();ctx.moveTo(impact.x+Math.cos(a)*inner,impact.y+Math.sin(a)*inner);ctx.lineTo(impact.x+Math.cos(a)*outer,impact.y+Math.sin(a)*outer);ctx.stroke();}
  }ctx.globalAlpha=1;
  for(const f of feedback.floaters){
    ctx.save();ctx.translate(f.x,f.y);ctx.scale(1/camZoom,1/camZoom);ctx.globalAlpha=Math.min(1,f.life*4);
    ctx.textAlign='center';ctx.textBaseline='bottom';ctx.font='bold 10px sans-serif';ctx.lineWidth=2.5;ctx.strokeStyle='#10202bd9';ctx.strokeText(f.text,0,0);ctx.fillStyle=f.color;ctx.fillText(f.text,0,0);ctx.restore();
  }
}
function drawCombatScreenFX(){
  const shade=ctx.createRadialGradient(CW/2,CH*.46,120,CW/2,CH*.5,490);shade.addColorStop(0,'#07142100');shade.addColorStop(1,'#07142199');ctx.fillStyle=shade;ctx.fillRect(0,0,CW,CH);
  for(let i=0;i<14;i++){
    const x=((i*83.7+Math.sin(shockRingTime*.25+i)*15)%CW+CW)%CW,y=(i*137.1-shockRingTime*4+CH*100)%CH;
    ctx.globalAlpha=.1+(Math.sin(shockRingTime+i)+1)*.12;artCircle(ctx,x,y,i%3===0?1.4:.7,'#d3efbc');
  }ctx.globalAlpha=1;
  if(feedback.hurt>0||player.hp/player.maxHp<.25){
    const alpha=Math.max(feedback.hurt*.75,player.hp/player.maxHp<.25?.12:0);
    const hurt=ctx.createRadialGradient(CW/2,CH/2,145,CW/2,CH/2,450);hurt.addColorStop(0,'#e5637900');hurt.addColorStop(1,`rgba(229,99,121,${alpha})`);ctx.fillStyle=hurt;ctx.fillRect(0,0,CW,CH);
  }
  if(feedback.combo>=5&&feedback.comboTimer>0){
    ctx.globalAlpha=Math.min(1,feedback.comboTimer);ctx.textAlign='right';ctx.font='bold 18px sans-serif';ctx.fillStyle='#d7ebcb';ctx.fillText(feedback.combo+' 连击',CW-17,190);ctx.font='7px sans-serif';ctx.fillStyle='#9dbcae';ctx.fillText('KEEP IT GOING',CW-17,204);ctx.globalAlpha=1;
  }
}

function drawTacticalRadar(){
  const x=CW-43,y=144,r=25,scale=r/530;
  ctx.save();ctx.translate(x,y);
  artCircle(ctx,0,0,r,'#102330b3');ctx.strokeStyle='#b3d4ca36';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();ctx.clip();
  ctx.strokeStyle='#b3d4ca12';ctx.beginPath();ctx.arc(0,0,r*.5,0,Math.PI*2);ctx.moveTo(-r,0);ctx.lineTo(r,0);ctx.moveTo(0,-r);ctx.lineTo(0,r);ctx.stroke();
  for(const e of enemies)if(e.alive)artCircle(ctx,(e.x-player.x)*scale,(e.y-player.y)*scale,e.isBoss?2.5:1.2,e.isBoss?'#ffd091':'#e49cae');
  for(const h of hiddenPassivePickups)if(!h.collected)artCircle(ctx,(h.x-player.x)*scale,(h.y-player.y)*scale,1.5,'#cfb9f1');
  artCircle(ctx,0,0,2,'#bcf6d3');ctx.restore();
}
