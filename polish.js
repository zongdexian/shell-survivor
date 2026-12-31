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
  const dash=document.getElementById('dashBtn');
  dash.addEventListener('pointerdown',event=>{event.preventDefault();event.stopPropagation();tryDash();});
  dash.addEventListener('click',event=>{if(event.detail===0)tryDash();});
  function suspend(){clearControls();if(gState==='play')togglePause();Audio.pauseBGM();}
  window.addEventListener('blur',suspend);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});
  window.addEventListener('resize',()=>{clearControls();configureBattleCanvas();});
  document.getElementById('controlHint').textContent=matchMedia('(pointer:fine)').matches?'WASD 移动 · 空格冲刺 · Esc 暂停':'拖动空白处移动 · 另一只手点击冲刺';
}

function drawCombatScreenFX(){
  if(feedback.hurt>0||player.hp/player.maxHp<.25){
    const alpha=Math.max(feedback.hurt*.75,player.hp/player.maxHp<.25?.12:0);
    const hurt=ctx.createRadialGradient(CW/2,CH/2,145,CW/2,CH/2,450);hurt.addColorStop(0,'#e5637900');hurt.addColorStop(1,`rgba(229,99,121,${alpha})`);ctx.fillStyle=hurt;ctx.fillRect(0,0,CW,CH);
  }
}
