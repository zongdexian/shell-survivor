'use strict';

// Pixel-art battle renderer. The world is drawn into a low-resolution buffer (one art pixel = PX world units),
// lit there, then scaled up with smooth glows on top. Gameplay state is only read, never changed.
const PixelBattle=(()=>{
  const PX=1.5,TAU=Math.PI*2,CHUNK=128,SQUASH=.72;
  const MAX_FX=70,MAX_SHARDS=300;
  const {canvas:makeCanvas,sprite,mirror,flip,tint,recolor,rotated}=PixelArt;
  const pix=document.createElement('canvas'),lit=document.createElement('canvas');
  const p=pix.getContext('2d'),l=lit.getContext('2d');
  let ox=0,oy=0,bw=0,bh=0,time=0;
  let biome=null,effects=[],shards=[],scorches=[],lights=[],glows=[],labels=[];

  function hash(x,y,s=0){
    let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(s|0,1274126177);
    h=Math.imul(h^(h>>>13),1103515245);h^=h>>>16;return (h>>>0)/4294967296;
  }
  function noise(x,y,s){
    const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    const a=hash(ix,iy,s),b=hash(ix+1,iy,s),c=hash(ix,iy+1,s),d=hash(ix+1,iy+1,s);
    return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
  }
  const rand=(a,b)=>a+Math.random()*(b-a);
  const sx=x=>Math.round(x/PX)-ox, sy=y=>Math.round(y/PX)-oy;

  const discs=new Map();
  function disc(g,x,y,r,color){
    r=Math.round(r);if(r<1){if(r===0)return;g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),1,1);return;}
    const key=r+color;let c=discs.get(key);
    if(!c){
      if(discs.size>600)discs.clear();
      c=makeCanvas(r*2+1,r*2+1);const d=c.getContext('2d');d.fillStyle=color;
      for(let y1=-r;y1<=r;y1++){const w=Math.floor(Math.sqrt((r+.35)*(r+.35)-y1*y1));d.fillRect(r-w,y1+r,w*2+1,1);}
      discs.set(key,c);
    }
    g.drawImage(c,Math.round(x)-r,Math.round(y)-r);
  }
  function ring(g,x,y,rx,color,{ratio=SQUASH,size=1,gap=0,phase=0}={}){
    const ry=rx*ratio,n=Math.max(8,Math.ceil(TAU*rx));g.fillStyle=color;
    for(let i=0;i<n;i++){
      if(gap&&(Math.floor((i/n+phase)*gap*2)&1))continue;
      const a=i/n*TAU;g.fillRect(Math.round(x+Math.cos(a)*rx),Math.round(y+Math.sin(a)*ry),size,size);
    }
  }
  function line(g,x0,y0,x1,y1,color,size=1){
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(x1-x0),Math.abs(y1-y0)))),o=size>>1;g.fillStyle=color;
    for(let i=0;i<=n;i++)g.fillRect(Math.round(x0+(x1-x0)*i/n)-o,Math.round(y0+(y1-y0)*i/n)-o,size,size);
  }
  const softSprites=new Map();
  function soft(color){
    let c=softSprites.get(color);
    if(!c){
      c=makeCanvas(64,64);const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);
      r.addColorStop(0,color);r.addColorStop(.35,color+'99');r.addColorStop(.7,color+'2e');r.addColorStop(1,color+'00');
      g.fillStyle=r;g.fillRect(0,0,64,64);softSprites.set(color,c);
    }
    return c;
  }
  const light=(x,y,r,color,a=1)=>lights.push([x,y,r,color,a]);
  const glow=(x,y,r,color,a=.4)=>glows.push([x,y,r,color,a]);

  // ── Stages ──
  // crack: multiplier for dark cracks, or a colour for glowing ones · soft: how much of the floor is loose ground
  const STAGES={
    normal:{ambient:'#707fb8',soft:.6,mortar:[42,50,68],overgrown:[44,74,58],crack:.58,air:'firefly',fire:['#f5731f','#ffb52e','#ffe680'],fireLight:'#ff9a42',
      stone:[[104,122,134],[92,108,124],[112,124,140],[98,104,132],[84,104,112]],ground:[[40,78,66],[50,92,70],[62,106,74]],cover:[[58,98,64],[74,122,70],[96,146,78]],speck:[32,62,58],
      seal:['#34445acc','#8fa5a8cc','#4a6f5c','#5ff0d0','#c8fff0','#5f9a6e55',5,'#3fb8a4']},
    hard:{ambient:'#a288b4',soft:.5,mortar:[112,74,66],overgrown:[158,112,80],crack:.68,ripple:true,air:'sand',fire:['#f5731f','#ffb52e','#ffe680'],fireLight:'#ffa04a',
      stone:[[190,150,104],[174,132,92],[202,164,118],[164,122,94],[184,142,110]],ground:[[196,146,92],[212,166,106],[226,186,126]],cover:[[204,156,98],[220,178,116],[234,200,142]],speck:[170,122,82],
      seal:['#7a4a3ccc','#e0b070cc','#c0703a','#ffb052','#ffe8a8','#ff8a3a55',8,'#ff9a4a']},
    boss:{ambient:'#7c90d0',soft:.52,mortar:[74,104,158],overgrown:[150,180,218],crack:1.35,air:'snow',fire:['#3f86cc','#6fdcf6','#eaffff'],fireLight:'#6fdcff',
      stone:[[128,164,204],[114,150,196],[144,180,216],[106,140,190],[132,160,208]],ground:[[182,204,234],[204,222,246],[228,240,255]],cover:[[190,212,240],[212,230,250],[240,248,255]],speck:[160,186,222],
      seal:['#4a78b8cc','#c8ecffcc','#7fc4f0','#7fe4ff','#ffffff','#8fdcff66',6,'#6fd0ff']},
    dungeon:{ambient:'#8074b8',soft:.7,mortar:[38,30,58],overgrown:[66,44,98],crack:[255,122,64],air:'ember',fire:['#8a3ce0','#c98aff','#fbe8ff'],fireLight:'#b878ff',
      stone:[[100,88,134],[86,78,122],[114,96,146],[92,76,128],[80,74,114]],ground:[[56,44,82],[66,52,96],[78,62,112]],cover:[[92,60,140],[120,78,176],[156,106,214]],speck:[44,34,68],
      seal:['#3a2c60cc','#a08cd0cc','#7a48b8','#c07bff','#f4dcff','#a050ff55',4,'#a060ff']},
  };
  for(const id in STAGES)STAGES[id].id=id;
  const rgb=(r,g,b)=>(255<<24)|(Math.min(255,b)<<16)|(Math.min(255,g)<<8)|Math.min(255,r);
  const chunks=new Map();
  function groundChunk(stage,cx,cy){
    const key=stage.id+cx+','+cy;let c=chunks.get(key);
    if(c){chunks.delete(key);chunks.set(key,c);return c;}
    c=makeCanvas(CHUNK,CHUNK);const g=c.getContext('2d'),img=g.createImageData(CHUNK,CHUNK),out=new Uint32Array(img.data.buffer);
    const H=19,W=25,rowEdge=k=>k*H+Math.floor(hash(k,0,6)*7)-3,{stone,ground,cover}=stage;
    for(let j=0;j<CHUNK;j++)for(let i=0;i<CHUNK;i++){
      const x=cx*CHUNK+i,y=cy*CHUNK+j,grain=hash(x,y,3);
      const n=noise(x/58,y/58,1)*.68+noise(x/19,y/19,2)*.32+(grain-.5)*.045;
      let col;
      if(n>stage.soft){
        let t=noise(x/7,y/5,5);
        if(stage.ripple)t=.5+Math.sin((y+noise(x/34,y/50,8)*26)*.62)*.3+(t-.5)*.5;
        col=ground[t>.66?2:t>.36?1:0];
        if(grain>.965)col=cover[2];else if(grain<.05)col=stage.speck;
      }else{
        let row=Math.floor(y/H);if(y<rowEdge(row))row--;else if(y>=rowEdge(row+1))row++;
        const off=Math.floor(hash(row,1,6)*W),edge=k=>k*W+off+Math.floor(hash(k,row,7)*15)-7;
        let k=Math.floor((x-off)/W);if(x<edge(k))k--;else if(x>=edge(k+1))k++;
        let u=x-edge(k),v=y-rowEdge(row),w=edge(k+1)-edge(k),h=rowEdge(row+1)-rowEdge(row),id=hash(k,row,9);
        const split=hash(k,row,10);
        if(split>.72&&h>15){const m=h>>1;if(v>=m){v-=m;h-=m;id=hash(k,row,12);}else h=m;}
        else if(split<.24&&w>22){const m=w>>1;if(u>=m){u-=m;w-=m;id=hash(k,row,12);}else w=m;}
        if(u===0||v===0||(u===1||u===w-1)&&(v===1||v===h-1))col=n>stage.soft-.14&&grain>.4?stage.overgrown:stage.mortar;
        else{
          const base=stone[Math.floor(id*5)];let m=1;
          if(v===1||u===1)m=1.1;else if(v===h-1||u===w-1)m=.87;
          else{const t=noise(x/6,y/4,11);m=t>.7?.9:t<.24?1.07:1;}
          col=[base[0]*m,base[1]*m,base[2]*m];
          if(id>.72&&Math.abs(u-w*.5-(noise(v/3,k*7+row,13)-.5)*11)<.75)col=typeof stage.crack==='number'?base.map(q=>q*stage.crack):stage.crack;
          if(n>stage.soft-.1&&noise(x/6,y/6,15)>.86-(n-stage.soft+.1)*4.6)col=cover[grain>.8?2:grain>.35?1:0];
        }
      }
      out[j*CHUNK+i]=rgb(col[0]|0,col[1]|0,col[2]|0);
    }
    g.putImageData(img,0,0);chunks.set(key,c);
    if(chunks.size>90)chunks.delete(chunks.keys().next().value);
    return c;
  }

  function buildSeal(line1,line2,core,petals){
    const c=makeCanvas(161,117),g=c.getContext('2d'),x=80,y=58,n=petals===8?8:petals===4?4:6;
    for(const r of [79,78,72,49,20])ring(g,x,y,r,r===78||r===49?line2:line1);
    for(let i=0;i<24;i++){
      const a=i/24*TAU,px=x+Math.cos(a)*60,py=y+Math.sin(a)*60*SQUASH;g.fillStyle=i%3?line1:line2;
      for(let k=0;k<9;k++)if(hash(i,k,21)>.48)g.fillRect(Math.round(px)-1+k%3,Math.round(py)-2+Math.floor(k/3)*2,1,2);
      line(g,x+Math.cos(a)*72,y+Math.sin(a)*72*SQUASH,x+Math.cos(a)*(i%2?74:77),y+Math.sin(a)*(i%2?74:77)*SQUASH,line1);
    }
    const hop=n===8?3:n===4?1:2;
    for(let i=0;i<n;i++){const a=i/n*TAU+.52,b=a+TAU*hop/n;line(g,x+Math.cos(a)*48,y+Math.sin(a)*48*SQUASH,x+Math.cos(b)*48,y+Math.sin(b)*48*SQUASH,line1);}
    for(let i=0;i<petals;i++)for(let k=2;k<14;k++){const a=i/petals*TAU-Math.PI/2;disc(g,x+Math.cos(a)*k,y+Math.sin(a)*k*SQUASH,petals===5?(k<4||k>11?1:2):k<6?1.6:.6,core);}
    return c;
  }
  function seals(stage){
    if(!stage.sealArt){const q=stage.seal;stage.sealArt=[buildSeal(q[0],q[1],q[2],q[6]),buildSeal(q[3],q[4],q[5],q[6])];}
    return stage.sealArt;
  }
  function sealAt(i,j){
    if((i+j)&1)return null;
    const jitter=i||j?150:0;
    return {x:CELL_W*5.5+i*640+(hash(i,j,31)-.5)*jitter,y:CELL_H*5.5+j*640+(hash(i,j,32)-.5)*jitter};
  }
  function eachSeal(x,y,fn){
    const i=Math.round((x-CELL_W*5.5)/640),j=Math.round((y-CELL_H*5.5)/640);
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){const s=sealAt(a,b);if(s)fn(s);}
  }

  function buildTree(seed){
    const c=makeCanvas(58,72),g=c.getContext('2d'),ink='#101d28';
    const trunk=(d,color)=>{g.fillStyle=color;g.fillRect(25-d,40,8+d*2,28);g.fillRect(21-d,65,16+d*2,4+d);};
    trunk(1,ink);trunk(0,'#5d4538');g.fillStyle='#7d6048';g.fillRect(26,42,2,24);g.fillStyle='#3d2f34';g.fillRect(31,42,2,25);
    const blobs=[[29,18,14],[16,27,12],[42,27,12],[12,37,9],[46,37,9],[29,36,14]].map(([x,y,r],i)=>[x+(hash(seed,i)-.5)*5,y+(hash(seed,i,2)-.5)*4,r]);
    blobs.forEach(([x,y,r])=>disc(g,x,y,r+1,ink));
    blobs.forEach(([x,y,r])=>disc(g,x,y,r,'#245046'));
    blobs.forEach(([x,y,r])=>disc(g,x-1,y-3,r*.74,'#34705a'));
    blobs.forEach(([x,y,r])=>disc(g,x-3,y-5,r*.42,'#56976a'));
    for(let i=0;i<90;i++){
      const x=Math.floor(hash(seed,i,4)*58),y=Math.floor(hash(seed,i,5)*46);
      if(g.getImageData(x,y,1,1).data[1]>70){g.fillStyle=i%3?'#1c4240':'#7dbb74';g.fillRect(x,y,i%2+1,1);}
    }
    return c;
  }
  function buildBush(seed){
    const c=makeCanvas(30,22),g=c.getContext('2d'),blobs=[[8,13,6],[15,9,7],[22,13,6],[15,15,6]];
    blobs.forEach(([x,y,r])=>disc(g,x,y,r+1,'#101d28'));blobs.forEach(([x,y,r])=>disc(g,x,y,r,'#2b5c4a'));
    blobs.forEach(([x,y,r])=>disc(g,x-1,y-2,r*.6,'#478a5c'));
    for(let i=0;i<9;i++){g.fillStyle=i%2?'#8fce78':'#1d4640';g.fillRect(4+Math.floor(hash(seed,i,6)*21),5+Math.floor(hash(seed,i,7)*13),1,1);}
    return c;
  }
  function buildPillar(height,seed){
    const h=height+9,c=makeCanvas(20,h),g=c.getContext('2d');
    const box=(x,y,w,t,color)=>{g.fillStyle='#161c2c';g.fillRect(x-1,y-1,w+2,t+2);g.fillStyle=color;g.fillRect(x,y,w,t);g.fillStyle='#b7c6cc';g.fillRect(x,y,w,1);g.fillStyle='#53617a';g.fillRect(x+w-3,y+1,3,t-1);};
    box(4,3,12,height,'#8797a4');box(2,h-6,16,5,'#8090a0');
    for(let x=3;x<17;x++)g.clearRect(x,0,1,2+Math.floor(hash(x>>1,seed,8)*4));
    g.fillStyle='#5d6c80';for(let y=9;y<h-7;y+=6)g.fillRect(4,y,12,1);
    for(let i=0;i<26;i++){const x=3+Math.floor(hash(seed,i,9)*8),y=5+Math.floor(hash(seed,i,10)*(h-8));g.fillStyle=i%3?'#4c8a4c':'#86bf5c';g.fillRect(x,y,2,1);}
    return c;
  }
  const MUSHROOM=sprite(['....kkk....','..kkTTTkk..','.kTTYTTTTk.','.kTTTTYTTk.','..kkWWkkk..','....WWk.kk.','....WWkkTTk','....WW.kTTk','...kWWk.Wk.'],{k:'#0d2632',T:'#36cfc4',Y:'#d5fff4',W:'#c9dcd0'});
  const TUFTS=[['..a...b..','a.a..ab.a','ab.b.ba.a','.bab.bab.','..bbabb..'],['...b.....','.a.b..a..','.ab.b.a.b','..bbabab.'],['.a....','.ab.a.','..bba.']]
    .map(rows=>sprite(rows,{a:'#86bf6a',b:'#4a8a5c'}));
  const RUBBLE=sprite(['...kkkk.....','..kSSssk.kk.','.kSssssdkSsk','.kssssddksdk','..kkkkkk.kk.'],{k:'#1a2232',S:'#b7c6cc',s:'#8090a0',d:'#566680'});
  const RUNE=sprite(['...kkkkk...','..kSSSssk..','.kSssssssk.','.kSssGsssk.','.kSsGsGsdk.','.kSssGssdk.','.kSsGGGsdk.','.kSssGssdk.','.kSsGsGsdk.','.kSssssddk.','.kmsssmddk.','kmMmsmMmddk','kkkkkkkkkkk'],
    {k:'#161c2c',S:'#b7c6cc',s:'#7d8ea0',d:'#566680',G:'#63f5d8',m:'#4c8a4c',M:'#86bf5c'});
  const brazier=sprite(['kkkkkkkkkkkk','kGggggggggGk','.kgsssssssk.','..kkssddkk..','...kSsdk....','...kSsdk....','...kSsdk....','..kSsssdk...','.kkkkkkkkk..'],{k:'#161c2c',G:'#ffc34a',g:'#a8651c',s:'#7d8ea0',S:'#b7c6cc',d:'#566680'});

  function buildPine(seed){
    const c=makeCanvas(46,68),g=c.getContext('2d');g.fillStyle='#17203c';g.fillRect(19,54,8,13);g.fillStyle='#5d4a5c';g.fillRect(20,54,6,12);
    for(const grow of [1,0])for(let i=0;i<4;i++){
      const top=3+i*12-grow,h=22+grow*2,half=9+i*3.6+grow;
      for(let y=0;y<h;y++){
        const w=Math.round(half*y/h+hash(seed,i*30+(y>>2),3)*2*(y>5?1:0));
        g.fillStyle=grow?'#17203c':'#2f5c86';g.fillRect(23-w,top+y,w*2,1);
        if(!grow){g.fillStyle='#477fa8';g.fillRect(23-w,top+y,w,1);if(y<h*.45||hash(seed+i,y,5)>.72){g.fillStyle='#dcecff';g.fillRect(23-w,top+y,Math.max(1,Math.round(w*1.3)),1);g.fillStyle='#ffffff';g.fillRect(23-w,top+y,Math.round(w*.5),1);}}
      }
    }
    return c;
  }
  const CACTUS=sprite(['......kkkk......','.....klLlek.....','.....kleleEk.kk.','.....klleeEkkllk','.kk..kleleEkkleE','kllk.klleeEkkleE','kleEkkleleEklleE','kleEkkllleEeleEk','klleeelleeEeeEk.','.kleeeleleEEkk..','..kEEEelleEk....','...kkklleeEk....','.....kleleEk....','.....klleeEk....','.....kleleEk....','.....klleeEk....','.....kEEEEEk....'],{k:'#2a2030',l:'#a8d060',e:'#5f9a4a',E:'#356844'});
  const BONES=sprite(['..kkkkk.........','.kwwwwwk..k..k..','kwwwwwwwkkwkkwk.','kwkkwkkwkwWkwWk.','kwkkwkkwkwWkwWk.','kWwwkwwWkwWkwWk.','.kWwwwWkkwwwwwwk','..kwkwk..kkkkkk.','..kkkkk.........'],{k:'#3a2434',w:'#fff0d4',W:'#d0ae92'});
  const CRYSTAL=mirror(['......k','.....kc','....kcw','....kcw','.k..kcw','kck.kcw','kcwkkcw','kcbbkcb','kcbbkcb','kcbbbcb','.kBbbBb','..kBBBB','...kkkk']);
  const crystal=(c,b,B)=>sprite(CRYSTAL,{k:'#17122b',w:'#ffffff',c,b,B});
  const CANDLES=sprite(['...o......','...y..o...','...w..y.o.','...w..w.y.','.o.w..w.w.','.y.w..w.w.','.w.wW.wWw.','.wWwWWwWwW','sSSSSSSSSs'],{o:'#ff9a3a',y:'#fff1a8',w:'#fff0d4',W:'#c0a8b8',S:'#4a3d70',s:'#30264e'});
  function propSet(stage){
    if(stage.props)return stage.props;
    const pillars=[buildPillar(24,1),buildPillar(12,2),buildPillar(17,3)],dye=(list,ramp,amount)=>list.map(img=>recolor(img,ramp,amount));
    const sand=['#2a1c34','#8a5a4a','#d6a468','#fff0c4'],ice=['#16244c','#4a78b8','#a8d8f4','#ffffff'],dusk=['#120c24','#4a3678','#8a70c0','#e4d0ff'];
    return stage.props=stage.id==='hard'?{tall:dye([buildPillar(46,4),buildPillar(38,5)],sand,.85),block:dye(pillars,sand,.85),bush:[CACTUS],rune:recolor(RUNE,sand,.8),runeLight:'#ffb052',tufts:dye(TUFTS,sand,.75),rubble:recolor(RUBBLE,sand,.8),small:BONES}
      :stage.id==='boss'?{tall:[1,2,3].map(buildPine),block:dye(pillars,ice,.8),bush:[crystal('#b8f4ff','#5cb8ec','#2f6cb8')],bushLight:'#5fd0ff',rune:recolor(RUNE,ice,.7),runeLight:'#7fe4ff',tufts:dye(TUFTS,ice,.85),rubble:recolor(RUBBLE,ice,.8),small:recolor(RUBBLE,ice,.95)}
      :stage.id==='dungeon'?{tall:dye([buildPillar(50,6),buildPillar(42,7)],dusk,.8),block:dye(pillars,dusk,.8),bush:[crystal('#e8b8ff','#a45cf0','#5a2aa8')],bushLight:'#b060ff',rune:recolor(RUNE,dusk,.7),runeLight:'#c07bff',tufts:dye(TUFTS,dusk,.8),rubble:recolor(RUBBLE,dusk,.8),small:CANDLES,smallLight:'#ff9a42'}
      :{tall:[1,2,3].map(buildTree),leafy:true,block:pillars,bush:[1,2].map(buildBush),rune:RUNE,runeLight:'#3fd8c0',tufts:TUFTS,rubble:RUBBLE,small:MUSHROOM,smallLight:'#2fc8c0'};
  }
  function propFor(d){
    const h=hash(Math.round(d.x),Math.round(d.y),41),v=hash(Math.round(d.x),Math.round(d.y),42),set=propSet(biome),pick=list=>list[Math.floor(v*list.length)];
    let near=false;eachSeal(d.x,d.y,s=>{if(Math.hypot(d.x-s.x,(d.y-s.y)/SQUASH)<135)near=true;});
    if(d.t===0&&d.r>=12&&!near){
      if(h<(set.leafy?.3:.22))return {img:pick(set.tall),tall:true,shadow:set.leafy?15:11};
      if(h<.5)return {img:pick(set.block),shadow:9};
      if(h<.58)return {img:set.rune,shadow:6,light:set.runeLight};
      if(h<.8)return {img:pick(set.bush),shadow:9,light:set.bushLight};
      return {img:set.rubble,shadow:0};
    }
    if(near&&h>.5)return null;
    if(h<.62)return {img:pick(set.tufts),flat:true};
    if(h<.72)return {img:set.rubble,flat:true};
    if(h<.82&&!near)return {img:set.small,shadow:4,light:set.smallLight};
    return null;
  }

  // ── Pickups and digits ──
  const gemSprite=(a,b,c)=>sprite(['...k...','..kak..','.kabak.','kabcbdk','.kbbdk.','..kdk..','...k...'],{k:'#0e2030',a:c,b:a,c:'#ffffff',d:b});
  const gemGreen=gemSprite('#4fe06a','#1f8f52','#c9ff9a'),gemBlue=gemSprite('#4fb4ff','#2a5fd0','#c8f0ff');
  const chest=sprite(['..kkkkkkkkkkkk..','.kOOoooooooooGk.','kOoooooooooooook','kGGGGGGyyGGGGGGk','kkkkkkkyykkkkkkk','kwwwwwkGGkwwwwwk','kwddddddddddddwk','kwddddddddddddwk','kwwwwwwwwwwwwwwk','.kkkkkkkkkkkkkk.'],
    {k:'#1c1220',O:'#ffb35c',o:'#c96a2c',G:'#ffc34a',y:'#fff6c0',w:'#a8651c',d:'#7a3f24'});
  const DIGITS={'0':'0e11131519110e','1':'040c040404040e','2':'0e11010204081f','3':'1f02040201110e','4':'02060a121f0202','5':'1f101e0101110e','6':'0608101e11110e','7':'1f010204080808','8':'0e11110e11110e','9':'0e11110f01020c','-':'0000000e000000','+':'0004041f040400'};
  const digitSprites=new Map();
  function digit(ch,color){
    const key=ch+color;let c=digitSprites.get(key);
    if(!c){
      c=makeCanvas(7,9);const g=c.getContext('2d'),bits=DIGITS[ch].match(/../g).map(v=>parseInt(v,16));
      for(const pass of [0,1])bits.forEach((row,y)=>{for(let x=0;x<5;x++)if(row>>(4-x)&1){g.fillStyle=pass?color:'#120d1e';pass?g.fillRect(x+1,y+1,1,1):g.fillRect(x,y,3,3);}});
      digitSprites.set(key,c);
    }
    return c;
  }

  // ── Effect events ──
  const FIRE=['#fffbe0','#ffe680','#ffb52e','#f5731f','#b8351d','#4b2433'];
  const HOLY=['#ffffff','#fff3b8','#ffd257','#d99526'];
  const crowd=()=>enemies.length>90?.4:enemies.length>45?.7:1;
  function effect(type,x,y,life,extra){
    if(effects.length>=MAX_FX)effects.shift();
    effects.push({type,x,y,life,age:0,seed:Math.floor(Math.random()*1e6),...extra});
  }
  function shard(x,y,vx,vy,vz,color,life,size=1,z=6){
    if(shards.length>=MAX_SHARDS)shards.shift();
    shards.push({x,y,z,vx,vy,vz,color,life,max:life,size});
  }
  function sparks(x,y,colors,n,speed,life=.5){
    for(let i=0;i<Math.ceil(n*crowd());i++){const a=rand(0,TAU),s=rand(speed*.3,speed);shard(x,y,Math.cos(a)*s,Math.sin(a)*s*SQUASH,rand(30,110),colors[i%colors.length],rand(life*.5,life),Math.random()<.35?2:1);}
  }
  function scorch(x,y,color,size=1){
    if(scorches.length>=18)scorches.shift();
    scorches.push({x,y,color,size,life:2.6,max:2.6,seed:Math.floor(Math.random()*1e6)});
  }
  function hit(b,e){
    if(b.fx==='fire'){
      const size=Math.max(1,b.aoe/46);
      effect('fire',e.x,e.y,.58,{size});sparks(e.x,e.y,FIRE.slice(1,4),12*size,120,.7);scorch(e.x,e.y+6,'#ff7a24',size);
    }else if(b.isBoomerang){
      effect('holy',e.x,e.y,.4);sparks(e.x,e.y,HOLY,6,90,.4);
    }else if(b.fx==='arcane')effect('arcane',e.x,e.y,.24,{color:b.evolved?'#5fd8ff':'#8f6cff'});
    else if(b.isAxe||b.fx==='knife')effect('cut',e.x,e.y,.18,{angle:Math.atan2(b.vy,b.vx)});
    else if(b.isBouncer)effect('arcane',e.x,e.y,.26,{color:b.color});
    else if(b.fx==='mana')sparks(e.x,e.y,['#ffffff',b.color],4,70,.35);
  }
  // ── Boss skill visuals ──
  const SKILL={thorn:['#2f5a34','#6fae4a','#d8f08a','#7be05a'],ice:['#2f6cb8','#8fdcf6','#ffffff','#6fdcff'],rune:['#4a2aa0','#b070ff','#f4e0ff','#b060ff'],void:['#2a1058','#a83ae0','#ffb0ff','#c050ff'],
    light:['#c07a22','#ffd257','#ffffff','#ffd060'],sun:['#b8351d','#ff9a34','#fff3b0','#ff8a32'],poison:['#2f6a2a','#7ac83a','#e8ff9a','#8ae040'],slam:['#4a4458','#a89cb0','#efe6d8','#ffb070'],shadow:['#2a1748','#7c50cc','#ff8ab0','#a060ff']};
  let slamSound=0;
  function impact(h){
    const colors=SKILL[h.style]||SKILL.rune;
    if(time-slamSound>.09||time<slamSound){slamSound=time;Audio.bossSlam();}
    if(h.kind==='wave'){kickCamera(3.5);sparks(h.x,h.y,colors,16,170,.6);return;}
    if(h.kind==='lane'){if(!h.hold)effect('beam',h.x,h.y,.4,{angle:h.angle,length:h.length,width:h.width,colors});kickCamera(2);return;}
    const n=Math.max(1,h.r/26);kickCamera(Math.min(5,1.5+n));
    if(h.style==='sun'){effect('fire',h.x,h.y,.85,{size:h.r/24});effect('blast',h.x,h.y,.6,{size:h.r/46});scorch(h.x,h.y,'#ff7a24',2);}
    else if(h.style==='slam'||h.style==='shadow'){effect('blast',h.x,h.y,.5,{size:h.r/46});scorch(h.x,h.y,colors[3],1.4);}
    else if(h.style!=='void'&&h.style!=='poison')effect('spikes',h.x,h.y,.7,{r:h.r,colors,ice:h.style==='ice'});
    sparks(h.x,h.y,colors.slice(1),Math.min(22,7*n),110,.6);
  }
  function enrage(e){effect('summon',e.x,e.y,1,{size:2,color:'#ff5a3a'});effect('blast',e.x,e.y,.6,{size:2});}
  function afterimage(e){
    const art=PixelActors.forEnemy(e,currentMission);effect('ghost',e.x,e.y,.28,{img:monsterFrame(e,art),flip:player.x<e.x});
  }
  function lanePath(h,width=h.width){
    const c=Math.cos(h.angle)/PX,q=Math.sin(h.angle)/PX,w=width/2,x=h.x/PX-ox,y=h.y/PX-oy,l=h.length;
    p.beginPath();p.moveTo(x-q*w,y+c*w);p.lineTo(x+c*l-q*w,y+q*l+c*w);p.lineTo(x+c*l+q*w,y+q*l-c*w);p.lineTo(x+q*w,y-c*w);p.closePath();
  }
  // Warnings fill up from the inside; the attack lands exactly when they are full.
  function drawWarnings(view){
    for(const h of BossSkills.list()){
      const t=h.age-h.delay;if(t<0||t>=h.warn)continue;
      const u=Math.min(1,t/h.warn),x=sx(h.x),y=sy(h.y),blink=u>.75&&Math.floor(time*20)&1;
      if(h.kind==='lane'){
        p.fillStyle='#ff2436';p.globalAlpha=.34;lanePath(h);p.fill();p.globalAlpha=.5;lanePath(h,h.width*u);p.fill();p.globalAlpha=1;
        p.strokeStyle=blink?'#ffffff':'#ff8a8a';p.lineWidth=1;lanePath(h);p.stroke();
        for(let i=0;i<h.length;i+=55)light(h.x+Math.cos(h.angle)*i,h.y+Math.sin(h.angle)*i,h.width*1.5+18,'#ff4050',.62);
        continue;
      }
      const R=Math.round((h.kind==='wave'?h.r+30:h.r)/PX);if(!view(h,R*PX+30))continue;
      p.globalAlpha=.34;disc(p,x,y,R,'#ff2436');p.globalAlpha=.5;disc(p,x,y,R*u,'#ff2436');p.globalAlpha=1;
      ring(p,x,y,R,blink?'#ffffff':'#ff8a8a',{ratio:1,size:blink?2:1});light(h.x,h.y,R*PX*1.35+16,'#ff4050',.85);
      // Green lanes show where an incoming shock wave can be passed.
      if(h.kind==='wave')for(const g of h.gaps)for(let k=0;k<26;k+=2)for(const side of [-1,1]){const a=g+side*h.gap,q=R+4+k*4;p.fillStyle=side>0||k%4?'#9dff8a':'#e8ffd8';p.fillRect(Math.round(x+Math.cos(a)*q),Math.round(y+Math.sin(a)*q),2,2);}
    }
  }
  function drawPools(view){
    for(const h of BossSkills.list()){
      const t=h.age-h.delay-h.warn;if(t<0||h.kind!=='circle'||!h.hold||!view(h,h.r))continue;
      const R=Math.round(h.r/PX),x=sx(h.x),y=sy(h.y),c=SKILL[h.style],fade=Math.min(1,(h.hold-t)*2.5,t*8+.3);
      p.globalAlpha=Math.ceil(fade*4)/4*.82;p.drawImage(area('pool',R,Math.floor(time*6)%4,[c[0],c[1],c[2],'#ff5a6a']),x-R,y-R);p.globalAlpha=1;
      for(let i=0;i<7;i++){const q=(time*.8+hash(i,R))%1,a=hash(i,Math.round(h.x),Math.floor(time*.8+hash(i,R)))*TAU,d=Math.sqrt(hash(i,5))*R*.8;disc(p,x+Math.cos(a)*d,y+Math.sin(a)*d-q*8,(1-q)*2.8*fade,q<.4?c[2]:c[1]);}
      light(h.x,h.y,h.r*1.9,c[3],fade);glow(h.x,h.y,h.r,c[3],fade*.18);
    }
  }
  function drawSkills(){
    for(const h of BossSkills.list()){
      const t=h.age-h.delay-h.warn,c=SKILL[h.style]||SKILL.rune;
      if(t<0){
        // Falling objects make overhead attacks readable during the last part of the warning.
        const left=-t;
        if(h.kind==='circle'&&h.style==='sun'&&left<h.warn&&h.age>h.delay){
          const u=1-left/h.warn,x=sx(h.x),y=sy(h.y)-Math.round((1-u*u)*230),R=h.r/PX*.62;
          for(let i=0;i<10;i++){const a=i/10*TAU+time*2;line(p,x+Math.cos(a)*R,y+Math.sin(a)*R,x+Math.cos(a)*(R+6),y+Math.sin(a)*(R+6),'#ffb52e',3);}
          disc(p,x,y,R+2,'#f5731f');disc(p,x,y,R,'#ffb52e');disc(p,x-2,y-2,R*.74,'#ffe680');disc(p,x-4,y-4,R*.4,'#fffbe0');
          light(h.x,h.y,h.r*2.4,'#ff9a3a',u);glow(h.x,(y+oy)*PX,h.r*1.4,'#ff9a3a',.42);
        }else if(h.kind==='circle'&&h.style==='ice'&&h.r<50&&left<.22){
          const x=sx(h.x),y=sy(h.y)-Math.round(left/.22*120);for(let k=0;k<20;k++){const w=Math.round(5*(1-k/20));p.fillStyle='#8fdcf6';p.fillRect(x-w,y-k,w*2+1,1);p.fillStyle='#ffffff';p.fillRect(x-w,y-k,Math.max(1,w),1);}
        }
        continue;
      }
      if(h.kind==='wave'){
        const x=sx(h.x),y=sy(h.y),R=h.r/PX,n=Math.ceil(TAU*R/2.2),fade=Math.min(1,(h.reach-h.r)/40);p.globalAlpha=Math.max(.25,Math.ceil(fade*4)/4);
        for(let i=0;i<n;i++){
          const a=i/n*TAU;if(BossSkills.safeAngle(h,a))continue;
          const px=Math.round(x+Math.cos(a)*R),py=Math.round(y+Math.sin(a)*R);if(px<-9||py<-9||px>bw+9||py>bh+9)continue;
          const tall=3+Math.floor(hash(i,Math.floor(time*14))*6);p.fillStyle=c[0];p.fillRect(px-1,py-tall,3,tall+2);p.fillStyle=c[1];p.fillRect(px-1,py-tall,2,tall);p.fillStyle=c[2];p.fillRect(px,py-tall,1,2);
        }
        p.globalAlpha=1;for(let i=0;i<14;i++){const a=i/14*TAU;if(!BossSkills.safeAngle(h,a))light(h.x+Math.cos(a)*h.r,h.y+Math.sin(a)*h.r,52,c[3],.6*fade);}
      }else if(h.kind==='lane'&&h.hold)drawBeam(h.x,h.y,h.angle,h.length,h.width,c,Math.min(1,(h.hold-t)*5));
    }
  }
  function drawBeam(wx,wy,angle,length,width,colors,strength){
    const x=sx(wx),y=sy(wy),l=length/PX,w=width/PX*strength,cos=Math.cos(angle),sin=Math.sin(angle);
    for(const [k,color,a] of [[1,colors[0],.6],[.66,colors[1],.85],[.28,colors[2],1]]){
      const size=Math.max(1,Math.round(w*k));p.globalAlpha=a;p.fillStyle=color;
      for(let i=0;i<l;i+=Math.max(1,size>>2)){const wob=(hash(i,Math.floor(time*26),size)-.5)*3;p.fillRect(Math.round(x+cos*i-sin*wob-size/2),Math.round(y+sin*i+cos*wob-size/2),size,size);}
    }
    p.globalAlpha=1;for(let i=20;i<length;i+=60){light(wx+cos*i,wy+sin*i,width*2.6,colors[3],strength);glow(wx+cos*i,wy+sin*i,width*1.3,colors[3],strength*.16);}
  }
  function rayBlast(x,y,r){
    effect('ray',x,y,.42,{r});sparks(x,y,['#ffffff','#d8c0ff','#8a5cff'],12,150,.5);kickCamera(1.6);
  }
  function slash(side,length,halfAngle,evolved){
    effect('slash',player.x,player.y-4,.3,{side,length,halfAngle,evolved});
  }
  function death(e){
    const art=PixelActors.forEnemy(e,currentMission),img=monsterFrame(e,art),big=e.isBoss||e.isElite;
    effect('death',e.x,e.y,big?.3:.16,{img,flip:player.x<e.x});
    if(!art.samples){
      const w=img.width,h=img.height,d=makeCanvas(w,h).getContext('2d',{willReadFrequently:true});d.drawImage(img,0,0);
      const data=d.getImageData(0,0,w,h).data;art.samples=[];
      for(let y=1;y<h;y+=2)for(let x=1;x<w;x+=2){const i=(y*w+x)*4;if(data[i+3]>200&&data[i]+data[i+1]+data[i+2]>150)art.samples.push([x-w/2,y-h/2,`rgb(${data[i]},${data[i+1]},${data[i+2]})`]);}
    }
    const n=Math.min(art.samples.length,Math.round((big?90:22)*crowd())),away=Math.atan2(e.y-player.y,e.x-player.x);
    for(let i=0;i<n;i++){
      const [dx,dy,color]=art.samples[Math.floor(i/n*art.samples.length)];
      shard(e.x+dx*PX,e.y+6,dx*rand(3,8)+Math.cos(away)*40,rand(-22,22)+Math.sin(away)*30,rand(40,120),color,rand(.4,.8),2,Math.max(1,8-dy*PX));
    }
    if(big)effect('blast',e.x,e.y,.6,{size:e.isBoss?2.2:1.3});
  }
  function update(dt){
    for(const e of enemies)if((e.isBoss||e.isElite)&&!e.pixelSeen){
      e.pixelSeen=true;effect('summon',e.x,e.y,1.1,{size:e.isBoss?2:1.1,color:PixelActors.forEnemy(e,currentMission).eyes});sparks(e.x,e.y,['#ffffff',biome.seal[3]],18,150,.8);
    }
    for(const b of birdBombs)if(!b.pixelSeen){b.pixelSeen=true;effect('feather',b.x,b.y,.36,{color:b.color,size:b.r/14});}
    for(const b of lightningBolts)if(!b.pixelSeen){
      b.pixelSeen=true;effect('bolt',b.x,b.y,.46);sparks(b.x,b.y,['#ffffff','#c9a8ff','#8a5cff'],10,130,.45);scorch(b.x,b.y+6,'#a26bff');
    }
    let cast=null;
    for(const b of bullets)if(b.fx==='fire'&&Math.random()<.4)shard(b.x,b.y,rand(-25,25),rand(-20,20),rand(10,50),FIRE[1+Math.floor(Math.random()*3)],.4,1,4);
    for(const b of bullets)if(!b.pixelSeen){b.pixelSeen=true;if(b.owner==='player')cast=b.isBoomerang?'#ffd257':b.fx==='fire'?'#ff9a3a':cast;}
    if(cast)effect('cast',player.x,player.y+8,.42,{color:cast});
    for(const f of effects)f.age+=dt;
    effects=effects.filter(f=>f.age<f.life);
    for(const s of shards){
      s.life-=dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;s.vz-=330*dt;
      if(s.z<0){s.z=0;s.vz*=-.35;s.vx*=.55;s.vy*=.55;}
    }
    shards=shards.filter(s=>s.life>0);
    for(const s of scorches)s.life-=dt;
    scorches=scorches.filter(s=>s.life>0);
  }
  function reset(){biome=STAGES[currentMission]||STAGES.normal;effects=[];shards=[];scorches=[];lights=[];}

  // ── Drawing ──
  function drawGround(){
    const c0=Math.floor(ox/CHUNK),r0=Math.floor(oy/CHUNK);
    for(let cy=r0;cy*CHUNK<oy+bh;cy++)for(let cx=c0;cx*CHUNK<ox+bw;cx++)p.drawImage(groundChunk(biome,cx,cy),cx*CHUNK-ox,cy*CHUNK-oy);
    // Build one off-screen chunk per frame so walking into new ground never stalls.
    const c1=Math.floor((ox+bw)/CHUNK)+1,r1=Math.floor((oy+bh)/CHUNK)+1;
    prefetch:for(let cy=r0-1;cy<=r1;cy++)for(let cx=c0-1;cx<=c1;cx++)if(!chunks.has(biome.id+cx+','+cy)){groundChunk(biome,cx,cy);break prefetch;}
    eachSeal(cam.x,cam.y,s=>{
      p.drawImage(seals(biome)[0],sx(s.x)-80,sy(s.y)-58);
      p.globalAlpha=.42+Math.sin(time*1.6)*.2;p.drawImage(seals(biome)[1],sx(s.x)-80,sy(s.y)-58);p.globalAlpha=1;
      light(s.x,s.y,135,biome.seal[7],.5);
    });
    for(const s of scorches){
      const a=Math.min(1,s.life/1.2),x=sx(s.x),y=sy(s.y);p.globalAlpha=Math.ceil(a*4)/4*.75;
      for(let i=0;i<26*s.size;i++){
        const t=hash(s.seed,i)*TAU,r=Math.sqrt(hash(s.seed,i,2))*11*s.size;
        p.fillStyle=i%4?'#171523':'#2b2233';p.fillRect(Math.round(x+Math.cos(t)*r)-1,Math.round(y+Math.sin(t)*r*.6),3,2);
      }
      p.globalAlpha=1;
      const heat=s.life/s.max;
      for(let i=0;i<10*s.size;i++)if(hash(s.seed,i,6)<heat){const t=hash(s.seed,i,7)*TAU,r=hash(s.seed,i,8)*9*s.size;p.fillStyle=s.color;p.fillRect(Math.round(x+Math.cos(t)*r),Math.round(y+Math.sin(t)*r*.6),1,1);}
      light(s.x,s.y,44*s.size,s.color,heat*.9);glow(s.x,s.y,20*s.size,s.color,heat*.14);
    }
  }
  function shadow(x,y,r,a=.42){p.globalAlpha=a;p.fillStyle='#070a18';const h=Math.max(1,Math.round(r*.36));for(let j=-h;j<=h;j++){const w=Math.round(r*Math.sqrt(1-(j/(h+.5))**2));p.fillRect(x-w,y+j,w*2+1,1);}p.globalAlpha=1;}
  function drawFlame(x,y,seed,size=1){
    const colors=biome.fire;
    for(let k=0;k<3;k++)for(let i=0;i<5;i++){
      const t=((time*2.4+i/5+hash(seed,i))%1),r=(1-t)*(4.4-k*1.35)*size;
      disc(p,x+Math.sin(time*9+i*2+seed)*t*1.8,y-t*(12-k*3)*size,r,colors[k]);
    }
  }
  function bar(x,y,w,h,value,color){
    x=Math.round(x-w/2);p.fillStyle='#0c0f1c';p.fillRect(x-1,y-1,w+2,h+2);p.fillStyle='#333a55';p.fillRect(x,y,w,h);
    const f=Math.round(w*Math.max(0,Math.min(1,value)));p.fillStyle=color;p.fillRect(x,y,f,h);
  }

  const bossChest=PixelArt.double(chest);
  function drawChest(c){
    const x=sx(c.x),y=sy(c.y),R=Math.round(CHEST_RADIUS/PX),img=c.boss?bossChest:chest,shake=c.inside?Math.round(Math.sin(time*40)*c.progress*1.6):0,color=c.boss?'#ffd257':'#b98cff';
    p.globalAlpha=c.inside?.3:.16;disc(p,x,y,R,color);p.globalAlpha=1;
    ring(p,x,y,R,color,{ratio:1,gap:14,phase:time*.06});
    // the outline fills clockwise while the player stands inside
    const n=Math.ceil(TAU*R);p.fillStyle='#fffbe0';
    for(let i=0;i<n*c.progress;i++){const a=i/n*TAU-Math.PI/2;p.fillRect(Math.round(x+Math.cos(a)*R)-1,Math.round(y+Math.sin(a)*R)-1,3,3);}
    shadow(x,y+(c.boss?9:5),c.boss?17:9,.4);p.drawImage(img,x-(img.width>>1)+shake,y-(img.height>>1)-(c.boss?3:1));
    light(c.x,c.y,c.boss?150:95,color,1);
    for(let i=0;i<4;i++)glow(c.x,c.y-14-i*26,(c.boss?24:15)-i*2,color,(c.boss?.34:.24)-i*.05);
    if(c.progress>.05&&gState==='play')for(let i=0;i<3;i++){const t=(time*1.6+i/3)%1,a=i*2.1+time;p.fillStyle='#fff1a8';p.fillRect(Math.round(x+Math.cos(a)*(1-t)*R*.8),Math.round(y+Math.sin(a)*(1-t)*R*.8),2,2);}
    labels.push([c.x,c.y-R*PX*.5,c.inside?((1-c.progress)*CHEST_OPEN_SECONDS).toFixed(1)+' 秒':'站在圈内开箱',c.inside?'#ffffff':'#ffe08a',1,c.inside?16:11]);
  }
  function collectDrops(view){
    const drop=(d,img,color,strength,label,labelColor='#fff3c4')=>{
      if(!view(d,20))return;
      const bob=Math.round(Math.sin(d.bobTime||0)*2),x=sx(d.x),y=sy(d.y);
      shadow(x,y+6,5,.35);p.drawImage(img,x-(img.width>>1),y-(img.height>>1)+bob-2);
      light(d.x,d.y,38,color,strength);glow(d.x,d.y,20,color,.16*strength+.06);
      if(label)labels.push([d.x,d.y+20,label,labelColor]);
    };
    let n=0;
    for(const g of gems){
      if(!view(g,10))continue;
      const high=g.xp>=20,x=sx(g.x),y=sy(g.y)+Math.round(Math.sin(g.bobTime));
      p.drawImage(high?gemBlue:gemGreen,x-3,y-3);
      if(n++<60)light(g.x,g.y,high?26:17,high?'#4fb4ff':'#4fe06a',.6);
    }
    for(const f of fragPickups)drop(f,PixelIcons.canvas('shard'),'#7be05a',.7,'+'+f.amount);
    for(const d of torchDrops)drop(d,PixelIcons.canvas(d.def.icon),d.def.type==='heal'?'#5fe06a':'#ffc34a',.7);
    for(const d of bossDropItems)drop(d,PixelIcons.canvas(d.item.icon),d.item.color,1);
    for(const d of equipDrops){
      if(view(d,20)&&(d.eq.rarity==='epic'||d.eq.rarity==='legend'))for(let i=0;i<3;i++)glow(d.x,d.y-14-i*20,13-i*2,d.color,.3-i*.07);
      drop(d,PixelIcons.canvas(d.eq.slotType==='weapon'?'sword':d.eq.slotType),d.color,1,d.eq.name,d.color);
    }
    for(const h of hiddenPassivePickups)if(!h.collected)drop(h,PixelIcons.canvas(h.def.icon),'#ffc34a',.9,h.def.name,'#ffe08a');
    for(const c of chestDrops)if(view(c,90))drawChest(c);
  }

  function monsterFrame(e,art){
    const n=art.canvases.length;return art.canvases[n>1?Math.floor(time*art.rate+(e.breathOffset||0))%n:0];
  }
  function drawMonster(e){
    const art=PixelActors.forEnemy(e,currentMission),img0=monsterFrame(e,art),left=player.x<e.x,phase=time*7+(e.breathOffset||0);
    const lift=(art.float?art.float+Math.round(Math.sin(phase*.5)*1.5):0)+Math.round((e.hop||0)/PX),bounce=art.float||art.boss?0:Math.round(Math.abs(Math.sin(phase)));
    const w=img0.width,h=img0.height,x=sx(e.x),foot=sy(e.y)+Math.round(h/2),top=foot-h-lift;
    const frozen=freezeActive>0&&!e.isBoss,flash=e.flashTimer>0&&!frozen;
    let img=left?flip(img0):img0;
    shadow(x,foot,Math.round(w*.38));
    if(e.isBoss||e.isElite){
      const color=e.isBoss?'#ffbb32':'#c07bff';
      ring(p,x,foot,w*.55,color,{ratio:.38,gap:10,phase:time*.12});light(e.x,e.y,w*PX*1.1,color,.55);
    }
    light(e.x,e.y,Math.max(w,h)*PX*.95,'#c4d0ff',.55);
    if(flash)img=tint(img,'#ffffff');
    const tremble=e.cast&&!e.cast.move&&!e.hop?Math.floor(time*30)&1:0,left0=x-(w>>1)+tremble;
    if(e.skills?.rage){light(e.x,e.y,w*PX*1.4,'#ff5a3a',.55+Math.sin(time*7)*.15);glow(e.x,e.y,w*PX*.75,'#ff4a2a',.13);}
    if(art.alpha&&!flash)p.globalAlpha=art.alpha;
    if(art.legs){
      const step=Math.sin(phase)>0?1:0,s=art.split;
      p.drawImage(img,0,0,w,art.legs,left0,top-bounce,w,art.legs);
      p.drawImage(img,0,art.legs,s,h-art.legs,left0,top+art.legs-step,s,h-art.legs);
      p.drawImage(img,s,art.legs,w-s,h-art.legs,left0+s,top+art.legs-(1-step),w-s,h-art.legs);
    }else p.drawImage(img,left0,top-bounce);
    p.globalAlpha=1;
    if(frozen){p.globalAlpha=.5;p.drawImage(tint(img,'#7fd0ff'),left0,top-bounce);p.globalAlpha=1;}
    if(art.eyes&&!flash)glow(e.x,e.y-(lift+h*.12)*PX,9,art.eyes,.28);
    return {x,top,w};
  }
  function drawHero(){
    const hero=player,moving=Math.hypot(hero.vx,hero.vy)>10,cast=feedback.attackAnim>.12,left=Math.cos(hero.facing)<-.1;
    const step=moving?Math.floor(_breathPhase*9)%4:0,feet=moving?[1,0,2,0][step]:0,bob=moving?step&1:Math.floor(_breathPhase*1.7)&1;
    let img=PixelActors.hero(feet,bob,moving,cast);if(left)img=flip(img);
    const MAGE_H=32,x=sx(hero.x),foot=sy(hero.y)+6,left0=x-(left?PixelActors.HERO_W-13:13);
    shadow(x,foot,8);
    for(const t of feedback.trails){
      p.globalAlpha=Math.ceil(t.life/.22*3)/3*.4;p.drawImage(tint(img,'#6fe8ff'),left0+sx(t.x)-x,foot-MAGE_H+1+sy(t.y)-sy(hero.y));
    }
    p.globalAlpha=1;
    const hurt=hero.invincible>0&&feedback.hurt>0&&Math.floor(hero.invincible*18)&1;
    p.drawImage(hurt?tint(img,'#ff8a8a'):img,left0,foot-MAGE_H+1);
    const tipX=hero.x+(left?-1:1)*(cast?10:8)*PX,tipY=hero.y-(cast?22:16)*PX;
    light(hero.x,hero.y-6,175,'#ffe2b8',1);light(tipX,tipY,cast?70:40,'#ff9a3a',.7);
    glow(tipX,tipY,cast?22:13,'#ff9a3a',cast?.6:.34);
  }

  // Rotated holy blades are sampled once per angle so their pixels stay on the grid.
  const bladeRows=['......kyk......','.....kywyk.....','.....kywyk.....','.....kywyk.....','.....kywyk.....','.kkkkkywykkkkk.','kyyyyywwwyyyyyk','kGGGGGywyGGGGGk','.kkkkkywykkkkk.','.....kyGyk.....','.....kyGyk.....','.....kyGyk.....','.....kyGyk.....','......kGk......','.......k.......'];
  const bladeBase=sprite(bladeRows,{k:'#8a4a16',y:'#ffd257',w:'#ffffff',G:'#ffeaa0'}),blades=[];
  function blade(angle){
    const i=((Math.round(angle/TAU*24)%24)+24)%24;
    if(!blades[i]){const c=blades[i]=makeCanvas(21,21),g=c.getContext('2d');g.imageSmoothingEnabled=false;g.translate(10.5,10.5);g.rotate(i/24*TAU);g.drawImage(bladeBase,-7.5,-7.5);}
    return blades[i];
  }
  const SHOTS={
    leaf:sprite(['....ll...','..lleel..','.leeEeel.','leeEeel..','.eEeel...','..ell....'],{l:'#d8f08a',e:'#7bc84a',E:'#2f6a34'}),
    bat:sprite(['p..p.p..p','ppPPPPPpp','pPPyPyPPp','.p.PPP.p.','....p....'],{p:'#5a3a9a',P:'#b48aff',y:'#fff07a'}),
    ice:sprite(['..bccw...','bbccwwww.','bbcccwwww','bbccwwww.','..bccw...'],{b:'#3f86cc',c:'#8fdcf6',w:'#ffffff'}),
    sting:sprite(['..gyy....','gggyyYYY.','gggyyYYYY','gggyyYYY.','..gyy....'],{g:'#5a9a2a',y:'#b0e04a',Y:'#f4ffc0'}),
    eye:sprite(['..www..','.wwvww.','wwvkvww','wwvkvww','wwvkvww','.wwvww.','..www..'],{w:'#fff0ff',v:'#d05cff',k:'#1a0e34'}),
    spark:sprite(['...y...','.o.y.o.','..yYy..','yyYwYyy','..yYy..','.o.y.o.','...y...'],{y:'#ffc34a',Y:'#fff1a8',w:'#ffffff',o:'#f5731f'}),
  };
  const DAGGER=PixelArt.outline(sprite(['...y.......','mmmygWWWWw.','MMMygssWWWw','...y.......'],{y:'#ffd257',g:'#b06f22',m:'#a8703f',M:'#5f382a',W:'#d3dde6',w:'#ffffff',s:'#93a7ba'}));
  const WING_UP=['....WW....ww..','...WWW...wkwo.','...WWWw.wwww..','....WWwwwww...','....WWwwwww...','.....wwwwww...','....wwwwwww...','.WWwwwwwww....','WWWwwwwww.....','....wwww......'];
  const BIRDS={peachone:{w:'#fff6e4',W:'#d3dde6',k:'#17122b',o:'#ff8b2b'},ebonywings:{w:'#5a5282',W:'#7f76b0',k:'#ffd257',o:'#d9995a'},vandalier:{w:'#b894ff',W:'#ffd257',k:'#17122b',o:'#ff8b2b'}};
  function birdFrame(id){
    const set=BIRDS[id];if(!set.frames)set.frames=[PixelIcons.canvas(id),PixelArt.outline(sprite(WING_UP,set))];
    return set.frames[Math.floor(time*8)&1];
  }
  const areas=new Map();
  function area(kind,R,frame,colors){
    const key=kind+R+'_'+frame+colors[0];let c=areas.get(key);
    if(!c){
      if(areas.size>60)areas.clear();
      c=makeCanvas(R*2+1,R*2+1);const g=c.getContext('2d'),shift=frame*7;
      for(let y=-R;y<=R;y++)for(let x=-R;x<=R;x++){
        const d=Math.hypot(x,y),edge=kind==='pool'?R*(.9+noise(Math.atan2(y,x)*3+9,frame*.6,4)*.1):R;if(d>edge)continue;
        if(kind==='haze'){if((x+y)&1||d<R*.35&&hash(x,y,3)<.6)continue;g.fillStyle=colors[d>R*.8?1:0];}
        else{const n=noise((x+shift)/7,(y-shift*.6)/5,17);g.fillStyle=colors[d>edge-2?3:n>.72?2:n>.42?1:0];}
        g.fillRect(x+R,y+R,1,1);
      }
      areas.set(key,c);
    }
    return c;
  }
  const held=id=>player.weapons.find(w=>w.defId===id);
  // Persistent weapon areas lie on the floor, underneath every character.
  function drawGroundWeapons(view){
    const garlic=held('garlic');
    if(garlic){
      const world=(WEAPON_DEFS.garlic.range+(garlic.bonusRange||0))*playerStats.area*(1+(garlic.bonusArea||0)),R=Math.round(world/PX),x=sx(player.x),y=sy(player.y);
      const colors=garlic.evolved?['#7a3ad0','#ff5f9a','#ffb0d0']:['#a8e8a0','#e8ffc8','#ffffff'];
      p.globalAlpha=.24;p.drawImage(area('haze',R,0,colors),x-R,y-R);p.globalAlpha=.75;
      ring(p,x,y,R,colors[1],{ratio:1,gap:16,phase:time*.05});ring(p,x,y,R-3,colors[0],{ratio:1,gap:9,phase:-time*.07});p.globalAlpha=1;
      for(let i=0;i<9;i++){const a=i/9*TAU+time*.9,q=R*(.72+Math.sin(time*2+i*2)*.18),px=x+Math.cos(a)*q,py=y+Math.sin(a)*q;disc(p,px,py,1.6,colors[1]);disc(p,px-Math.cos(a+1.4)*3,py-Math.sin(a+1.4)*3,1,colors[0]);}
      light(player.x,player.y,world*1.25,colors[0],.5);
    }
    for(const z of waterZones){
      if(!view(z,z.r))continue;
      const R=Math.round(z.r/PX),x=sx(z.x),y=sy(z.y),fade=Math.min(1,z.life*2.5,(z.maxLife-z.life)*8+.3);
      const colors=z.evolved?['#4a2aa8','#7448d4','#c9a0ff','#f0dcff']:['#2456b8','#3f8ae8','#9ce4ff','#e4fbff'];
      p.globalAlpha=Math.ceil(fade*4)/4*(R>70?.32:.74);p.drawImage(area('pool',R,Math.floor(time*6)%4,colors),x-R,y-R);p.globalAlpha=1;
      for(let i=0;i<Math.min(16,R/3);i++){
        const t=(time*.9+hash(i,R))%1,a=hash(i,Math.floor(time*.9+hash(i,R)),Math.round(z.x))*TAU,q=Math.sqrt(hash(i,3,R))*R*.85;
        disc(p,x+Math.cos(a)*q,y+Math.sin(a)*q-t*7,(1-t)*2.6*fade,t<.5?colors[3]:colors[2]);
      }
      light(z.x,z.y,z.r*1.5,colors[1],fade*(R>70?.45:.9));if(R<=70)glow(z.x,z.y,z.r*1.1,colors[1],fade*.2);
    }
    for(const z of birdBombZones){
      const x=sx(z.cx),y=sy(z.cy),R=z.r/PX;ring(p,x,y,R,z.color,{ratio:1,gap:10,phase:time*.25});ring(p,x,y,R*.55,z.color,{ratio:1,gap:5,phase:-time*.35});
      p.fillStyle=z.color;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])p.fillRect(Math.round(x+dx*R)-1,Math.round(y+dy*R)-1,3,3);
      light(z.cx,z.cy,z.r*2,z.color,.6);
    }
    if(held('bible')&&bibleOrbs[0]?.x)ring(p,sx(player.x),sy(player.y),Math.hypot(bibleOrbs[0].x-player.x,bibleOrbs[0].y-player.y)/PX,held('bible').evolved?'#7448d4':'#c98a3a',{ratio:1,gap:18,phase:time*.06});
  }
  function drawCompanions(){
    const bible=held('bible');
    if(bible)for(const o of bibleOrbs){
      if(!o.x)continue;
      const color=bible.evolved?'#b070ff':'#ffd257',x=sx(o.x),y=sy(o.y),img=PixelIcons.canvas(bible.evolved?'unholyvespers':'bible'),s=Math.max(1,Math.round(o.r/15));
      const back=Math.atan2(o.y-player.y,o.x-player.x)-Math.PI/2;
      for(let i=1;i<7;i++){p.globalAlpha=1-i*.13;disc(p,x+Math.cos(back)*i*3.4+Math.sin(time*9+i)*1.5,y+Math.sin(back)*i*3.4,2.6-i*.35,i<3?'#fff6d8':color);}
      p.globalAlpha=1;p.drawImage(img,x-8*s,y-8*s,16*s,16*s);light(o.x,o.y,62,color,.9);glow(o.x,o.y,26,color,.32);
    }
    for(const id of ['peachone','ebonywings','vandalier']){
      const w=held(id);if(!w)continue;
      const def=WEAPON_DEFS[id==='vandalier'?'peachone':id],a=birdAngle[id==='ebonywings'?1:0],orbit=(def.range+(w.bonusRange||0))*playerStats.area*(1+(w.bonusArea||0));
      const bx=player.x+Math.cos(a)*orbit,by=player.y+Math.sin(a)*orbit,goesLeft=Math.sin(a)*(id==='ebonywings'?-1:1)>0,img=birdFrame(id);
      shadow(sx(bx),sy(by)+16,4,.3);p.drawImage(goesLeft?flip(img):img,sx(bx)-8,sy(by)-8+Math.round(Math.sin(time*6)));
      light(bx,by,46,'#fff0d0',.6);
    }
  }
  function drawAxe(b,x,y){
    // The blade is on the leading side of the spin; axes thrown left are mirrored and spin the other way.
    const icon=PixelIcons.canvas(b.isSpiral?'deathspiral':'axe'),left=b.vx<0,spin=(b.spinAngle||0)*(left?-1:1),scale=Math.max(1,b.r/PX/6),img=rotated(left?flip(icon):icon,spin,scale,left?.6:.4,.55);
    const colors=b.isSpiral?['#ffffff','#c9a0ff','#7448d4']:['#ffffff','#b8cbdc','#6f86a8'],head=spin-Math.PI/2+(left?-.5:.5),dir=left?1:-1;
    for(let i=2;i<17;i++){const a=head+dir*i*.13,q=10.5*scale;p.globalAlpha=1-i*.05;p.fillStyle=colors[Math.min(2,i>>2)];const k=i<8?2:1;p.fillRect(Math.round(x+Math.cos(a)*q),Math.round(y+Math.sin(a)*q),k,k);}
    p.globalAlpha=1;p.drawImage(img,x-(img.width>>1),y-(img.height>>1));
    light(b.x,b.y,44,colors[1],.7);
  }
  function drawBullet(b){
    const x=sx(b.x),y=sy(b.y),r=Math.max(2,b.r/PX);
    if(b.owner==='enemy'){
      const pulse=Math.sin(time*16)>0?1:0,shape=SHOTS[b.look];
      if(shape){
        const spin=b.look==='leaf'||b.look==='spark'?time*8:b.look==='bat'||b.look==='eye'?0:Math.atan2(b.vy,b.vx),img=rotated(shape,spin,1.3);
        p.globalAlpha=.75;disc(p,x,y,r+3+pulse,'#c01840');p.globalAlpha=1;p.drawImage(img,x-(img.width>>1),y-(img.height>>1));
        light(b.x,b.y,34,'#ff4766',.9);glow(b.x,b.y,17,'#ff4766',.34);return;
      }
      disc(p,x,y,r+1+pulse,'#7d1138');disc(p,x,y,r,'#ff4766');disc(p,x,y,r*.5,'#fff0dc');
      light(b.x,b.y,34,'#ff4766',.9);glow(b.x,b.y,18,'#ff4766',.4);return;
    }
    if(b.isBoomerang){
      const s=Math.max(1,Math.round(b.r/9)),spin=b.spinAngle||0;
      b.trail.forEach((t,i)=>{if(i%3===0){p.globalAlpha=.12+i*.05;p.drawImage(tint(blade(spin-(8-i)*.2),'#ffb52e'),sx(t.x)-10*s,sy(t.y)-10*s,21*s,21*s);}});p.globalAlpha=1;
      for(const o of [0,Math.PI])for(let i=0;i<16;i++){
        const a=spin+o-i*.1,q=(10-i*.12)*s;p.fillStyle=HOLY[Math.min(3,i>>2)];const k=i<6?2:1;p.fillRect(Math.round(x+Math.cos(a)*q),Math.round(y+Math.sin(a)*q),k,k);
      }
      const img=blade(spin);p.drawImage(img,x-10*s,y-10*s,21*s,21*s);
      light(b.x,b.y,75,'#ffd257',1);glow(b.x,b.y,34,'#ffcf5a',.42);return;
    }
    if(b.fx==='fire'){
      const pts=[...b.trail,{x:b.x,y:b.y}],n=pts.length;
      const layers=[[.96,FIRE[4],0],[.8,FIRE[3],1],[.58,FIRE[2],3],[.36,FIRE[1],5],[.2,FIRE[0],7]];
      for(const [size,color,from] of layers)for(let i=Math.max(from,0);i<n;i++){
        const t=(i+1)/n,j=(hash(i,Math.floor(time*20),b.r)-.5)*7*(1-t);
        disc(p,sx(pts[i].x)+j,sy(pts[i].y)+j-(1-t)*3,r*size*(.12+t*t*.88),color);
      }
      light(b.x,b.y,105,'#ff8a32',1);glow(b.x,b.y,46,'#ff8426',.5);return;
    }
    if(b.isAxe){drawAxe(b,x,y);return;}
    if(b.fx==='knife'){
      const a=Math.atan2(b.vy,b.vx),img=rotated(DAGGER,a,Math.max(1,b.r/4)),color=b.evolved?'#ffd257':'#9ad0ff';
      for(let i=0;i<9;i++){p.globalAlpha=.8-i*.085;p.fillStyle=i<3?'#ffffff':color;p.fillRect(Math.round(x-Math.cos(a)*(6+i*2)),Math.round(y-Math.sin(a)*(6+i*2)),2,i<4?2:1);}
      p.globalAlpha=1;p.drawImage(img,x-(img.width>>1),y-(img.height>>1));light(b.x,b.y,30,color,.6);return;
    }
    if(b.fx==='mana'){
      const from=b.trail[0]||b,top=Math.min(y,sy(from.y)),bottom=Math.max(y,sy(from.y)),gold=b.evolved;
      for(const [w,color,a] of [[1,gold?'#c07a22':'#1c8f86',gold?.3:.5],[.68,gold?'#ffc34a':'#45dcb8',gold?.45:.7],[.3,'#f4ffe8',gold?.75:.92]]){
        p.globalAlpha=a;p.fillStyle=color;
        for(let q=top;q<bottom;q+=3){const wave=(hash(q+oy,Math.floor(time*24),w*10)-.5)*3,end=Math.min(1,.45+Math.min(q-top,bottom-q)/14),half=Math.max(1,Math.round(r*w*end+wave));p.fillRect(x-half,q,half*2,3);}
      }
      p.globalAlpha=1;for(let i=0;i<5;i++){const q=top+hash(i,Math.floor(time*15))*(bottom-top),d=(hash(i,Math.floor(time*15),2)-.5)*r*2.6;p.fillStyle='#ffffff';p.fillRect(Math.round(x+d),Math.round(q)-1,1,3);p.fillRect(Math.round(x+d)-1,Math.round(q),3,1);}
      for(let i=0;i<3;i++){const wy=(top+(bottom-top)*(i+.5)/3+oy)*PX;light(b.x,wy,b.r*3,b.color,.7);glow(b.x,wy,b.r*1.8,b.color,gold?.12:.22);}
      return;
    }
    if(b.isRay){
      const pts=[...b.trail,{x:b.x,y:b.y}];
      for(const [w,color,a] of [[7,'#4a2aa8',.55],[4,b.color,.9],[2,'#ffffff',1]]){p.globalAlpha=a;for(let i=1;i<pts.length;i++){const s=Math.max(1,Math.round(w*(.25+.75*i/pts.length)));line(p,sx(pts[i-1].x),sy(pts[i-1].y),sx(pts[i].x),sy(pts[i].y),color,s);}}
      p.globalAlpha=1;disc(p,x,y,5,b.color);disc(p,x,y,3,'#ffffff');
      for(let i=1;i<pts.length;i+=4){light(pts[i].x,pts[i].y,62,b.color,.8);glow(pts[i].x,pts[i].y,24,b.color,.2);}glow(b.x,b.y,30,b.color,.45);return;
    }
    if(b.isBouncer){
      b.trail.forEach((t,i)=>{p.globalAlpha=.25+i*.08;disc(p,sx(t.x),sy(t.y),r*(i+2)/11,b.color);});p.globalAlpha=1;
      const img=rotated(PixelIcons.canvas('runetracer'),time*6,Math.max(.8,r/6));p.drawImage(img,x-(img.width>>1),y-(img.height>>1));
      ring(p,x,y,r+4,b.color,{ratio:1,gap:4,phase:time*1.4});light(b.x,b.y,56,b.color,.9);glow(b.x,b.y,24,b.color,.36);return;
    }
    const arcane=b.evolved?['#1f6ad0','#5fd8ff','#2f9cf0','#eaffff','#b8f4ff']:['#5a3fc0','#9a7cff','#8f6cff','#f3eaff','#d9c8ff'];
    b.trail.forEach((t,i)=>disc(p,sx(t.x),sy(t.y),r*(i+1)/11,arcane[i<4?0:1]));
    disc(p,x,y,r,arcane[2]);disc(p,x,y,r*.55,arcane[3]);
    p.fillStyle=arcane[4];p.fillRect(x-r-1,y,r*2+3,1);p.fillRect(x,y-r-1,1,r*2+3);
    light(b.x,b.y,48,arcane[2],.9);glow(b.x,b.y,20,arcane[2],.45);
  }

  function drawEffect(f){
    const t=f.age/f.life,x=sx(f.x),y=sy(f.y),fade=1-t;
    if(f.type==='fire'){
      const R=15*f.size;
      if(t<.75){p.globalAlpha=t<.45?1:.6;ring(p,x,y+3,R*(.7+t*1.1),t<.35?FIRE[1]:FIRE[3],{size:t<.3?2:1,gap:t>.45?9:0});p.globalAlpha=1;}
      for(const pass of [0,1])for(let i=0;i<10;i++){
        const a=hash(f.seed,i)*TAU,late=hash(f.seed,i,2)*.25,q=Math.max(0,t-late*.5),d=R*(.2+hash(f.seed,i,3)*.55)*Math.min(1,.35+q*2);
        const size=R*(.34+hash(f.seed,i,4)*.22)*Math.max(0,1-Math.pow(Math.min(1,q*1.15),2));
        const k=Math.min(5,Math.floor(q*5.6+hash(f.seed,i,5))+(pass?0:1));
        disc(p,x+Math.cos(a)*d,y+Math.sin(a)*d*.8-q*9*f.size-(pass?1:0),size*(pass?.62:1),FIRE[k]);
      }
      if(t<.1)for(let i=0;i<5;i++)disc(p,x+(hash(f.seed,i,9)-.5)*R,y+(hash(f.seed,i,10)-.5)*R*.8,R*.45,'#fffbe0');
      light(f.x,f.y,150*f.size*(1-t*.5),'#ff8a32',fade*1.3);glow(f.x,f.y,62*f.size,'#ff8426',fade*.55);
    }else if(f.type==='bolt'){
      const strike=t<.32?0:t<.42?-1:1;
      if(strike>=0){
        const s=f.seed+strike*77,top=Math.min(-4,y-190),n=11,pts=[];
        for(let i=0;i<=n;i++)pts.push([x+(i===n?0:(hash(s,i)-.5)*(26-i)),top+(y-top)*i/n]);
        const alpha=strike?Math.ceil((1-t)*6)/4:1;p.globalAlpha=Math.min(1,alpha);
        const forks=[3,6,8].map((i,k)=>{const dir=hash(s,i,5)>.5?1:-1;return [pts[i],[pts[i][0]+dir*(8+k*2),pts[i][1]+9],[pts[i][0]+dir*(11+hash(s,i,6)*8),pts[i][1]+21]];});
        for(const [w,color] of [[4,'#5b2fd6'],[2,'#b08cff'],[1,'#ffffff']]){
          for(let i=0;i<n;i++)line(p,...pts[i],...pts[i+1],color,w);
          if(w<4)for(const q of forks){line(p,...q[0],...q[1],color,w>1?2:1);line(p,...q[1],...q[2],color,1);}
        }
        p.globalAlpha=1;
      }
      ring(p,x,y+4,6+t*18,t<.5?'#e6d8ff':'#8a5cff',{size:t<.3?2:1,gap:t>.4?7:0});
      if(t<.3){disc(p,x,y+2,6,'#b08cff');disc(p,x,y+2,3,'#ffffff');}
      light(f.x,f.y-20,165,'#9a6cff',fade*1.4);glow(f.x,f.y,58,'#8a5cff',fade*.6);glow(f.x,f.y-90,70,'#7a4cf0',strike===-1?.08:fade*.3);
    }else if(f.type==='holy'){
      const len=5+t*13;p.globalAlpha=Math.ceil(fade*4)/4;
      for(const [dx,h] of [[-6,17],[0,28],[6,20]]){p.fillStyle=HOLY[1];const q=Math.round(h*Math.min(1,fade*1.4));p.fillRect(x+dx,y+5-q,1,q);if(!dx)p.fillRect(x-1,y+7-q,3,q-4);}
      for(let i=0;i<4;i++){const a=i*Math.PI/2+.4;line(p,x+Math.cos(a)*len*.4,y+Math.sin(a)*len*.4,x+Math.cos(a)*len,y+Math.sin(a)*len,HOLY[i&1?2:1]);}
      ring(p,x,y+5,6+t*10,HOLY[2]);p.globalAlpha=1;if(t<.25)disc(p,x,y,5,'#ffffff');
      light(f.x,f.y,95,'#ffd98a',fade*1.2);glow(f.x,f.y,40,'#ffcf5a',fade*.5);
    }else if(f.type==='arcane'){
      for(let i=0;i<6;i++){const a=i/6*TAU+f.seed,q=3+t*9;line(p,x+Math.cos(a)*q*.5,y+Math.sin(a)*q*.5,x+Math.cos(a)*q,y+Math.sin(a)*q,i&1?'#ffffff':f.color);}
      light(f.x,f.y,55,f.color,fade);glow(f.x,f.y,24,f.color,fade*.45);
    }else if(f.type==='ray'){
      const R=f.r/PX,u=1-(1-t)**2;
      for(let i=0;i<12;i++){const a=i/12*TAU+f.seed,q=R*(.25+u*.7);line(p,x+Math.cos(a)*q*.45,y+Math.sin(a)*q*.45,x+Math.cos(a)*q,y+Math.sin(a)*q,i&1?'#ffffff':'#b894ff',t<.4?2:1);}
      ring(p,x,y,R*(.35+u*.65),t<.4?'#ffffff':'#b894ff',{ratio:1,size:t<.35?3:t<.7?2:1,gap:t>.5?12:0});if(t<.25)disc(p,x,y,R*.3,'#f0e4ff');
      light(f.x,f.y,f.r*2,'#a478ff',fade*1.3);glow(f.x,f.y,f.r*.95,'#8a5cff',fade*.5);
    }else if(f.type==='cut'){
      const a=f.angle+.7,q=11*Math.min(1,.4+t*2),w=t<.4?2:1;line(p,x-Math.cos(a)*q,y-Math.sin(a)*q,x+Math.cos(a)*q,y+Math.sin(a)*q,t<.5?'#ffffff':'#a8c4dc',w);
      light(f.x,f.y,40,'#dcecff',fade);
    }else if(f.type==='slash'){
      const R=f.length/PX*.96,n=Math.ceil(R*f.halfAngle*2.6),colors=f.evolved?['#ffffff','#ff9fb0','#e8483f','#7a1640']:['#ffffff','#ffe680','#ff9a3a','#b8501d'],head=Math.min(1,t*3),tail=Math.max(0,(t-.4)/.6);
      for(let i=0;i<=n;i++){
        const u=i/n;if(u>head||u<tail)continue;
        const a=(u-.5)*f.halfAngle*2.3,w=Math.sin(u*Math.PI)*10*(1-t*.45);
        for(let k=0;k<w;k++){const q=R-k*1.1;p.fillStyle=colors[Math.min(3,Math.floor(k/w*4))];p.fillRect(Math.round(x+f.side*Math.cos(a)*q),Math.round(y+Math.sin(a)*q),1,2);}
      }
      if(t<.45){
        const a=(head-.5)*f.halfAngle*2.3,ex=x+f.side*Math.cos(a)*R,ey=y+Math.sin(a)*R;let px=x,py=y;
        for(let i=1;i<=8;i++){const u=i/8,nx=x+(ex-x)*u,ny=y+(ey-y)*u-Math.sin(u*Math.PI)*12*(head-.5);line(p,px,py,nx,ny,f.evolved?'#7a1640':'#5f382a',i<6?2:1);px=nx;py=ny;}
      }
      const cx=f.x+f.side*f.length*.75;light(cx,f.y,f.length*.8,colors[2],fade);glow(cx,f.y,f.length*.42,colors[2],fade*.26);
    }else if(f.type==='feather'){
      const s=Math.max(1,f.size);
      if(t<.3){const q=(1-t/.3)*46;line(p,x+q*.35,y-q-14,x+q*.2,y-q,f.color,3);line(p,x+q*.35,y-q-10,x+q*.2,y-q,'#ffffff',1);}
      else{const u=(t-.3)/.7;for(let i=0;i<8;i++){const a=i/8*TAU+f.seed,q=(3+u*11)*s;line(p,x+Math.cos(a)*q*.55,y+Math.sin(a)*q*.55,x+Math.cos(a)*q,y+Math.sin(a)*q,i&1?'#ffffff':f.color,u<.4?2:1);}ring(p,x,y,(5+u*9)*s,f.color,{gap:u>.5?6:0});if(u<.3)disc(p,x,y,5*s,'#ffffff');}
      light(f.x,f.y,70*s,f.color,fade);glow(f.x,f.y,28*s,f.color,fade*.4);
    }else if(f.type==='beam'){
      drawBeam(f.x,f.y,f.angle,f.length,f.width,f.colors,Math.min(1,t*8+.3)*(1-Math.max(0,t-.4)/.6));
    }else if(f.type==='ghost'){
      p.globalAlpha=fade*.34;const img=tint(f.flip?flip(f.img):f.img,'#ff6a8a');p.drawImage(img,x-(img.width>>1),y-(img.height>>1));p.globalAlpha=1;
    }else if(f.type==='spikes'){
      const R=f.r/PX,n=Math.round(5+R*.55),list=[];
      for(let i=0;i<n;i++){const a=hash(f.seed,i)*TAU,d=Math.sqrt(hash(f.seed,i,2))*R*.86;list.push([Math.cos(a)*d,Math.sin(a)*d,i]);}
      list.sort((a,b)=>a[1]-b[1]);
      const grow=t<.16?t/.16:t>.62?1-(t-.62)/.38:1;
      for(const [dx,dy,i] of list){
        const h=(12+hash(f.seed,i,3)*13)*grow,lean=dx/R*5,half=f.ice?3.4:2.6;
        for(let k=0;k<h;k++){const w=Math.max(0,Math.round(half*(1-k/h))),px=Math.round(x+dx+lean*k/h),py=Math.round(y+dy-k);p.fillStyle='#17122b';p.fillRect(px-w-1,py,w*2+3,1);p.fillStyle=f.colors[0];p.fillRect(px-w,py,w*2+1,1);p.fillStyle=k>h*.7?f.colors[2]:f.colors[1];p.fillRect(px-w,py,Math.max(1,w+1),1);}
      }
      if(t<.3)ring(p,x,y,R*(.7+t*1.4),f.colors[2],{ratio:1,size:2});
      light(f.x,f.y,f.r*2.2,f.colors[3],fade);glow(f.x,f.y,f.r*1.1,f.colors[3],fade*.3);
    }else if(f.type==='summon'){
      const R=26*f.size*Math.min(1,t*4);p.globalAlpha=Math.ceil(Math.min(1,fade*2)*4)/4;
      ring(p,x,y+12*f.size,R,f.color,{ratio:.45,size:2});ring(p,x,y+12*f.size,R*.75,'#ffffff',{ratio:.45,gap:10,phase:t});
      for(let i=0;i<9;i++){const a=i/9*TAU,h=(16+hash(f.seed,i)*34)*f.size*Math.sin(t*Math.PI);p.fillStyle=i%3?f.color:'#ffffff';p.fillRect(Math.round(x+Math.cos(a)*R),Math.round(y+12*f.size+Math.sin(a)*R*.45-h),1,Math.round(h));}
      p.globalAlpha=1;light(f.x,f.y,130*f.size,f.color,fade*1.2);glow(f.x,f.y,60*f.size,f.color,fade*.4);
    }else if(f.type==='cast'){
      const r=17*Math.min(1,.5+t*2);p.globalAlpha=Math.ceil(Math.min(1,fade*1.6)*4)/4;
      ring(p,x,y,r,f.color,{ratio:.5});ring(p,x,y,r-4,f.color,{ratio:.5,gap:8,phase:t*.3});
      for(let i=0;i<3;i++){const a=i/3*TAU+t*2,b=a+TAU/3;line(p,x+Math.cos(a)*(r-4),y+Math.sin(a)*(r-4)*.5,x+Math.cos(b)*(r-4),y+Math.sin(b)*(r-4)*.5,f.color);}
      p.globalAlpha=1;light(f.x,f.y,80,f.color,fade*.8);
    }else if(f.type==='death'){
      const img=tint(f.flip?flip(f.img):f.img,t<.5?'#ffffff':'#ffb0a0');p.globalAlpha=t<.5?1:.55;
      p.drawImage(img,x-(img.width>>1),y-(img.height>>1));p.globalAlpha=1;
    }else if(f.type==='blast'){
      for(let i=0;i<2;i++)ring(p,x,y,(12+t*(34+i*14))*f.size,i?'#ffffff':'#ffb52e',{size:t<.4?2:1,gap:t>.35?12:0});
      light(f.x,f.y,170*f.size,'#ffc27a',fade*1.3);glow(f.x,f.y,80*f.size,'#ffa040',fade*.5);
    }
  }

  function applyLight(){
    const w=Math.ceil(bw/3),h=Math.ceil(bh/3);
    if(lit.width<w||lit.height<h){lit.width=w;lit.height=h;}
    l.globalCompositeOperation='source-over';l.globalAlpha=1;l.fillStyle=biome.ambient;l.fillRect(0,0,w,h);
    l.globalCompositeOperation='lighter';
    for(const [x,y,r,color,a] of lights){
      const q=r/PX/3,cx=(x/PX-ox)/3,cy=(y/PX-oy)/3;if(cx+q<0||cy+q<0||cx-q>w||cy-q>h)continue;
      l.globalAlpha=Math.max(0,Math.min(1,a*.72));l.drawImage(soft(color),cx-q,cy-q*.86,q*2,q*1.72);
    }
    p.globalCompositeOperation='multiply';p.imageSmoothingEnabled=true;p.drawImage(lit,0,0,w,h,0,0,w*3,h*3);
    p.imageSmoothingEnabled=false;p.globalCompositeOperation='source-over';
  }

  function drawAir(){
    const w=bw+40,h=bh+40,mod=(v,n)=>((v%n)+n)%n,kind=biome.air,n={firefly:20,sand:34,snow:58,ember:26}[kind];
    for(let i=0;i<n;i++){
      const a=hash(i,1),b=hash(i,3),q=hash(i,2);
      const drift=kind==='sand'?[time*(46+q*50),time*6+Math.sin(time+i)*4]:kind==='snow'?[Math.sin(time*.7+i)*9-time*8,time*(16+q*20)]:kind==='ember'?[Math.sin(time*1.2+i)*6,-time*(9+q*14)]:[time*(q-.5)*14+Math.sin(time*.9+i)*7,-time*3*hash(i,4)+Math.cos(time*.7+i*2)*6];
      const x=Math.round(mod(a*w+drift[0]-ox,w)-20),y=Math.round(mod(b*h+drift[1]-oy,h)-20);
      if(kind==='sand'){p.globalAlpha=.2+q*.35;p.fillStyle=i%3?'#ffdc9c':'#fff4d0';p.fillRect(x,y,i%4?3:6,1);continue;}
      if(kind==='snow'){p.globalAlpha=.45+q*.5;p.fillStyle='#ffffff';const s=i%5?1:2;p.fillRect(x,y,s,s);continue;}
      const on=Math.sin(time*(1.1+hash(i,5))+i*2);if(on<-.2)continue;
      const color=kind==='ember'?(i%4?'#ff9a4a':'#d08cff'):i%4?'#d4ff8a':'#8affe0';
      p.globalAlpha=Math.min(1,.35+on);p.fillStyle=color;const s=i%5?1:2;p.fillRect(x,y,s,s);
      if(i<9)glow((x+ox)*PX,(y+oy)*PX,9,color,Math.max(0,on)*.26);
    }
    p.globalAlpha=1;
  }
  function drawArena(){
    if(!arena.active||arena.r<=0)return;
    const x=sx(arena.cx),y=sy(arena.cy),R=Math.round(arena.r/PX);
    p.beginPath();p.rect(0,0,bw,bh);p.arc(x,y,R,0,TAU,true);p.fillStyle='#070616a8';p.fill();
    ring(p,x,y,R,'#ff4766',{ratio:1,size:2,gap:48,phase:time*.02});ring(p,x,y,R-5,biome.seal[3],{ratio:1,gap:90,phase:-time*.015});
    for(let i=0;i<24;i++){const a=i/24*TAU+time*.05,px=x+Math.cos(a)*(R+4),py=y+Math.sin(a)*(R+4);if(px<-4||py<-4||px>bw+4||py>bh+4)continue;p.fillStyle=i%2?'#ff8a9a':'#ff4766';p.fillRect(Math.round(px)-1,Math.round(py)-1,3,3);light((px+ox)*PX,(py+oy)*PX,46,'#ff4766',.6);}
  }

  // ── Lobby and chapter previews ──
  function island(g,cx,top,id){
    const stage=STAGES[id],saved=biome,W=172,H=84,depth=30,x0=cx-W/2;biome=stage;
    const land=makeCanvas(W+2,H+depth+34),q=land.getContext('2d'),edge=x=>{const u=Math.min(x,W-1-x);return u<16?Math.round(16-Math.sqrt(256-(16-u)*(16-u))):0;};
    const rock=stage.stone.map(c=>c.map(v=>v*.62)),css=c=>`rgb(${c.map(Math.round).join()})`;
    const floor=makeCanvas(W,H),fg=floor.getContext('2d');for(let j=0;j<2;j++)for(let i=0;i<3;i++)fg.drawImage(groundChunk(stage,36+i,36+j),i*CHUNK-24,j*CHUNK-30);
    for(let x=0;x<W;x++){
      const e=edge(x),fang=Math.round(depth+noise(x/9,3,5)*20*Math.sin(x/W*Math.PI)+hash(x>>1,4)*3),bottom=H-e;
      for(let y=0;y<fang;y++){const band=Math.floor((y+noise(x/14,2,7)*8)/7),shade=hash(band,x>>4,9);q.fillStyle=y===fang-1?'#17122b':css(rock[Math.floor(shade*5)].map(v=>v*(1.1-y/fang*.6)));q.fillRect(x+1,bottom+y,1,1);}
      q.drawImage(floor,x,e,1,H-e*2,x+1,e,1,H-e*2);q.fillStyle=css(stage.cover[2]);q.fillRect(x+1,e,1,1);
      const lip=2+Math.floor(hash(x>>1,8)*4);q.fillStyle=css(stage.ground[1]);q.fillRect(x+1,bottom-1,1,lip);q.fillStyle=css(stage.ground[0]);q.fillRect(x+1,bottom-1+lip,1,1);
    }
    g.drawImage(PixelArt.outline(land),x0-2,top-1);
    ring(g,cx-34,top+58,27,stage.seal[1],{ratio:.5});ring(g,cx-34,top+58,24,stage.seal[3],{ratio:.5,gap:14});
    const set=propSet(stage),put=(img,x,y)=>g.drawImage(img,Math.round(cx+x-img.width/2),Math.round(top+y-img.height)),dark=(x,y,r)=>{g.globalAlpha=.35;for(let j=-3;j<=3;j++){const w=Math.round(r*Math.sqrt(1-(j/3.5)**2));g.fillStyle='#070a18';g.fillRect(Math.round(cx+x-w),Math.round(top+y+j),w*2,1);}g.globalAlpha=1;};
    const boss=PixelActors.boss({normal:'stag',hard:'pharaoh',boss:'empress',dungeon:'watcher'}[id]).canvases[1];
    dark(-60,25,14);put(set.tall[0],-60,27);dark(-28,14,12);put(set.tall[1],-28,16);put(set.block[0],70,30);
    dark(30,60,34);put(boss,30,62);
    put(set.rubble,-72,52);put(set.bush[0],72,66);put(set.small,-8,74);put(set.rune,-74,70);
    dark(-36,64,9);put(PixelActors.hero(0,0,false,true),-34,66);
    for(const [x,y,r,color,a] of [[-22,38,30,'#ff9a3a',.5],[30,24,58,stage.seal[3],.28],[72,60,22,set.bushLight||stage.seal[3],.3]]){g.globalCompositeOperation='lighter';g.globalAlpha=a;g.drawImage(soft(color),cx+x-r,top+y-r,r*2,r*2);}
    g.globalCompositeOperation='source-over';g.globalAlpha=1;biome=saved;
  }
  const SKIES={normal:['#0d1430','#1c2c58','#2c4d74','#3f7a80','#16202f'],hard:['#2a1746','#6c2f5c','#b8554e','#f0984e','#3a2036'],boss:['#0c1236','#1f3474','#3a6cb0','#8cc8ec','#18264c'],dungeon:['#0c0820','#231448','#432a7c','#7a48b0','#140c2a']};
  const mix=(a,b,t)=>[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t));
  function drawLobby(c,W,H,id){
    const w=260,h=Math.round(260*H/W),art=makeCanvas(w,h),g=art.getContext('2d'),sky=SKIES[id],horizon=Math.round(h*.46);
    for(let y=0;y<h;y++){const t=Math.min(.999,y/horizon)*3,k=Math.floor(t),f=t-k;for(let x=0;x<w;x+=2){const q=Math.round((f+(((x>>1)+y)&1?.09:-.09))*5)/5;if(x<2||((x>>1)&1)===0||f>0){const v=mix(sky[k],sky[k+1],Math.max(0,Math.min(1,q)));g.fillStyle=`rgb(${v})`;g.fillRect(x,y,2,1);}}}
    for(let i=0;i<90;i++){const y=Math.floor(hash(i,2,50)*horizon*.8);g.globalAlpha=.25+hash(i,3,50)*.7;g.fillStyle='#ffffff';const s=i%11?1:2;g.fillRect(Math.floor(hash(i,1,50)*w),y,s,s);}
    g.globalAlpha=1;
    const moon=id==='hard'?['#ff9a4a','#ffd070','#fff0b0']:id==='dungeon'?['#7a48b0','#1a0e34','#120a26']:['#a8c4e0','#dcecff','#ffffff'];
    disc(g,62,122,19,moon[0]);disc(g,61,121,17,moon[1]);disc(g,58,118,12,moon[2]);
    if(id==='boss')for(let x=0;x<w;x++){const y=88+Math.sin(x/23)*13+Math.sin(x/9)*4;for(let k=0;k<26;k++){g.globalAlpha=(1-k/26)*.34;g.fillStyle=k<12?'#7fffd0':'#8a9cff';g.fillRect(x,Math.round(y-k),1,1);}}
    g.globalAlpha=1;
    for(let layer=0;layer<3;layer++){
      g.fillStyle=`rgb(${mix(sky[2],sky[4],.35+layer*.3)})`;
      for(let x=0;x<w;x++){
        const n=noise(x/(id==='hard'?46:26),layer*7,60+layer);
        const spike=id==='normal'||id==='boss'?(1-Math.abs(((x+layer*7)%14)-7)/7)*(id==='boss'&&!layer?30:17)*(.5+hash(Math.floor((x+layer*7)/14),layer,61)):id==='dungeon'?(hash(Math.floor(x/17),layer,62)>.55?26:0):0;
        const y=Math.round(horizon-34+layer*24-n*30-spike);g.fillRect(x,y,1,h-y);
      }
    }
    const fade=mix(sky[4],'#05060f',.35);for(let y=horizon+30;y<h;y++){const t=(y-horizon-30)/(h-horizon-30);if((y&1)||t>.3){g.globalAlpha=Math.min(.85,t*1.3);g.fillStyle=`rgb(${fade})`;g.fillRect(0,y,w,1);}}
    g.globalAlpha=1;island(g,130,Math.round(h*.4),id);
    c.imageSmoothingEnabled=false;c.drawImage(art,0,0,W,H);
  }
  function drawChapterIsland(c,W,H,id){
    const w=192,h=Math.round(192*H/W),art=makeCanvas(w,h);island(art.getContext('2d'),96,50,id);
    c.clearRect(0,0,W,H);c.imageSmoothingEnabled=false;c.drawImage(art,0,0,W,H);
  }

  let vignette=null;
  function render(){
    const main=ctx,zoom=camZoom,shake=comfort.motion?feedback.shake:0,shakeX=Math.sin(shockRingTime*93)*shake,shakeY=Math.cos(shockRingTime*77)*shake*.65;
    time=shockRingTime;
    bw=Math.ceil(CW/PX/zoom)+12;bh=Math.ceil(CH/PX/zoom)+12;
    ox=Math.floor(cam.x/PX-bw/2);oy=Math.floor(cam.y/PX-bh/2);
    if(pix.width<bw||pix.height<bh){pix.width=Math.max(pix.width,bw);pix.height=Math.max(pix.height,bh);}
    p.setTransform(1,0,0,1,0,0);p.globalAlpha=1;p.globalCompositeOperation='source-over';p.imageSmoothingEnabled=false;
    glows=[];labels=[];
    const hw=bw*PX/2,hh=bh*PX/2,view=(o,m)=>Math.abs(o.x-cam.x)<hw+m&&Math.abs(o.y-cam.y)<hh+m;
    drawGround();
    drawArena();
    const actors=[];
    for(const d of decorations){
      if(!view(d,70))continue;
      if(d.pixelProp===undefined)d.pixelProp=propFor(d);
      const prop=d.pixelProp;if(!prop)continue;
      if(prop.flat)p.drawImage(prop.img,sx(d.x)-(prop.img.width>>1),sy(d.y)-prop.img.height);
      else actors.push([d.y,0,d]);
    }
    drawGroundWeapons(view);
    drawPools(view);drawWarnings(view);
    collectDrops(view);
    for(const t of torches)if(t.alive&&view(t,40))actors.push([t.y+9,1,t]);
    for(const e of enemies)if(e.alive&&view(e,80))actors.push([e.y+14,2,e]);
    actors.push([player.y+9,3,player]);
    actors.sort((a,b)=>a[0]-b[0]);
    const large=enemies.filter(e=>e.alive&&e.isBoss);
    const bars=[],flames=[];
    for(const [,kind,o] of actors){
      if(kind===0){
        const prop=o.pixelProp,x=sx(o.x),y=sy(o.y);
        if(prop.shadow)shadow(x,y-1,prop.shadow);
        if(prop.tall&&(Math.abs(o.x-player.x)<48&&o.y>player.y-4&&o.y-player.y<108||large.some(e=>Math.abs(o.x-e.x)<95&&o.y>e.y&&o.y-e.y<165)))p.globalAlpha=.38;
        p.drawImage(prop.img,x-(prop.img.width>>1),y-prop.img.height+1);p.globalAlpha=1;
        if(prop.light){light(o.x,o.y-8,52,prop.light,.7);glow(o.x,o.y-9,17,prop.light,.16+Math.sin(time*2+o.x)*.05);}
      }else if(kind===1){
        const x=sx(o.x),y=sy(o.y);shadow(x,y+6,7);p.drawImage(brazier,x-6,y-3);flames.push([x,y-4,o]);
        const flicker=.9+Math.sin(time*11+o.x)*.07+Math.sin(time*17+o.y)*.05;
        light(o.x,o.y-6,135*flicker,biome.fireLight,1.1);glow(o.x,o.y-14,38*flicker,biome.fireLight,.36);
      }else if(kind===2)bars.push([o,drawMonster(o)]);
      else drawHero();
    }
    applyLight();
    // Bullets and effects are drawn unlit; the light they cast reaches the scene on the next frame.
    lights=[];
    for(const [x,y,t] of flames)drawFlame(x,y,Math.round(t.x)%97);
    for(const s of shockwaves){const t=s.life/s.maxLife;p.globalAlpha=Math.ceil(t*4)/4;ring(p,sx(s.x),sy(s.y),s.r/PX,s.color,{size:t>.5?2:1,gap:t<.45?10:0});}
    p.globalAlpha=1;
    drawCompanions();drawSkills();
    for(const f of effects)if(f.type==='cast'||f.type==='death')drawEffect(f);
    for(const b of bullets)if(view(b,b.fx==='mana'?200:60))drawBullet(b);
    for(const f of effects)if(f.type!=='cast'&&f.type!=='death')drawEffect(f);
    for(const q of particles){const t=q.life/q.maxLife,s=Math.max(1,Math.round(q.r*t/PX));p.globalAlpha=t>.4?1:.6;p.fillStyle=q.color;p.fillRect(sx(q.x),sy(q.y),s,s);}
    for(const s of shards){p.globalAlpha=s.life<.15?.5:1;p.fillStyle=s.color;p.fillRect(sx(s.x),sy(s.y)-Math.round(s.z/PX),s.size,s.size);}
    p.globalAlpha=1;
    for(const i of feedback.impacts){
      const q=Math.round(2+(1-i.life/.16)*6),x=sx(i.x),y=sy(i.y);p.fillStyle='#fffbe0';
      p.fillRect(x-q,y,2,1);p.fillRect(x+q-1,y,2,1);p.fillRect(x,y-q,1,2);p.fillRect(x,y+q-1,1,2);
    }
    drawAir();
    for(const [e,box] of bars){
      if(e.hp<e.maxHp||e.isBoss||e.isElite)bar(box.x,box.top-5,Math.max(16,Math.round(box.w*(e.isBoss||e.isElite?.95:.8))),e.isBoss?3:2,e.hp/e.maxHp,e.isBoss?'#ff4757':e.isElite?'#ffa502':'#ff6b6b');
      if(e.isElite||e.isBoss)labels.push([e.x,(box.top+oy-8)*PX,e.name,'#ffe46b']);
      if(e.cast)labels.push([e.x,(box.top+oy-18)*PX,e.cast.name+'！','#ff8a7a',1,16]);
    }
    const hp=player.hp/player.maxHp;bar(sx(player.x),sy(player.y)+11,24,3,hp,hp>.5?'#8ff03a':hp>.25?'#ffc02e':'#ff4a3a');
    for(const f of feedback.floaters){
      const text=f.text.replace('−','-');
      if(!/^[-+]?\d+$/.test(text)){labels.push([f.x,f.y,f.text,f.color,Math.min(1,f.life*4)]);continue;}
      const pop=f.life>.58?1:0;let x=sx(f.x)-Math.round(text.length*3);p.globalAlpha=f.life<.15?.5:1;
      for(const ch of text){p.drawImage(digit(ch,f.color),x,sy(f.y)-9-pop);x+=6;}
    }
    p.globalAlpha=1;
    if(freezeActive>0){p.globalAlpha=.1;p.fillStyle='#74b9ff';p.fillRect(0,0,bw,bh);p.globalAlpha=1;}

    // Scale up, then add smooth light bloom and readable labels at full resolution.
    const toX=x=>CW/2+shakeX+(x-cam.x)*zoom,toY=y=>CH/2+shakeY+(y-cam.y)*zoom;
    main.save();main.imageSmoothingEnabled=false;
    main.drawImage(pix,0,0,bw,bh,toX(ox*PX),toY(oy*PX),bw*PX*zoom,bh*PX*zoom);
    main.imageSmoothingEnabled=true;main.globalCompositeOperation='lighter';
    for(const [x,y,r,color,a] of glows){const q=r*zoom;main.globalAlpha=Math.max(0,Math.min(1,a));main.drawImage(soft(color),toX(x)-q,toY(y)-q,q*2,q*2);}
    main.globalCompositeOperation='source-over';main.globalAlpha=1;
    if(!vignette){
      vignette=makeCanvas(98,211);const g=vignette.getContext('2d'),v=g.createRadialGradient(49,105,50,49,105,122);
      v.addColorStop(0,'#060a1c00');v.addColorStop(1,'#060a1cb0');g.fillStyle=v;g.fillRect(0,0,98,211);
    }
    main.drawImage(vignette,0,0,CW,CH);
    main.font='bold 10px sans-serif';main.textAlign='center';main.textBaseline='bottom';main.lineWidth=2.5;main.strokeStyle='#10142bd9';
    for(const [x,y,text,color,a=1,size=10] of labels){main.globalAlpha=a;main.font=`bold ${size}px sans-serif`;main.lineWidth=size/4;main.strokeText(text,toX(x),toY(y));main.fillStyle=color;main.fillText(text,toX(x),toY(y));}
    // Point to chests that are outside the screen.
    for(const c of chestDrops){
      const dx=toX(c.x)-CW/2,dy=toY(c.y)-CH/2;if(Math.abs(dx)<CW/2&&Math.abs(dy)<CH/2-90)continue;
      const k=Math.min((CW/2-26)/Math.max(1,Math.abs(dx)),(CH/2-130)/Math.max(1,Math.abs(dy))),x=CW/2+dx*k,y=CH/2+dy*k,a=Math.atan2(dy,dx);
      PixelIcons.draw(main,'chest',x,y,26+Math.sin(time*6)*2);main.globalAlpha=1;main.fillStyle='#ffd257';main.strokeStyle='#17122b';main.lineWidth=2;
      main.save();main.translate(x+Math.cos(a)*21,y+Math.sin(a)*21);main.rotate(a);main.beginPath();main.moveTo(8,0);main.lineTo(-3,-7);main.lineTo(-3,7);main.closePath();main.stroke();main.fill();main.restore();
    }
    main.restore();
  }

  // Preview entry, only active on a local server: ?trial=normal|hard|boss|dungeon, optionally &boss=mini|final|standard, &weapons=axe,whip and &wave=30.
  function startTrial(){
    const query=new URLSearchParams(location.search),stage=query.get('trial');
    if(!STAGES[stage]||!['localhost','127.0.0.1'].includes(location.hostname))return;
    save.totalKills=Math.max(save.totalKills,500);startMission(stage);
    for(const id of (query.get('weapons')||'firewand,lightning,cross').split(','))if(WEAPON_DEFS[id]&&!held(id))player.weapons.push(createWeapon(id));
    syncBibleOrbs();
    if(query.has('wave'))wave=Number(query.get('wave'))||1;
    if(query.has('boss'))spawnBoss(query.get('boss'));
  }
  return {render,update,reset,hit,death,slash,rayBlast,impact,enrage,afterimage,drawLobby,drawChapterIsland,startTrial};
})();
