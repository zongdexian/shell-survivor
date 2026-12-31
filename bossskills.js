'use strict';

// Signature boss attacks. Every hazard is announced on the ground before it can hurt the player.
const BossSkills=(()=>{
  const TAU=Math.PI*2,REACH=430;
  let hazards=[];
  const rand=(a,b)=>a+Math.random()*(b-a);
  const aim=e=>Math.atan2(player.y-e.y,player.x-e.x);
  // Capped so that no single hit can take more than about a third of the health bar.
  const power=(e,scale)=>Math.min(e.dmg*scale,player.maxHp*.35);

  // ── Hazards ──
  // delay: wait before the warning · warn: warning time · hold: how long the area stays dangerous afterwards
  function add(e,hazard){hazards.push({owner:e,age:0,delay:0,warn:.8,hold:0,style:'rune',...hazard,dmg:power(e,hazard.dmg||2)});}
  const circle=(e,x,y,r,o)=>add(e,{kind:'circle',x,y,r,...o});
  const lane=(e,x,y,angle,length,width,o)=>add(e,{kind:'lane',x,y,angle,length,width,...o});
  const wave=(e,o)=>add(e,{kind:'wave',x:e.x,y:e.y,r:14,speed:185,reach:380,hold:9,gap:.32,gaps:gaps(3),...o});
  function gaps(n){const start=rand(0,TAU);return Array.from({length:n},(_,i)=>start+i/n*TAU);}
  function shoot(e,angle,speed,look,r=6){
    if(bullets.length>=MAX_BULLETS)return;
    bullets.push({x:e.x,y:e.y,ox:e.x,oy:e.y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,r,color:'#ff4766',damage:power(e,1.2),range:560,traveled:0,
      owner:'enemy',look,aoe:0,pierce:1,hit:new Set(),trail:[],isLaser:false,isGrenade:false,isBouncer:false,bounceLeft:0,isBoomerang:false,isAxe:false,spinAngle:0});
  }
  function burst(e,n,speed,look,offset=0){for(let i=0;i<n;i++)shoot(e,i/n*TAU+offset,speed,look);}
  function fan(e,n,spread,speed,look){const a=aim(e);for(let i=0;i<n;i++)shoot(e,a+(i/(n-1)-.5)*spread,speed,look);}

  function safeAngle(h,angle){return h.gaps.some(g=>{let d=Math.abs(angle-g)%TAU;if(d>Math.PI)d=TAU-d;return d<h.gap;});}
  function touches(h){
    const dx=player.x-h.x,dy=player.y-h.y,body=player.r*.55;
    if(h.kind==='circle')return Math.hypot(dx,dy)<h.r+body;
    if(h.kind==='wave')return Math.abs(Math.hypot(dx,dy)-h.r)<9+body&&!safeAngle(h,Math.atan2(dy,dx));
    const along=dx*Math.cos(h.angle)+dy*Math.sin(h.angle),across=-dx*Math.sin(h.angle)+dy*Math.cos(h.angle);
    return along>-body&&along<h.length+body&&Math.abs(across)<h.width/2+body;
  }
  function update(dt){
    for(let i=hazards.length-1;i>=0;i--){
      if(gState!=='play')return;
      const h=hazards[i];
      if(!h.owner.alive){hazards.splice(i,1);continue;}
      h.age+=dt;
      const t=h.age-h.delay-h.warn;
      if(h.follow){h.x=h.owner.x;h.y=h.owner.y;}
      if(h.track&&h.age>=h.delay){h.track=false;h.x=player.x;h.y=player.y;}
      if(t<0)continue;
      if(!h.fired){
        h.fired=true;
        if(!h.marker){PixelBattle.impact(h);if(touches(h)&&h.kind!=='wave')hurtPlayer(h.dmg);}
      }
      if(h.hold){
        if(h.kind==='wave')h.r+=h.speed*dt;
        if(h.spin)h.angle+=h.spin*dt;
        if(t>.12&&touches(h))hurtPlayer(h.kind==='circle'?h.dmg*.5:h.dmg);
      }
      if(t>=h.hold||h.kind==='wave'&&h.r>h.reach)hazards.splice(i,1);
    }
  }

  // ── Movement attacks ──
  function charge(e,o={}){
    const angle=aim(e),length=Math.min(400,Math.max(230,Math.hypot(player.x-e.x,player.y-e.y)+110)),warn=o.warn||.75;
    lane(e,e.x,e.y,angle,length,e.r*2+12,{warn,marker:true});
    e.cast.move={from:e.cast.t+warn,angle,left:length,speed:640,style:o.style};
  }
  function leap(e,warn,r,after){
    const x=player.x,y=player.y;
    circle(e,x,y,r,{warn,style:'ice',dmg:2.6});
    e.cast.jump={from:e.cast.t+.12,to:e.cast.t+warn,x0:e.x,y0:e.y,x,y,after};
  }
  function advance(e,dt){
    const c=e.cast,m=c.move,j=c.jump;
    if(m&&c.t>=m.from&&m.left>0){
      const step=Math.min(m.left,m.speed*dt);m.left-=step;e.x+=Math.cos(m.angle)*step;e.y+=Math.sin(m.angle)*step;
      m.trail=(m.trail||0)-dt;if(m.trail<=0){m.trail=.055;PixelBattle.afterimage(e);}
      if(Math.hypot(player.x-e.x,player.y-e.y)<e.r+player.r+8)hurtPlayer(power(e,2.4));
      if(m.left<=0)PixelBattle.impact({kind:'circle',x:e.x,y:e.y,r:e.r+16,style:m.style||'slam'});
    }
    e.hop=0;
    if(j&&c.t>=j.from){
      const t=Math.min(1,(c.t-j.from)/(j.to-j.from));e.x=j.x0+(j.x-j.x0)*t;e.y=j.y0+(j.y-j.y0)*t;e.hop=Math.sin(t*Math.PI)*110;
      if(t>=1){c.jump=null;e.hop=0;j.after?.();}
    }
  }

  // ── Skill lists ──
  // events: [seconds after the cast starts, action]. The third skill of a boss unlocks once it is enraged.
  const repeat=(n,start,gap,fn)=>Array.from({length:n},(_,i)=>[start+i*gap,()=>fn(i)]);
  const KITS={
    treant:[
      {name:'荆棘突刺',time:1.7,events:(e,rage)=>[[0,()=>{const a=aim(e);for(const side of rage?[-.42,0,.42]:[0])for(let i=1;i<8;i++)circle(e,e.x+Math.cos(a+side)*i*47,e.y+Math.sin(a+side)*i*47,25,{warn:.65,delay:i*.09,style:'thorn'});}]]},
      {name:'落叶回旋',time:1.3,events:(e,rage)=>repeat(rage?3:2,.5,.35,i=>burst(e,12,125,'leaf',i*.26))},
    ],
    dusk:[
      {name:'暗影突袭',time:1.6,long:2.9,events:(e,rage)=>[[0,()=>charge(e,{style:'shadow'})],...(rage?[[1.4,()=>charge(e,{warn:.6,style:'shadow'})]]:[])]},
      {name:'血翼蝠群',time:1.2,events:(e,rage)=>repeat(rage?2:1,.5,.4,()=>fan(e,7,1.5,150,'bat'))},
    ],
    stag:[
      {name:'万木震地',time:1.5,events:(e,rage)=>[[0,()=>{wave(e,{warn:.85,style:'thorn'});if(rage)wave(e,{warn:.85,delay:.9,style:'thorn'});}]]},
      {name:'荆棘牢笼',time:1.9,events:(e,rage)=>[[0,()=>{const x=player.x,y=player.y,n=rage?9:8;for(let i=0;i<n;i++)circle(e,x+Math.cos(i/n*TAU)*96,y+Math.sin(i/n*TAU)*96,24,{warn:.75,style:'thorn'});circle(e,x,y,58,{warn:.9,delay:.85,style:'thorn',dmg:2.6});}]]},
      {name:'自然怒涛',time:2.6,rage:true,events:e=>repeat(22,.6,.085,i=>{for(const k of [0,1,2])shoot(e,i*.24+k/3*TAU,140,'leaf');})},
    ],
    warden:[
      {name:'巨拳轰地',time:1.7,events:(e,rage)=>[[0,()=>{const x=player.x,y=player.y;circle(e,x,y,60,{warn:.95,style:'slam',dmg:2.6});for(let i=0;i<(rage?8:4);i++)lane(e,x,y,i/(rage?8:4)*TAU+.4,200,24,{warn:.6,delay:.85,style:'rune'});}]]},
      {name:'符文射线',time:1.5,events:(e,rage)=>[[0,()=>{const a=aim(e);for(const k of rage?[-.8,-.4,0,.4,.8]:[-.45,0,.45])lane(e,e.x,e.y,a+k,440,30,{warn:.9,style:'rune'});}]]},
    ],
    watcher:[
      {name:'凝视射线',time:3.3,events:(e,rage)=>[[0,()=>{const dir=Math.random()<.5?1:-1,a=aim(e)-dir*.95;for(const k of rage?[0,Math.PI]:[0])lane(e,e.x,e.y,a+k,470,24,{warn:.95,hold:2.1,spin:dir*.92,follow:true,style:'void'});}]]},
      {name:'虚空侵蚀',time:1.4,events:(e,rage)=>[[0,()=>{for(let i=0;i<(rage?8:5);i++){const a=rand(0,TAU),d=i?rand(60,150):0;circle(e,player.x+Math.cos(a)*d,player.y+Math.sin(a)*d,38,{warn:.95,delay:i*.12,hold:2.8,style:'void',dmg:1.6});}}]]},
      {name:'瞳孔风暴',time:2.2,rage:true,events:e=>repeat(4,.6,.35,i=>burst(e,14,130,'eye',i*.22))},
    ],
    scorpion:[
      {name:'剧毒甩尾',time:1.4,events:(e,rage)=>[[0,()=>{for(let i=0;i<(rage?6:4);i++){const a=rand(0,TAU),d=i?rand(65,135):0;circle(e,player.x+Math.cos(a)*d,player.y+Math.sin(a)*d,42,{warn:.9,delay:i*.14,hold:3.4,style:'poison',dmg:1.6});}}]]},
      {name:'巨钳冲锋',time:1.6,long:2.9,events:(e,rage)=>[[0,()=>charge(e)],...(rage?[[1.4,()=>charge(e,{warn:.6})]]:[])]},
      {name:'黄沙毒刺',time:1.7,rage:true,events:e=>repeat(3,.5,.35,()=>fan(e,8,1.3,165,'sting'))},
    ],
    pharaoh:[
      {name:'烈日坠落',time:2,events:(e,rage)=>[[0,()=>{const x=player.x,y=player.y;circle(e,x,y,88,{warn:1.45,style:'sun',dmg:3});if(rage)wave(e,{x,y,warn:.01,delay:1.45,r:88,reach:330,gaps:gaps(4),style:'sun'});}]]},
      {name:'圣光审判',time:2.3,events:(e,rage)=>[[0,()=>{const x=player.x,y=player.y;for(let i=-3;i<=3;i++){lane(e,x+i*62,y-380,Math.PI/2,760,36,{warn:.9,delay:Math.abs(i)%2?.75:0,style:'light'});if(rage)lane(e,x-380,y+i*62,0,760,36,{warn:.9,delay:Math.abs(i)%2?1.8:2.6,style:'light'});}}]]},
      {name:'烈阳光轮',time:2.2,rage:true,events:e=>repeat(16,.6,.09,i=>{for(const k of [0,1,2,3])shoot(e,-i*.2+k/4*TAU,145,'spark');})},
    ],
    yeti:[
      {name:'冰川重锤',time:1.7,long:3.1,events:(e,rage)=>[[0,()=>leap(e,1,70,()=>wave(e,{warn:.05,reach:300,style:'ice'}))],...(rage?[[1.5,()=>leap(e,.9,70)]]:[])]},
      {name:'冰锥齐射',time:1.4,events:(e,rage)=>repeat(rage?3:2,.55,.32,()=>fan(e,9,1.7,155,'ice'))},
    ],
    empress:[
      {name:'极寒冰锥',time:2,events:(e,rage)=>[[0,()=>{for(let i=0;i<(rage?15:10);i++){const a=rand(0,TAU),d=i%4?rand(40,160):0;add(e,{kind:'circle',x:player.x+Math.cos(a)*d,y:player.y+Math.sin(a)*d,r:29,warn:.8,delay:i*.13,style:'ice',track:i%4===0});}}]]},
      {name:'冰霜新星',time:1.8,events:(e,rage)=>repeat(rage?4:3,.55,.34,i=>burst(e,14,128,'ice',i*.22))},
      {name:'绝对零度',time:2.4,rage:true,events:e=>[[0,()=>{circle(e,e.x,e.y,155,{warn:1.5,style:'ice',dmg:3});wave(e,{warn:.01,delay:1.5,r:155,reach:400,gaps:gaps(4),style:'ice'});}]]},
    ],
    reaper:[
      {name:'灵魂收割',time:1.5,events:e=>[[0,()=>{const a=aim(e);for(const k of [-.7,-.35,0,.35,.7])lane(e,e.x,e.y,a+k,420,30,{warn:.85,style:'void'});}]]},
      {name:'死亡回响',time:1.4,events:e=>[[0,()=>{for(const delay of [0,.8])wave(e,{warn:.8,delay,style:'void'});}]]},
    ],
  };

  // Returns true while the boss is busy casting; normal movement and basic shots pause meanwhile.
  function act(e,dt){
    const kit=KITS[e.look]||(e.isReaper?KITS.reaper:null);if(!kit)return false;
    const s=e.skills||(e.skills={wait:2.2,next:0});
    if(!s.rage&&e.hp<e.maxHp*.5){
      s.rage=true;s.wait=Math.min(s.wait,.8);PixelBattle.enrage(e);spawnDmgText(e.x,e.y-60,'狂暴','#ff8a6a');kickCamera(4);
    }
    const c=e.cast;
    if(c){
      c.t+=dt;while(c.events.length&&c.events[0][0]<=c.t)c.events.shift()[1]();
      advance(e,dt);
      if(c.t>=c.time){e.cast=null;e.hop=0;s.wait=(e.bossTier==='mini'?3.6:3)*(s.rage?.72:1);}
      return true;
    }
    s.wait-=dt;
    if(s.wait>0||Math.hypot(player.x-e.x,player.y-e.y)>REACH)return false;
    const usable=kit.filter(k=>!k.rage||s.rage),skill=usable[s.next++%usable.length];
    e.cast={name:skill.name,t:0,time:s.rage&&skill.long||skill.time,events:[]};
    e.cast.events=skill.events(e,!!s.rage).sort((a,b)=>a[0]-b[0]);
    Audio.bossWarn();
    return true;
  }
  function reset(){hazards=[];}
  return {act,update,reset,safeAngle,list:()=>hazards,names:id=>KITS[id].map(k=>k.name)};
})();
