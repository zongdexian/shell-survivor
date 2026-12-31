'use strict';

// Lobby artwork: animated page scenes and the pixel frames used by panels and buttons.
const PixelScenes=(()=>{
  const {canvas:makeCanvas,sprite,mirror,outline,double,flip,tint}=PixelArt,INK=PixelArt.INK,TAU=Math.PI*2;
  const icon=PixelIcons.canvas;
  function hash(x,y=0,s=0){let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(s|0,1274126177);h=Math.imul(h^(h>>>13),1103515245);return ((h^(h>>>16))>>>0)/4294967296;}
  let g=null;
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
  const disc=(x,y,r,c)=>{g.fillStyle=c;for(let j=-Math.floor(r);j<=r;j++){const w=Math.floor(Math.sqrt(r*r-j*j));g.fillRect(Math.round(x)-w,Math.round(y)+j,w*2+1,1);}};
  const box=(x,y,w,h,dark,mid,light)=>{rect(x-1,y-1,w+2,h+2,INK);rect(x,y,w,h,mid);rect(x,y,w,1,light);rect(x,y,1,h,light);rect(x,y+h-2,w,2,dark);rect(x+w-2,y,2,h,dark);};
  function glow(x,y,r,color,a){
    const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,color);q.addColorStop(1,color+'00');
    g.globalCompositeOperation='lighter';g.globalAlpha=a;g.fillStyle=q;g.fillRect(x-r,y-r,r*2,r*2);g.globalAlpha=1;g.globalCompositeOperation='source-over';
  }
  function bricks(x,y,w,h,tones,mortar,bw=17,bh=9){
    g.save();g.beginPath();g.rect(x,y,w,h);g.clip();rect(x,y,w,h,mortar);
    for(let j=0;j*bh<h;j++)for(let i=-1;i*bw<w;i++){const q=x+i*bw+(j&1?bw/2|0:0),k=Math.floor(hash(i,j,w)*tones.length);rect(q,y+j*bh,bw-1,bh-1,tones[k]);g.globalAlpha=.16;rect(q,y+j*bh,bw-1,1,'#ffffff');g.globalAlpha=.2;rect(q,y+j*bh+bh-2,bw-1,1,'#000000');g.globalAlpha=1;}
    g.restore();
  }
  function planks(x,y,w,h,tones){for(let i=0;i*8<h;i++){rect(x,y+i*8,w,8,tones[i%tones.length]);g.globalAlpha=.3;rect(x,y+i*8+7,w,1,'#000000');for(let k=0;k<w/46;k++)rect(x+((k*46+i*19)%w),y+i*8,1,7,'#000000');g.globalAlpha=1;}}
  function flame(x,y,t,size=1,colors=['#e8483f','#ff8b2b','#ffd257','#fffbe2']){
    colors.forEach((c,k)=>{for(let i=0;i<5;i++){const u=(t*2.2+i/5+hash(i,Math.round(x)))%1;disc(x+Math.sin(t*8+i*2+x)*u*2*size,y-u*(12-k*2.6)*size,Math.max(.6,(1-u)*(5-k*1.25)*size),c);}});
  }
  function torch(x,y,t){rect(x-1,y,3,13,'#17122b');rect(x,y,1,12,'#a8703f');box(x-3,y-2,7,3,'#7a3f16','#c07a22','#ffc34a');flame(x,y-4,t,.8);glow(x,y-6,46+Math.sin(t*11+x)*3,'#ff9a42',.5);}
  function lantern(x,y,t){const s=Math.round(Math.sin(t*1.4+x)*1.5);rect(x,0,1,y-6,'#3a2a44');box(x-4+s,y-6,9,12,'#7a3f16','#ffb52e','#fff1a8');rect(x-2+s,y-4,5,7,'#fff6c8');rect(x-5+s,y-8,11,2,'#5f382a');glow(x+s,y,44,'#ffb04a',.5);}
  const put=(img,x,foot)=>g.drawImage(img,Math.round(x-img.width/2),Math.round(foot-img.height));
  function shade(x,y,r){g.globalAlpha=.4;for(let j=-2;j<=2;j++)rect(x-r+Math.abs(j)*2,y+j,(r-Math.abs(j)*2)*2,1,'#05040e');g.globalAlpha=1;}

  const half=text=>mirror(text.trim().split(/\s+/));
  const merchant=outline(sprite(half(`....hhhhh ...hHHHHH ..hHHhhhh ..hHhkkkk ..hHkkkkk ..hHkykkk ..hHkykkk ..hHhkkkk ...hHhhkk ..ghHHhhh .gGhHHHHH .GGhHHHHy ngGhHHHHy nnhhHHHHH .nhhHHHHH ...hHHHHH ...hHHHHH ..hhHHHHH ..hhhhhhh`),{h:'#542748',H:'#9a4872',k:'#17122b',y:'#ffd257',g:'#8a5630',G:'#c98a5a',n:'#f2b98d'}));
  const smith=outline(sprite(half(`...ssssss ..sSSSSSS ..mnnnnnn ..mnnknnn ..mnnknnN ..oonnnNN .oooOOOOO .ooOOOOOO nnoOOOOOO nNMooOOOO nNMMooOOO .nMMmmooO ..MMmmmmo ..MMmmmmm ..MMyyyyy ..MMmmmmm ..kkkk... ..kkkk...`),{s:'#56687e',S:'#a9bccd',m:'#8a5630',M:'#5f382a',n:'#f2b98d',N:'#c98262',k:'#2a1a2a',o:'#b8501d',O:'#ff8b2b',y:'#ffd257'}));
  const hammer=outline(sprite(['sSSSSs','sSWSSs','sSSSSs','..mm..','..mm..','..mm..','..mm..','..mm..'],{s:'#56687e',S:'#93a7ba',W:'#e6f0f5',m:'#a8703f'}));

  const SCENES={
    shop(w,h,t){
      planks(0,0,w,h,['#3a2540','#42294a','#372340']);
      for(const x of [14,176]){box(x,32,70,3,'#5f382a','#a8703f','#ecc58c');box(x,56,70,3,'#5f382a','#a8703f','#ecc58c');}
      ['potion','holywater','laborra','runetracer','garlic','bible','crown','candelabrador'].forEach((id,i)=>g.drawImage(icon(id),(i<4?17:179)+(i%4)*17,16));
      ['shield','gem','amulet','stonemask','moneybag','star','clover','heartplus'].forEach((id,i)=>g.drawImage(icon(id),(i<4?17:179)+(i%4)*17,40));
      put(double(merchant),130,86+Math.round(Math.sin(t*2)));
      for(let i=0;i<Math.ceil(w/20);i++){const c=i&1?['#d8404c','#8e2440']:['#fff6e4','#d0b8a8'];rect(i*20,0,20,11,c[0]);rect(i*20,10,20,3,c[1]);disc(i*20+10,13,8,c[0]);rect(i*20,0,20,3,'#17122b');}
      lantern(100,34,t);lantern(162,34,t+1);
      box(-2,80,w+4,h-78,'#5f382a','#8a5630','#ecc58c');for(let i=0;i<9;i++)rect(i*31+12,84,1,h-84,'#5f382a');
      ['chest','coin','shard','tasks','wand'].forEach((id,i)=>g.drawImage(icon(id),26+i*47,69));
      for(let i=0;i<8;i++){const u=(t*.25+i/8)%1;g.globalAlpha=1-u;rect(hash(i,4)*w,h-u*70,1,1,'#ffe9a0');}g.globalAlpha=1;
    },
    forge(w,h,t){
      bricks(0,0,w,h,['#3a3550','#423c5a','#332f48','#4a4464'],'#221e34');
      rect(0,86,w,h-86,'#2c273e');for(let i=0;i<14;i++)rect(i*20+(i&1?4:0),86+((i*7)%14),17,1,'#4a4464');
      box(18,10,74,78,'#3a3448','#665c74','#a89cb0');box(28,0,54,12,'#3a3448','#665c74','#a89cb0');
      rect(29,38,52,46,INK);disc(55,46,25,INK);rect(32,46,46,38,'#4a1420');disc(55,48,22,'#4a1420');
      for(let i=0;i<5;i++)flame(39+i*8,82,t+i*.37,1.5);for(let i=0;i<9;i++)rect(34+i*5,80+(i&1),4,4,i%3?'#2a1a2a':'#ff7a2e');
      glow(55,62,78+Math.sin(t*9)*4,'#ff7a2e',.75);
      const beat=(t*1.1)%1,hit=beat<.16,anvil=double(icon('anvil'));shade(141,95,18);put(anvil,141,97);
      shade(181,95,14);const s=double(smith);put(flip(s),183,96+(hit?1:0));
      const a=hit?0:Math.min(1,(beat-.16)*2.4);g.save();g.translate(163,64-a*12);g.rotate(-1.35+a*1.1);g.drawImage(double(hammer),-7,-16);g.restore();
      if(beat<.42)for(let i=0;i<12;i++){const q=beat/.42,b=-Math.PI*(.12+hash(i,Math.floor(t*1.1))*.76);rect(145+Math.cos(b)*q*(22+hash(i,2)*26),66+Math.sin(b)*q*(20+hash(i,3)*22)+q*q*26,q<.5?2:1,q<.5?2:1,i%3?'#ffd257':'#ffffff');}
      if(hit)glow(145,66,40,'#ffe08a',.9);
      box(216,24,40,4,'#5f382a','#a8703f','#ecc58c');['sword','axe'].forEach((id,i)=>g.drawImage(double(icon(id)),205+i*23,30));box(216,66,40,4,'#5f382a','#a8703f','#ecc58c');
      for(let i=0;i<16;i++){const u=(t*(.25+hash(i,7)*.3)+hash(i,8))%1;g.globalAlpha=1-u;rect(30+hash(i,9)*50+Math.sin(t*2+i)*8,70-u*70,1,1,i%3?'#ff9a4a':'#ffe08a');}g.globalAlpha=1;
    },
    armory(w,h,t){
      bricks(0,0,w,h,['#2c3656','#323d60','#273050','#3a466c'],'#1a2140',19,10);
      for(const x of [84,w-84]){rect(x-13,12,26,2,'#ffc34a');for(let y=14;y<82;y++){const n=y>70?Math.round((y-70)*1.05):0;rect(x-11+Math.round(Math.sin(t*1.5+y*.09)),y,11-n,1,'#a32440');rect(x+n+Math.round(Math.sin(t*1.5+y*.09)),y,11-n,1,'#c93048');}g.drawImage(icon('star'),x-8,34);}
      disc(w/2,82,55,'#3c4a78');disc(w/2,82,52,'#46568a');for(let i=0;i<16;i++){const a=i/16*TAU+t*.12;rect(w/2+Math.cos(a)*47-1,82+Math.sin(a)*47-1,i%2?2:3,i%2?2:3,'#ffd257');}
      glow(w/2,78,92,'#6f9cff',.4);
      for(let k=0;k<3;k++){const q=48+k*9;box(w/2-q,146+k*8,q*2,9,'#3a4260','#7d8ea0','#d3dde6');}
      rect(0,170,w,h-170,'#1c2342');for(let i=0;i<9;i++)rect(i*33,170,1,h-170,'#2c3656');
      torch(62,96,t);torch(w-62,96,t+.6);
      for(let i=0;i<14;i++){const u=(t*.12+hash(i,3))%1;g.globalAlpha=Math.sin(u*Math.PI)*.8;rect(w/2-60+hash(i,5)*120,150-u*120,i%4?1:2,i%4?1:2,'#cfe0ff');}g.globalAlpha=1;
    },
    portal(w,h,t){
      bricks(0,0,w,h,['#241b44','#2a204e','#1f173c','#33285e'],'#140e2a',23,12);
      for(let i=0;i<12;i++){const x=i*23+hash(i,1)*8,l=8+hash(i,2)*20;for(let y=0;y<l;y++)rect(x-(l-y)/5,y,(l-y)/2.5+1,1,'#140e2a');}
      const cx=w/2,cy=76;glow(cx,cy,120,'#8a4af0',.5+Math.sin(t*2)*.06);
      for(let y=-46;y<=52;y+=2)for(let x=-32;x<=32;x+=2){
        const top=y<-8?Math.hypot(x,(y+8)*.86):Math.abs(x);if(top>32)continue;
        const d=Math.hypot(x,y*.72),a=Math.atan2(y*.72,x),v=Math.sin(a*3+d*.24-t*3.2)+Math.sin(d*.35-t*4)*.5;rect(cx+x,cy+y,2,2,d<6?'#ffffff':v>.8?'#f4c8ff':v>.15?'#b070ff':v>-.6?'#6a35c8':'#2f1670');
      }
      for(let i=0;i<=22;i++){const a=Math.PI+i/22*Math.PI,x=cx+Math.cos(a)*39,y=cy-8+Math.sin(a)*45;box(x-5,y-5,10,10,'#4a4468',i%2?'#867ca8':'#786e9a','#c8bfe0');}
      for(const s of [-1,1]){for(let k=0;k<6;k++)box(cx+s*39-6,cy-3+k*10,12,10,'#4a4468',k%2?'#867ca8':'#786e9a','#c8bfe0');for(let k=0;k<5;k++)rect(cx+s*39-1,cy+2+k*10,3,3,Math.sin(t*3-k)>0?'#ffb0ff':'#8a4ae0');}
      g.drawImage(double(icon('crown')),cx-16,cy-70);
      for(let k=0;k<3;k++){const q=56+k*12;box(cx-q,cy+54+k*7,q*2,8,'#3a3258','#6a6090','#b0a4d0');}
      const guard=PixelActors.boss('warden').canvases[Math.floor(t*4)%8];
      for(const s of [-1,1]){shade(cx+s*96,cy+66,28);const img=s<0?guard:flip(guard);put(img,cx+s*96,cy+68);g.globalAlpha=.38;put(tint(img,'#1a1038'),cx+s*96,cy+68);g.globalAlpha=1;}
      for(const x of [cx-62,cx+62])flame(x,cy+50,t+x,.7,['#6a2ac0','#a45cf0','#e0b0ff','#ffffff']);
      for(let i=0;i<22;i++){const u=(t*.3+hash(i,3))%1,a=hash(i,4)*TAU+t*.5;g.globalAlpha=Math.sin(u*Math.PI);rect(cx+Math.cos(a)*(1-u)*92,cy+Math.sin(a)*(1-u)*62,i%4?1:2,i%4?1:2,i%3?'#d8a0ff':'#ffffff');}g.globalAlpha=1;
    },
  };
  const buffers=new Map();
  function paint(el,t){
    const w=Math.round(el.width/3),h=Math.round(el.height/3),key=w+'x'+h;let c=buffers.get(key);if(!c)buffers.set(key,c=makeCanvas(w,h));
    g=c.getContext('2d');g.imageSmoothingEnabled=false;g.clearRect(0,0,w,h);SCENES[el.dataset.scene](w,h,t);
    const main=el.getContext('2d');main.imageSmoothingEnabled=false;main.drawImage(c,0,0,el.width,el.height);
  }
  const start=performance.now();
  function animate(){
    if(document.hidden||gState!=='lobby')return;
    const el=document.querySelector('.tab-page.active [data-scene]');if(el)paint(el,(performance.now()-start)/1000);
  }

  // ── Nine-slice frames, exposed to CSS as custom properties ──
  function frame(dark,mid,light,fill,stud){
    const c=makeCanvas(24,24);g=c.getContext('2d');
    rect(2,0,20,24,INK);rect(0,2,24,20,INK);rect(1,1,22,22,INK);rect(2,2,20,20,mid);rect(2,2,20,2,light);rect(2,2,2,20,light);rect(2,20,20,2,dark);rect(20,2,2,20,dark);
    rect(5,5,14,14,INK);rect(6,6,12,12,fill);
    if(stud)for(const [x,y] of [[2,2],[19,2],[2,19],[19,19]]){rect(x,y,3,3,stud);rect(x,y,1,1,'#ffffff');}
    return c;
  }
  function button(dark,mid,light){const c=makeCanvas(24,24);g=c.getContext('2d');rect(1,0,22,24,INK);rect(0,1,24,22,INK);rect(2,2,20,20,mid);rect(2,2,20,2,light);rect(2,18,20,4,dark);return c;}
  function init(){
    const art={
      '--f-wood':frame('#4a2a20','#8a5630','#ecc58c','#2a1c30','#ffc34a'),'--f-stone':frame('#343c58','#66748c','#b8c6d2','#1b2340','#ffc34a'),'--f-iron':frame('#3a2a30','#7a5a50','#d8a878','#241c2c','#ff8b2b'),
      '--f-arcane':frame('#3a2470','#7448d4','#d0b0ff','#1c1438','#ffb0ff'),'--f-slot':frame('#1a2140','#3c4a78','#6478a8','#141a34'),
      '--b-gold':button('#b8701d','#ffc34a','#fff3b0'),'--b-green':button('#2f7a3c','#5fc45a','#c8f59a'),'--b-red':button('#7a1c34','#d8404c','#ff9a9a'),'--b-violet':button('#4a2a9c','#8d5cf0','#dcc4ff'),'--b-grey':button('#2c3450','#4c5878','#7888a8'),
    };
    const brick=makeCanvas(68,36);g=brick.getContext('2d');bricks(0,0,68,36,['#1c2440','#1e2744','#1a213c'],'#151b34');art['--bg-brick']=brick;
    for(const [name,c] of Object.entries(art))document.documentElement.style.setProperty(name,`url(${PixelIcons.url(name,c,name==='--bg-brick'?3:1)})`);
    setInterval(animate,110);
  }
  return {init,animate};
})();
