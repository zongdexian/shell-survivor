'use strict';

// Treasure chests: stand in the circle to open one, then a pixel slot machine deals upgrade cards.
const CHEST_OPEN_SECONDS=3,CHEST_RADIUS=62,CHEST_TRUCE_SECONDS=15;
let chestTruce=0;

function spawnChest(x,y,{boss=false,final=false}={}){
  chestDrops.push({x,y,r:16,boss,final,progress:0,inside:false,bobTime:Math.random()*6});
  if(boss)chestTruce=CHEST_TRUCE_SECONDS;
}
function updateChestDrops(delta){
  for(let i=chestDrops.length-1;i>=0;i--){
    const c=chestDrops[i];
    c.bobTime+=delta*2;c.inside=dist(player,c)<CHEST_RADIUS;
    c.progress=clamp(c.progress+delta/CHEST_OPEN_SECONDS*(c.inside?1:-.35),0,1);
    if(c.progress>=1){chestDrops.splice(i,1);SlotMachine.open(c);break;}
  }
}
// After a boss falls no new enemies arrive until its chest is opened, for at most 15 seconds.
function chestTruceActive(delta){
  const chest=chestDrops.find(c=>c.boss);
  if(!chest||chestTruce<=0){chestTruce=0;return false;}
  if(!chest.inside)chestTruce-=delta;
  return true;
}

