'use strict';

// Rendering stays in 390 × 844 logical units; input and physics never use backing pixels.
let renderDensity=1;
const comfort={sound:true,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches};
try{Object.assign(comfort,JSON.parse(localStorage.getItem('shell_survivor_comfort')||'{}'));}catch{}
const feedback={};
function resetFeedback(){
  Object.assign(feedback,{accumulator:0,floaters:[],impacts:[],trails:[],shake:0,hurt:0,attackAnim:0,combo:0,comboTimer:0,hitSound:0,pickupSound:0,dashCooldown:0,dashTime:0,dashX:0,dashY:0,trailClock:0});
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
  for(const key of ['hurt','attackAnim','comboTimer','hitSound','pickupSound']) feedback[key]=Math.max(0,feedback[key]-delta);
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
  document.getElementById('combatKills').textContent=String(killCount);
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
  const map=document.getElementById('missionMapCanvas');map.width=780;map.height=1520;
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
const SCENE_PALETTES={
  normal:{base:'#233875',patch:'#1b2d5e',tuftLight:'#3653a3',tuftDark:'#192957',cliff:'#191d32',cliffShadow:'#101321',lip:'#2b448c',bgTop:'#1378c7',bgMid:'#1d91e8',bgBot:'#1270bd',dot:'#0e5fa3'},
  hard:{base:'#8c4b3e',patch:'#6e382d',tuftLight:'#b06252',tuftDark:'#592b22',cliff:'#42211b',cliffShadow:'#2b1410',lip:'#a35a4b',bgTop:'#1378c7',bgMid:'#1d91e8',bgBot:'#1270bd',dot:'#0e5fa3'},
  boss:{base:'#34588c',patch:'#284570',tuftLight:'#4c76b3',tuftDark:'#1e3659',cliff:'#1b2e4d',cliffShadow:'#111e33',lip:'#436ca6',bgTop:'#1378c7',bgMid:'#1d91e8',bgBot:'#1270bd',dot:'#0e5fa3'},
  dungeon:{base:'#3a3066',patch:'#2c2450',tuftLight:'#54478f',tuftDark:'#221b40',cliff:'#1f183b',cliffShadow:'#140f26',lip:'#4c3f82',bgTop:'#1378c7',bgMid:'#1d91e8',bgBot:'#1270bd',dot:'#0e5fa3'},
};
function getScenePalette(id=currentMission){
  return SCENE_PALETTES[id]||SCENE_PALETTES.normal;
}
function drawGrassTuft(c,x,y,scale,color,blades=3){
  c.save();c.translate(x,y);c.strokeStyle=color;c.lineCap='round';c.lineWidth=2.2*scale;
  for(let i=0;i<blades;i++){
    const t=blades===1?0:i/(blades-1)-.5;
    const bx=t*6.8*scale,lean=t*2.4*scale,h=(6.4-Math.abs(t)*2.1)*scale;
    c.beginPath();c.moveTo(bx,0);c.lineTo(bx+lean,-h);c.stroke();
  }
  c.restore();
}
function drawCapsuleWithFringe(c,x,y,w,h,color,seed){
  const r=h/2,left=x-w/2,top=y-h/2;
  c.fillStyle=color;c.beginPath();c.roundRect(left,top,w,h,r);c.fill();
  const groups=2+seed%3;
  for(let g=0;g<groups;g++){
    const gx=left+r+((g+.35+((seed+g*7)%5)*.08)/groups)*(w-r*2);
    for(let b=-1;b<=1;b++){
      const bx=gx+b*3.4,bh=b===0?4.8:3.4;
      c.beginPath();c.moveTo(bx-2.1,top+1.2);c.lineTo(bx+b*.7,top-bh);c.lineTo(bx+2.1,top+1.2);c.closePath();c.fill();
    }
  }
}
function drawLawnPatch(c,x,y,w,h,pal,seed){
  drawCapsuleWithFringe(c,x,y,w,h,pal.patch,seed);
  if(seed%3!==2){
    const w2=w*(.52+(seed%4)*.08),h2=h*(.78+(seed%3)*.06);
    const ox=(seed%2===0?1:-1)*w*.18,oy=(seed%4<2?-1:1)*h*.46;
    drawCapsuleWithFringe(c,x+ox,y+oy,w2,h2,pal.patch,seed+5);
  }
  if(seed%2===0){
    const tx=x+((seed%5)-2)*w*.12,ty=y+h*.12;
    drawGrassTuft(c,tx,ty,.9,pal.base,3+(seed%2));
  }
}
function drawCartoonBlob(c,circles,fill,outline='#1e160f',lw=4.5){
  c.save();c.lineCap='round';c.lineJoin='round';
  c.fillStyle=outline;
  for(const [x,y,r] of circles){c.beginPath();c.arc(x,y,r+lw,0,Math.PI*2);c.fill();}
  c.fillStyle=fill;
  for(const [x,y,r] of circles){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
  c.restore();
}
function drawDioramaIsland(c,mission,offsetY=0){
  const pal=getScenePalette(mission.id),desert=mission.id==='hard',ice=mission.id==='boss';
  c.save();c.translate(0,offsetY);
  const ix=82,iy=228,iw=226,ih=110,depth=18,ir=16,outline='#20160e';
  c.fillStyle='#0000002e';c.beginPath();c.roundRect(ix+4,iy+14,iw,ih+depth,ir+2);c.fill();

  // Island base & top turf block with thick dark cartoon outline
  c.save();
  c.fillStyle=outline;c.beginPath();c.roundRect(ix-4.5,iy-4.5,iw+9,ih+depth+9,ir+3);c.fill();
  c.fillStyle=pal.cliff;c.beginPath();c.roundRect(ix,iy+12,iw,ih+depth-12,ir);c.fill();
  c.fillStyle=pal.cliffShadow;c.beginPath();c.roundRect(ix,iy+ih+depth-8,iw,8,ir);c.fill();
  c.fillStyle=pal.lip;c.beginPath();c.roundRect(ix,iy,iw,ih,ir);c.fill();
  c.fillStyle=pal.base;c.beginPath();c.roundRect(ix+5,iy+5,iw-10,ih-13,ir-3);c.fill();
  c.restore();

  // Tree & bush shadows on the island lawn
  c.fillStyle=pal.patch;
  c.beginPath();c.ellipse(208,248,40,13,0,0,Math.PI*2);c.fill();
  c.beginPath();c.ellipse(146,262,33,12,0,0,Math.PI*2);c.fill();

  // Trees / props planted on the back-left of the island
  if(desert){
    c.save();c.strokeStyle=outline;c.lineWidth=4.5;c.lineCap='round';c.lineJoin='round';
    c.fillStyle='#4f8932';
    c.beginPath();c.roundRect(192,148,30,96,15);c.fill();c.stroke();
    c.beginPath();c.roundRect(166,174,28,18,9);c.fill();c.stroke();
    c.beginPath();c.roundRect(166,158,18,32,9);c.fill();c.stroke();
    c.beginPath();c.roundRect(218,182,28,18,9);c.fill();c.stroke();
    c.beginPath();c.roundRect(228,164,18,34,9);c.fill();c.stroke();
    c.fillStyle='#67a646';c.beginPath();c.roundRect(198,154,10,82,5);c.fill();
    drawCartoonBlob(c,[[142,226,22],[124,234,16],[158,234,16]],'#a8743e',outline,4.5);
    c.restore();
  }else if(ice){
    c.save();
    c.fillStyle=outline;c.beginPath();c.roundRect(194,202,28,46,6);c.fill();
    c.fillStyle='#5c3a1e';c.beginPath();c.roundRect(198,205,20,40,4);c.fill();
    const treeCircles=[[208,152,27],[180,168,24],[236,168,24],[172,190,22],[244,190,22],[196,198,23],[222,198,23],[208,175,29]];
    drawCartoonBlob(c,treeCircles,'#3e6f8e',outline,4.8);
    drawCartoonBlob(c,[[208,148,23],[182,162,19],[234,162,19],[208,165,23]],'#d8eefc',outline,0);
    drawCartoonBlob(c,[[142,220,20],[126,232,16],[158,230,17],[142,206,16]],'#6294b5',outline,4.5);
    drawCartoonBlob(c,[[142,204,13],[128,224,11],[156,222,11]],'#e3f4ff',outline,0);
    c.restore();
  }else{
    c.save();
    // Tree trunk + root flare planted on the lawn
    c.fillStyle=outline;
    c.beginPath();c.moveTo(192,202);c.lineTo(181,246);c.lineTo(201,244);c.lineTo(208,249);c.lineTo(216,244);c.lineTo(234,246);c.lineTo(222,202);c.closePath();c.fill();
    c.fillStyle='#5b391c';
    c.beginPath();c.moveTo(197,204);c.lineTo(188,242);c.lineTo(202,240);c.lineTo(208,244);c.lineTo(215,240);c.lineTo(227,242);c.lineTo(217,204);c.closePath();c.fill();
    // Big tree crown
    const crown=[[208,150,25],[178,162,23],[236,162,23],[165,184,21],[247,184,21],[178,205,21],[234,203,21],[206,207,23],[208,178,33],[225,140,9],[254,165,8]];
    drawCartoonBlob(c,crown,'#43792b',outline,5);
    for(const [x,y,r] of [[176,203,17],[206,206,19],[234,201,17],[167,186,14],[245,186,14]]){
      artCircle(c,x,y,r,'#34611f');
    }
    for(const [x,y,r] of [[206,150,20],[180,162,17],[232,164,17],[204,176,24],[173,180,13]]){
      artCircle(c,x,y,r,'#559137');
    }
    c.fillStyle='#356320';
    c.beginPath();c.ellipse(208,164,7,5,0,0,Math.PI*2);c.fill();
    c.beginPath();c.ellipse(190,188,6,4.5,-.2,0,Math.PI*2);c.fill();
    c.beginPath();c.ellipse(228,178,8,5.5,.2,0,Math.PI*2);c.fill();

    // Left foreground cartoon bush
    const bush=[[146,208,17],[127,220,16],[165,220,16],[121,237,15],[169,237,15],[136,247,15],[156,247,15],[146,228,21]];
    drawCartoonBlob(c,bush,'#43792b',outline,4.8);
    for(const [x,y,r] of [[134,245,12],[156,245,12],[123,237,11],[167,237,11]])artCircle(c,x,y,r,'#34611f');
    for(const [x,y,r] of [[146,210,13],[129,220,12],[161,222,12],[146,228,16]])artCircle(c,x,y,r,'#559137');
    c.fillStyle='#356320';c.beginPath();c.ellipse(138,226,5,3.5,-.2,0,Math.PI*2);c.fill();
    c.restore();
  }

  // Grass tufts on the left side of the island
  for(const [tx,ty,blades] of [[106,274,3],[118,302,3],[138,308,4],[152,296,3],[132,318,4]]){
    drawGrassTuft(c,tx,ty,1.05,pal.tuftLight,blades);
  }

  // Right-side dirt burrow pit
  const px=238,py=304;
  c.fillStyle=desert?'#9c6430':ice?'#527896':'#a87043';
  c.beginPath();c.roundRect(px-46,py-16,92,32,16);c.fill();
  c.fillStyle=desert?'#70451e':ice?'#38566e':'#784d2b';
  c.beginPath();c.ellipse(px,py-1,34,8.5,0,0,Math.PI*2);c.fill();
  for(const gx of [px-24,px-8,px+10,px+26]){
    drawGrassTuft(c,gx,py+15,.85,pal.base,3);
  }

  // Graveyard tombstone cross + gift box + two cartoon office zombies (matching lobby_00_10s.jpg)
  c.save();c.strokeStyle=outline;c.lineWidth=3.6;c.lineJoin='round';c.lineCap='round';
  // Stone cross tombstone on the right
  c.fillStyle='#5c7893';
  c.beginPath();c.roundRect(256,258,34,14,4);c.fill();c.stroke();
  c.fillStyle='#8cb1cf';
  c.beginPath();c.roundRect(267,208,12,52,3);c.fill();c.stroke();
  c.beginPath();c.roundRect(255,221,36,11,3);c.fill();c.stroke();
  // Gift box at bottom-right corner of the island
  c.fillStyle='#4a5568';c.beginPath();c.roundRect(274,296,24,20,3);c.fill();c.stroke();
  c.fillStyle='#cbd5e0';c.fillRect(284,296,4,20);c.fillRect(274,304,24,4);

  // Back zombie (office shirt & tie zombie)
  const drawMiniZombie=(zx,zy,dressColor,hairColor,isGirl)=>{
    c.save();c.translate(zx,zy);
    c.fillStyle='#00000038';c.beginPath();c.ellipse(0,26,16,6,0,0,Math.PI*2);c.fill();
    c.fillStyle=dressColor;c.beginPath();c.roundRect(-12,4,24,19,5);c.fill();c.stroke();
    if(!isGirl){c.fillStyle='#e74c3c';c.fillRect(-2,6,4,11);}
    c.fillStyle='#78b833';c.beginPath();c.roundRect(-15,-18,30,24,8);c.fill();c.stroke();
    if(isGirl){
      c.fillStyle=hairColor;
      c.beginPath();c.arc(-16,-14,7,0,Math.PI*2);c.fill();c.stroke();
      c.beginPath();c.roundRect(-15,-21,30,9,4);c.fill();c.stroke();
    }else{
      c.fillStyle='#2d3436';c.beginPath();c.roundRect(-14,-21,28,7,3);c.fill();c.stroke();
    }
    for(const ex of [-6,6]){
      artCircle(c,ex,-6,4.5,outline);
      artCircle(c,ex,-6,3.2,'#fff');
      artCircle(c,ex,-6,1.3,outline);
    }
    c.fillStyle='#3b1e1e';c.beginPath();c.roundRect(-6,1,12,5,2);c.fill();c.stroke();
    c.restore();
  };
  drawMiniZombie(218,214,'#dfe6e9','#4a3525',false);
  drawMiniZombie(138,262,'#d63031','#b8621b',true);
  c.restore();
  c.restore();
}

function drawChapterSelectIsland(c,W,H,mission){
  c.clearRect(0,0,W,H);
  c.save();c.scale(W/300,H/270);
  c.translate(-45,-105);
  drawDioramaIsland(c,mission,0);
  c.restore();
}

function drawMissionIllustration(c,W,H,mission){
  c.save();c.scale(W/390,H/760);
  const sky=c.createLinearGradient(0,0,0,760);
  sky.addColorStop(0,'#1378c7');sky.addColorStop(.5,'#1d91e8');sky.addColorStop(1,'#116bb5');
  c.fillStyle=sky;c.fillRect(0,0,390,760);
  // Faint tilted cartoon Punko head watermarks in the sky-blue background (matching lobby_00_10s.jpg)
  c.save();c.fillStyle='rgba(255,255,255,0.06)';
  for(let r=0;r<6;r++){
    for(let col=0;col<4;col++){
      const wx=42+col*102+(r%2)*44,wy=70+r*118;
      c.save();c.translate(wx,wy);c.rotate(-.22);
      c.beginPath();
      c.roundRect(-22,-18,44,38,12);
      c.arc(-10,-22,6,0,Math.PI*2);
      c.arc(0,-25,7,0,Math.PI*2);
      c.arc(10,-22,6,0,Math.PI*2);
      c.fill();
      c.restore();
    }
  }
  c.restore();

  drawDioramaIsland(c,mission,82);
  c.restore();
}

const terrainCache=new Map();
function drawGroundTile(tx,ty){
  const variant=((tx*19+ty*31)%12+12)%12,key=currentMission+variant;
  let tile=terrainCache.get(key);
  if(!tile){
    tile=document.createElement('canvas');tile.width=160;tile.height=160;
    const c=tile.getContext('2d');c.scale(2,2);
    const pal=getScenePalette(currentMission);
    c.fillStyle=pal.base;c.fillRect(0,0,80,80);
    const x1=16+(variant*23)%48,y1=18+(variant*37)%46;
    drawGrassTuft(c,x1,y1,.9,variant%2===0?pal.tuftLight:pal.tuftDark,3+(variant%2));
    if(variant%3!==1){
      const x2=18+((variant*41+29)%46),y2=20+((variant*17+33)%44);
      if(Math.hypot(x2-x1,y2-y1)>22){
        drawGrassTuft(c,x2,y2,.82,variant%2===0?pal.tuftDark:pal.tuftLight,3);
      }
    }
    terrainCache.set(key,tile);
  }
  ctx.drawImage(tile,tx*80,ty*80,80.2,80.2);
}
function drawSceneryProp(d){
  const pal=getScenePalette(currentMission);
  const hash=Math.abs(Math.imul(Math.round(d.x),374761393)^Math.imul(Math.round(d.y),668265263))>>>0;
  const slot=hash%10;
  if(slot<3){
    const w=66+(hash%66),h=20+((hash>>>4)%12);
    drawLawnPatch(ctx,d.x,d.y,w,h,pal,hash>>>8);
  }else if(slot<7){
    const scale=.85+((hash>>>6)%4)*.1;
    const color=(hash&1)?pal.tuftLight:pal.tuftDark;
    drawGrassTuft(ctx,d.x,d.y,scale,color,3+((hash>>>3)&1));
  }
}

const PLAYER_VISUAL_SCALE=2.6;
const creatureCache=new Map();
function creatureSprite(e){
  const kind=e.isBoss?(e.isReaper?'reaper':e.bossTier==='mini'?'miniboss':'boss'):e.typeId;
  const key=kind+'_'+(e.isElite?'elite':'norm');
  if(creatureCache.has(key))return creatureCache.get(key);
  const sprite=document.createElement('canvas');sprite.width=320;sprite.height=320;
  const c=sprite.getContext('2d');c.scale(3.6,3.6);c.translate(44,48);
  const ink='#321f32',gold='#ffbb32',ivory='#fff5c7',green='#7ac534',choc='#87422c',tau=Math.PI*2;
  c.lineJoin=c.lineCap='round';
  const draw=(v,w=2.6)=>{if(v){c.fillStyle=v;c.fill()}if(w){c.strokeStyle=ink;c.lineWidth=w;c.stroke()}};
  function oval(x,y,w,h,v,s){c.beginPath();c.ellipse(x,y,w,h,0,0,tau);draw(v,s)}
  function poly(v,...p){c.beginPath();for(let k=0;k<p.length;k+=2)c.lineTo(p[k],p[k+1]);c.closePath();draw(v)}
  function line(v,w,...p){c.beginPath();for(let k=0;k<p.length;k+=2)c.lineTo(p[k],p[k+1]);c.strokeStyle=v;c.lineWidth=w;c.stroke()}
  function at(x,y,r,fn){c.save();c.translate(x,y);c.rotate(r);fn();c.restore()}
  function leaf(x,y,r,v=green){at(x,y,r,()=>{c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-14,-7,-2,-18);c.quadraticCurveTo(10,-10,0,0);draw(v)})}

  // Palette per monster species, matching the Lemon Alchemist (果蔬远征队) art style
  const palettes={
    bat:      {head:'#7441a3',suit:'#483450',collar:'#e84870'},
    batswarm: {head:'#8c4be0',suit:'#3d294a',collar:'#ff5c8a'},
    ghost:    {head:'#91dfd0',suit:'#3b5366',collar:'#5ce6d8'},
    zombie:   {head:'#b979a1',suit:'#4a354f',collar:'#e84870'},
    skeleton: {head:'#e8e0c5',suit:'#464e66',collar:'#70a1ff'},
    wolf:     {head:'#95375c',suit:'#522b3d',collar:'#ff6b6b'},
    witch:    {head:'#605297',suit:'#372b54',collar:'#b679fd'},
    dragon:   {head:'#ef4231',suit:'#6b2430',collar:'#ff9f1a'},
    armor:    {head:'#e67e22',suit:'#4a5568',collar:'#f9ca24'},
    flower:   {head:'#c44d88',suit:'#3c5e3b',collar:'#7bed9f'},
    medusa:   {head:'#8c4cc4',suit:'#382b4d',collar:'#55efc4'},
    miniboss: {head:'#c93b5b',suit:'#59253a',collar:'#ffbb32'},
    boss:     {head:'#584574',suit:'#3c2747',collar:'#e84870'},
    reaper:   {head:'#2d253b',suit:'#1a1624',collar:'#ff3366'},
  };
  const pal=palettes[kind]||palettes.zombie;
  const a=pal.head, isBoss=kind==='boss'||kind==='reaper', isMini=kind==='miniboss';

  // Back wings for boss / bat / dragon / reaper
  if(isBoss||isMini){
    for(let z of [-1,1])at(z*13,-6,z*.25,()=>{
      c.scale(z,1);
      poly(kind==='reaper'?'#3b1d4a':'#a5466d',0,9,1,-12,15,-25,13,-11,28,-17,22,-3,31,-5,24,9,12,15);
      poly(gold,4,8,15,-6,14,4,23,4,18,11);
    });
  }else if(kind==='bat'||kind==='batswarm'||kind==='dragon'){
    for(let z of [-1,1])at(z*17,-3,z*.12,()=>{
      c.scale(z,1);
      poly(kind==='dragon'?'#a82820':'#5e325d',0,3,10,-14,27,-18,22,-7,26,2,14,1,11,10,4,7);
      line(kind==='dragon'?'#ffab32':'#f06781',2,5,1,17,-8);
    });
  }

  // Feet
  for(let z of [-1,1])at(11*z,26,z*.16,()=>oval(0,0,7,4.6,choc));
  // Tunic / Robe + Belt + Collar
  poly(pal.suit,-15,4,12,4,19,21,9,25,-16,24,-24,21);
  line(ink,4,-13,19,13,19);oval(1,19,4,3.4,gold,1.7);
  poly(pal.collar,-18,7,18,7,4,17);

  // Arms & Weapons
  function arm(z){
    at(z*22,12,z*.16,()=>{
      if(z===1||isBoss||kind==='medusa'){
        if(kind==='zombie'||kind==='bat'||kind==='batswarm'){
          // Battle axe
          line(ink,6,0,-22,0,8);line(choc,2,0,-22,0,8);
          c.scale(z,1);poly('#d2e8ed',-3,-22,8,-27,12,-11,0,-13,-4,-12);line(ivory,2,7,-23,9,-14);
        }else if(kind==='armor'||kind==='skeleton'){
          if(z===1){
            // Heavy shield with cross emblem
            poly(gold,-13,-11,0,-16,13,-11,11,4,0,14,-11,4);
            poly(kind==='armor'?choc:'#488ad1',-9,-8,0,-12,9,-8,7,2,0,10,-7,2);
            line(ivory,3,0,-7,0,5);line(ivory,3,-4,-3,4,-3);
            return;
          }
        }else if(isBoss||isMini||kind==='medusa'){
          // Greatsword / Twin blades
          const y=isBoss?-30:-24;
          line(ink,5,0,-15,0,7);
          poly(isBoss?'#fe6084':isMini?'#ffbb32':'#a3ff78',-5,-11,0,y,5,-11,0,-6);
          line(gold,3,-5,-6,5,-6);
        }else if(kind==='witch'||kind==='dragon'||kind==='flower'||kind==='ghost'){
          if(z===1){
            // Magic staff
            line(ink,6,0,-20,0,7);line('#dc863b',2.5,0,-20,0,7);
            if(kind==='witch')oval(0,-22,8,9,'#bbff56');
            else if(kind==='dragon'){poly('#ff5727',0,-14,-8,-19,-6,-28,-3,-24,1,-35,8,-22,6,-16);oval(1,-20,3,5,gold,0);}
            else if(kind==='flower'){leaf(0,-15,-.6,'#62bf56');leaf(0,-15,.8,'#7ac534');}
            else poly('#70eaff',0,-32,8,-22,0,-12,-8,-22);
          }
        }
      }
      oval(0,0,kind==='wolf'?9.5:5.5,kind==='wolf'?9.5:5.4,a);
    });
  }
  arm(-1);

  // Head & Species Features
  at(0,-7,0,()=>{
    if(kind==='armor'||isBoss)line(ink,7,0,-14,2,-24,6,-26);
    if(kind==='wolf'||isMini||isBoss){
      for(let z of [-1,1])poly(ivory,13*z,-9,27*z,-23,24*z,-4,14*z,2);
    }
    if(kind==='skeleton'||kind==='ghost'){
      poly(a,-17,-7,-5,-20,-2,-27,4,-23,7,-17,18,-6);
    }
    if(kind==='dragon'){
      poly(a,-16,6,-30,-7,-28,-23,-20,-15,-7,-14);
    }
    oval(0,0,kind==='armor'?25:23,kind==='medusa'?22:19,a);
    // Signature lower-right crescent face shadow
    c.beginPath();c.moveTo(-21,4);c.quadraticCurveTo(2,22,22,-2);c.quadraticCurveTo(19,19,0,18);c.quadraticCurveTo(-16,17,-21,4);draw('#480a382b',0);

    if(kind==='armor'){
      for(let z of [-1,1]){c.beginPath();c.moveTo(z*8,-17);c.quadraticCurveTo(z*18,-10,z*17,3);c.strokeStyle='#b85614';c.lineWidth=3;c.stroke();}
    }
    if(kind==='medusa'){
      for(let z of [-1,0,1])at(0,-20,z*1.25,()=>{c.scale(.85,z?.98:.68);leaf(0,0,0,z?'#62bf56':'#3d8c40')});
      poly(ink,-19,8,2,12,19,8,9,18,-8,17);
    }
    if(kind==='flower'){
      for(let x of [-16,-5,8,18])oval(x,-13+Math.abs(x)*.24,10,9,'#e0569b',2.4);
    }
    if(kind==='zombie'||kind==='witch'){
      c.beginPath();c.moveTo(-26,-6);c.bezierCurveTo(-23,-37,19,-40,26,-6);c.quadraticCurveTo(0,0,-26,-6);
      draw(kind==='zombie'?'#cc3861':'#3a2657');
      oval(-8,-16,6,5,ivory,0);oval(10,-12,4,4,ivory,0);
    }
    if(kind==='dragon'){
      poly('#773060',-24,-10,-10,-31,3,-29,15,-14,23,-8);
      line(ink,5,-25,-10,22,-8);line(gold,4,-17,-16,13,-15);
    }
    if(kind==='wolf'||isMini||isBoss){
      poly(isBoss?gold:'#d94465',-16,-14,-19,-26,-7,-22,0,-32,8,-22,19,-26,16,-14);
    }
    if(isBoss){
      poly(gold,-20,-13,-24,-29,-10,-21,0,-37,10,-21,24,-29,20,-13);
      poly('#ff3366',0,-28,5,-20,0,-14,-5,-20);
      poly(ivory,-14,9,-7,10,-10,16);poly(ivory,14,9,7,10,10,16);
    }
    if(kind!=='flower')oval(-14,-7,3.3,2,'#ffffff70',0);

    // Fierce glowing yellow eyes & slanted brows
    for(let z of [-1,1]){
      const x=2+z*8,y=2;
      oval(x,y,3.5,5.8,kind==='reaper'?'#ff3b5c':'#fcec62',2.2);
      line(ink,3.2,x-z*4,y-4,x+z*5,y-8);
    }
    if(kind!=='medusa')line(ink,1.9,-1,9,2,7,5,9);
  });
  arm(1);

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
  const size=playerHeight*(e.isBoss?(e.bossTier==='mini'?2.1:3.0):e.isElite?1.5:1.08);
  const scale=size/Math.max(art.width,art.height);
  return {width:art.width*scale,height:art.height*scale};
}
function drawCreature(e){
  if(!e.alive)return;
  const art=creatureSprite(e),size=creatureVisualSize(e,art);
  ctx.save();ctx.translate(e.x,e.y);
  const phase=shockRingTime*7+(e.breathOffset||0),halfWidth=size.width/2,feet=size.height*.44;
  ctx.fillStyle='#07131c55';ctx.beginPath();ctx.ellipse(0,feet,halfWidth*.85,Math.max(3,size.height*.12),0,0,Math.PI*2);ctx.fill();
  if(e.isElite||e.isBoss){
    ctx.strokeStyle=e.isBoss?'#ffbb3288':'#b679fd88';ctx.lineWidth=1.8;
    ctx.beginPath();ctx.ellipse(0,feet,halfWidth*1.12,size.height*.2,0,0,Math.PI*2);ctx.stroke();
  }
  ctx.save();
  ctx.translate(0,-Math.abs(Math.sin(phase))*1.6);
  ctx.rotate(Math.sin(phase)*.05);
  if(player.x<e.x)ctx.scale(-1,1);
  if(e.flashTimer>0){ctx.scale(1.12,.88);ctx.filter='brightness(1.9)';}
  ctx.drawImage(art.image,art.x,art.y,art.width,art.height,-halfWidth,-size.height/2,size.width,size.height);
  ctx.restore();
  const barY=-size.height/2-9;
  if(e.hp<e.maxHp||e.isBoss||e.isElite){
    const width=Math.max(26,size.width*.95),bh=e.isBoss?5:3.5,pct=clamp(e.hp/e.maxHp,0,1);
    ctx.fillStyle='#181c24';ctx.fillRect(-width/2,barY,width,bh);
    ctx.fillStyle=e.isBoss?'#ff4757':e.isElite?'#ffa502':'#ff6b6b';ctx.fillRect(-width/2,barY,width*pct,bh);
    ctx.strokeStyle='#14171f';ctx.lineWidth=1.2;ctx.strokeRect(-width/2,barY,width,bh);
  }
  if(e.isElite||e.isBoss){
    ctx.font='bold 9px sans-serif';ctx.textAlign='center';
    const label=e.isBoss?(e.isReaper?'终末死神':e.chapterBoss?e.name:'黑棘榴莲王'):e.name;
    ctx.strokeStyle='#14171f';ctx.lineWidth=2.5;ctx.strokeText(label,0,barY-4);
    ctx.fillStyle='#ffe46b';ctx.fillText(label,0,barY-4);
  }
  ctx.restore();
}
function drawPlayerGround(){
  if(feedback.dashTime>0){
    ctx.strokeStyle='#ffffffaa';ctx.lineWidth=1.4;
    ctx.beginPath();ctx.ellipse(0,3,15,8,0,0,Math.PI*2);ctx.stroke();
  }
}
function drawLemonAlchemist(c,state=0,t=0){
  const a='#ffdb33',f='#e6ed38',ink='#321f32',gold='#ffbb32',ivory='#fff5c7',green='#7ac534',choc='#87422c',tau=Math.PI*2;
  const draw=(v,w=2.6)=>{if(v){c.fillStyle=v;c.fill()}if(w){c.strokeStyle=ink;c.lineWidth=w;c.stroke()}};
  function oval(x,y,w,h,v,s){c.beginPath();c.ellipse(x,y,w,h,0,0,tau);draw(v,s)}
  function poly(v,...p){c.beginPath();for(let k=0;k<p.length;k+=2)c.lineTo(p[k],p[k+1]);c.closePath();draw(v)}
  function line(v,w,...p){c.beginPath();for(let k=0;k<p.length;k+=2)c.lineTo(p[k],p[k+1]);c.strokeStyle=v;c.lineWidth=w;c.stroke()}
  function at(x,y,r,fn){c.save();c.translate(x,y);c.rotate(r);fn();c.restore()}
  function leaf(x,y,r,v=green){at(x,y,r,()=>{c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-14,-7,-2,-18);c.quadraticCurveTo(10,-10,0,0);draw(v)})}
  const I=state===0,A=state===1,H=state===2,Z=state===3,b=Math.sin(t*tau),s=Math.sin(Math.PI*t),hit=H?s:0,d=Z?t:0,k=A?Math.sin(Math.PI*Math.min(1,t*1.5)):0,j=A?Math.sin(Math.PI*t*2):0;
  c.save();c.lineJoin=c.lineCap='round';
  c.translate(4*k-hit*7,31-((I?b*1.5:0)+k*5+hit*3+(Z?s*10:0)));
  c.rotate(.12*k-.35*hit-1.42*d);
  c.scale(1-.72*d+.07*hit,1-.78*d-.12*hit);
  c.translate(0,-31);
  for(let z of [-1,1])at(11*z,26,z*(.16+.4*k),()=>oval(0,-z*3*k,7,4.6,choc));
  poly('#fff7ce',-15,4,12,4,19,21,9,25,-16,24,-24,21);
  line(ink,4,-13,19,13,19);oval(1,19,4,3.4,gold,1.7);
  poly(ivory,-18,7,18,7,4,17);
  function arm(z){
    at(z*(22+3*k),12-5*k+z*j*5,z*(.16+.8*k-.55*j+.03*b+.4*hit),()=>{
      if(z===1){
        oval(1,-6,9,10,'#cdf7fa');oval(1,-4,6,5,'#df65de',0);
        line(ink,8,1,-15,1,-19);line(choc,5,1,-16,1,-19);
      }
      oval(0,0,5.5,5.4,'#ffe1aa');
    });
  }
  arm(-1);
  at(0,-7+(I?b:0)-2*hit,.09*j+.025*b,()=>{
    oval(0,0,23,19,a);
    c.beginPath();c.moveTo(-21,4);c.quadraticCurveTo(2,22,22,-2);c.quadraticCurveTo(19,19,0,18);c.quadraticCurveTo(-16,17,-21,4);draw('#480a382b',0);
    for(let z of [-1,0,1])at(0,-16,z*1.25+.13*b,()=>{c.scale(.85,z?.98:.68);leaf(0,0,0,z?green:'#54983b')});
    for(let z of [-1,1])oval(z*9,1,8.5,10,'#b9eff6');
    for(let z of [-1,1]){
      let x=2+z*8,y=2;
      if(Z||H){line(ink,2.6,x+z*3,y-3,x-z*2,y,x+z*3,y+3);}
      else if(I&&t>.89)line(ink,2.5,x-3,y,x+3,y);
      else oval(x,y,3.5,5.8,ink,0);
      if(A)line(ink,3.2,x-z*4,y-4,x+z*5,y-8);
    }
    if(A||H)oval(2,9,3,3,ink,0);else line(ink,1.9,-1,9,2,11,5,9);
  });
  arm(1);
  c.restore();
  if(A){
    c.save();c.lineJoin=c.lineCap='round';
    c.globalAlpha*=Math.min(1,5*t,3*(1-t));
    const r=22+20*t;
    for(let n=0;n<6;n++)at(0,0,n*tau/6+t,()=>{
      oval(r,0,n%2?3:6,n%2?3:6,f,0);oval(r-1,-1,2,2,ivory,0);
    });
    c.restore();
  }
  if(H){
    c.save();c.lineJoin=c.lineCap='round';c.globalAlpha*=s;
    for(let u of [-1,1])line('#fff4a0',4,18*u,-14,32*u,-25);
    c.restore();
  }
}
function drawCombatWorldFX(){
  for(const trail of feedback.trails){ctx.globalAlpha=trail.life/.22*.35;ctx.fillStyle='#e5ffcf';ctx.beginPath();ctx.ellipse(trail.x,trail.y-8,10,16,0,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
  for(const impact of feedback.impacts){
    const t=impact.life/.16;ctx.globalAlpha=t;ctx.strokeStyle='#fff9de';ctx.lineWidth=1.6;
    for(let i=0;i<4;i++){const a=i*Math.PI/2+.4,inner=3+(1-t)*6,outer=inner+4*t;ctx.beginPath();ctx.moveTo(impact.x+Math.cos(a)*inner,impact.y+Math.sin(a)*inner);ctx.lineTo(impact.x+Math.cos(a)*outer,impact.y+Math.sin(a)*outer);ctx.stroke();}
  }ctx.globalAlpha=1;
  for(const f of feedback.floaters){
    ctx.save();ctx.translate(f.x,f.y);ctx.scale(1/camZoom,1/camZoom);ctx.globalAlpha=Math.min(1,f.life*4);
    ctx.textAlign='center';ctx.textBaseline='bottom';ctx.font='bold 10px sans-serif';ctx.lineWidth=2.5;ctx.strokeStyle='#10202bd9';ctx.strokeText(f.text,0,0);ctx.fillStyle=f.color;ctx.fillText(f.text,0,0);ctx.restore();
  }
}
function drawCombatScreenFX(){
  if(feedback.hurt>0||player.hp/player.maxHp<.25){
    const alpha=Math.max(feedback.hurt*.75,player.hp/player.maxHp<.25?.12:0);
    const hurt=ctx.createRadialGradient(CW/2,CH/2,145,CW/2,CH/2,450);hurt.addColorStop(0,'#e5637900');hurt.addColorStop(1,`rgba(229,99,121,${alpha})`);ctx.fillStyle=hurt;ctx.fillRect(0,0,CW,CH);
  }
}

function drawTacticalRadar(){}