const SlotMachine=(()=>{
  const {canvas:makeCanvas}=PixelArt,W=260,H=563,CELL=42,REEL_X=[41,97,153],REEL_W=50,REEL_Y=206,REEL_H=84;
  const art=makeCanvas(W,H),g=art.getContext('2d');
  g.imageSmoothingEnabled=false;
  let s=null;
  const pick=list=>list[Math.floor(Math.random()*list.length)];
  const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};

  // ── Prizes ──
  function cards(){
    const {supers,rest}=eligibleUpgrades();
    if(supers.length)return supers.map(u=>({icon:u.icon,name:u.name,upg:u,room:1,level:0}));
    return rest.flatMap(u=>{
      const weapon=u.type==='weapon',level=weapon?player.weapons.find(w=>w.defId===u.weaponId)?.level||0:playerPassives[u.passiveId]||0;
      const card={icon:u.icon,name:u.name,upg:u,level,room:(weapon?MAX_WEAPON_LEVEL:PASSIVE_DEFS[u.passiveId].max)-level};
      return level?[card,card]:[card]; // cards already in the build come up twice as often
    });
  }
  // The last chest of a run pays out loot, because new cards could no longer be used.
  function treasures(){
    const slots=Object.keys(EQUIP_SLOTS),slot=pick(slots);
    return [
      {icon:'coin',name:'金币',loot:n=>{const v=[200,450,1000][n-1];runGold+=v;return '金币 +'+v;}},
      {icon:'shard',name:'碎片',loot:n=>{const v=[30,70,150][n-1];runFragments+=v;return '碎片 +'+v;}},
      {icon:'tasks',name:'图纸',loot:n=>{for(const k of slots)runUpgradeMaterials[k]+=n;return '六类图纸各 +'+n;}},
      {icon:EQUIP_SLOTS[slot].icon,name:'装备',loot:n=>{const eq=generateEquip(slot,['rare','epic','legend'][n-1]);runEquips.push(eq);return EQUIP_RARITIES[eq.rarity].name+'装备 · '+eq.name;}},
    ];
  }
  function award(prize,match){
    if(prize.loot)return prize.loot(match);
    const levels=Math.min(match,prize.room);
    for(let i=0;i<levels;i++)applyUpgrade(prize.upg);
    let text=prize.upg.type==='super'?'进化 · '+prize.name:prize.level?`${prize.name}  ${prize.level} 星 → ${prize.level+levels} 星`:`获得 ${prize.name}  ${levels} 星`;
    const gold=(match-levels)*80+(match===3?200:0);
    if(gold){runGold+=gold;text+=`　金币 +${gold}`;}
    return text;
  }

  function open(chest){
    if(gState!=='play')return;
    let pool=chest.final?treasures():cards();
    if(!pool.length)pool=treasures();
    const luck=playerStats.luck,r=Math.random(),match=r<.05+luck*.04?3:r<.2+luck*.08?2:1;
    const prize=pick(pool),seen=new Set([prize.icon]);
    const others=shuffle([...pool,...treasures()]).filter(c=>!seen.has(c.icon)&&seen.add(c.icon));
    const reels=[others[0],prize,others[1]];
    if(match===2)reels[pick([0,2])]=prize;if(match===3)reels.fill(prize);
    const strip=[prize,...others].map(c=>c.icon);
    s={chest,prize,match,reels,phase:'ready',t:0,clock:0,lever:0,text:'',coins:[],stopped:0,
      // two equal cards on the first reels make the last one spin longer
      stops:[1,1.6,reels[0]===reels[1]?3:2.2],
      strips:reels.map((c,i)=>[...Array.from({length:14+i*7},()=>pick(strip)),c.icon])};
    gState='roulette';clearControls();Audio.chestOpen();addDaily('chests');show(true);
  }
  function show(open){document.getElementById('slotTouch').hidden=!open;document.getElementById('gameScreen').classList.toggle('slots-open',open);}
  function pull(){if(s?.phase==='ready'){s.phase='spin';s.t=0;Audio.slotPull();}}
  function tap(){
    if(!s)return;
    if(s.phase==='ready'&&s.t>.35)pull();
    else if(s.phase==='result'&&s.t>.5)close();
  }
  function close(){
    const final=s.chest.final;s=null;show(false);
    gState='play';player.invincible=Math.max(player.invincible,1.2);chestTruce=0;
    spawnParticles(player.x,player.y,'#ffd257',18,150,.6);updateHUD();document.getElementById('irGold').textContent=formatResourceCount(runGold);
    if(final)finishChapterMission();
  }
  function reset(){s=null;chestTruce=0;show(false);}
  function update(dt){
    if(!s)return;
    s.t+=dt;s.clock+=dt;
    s.lever=s.phase==='spin'?Math.max(0,1-Math.abs(s.t-.18)*4):0;
    if(s.phase==='ready'&&s.t>2.2)pull();
    if(s.phase==='spin'){
      const stopped=s.stops.filter(v=>s.t>=v).length;
      if(stopped>s.stopped){s.stopped=stopped;Audio.slotStop(stopped);}
      if(s.t>=s.stops[2]+.25){
        s.text=award(s.prize,s.match);s.phase='result';s.t=0;
        Audio.levelUp();if(s.match>1)Audio.victory();
        for(let i=0;i<(s.match===3?70:s.match===2?26:8);i++)s.coins.push({x:130+(Math.random()-.5)*40,y:318,vx:(Math.random()-.5)*170,vy:-90-Math.random()*190,spin:Math.random()*9});
      }
    }
    for(const c of s.coins){c.vy+=430*dt;c.x+=c.vx*dt;c.y+=c.vy*dt;}
    s.coins=s.coins.filter(c=>c.y<H+10);
    if(s.phase==='result'&&s.t>5)close();
  }

  // ── Drawing ──
  function plate(x,y,w,h,dark,mid,light){rect(x-1,y-1,w+2,h+2,'#17122b');rect(x,y,w,h,mid);rect(x,y,w,2,light);rect(x,y,2,h,light);rect(x,y+h-3,w,3,dark);rect(x+w-3,y,3,h,dark);}
  function reelPosition(i){
    const last=s.strips[i].length-1;
    if(s.phase==='ready')return 1;
    if(s.phase==='result')return last;
    const u=Math.min(1,s.t/s.stops[i]),after=s.t-s.stops[i];
    return 1+(last-1)*(1-Math.pow(1-u,1.9))+(after>0&&after<.22?Math.sin(after/.22*Math.PI)*.13:0);
  }
  function drawReel(i){
    const x=REEL_X[i],pos=reelPosition(i),base=Math.floor(pos),win=s.phase==='result'&&s.reels[i]===s.prize&&(s.match>1||i===1);
    plate(x-3,REEL_Y-3,REEL_W+6,REEL_H+6,'#8a5418','#ffc34a','#fff1a8');rect(x,REEL_Y,REEL_W,REEL_H,win&&Math.floor(s.clock*8)&1?'#fff6c8':'#f4ead6');
    g.save();g.beginPath();g.rect(x,REEL_Y,REEL_W,REEL_H);g.clip();
    for(let k=base-1;k<=base+2;k++){
      const icon=s.strips[i][k];if(!icon)continue;
      const y=Math.round(REEL_Y+REEL_H/2+(k-pos)*CELL);rect(x+5,y+CELL/2-1,REEL_W-10,1,'#d9c8aa');
      g.drawImage(PixelIcons.canvas(icon),x+REEL_W/2-16,y-16,32,32);
    }
    g.restore();
    for(let k=0;k<13;k++){g.globalAlpha=(1-k/13)*.62;rect(x,REEL_Y+k,REEL_W,1,'#2a1836');rect(x,REEL_Y+REEL_H-1-k,REEL_W,1,'#2a1836');}g.globalAlpha=1;
    if(win){const c=Math.floor(s.clock*8)&1?'#ff5a4a':'#ffd257',y=REEL_Y+REEL_H/2;rect(x+3,y-20,REEL_W-6,2,c);rect(x+3,y+19,REEL_W-6,2,c);rect(x+3,y-20,2,41,c);rect(x+REEL_W-5,y-20,2,41,c);}
  }
  function drawMachine(){
    g.clearRect(0,0,W,H);
    const boss=s.chest.boss,body=boss?['#4a1230','#8e2546','#d04a62']:['#241a5a','#43359a','#7462d8'],drop=s.phase==='ready'?Math.round(Math.max(0,1-s.t*4)**2*-190):0;
    if(s.phase==='result'&&s.match>1)for(let i=0;i<16;i++){
      const a=i/16*Math.PI*2+s.clock*.5;g.fillStyle=i&1?'#ffd25730':'#ff8a4a24';g.beginPath();g.moveTo(130,250);g.lineTo(130+Math.cos(a)*330,250+Math.sin(a)*330);g.lineTo(130+Math.cos(a+.2)*330,250+Math.sin(a+.2)*330);g.fill();
    }
    g.save();g.translate(0,drop);
    // lever sits behind the cabinet edge
    const down=s.lever,ky=218+down*58;plate(226,258,12,30,'#3a4260','#7d8ea0','#d3dde6');
    rect(231,Math.min(ky,268),4,Math.abs(268-ky)+4,'#17122b');rect(232,Math.min(ky,268),2,Math.abs(268-ky)+4,'#d3dde6');
    for(const [r,c] of [[8,'#17122b'],[7,'#b02038'],[5,'#ff5a4a'],[2,'#ffd8c8']])for(let j=-r;j<=r;j++){const w=Math.floor(Math.sqrt(r*r-j*j));rect(233-w-(r===2?2:0),ky+j-(r===2?2:0),w*2+1,1,c);}
    // cabinet
    plate(28,186,200,158,...body);plate(20,340,216,20,...body);rect(30,360,24,7,'#17122b');rect(202,360,24,7,'#17122b');
    plate(40,150,176,38,'#8a5418','#d99526','#ffe27a');plate(47,156,162,26,body[0],body[0],body[1]);
    for(let i=0;i<22;i++){const on=(i+Math.floor(s.clock*(s.phase==='spin'?14:5)))%3===0||s.phase==='result'&&Math.floor(s.clock*9)&1;const x=43+i*8;rect(x,151,3,3,on?'#ffffff':'#ff9a3a');rect(x,184,3,3,on?'#ffffff':'#ff9a3a');}
    g.drawImage(PixelIcons.canvas(boss?'crown':'star'),50,160,18,18);g.drawImage(PixelIcons.canvas(boss?'crown':'star'),188,160,18,18);
    for(let i=0;i<3;i++)drawReel(i);
    const y=REEL_Y+REEL_H/2;for(let k=0;k<7;k++){rect(30+k,y-6+k,1,13-k*2,'#ffd257');rect(225-k,y-6+k,1,13-k*2,'#ffd257');}
    plate(62,302,132,24,body[0],'#17122b',body[1]);
    plate(80,336,96,12,'#101026','#1c1836','#4a4470');for(let i=0;i<9;i++)if(s.phase==='result')g.drawImage(PixelIcons.canvas('coin'),84+i*9,331+(i%3)*2,13,13);
    g.restore();
    for(const c of s.coins){const w=Math.max(2,Math.abs(Math.cos(s.clock*9+c.spin))*13);g.drawImage(PixelIcons.canvas('coin'),c.x-w/2,c.y-6,w,13);}
    return drop;
  }
  function draw(main){
    if(!s||gState!=='roulette')return;
    main.fillStyle='#080716d4';main.fillRect(0,0,CW,CH);
    const drop=drawMachine()*1.5,text=(value,y,size,color,edge=4)=>{main.font=`900 ${size}px sans-serif`;main.lineWidth=edge;main.lineJoin='round';main.strokeStyle='#17122b';main.strokeText(value,CW/2,y);main.fillStyle=color;main.fillText(value,CW/2,y);};
    main.imageSmoothingEnabled=false;main.drawImage(art,0,0,W*1.5,H*1.5);main.imageSmoothingEnabled=true;
    main.textAlign='center';main.textBaseline='middle';
    text(s.chest.boss?'Boss 宝箱':'精英宝箱',254+drop,21,'#fff1a8');
    text(s.match===3&&s.phase==='result'?'大奖！':'两同 +2 星　三同 +3 星',471+drop,14,'#ffd257',3);
    if(s.phase==='ready')text('点击拉杆',592,18,'#ffffff');
    if(s.phase==='result'){
      const pop=Math.min(1,s.t*6);text(['抽到卡牌','两个相同！','三个相同！'][s.match-1],588,18+pop*(s.match*3),['#c8f0ff','#ffd257','#ff8a5a'][s.match-1]);
      text(s.text,632,17,'#ffffff');text('点击继续',684,13,'#a9b5d6',3);
    }
  }
  return {open,update,draw,tap,reset,state:()=>s};
})();
