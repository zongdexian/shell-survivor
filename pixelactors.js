'use strict';

// Hero, monsters, elites and bosses. Sprites face right; the renderer mirrors them.
const PixelActors=(()=>{
  const {canvas,mirror,sprite,flip,outline,double,recolor}=PixelArt,TAU=Math.PI*2;
  const rows=text=>text.trim().split(/\s+/),half=text=>mirror(rows(text));

  // ── Hero ──
  const MAGE={k:'#17122b',b:'#2b3478',B:'#4358b8',L:'#7f9cf0',g:'#a8651c',G:'#ffc34a',y:'#fff1a8',s:'#f2b98d',S:'#c98262',e:'#2a1a3a',
    w:'#fff6e4',W:'#c9bdc6',R:'#e2483d',r:'#97263f',C:'#4f7fd0',c:'#33539c',n:'#5b3528',m:'#9a6638'};
  const mageHead=sprite(rows(`............kkk....... ..........kkBBBk...... .........kBBLLBBk..... ........kBBLLBkkk..... ........kBBLBBk....... .......kBBLLBBk....... .......kBBLLBBBk...... ......kgGGGyyGGgk..... ..kkkkkgGGGyyGGgkkkk.. .kBBBBBBBLLLLLBBBBBBk. ..kkbbbbbbbbbbbbbbkk.. ....kkWkSSSSSSSkkk.... .....kWwssesseskk..... .....kWwssesseskk..... .....kwwwwwsswwwk..... ......kwwwwwwwwwk..... ......kkwwwwwwwk...... ........kwwwwWk....... .........kwWkk........`),MAGE);
  const mageBody=sprite(rows(`.....kkRRkkkkkkRk..... ...kRRRRkCCCCCCkRk.... ..kRRRRRkCCCCCCCkk.... ..kRRRRrkCCGGCCCssk... ..kRRRRrkgGGGGGgkk.... ..kRRRrrkCCcCCCk...... ..kRRRrrkCCcCCCk...... ..kRRrrkCCCcCCCCk..... ..kRrrrkCCccCCCCk..... ...kkkkkggggggggk.....`),MAGE);
  const mageBodyRun=sprite(rows(`.....kkRRkkkkkkRk..... ...kRRRRkCCCCCCkRk.... ..kRRRRRkCCCCCCCkk.... .kRRRRRrkCCGGCCCssk... kRRRRRrrkgGGGGGgkk.... kRRRRrrkkCCcCCCk...... kRRRrrk.kCCcCCCk...... .kRrrk.kCCCcCCCCk..... ..kkk..kCCccCCCCk..... .......kggggggggk.....`),MAGE);
  const mageFeet=['........knnk.knnk.....','......knnk....knnk....','.........knknnk.......'].map(row=>sprite([row,row.replace(/n/g,'k')],MAGE));
  const staff=sprite(['..o..','.oOo.','oOWOo','.oOo.','gkokg','.gGg.','..g..',...Array(13).fill('.kmk.'),'..k..'],{o:'#ff8b2b',O:'#ffd45e',W:'#fffbe2',g:'#a8651c',G:'#ffc34a',k:'#17122b',m:'#9a6638'});
  const HERO_W=30,HERO_H=32,heroFrames=new Map();
  function hero(feet=0,bob=0,run=false,cast=false){
    const key=feet+'_'+bob+'_'+run+'_'+cast;let c=heroFrames.get(key);
    if(!c){
      c=canvas(HERO_W,HERO_H);const g=c.getContext('2d');
      g.drawImage(mageFeet[feet],2,30);g.drawImage(run?mageBodyRun:mageBody,2,20-bob);
      g.drawImage(staff,cast?21:19,(cast?3:9)-bob);
      g.fillStyle=MAGE.s;g.fillRect(cast?21:19,23-bob-(cast?2:0),2,2);
      g.drawImage(mageHead,2,4-bob);heroFrames.set(key,c);
    }
    return c;
  }
  // Interface slots: data-hero="bust" crops to the head, data-hero="full" shows the whole figure.
  function hydrate(){
    const bust=canvas(21,21);bust.getContext('2d').drawImage(hero(),-3,-3);
    for(const el of document.querySelectorAll('[data-hero]')){
      const full=el.dataset.hero==='full',img=document.createElement('img'),size=el.dataset.size;
      img.className='px-icon '+el.className;img.alt='星焰法师';img.draggable=false;
      img.src=PixelIcons.url('hero-'+el.dataset.hero,full?hero(0,0,false,true):bust);
      if(size)img.style.cssText=`width:${size}px;height:${size}px`;
      el.replaceWith(img);
    }
    for(const el of document.querySelectorAll('[data-boss]'))el.src=PixelIcons.url('boss-'+el.dataset.boss,boss(el.dataset.boss).canvases[0],3);
  }

  // ── Monsters ──
  // eyes: glow colour · float: hover height · legs/split: rows and column used by the walk cycle
  const MONSTERS={
    bat:{colors:{k:'#150d26',p:'#4a3288',P:'#8a62d8',e:'#ffb52e',Y:'#fff3a0',w:'#ffffff'},eyes:'#ffb52e',float:5,inked:true,frames:[
      rows(`.kk..............kk. kppk............kppk kpPpk..k....k..kpPpk kpPPpkkpk..kpkkpPPpk .kpPPpkppkkppkpPPpk. .kpPPPkpPPPPpkPPPpk. ..kpPPkeYppYekPPpk.. ..kpkPkpPppPpkPkpk.. ...k.kkpwppwpkk.k... .......kppppk....... ........kkkk........`),
      rows(`.................... .................... .......k....k....... ......kpk..kpk...... ...kkkkppkkppkkkk... .kkpPPkpPPPPpkPPpkk. kpPPPPkeYppYekPPPPpk kpPpkpkpPppPpkpkpPpk kpk.k.kkpwwpkk.k.kpk .k.....kppppk.....k. ........kkkk........`)]},
    ghost:{colors:{k:'#102236',c:'#3f8fae',C:'#8fdcec',d:'#12182e',E:'#ff5f8a',W:'#ffe3ec'},eyes:'#ff5f8a',float:4,alpha:.9,inked:true,frames:[
      rows(`......kkkk...... ....kkcccckk.... ...kcCCCCCcck... ..kcCCCCCCCCck.. ..kcCkkkkkkCck.. .kcCkddddddkCck. .kcCkdEEdEEkCck. .kcCkdEWdEWkCck. .kcCkddddddkCck. .kcCCkddddkCCck. kccCCCkkkkCCCcck kcCCcCCCCCCcCCck kcCkcCCCCCCckCck kckkcCCCCCCckkck .k.kcCcCCcCck.k. ...kcCcCCcCck... ...kccCcCcCck... ....kcCcCcck.... ....kckcCkck.... .....k.kck.k.... ........k.......`),
      rows(`......kkkk...... ....kkcccckk.... ...kcCCCCCcck... ..kcCCCCCCCCck.. ..kcCkkkkkkCck.. .kcCkddddddkCck. .kcCkdEEdEEkCck. .kcCkdEWdEWkCck. .kcCkddddddkCck. .kcCCkddddkCCck. kccCCCkkkkCCCcck kcCCcCCCCCCcCCck kckkcCCCCCCckkck .k.kcCCCCCCck.k. ...kcCCcCcCck... ...kcCCcCcCck... ....kcCcCcCck... ....kcCcCckck... .....kcCck.k.... .....kckk....... ......k.........`)]},
    zombie:{colors:{k:'#141a24',s:'#7b8d99',S:'#a9bcc4',d:'#4c5a68',m:'#3f7f3d',M:'#86c552',E:'#ffa62e',Y:'#fff3a0'},eyes:'#ffa62e',legs:16,split:9,inked:true,frames:[
      rows(`......kkkkkk...... ....kkmMMmmmkk.... ...kmMMMmsMMmmk... ...kmmsSSSSmmsk... ...kssSSSSSSssk... ...kskEEkkEEksk... ...kskEYkkYEksk... .kkksssssssssskkk. kmMmkdssssssdkmMmk kmMMskdddddksssMmk ksssskkssSSskkSssk kssdkkssSSSssksssk kssdkksmMSSsskdssk kSSskksMMmssskSSsk kSSSkkdsmsssdkSSSk .kkk.kddddddddkkk. .....ksskkkssk.... ....kssSk.kSssk... ....kkkkk.kkkkk...`)]},
    skeleton:{colors:{k:'#1a1626',w:'#c4b8a4',W:'#f7eedb',R:'#ff4f4f',r:'#8a2f45',d:'#7a4a2a'},eyes:'#ff4f4f',legs:17,split:8,inked:true,frames:[
      rows(`....kkkkkkkk.... ...kwwwwwwwwk... ..kwWWWWWWWwwk.. ..kwWWWWWWWWwk.. ..kwkkkWWkkkwk.. ..kwkRkWWkRkwk.. ..kwwkWkkWkwwk.. ...kwwWWWWwwk... ....kwkwkwkk.... ....kkwkwkwk.... .....kkkkkk..... ..kkkdwwwwdkkk.. .kwwkkwkkwkkwwk. .kwkkwwwwwwkkwk. .kwk.kwkkwk.kwk. .kwkkrrrrrrkkwk. ..kk.krrrrk.kk.. .....kwkkwk..... ....kwwkkwwk.... ....kwk..kwk.... ....kwwk.kwwk... ....kkkk.kkkk...`)]},
    wolf:{colors:{a:'#3b4468',b:'#66739c',c:'#aebcdc',e:'#ffd23e',w:'#ffffff',n:'#1a1430'},eyes:'#ffd23e',legs:12,split:12,frames:[
      rows(`..................b..b.. .................cb.cb.. .................bbbbb.. a...............bbbbebbb ab............bbbbbbbbbn abb.....ccccccbbbbbbwww. .bbb..cccccccbbbbbaaa... ..bbbbccccbbbbbbbbaa.... ...bbbbbbbbbbbbbbbaa.... ....bbbbbbbbbbbbbaa..... ....bbbaaaaaaabbba...... ....bbaa.....abbaa...... ....ba.aa....ab.aa...... ....b...a....b...a...... ...cb..ca...cb..ca......`)]},
    witch:{colors:{h:'#53359a',H:'#8d66e0',y:'#ffd257',o:'#e07a3a',g:'#6fa05a',G:'#a8d884',n:'#e07a3a',r:'#6a4bb0',R:'#3c2b6b',k:'#17122b'},eyes:'#ffd257',float:3,frames:[
      half(`........H .......HH ......hHH ......hHH .....hhHH .....yyyy ..hhhhHHH hhhhhhhhh ...ogGGGG ..oogGyGG ..ooggGGG ..oo.gGGn ..o.rrggg ...rrrRrr ..rrrrRry .grrrrRrr .g.rrrRrr ...rrrRrr ..rrrrRrr ..rrrRRrr .RrrrRrrr .RRRRRRRR`)]},
    dragon:{colors:{D:'#d6493a',L:'#ff9a58',b:'#ffd28e',w:'#6b1f38',W:'#b03a50',y:'#fff07a',h:'#ffe9bc',k:'#17122b'},eyes:'#fff07a',float:4,frames:[
      half(`...........h. w.........hh. wW.......hDDD wWW.....DDDDD wWWW....DyDDD .WwWW...DyDDL .WwwWW..DDDLL ..WwwWW..DDkL ..WwwwWWDDDDL ...WwwwWDDbbb ...W.wwwDbbbb .....W..Dbbbb ........Dbbbb .......DDDbbb .......DDDDbb .......LD.DDD .......hh....`),
      half(`...........h. ..........hh. .........hDDD ........DDDDD ........DyDDD ........DyDDL .....WW.DDDLL ..WWWwWW.DDkL .WwwwwWWDDDDL WwwwwwwWDDbbb Wwwwww.wDbbbb WwwWw...Dbbbb Ww.W....Dbbbb W......DDDbbb .......DDDDbb .......LD.DDD .......hh....`)]},
    armor:{colors:{s:'#6f7f96',S:'#a3b6c9',W:'#eef6fa',d:'#3b4560',r:'#d8404c',g:'#b8791f',y:'#ffd257',k:'#120e22'},eyes:'#ffd257',legs:19,split:12,frames:[
      half(`........rrr .......drrr ......dSSSS .....dsSWWS .....dsSWSS .....dsSSSS .....dskkkk .....dskyyk .....dsSSSk ..ddd.dsSSk .dsSSd.dsss .dsWSSggggg .dsSSsdsSSW .ddssdsSSWS ..dd.dsSSSg .dss.dsssSg .dsS.ggggyy .dss.dssSSs ..dd.dsSSsd .....dsSd.. .....dsSd.. ....ddssd.. ....ddddd..`)]},
    flower:{colors:{p:'#e0508c',P:'#ff9ac2',d:'#8f2c62',y:'#ffd257',g:'#3f9a4c',G:'#97dc6c',k:'#17122b'},eyes:'#ffd257',frames:[
      half(`......PP.. ..PP.pPPp. .pPPpppPpp .ppppddddd PPppdyyyyy pPPdyykyyy .ppdyykyyy PPpdyyyyyk pPPpdyyykk .ppppddddd ..PPppPPpp ...pp.pPPp ........Gg ...GG...Gg ..GgggG.Gg ...ggggGGg ......gggg .....ggggg ...Ggg.Ggg ..gg..gg..`)]},
    medusa:{colors:{g:'#2f8a5e',G:'#7fdc7a',t:'#3f9a8a',T:'#c4ffe4',e:'#d8203c',y:'#ffd257',k:'#17122b'},eyes:'#ff4f4f',frames:[
      half(`..G..G.G. .gG.gG.gG ..gGgGgGG .GgggGGGG ..gttttTT .GgtettTT ..gttttTT ...gttTkk ....ttTTT ..yyyyyyy .tt.ttTTy .t..tTTTT ....yyyyy ...gGGGGG ...gGgGgG ...ggGGGG ....ggGgG ..gg.ggGG ...gggggg`)]},
    mantis:{colors:{g:'#3a9a55',G:'#a2ec62',d:'#1f6b46',e:'#ffb52e',k:'#17122b'},eyes:'#ffb52e',legs:17,split:12,frames:[
      half(`...d....d.. ....d....d. ....GG...GG ...GeeG.GGG ...GeeGGGGG ....GGGGgGG ......GGGkk .GG....gGGG GggG...gGGG Gd.gG..dgGG Gd..gGGgGGG .d...gggGGG .d.....dgGG ..d..G.dgGG ....GgggGGG ...Gd..dgGG ...g..GdgGG ..G..Gd.dgg ..g..g...dg .G..G......`)]},
    minotaur:{colors:{m:'#7a4030',M:'#b9683e',n:'#ecb07a',h:'#fff0c8',y:'#ffd257',g:'#b8791f',r:'#d8404c',R:'#97263f',k:'#17122b'},eyes:'#ffd257',legs:18,split:13,frames:[
      half(`hh.....mMMMM hhh...mMMMMM .hhhhmMMMMMM ..hhMMyyMMMM ...mMMyyMMMM ....mMMMnnnn ....mMMnknnn .....mMnnnyy ..mm..mMMnnn .mMMMmmMMMMM mMMMMmMMnMMM mMnMmmMnnMMM mMMMm.mMMMnn mMMm..mMMnMM .mMMm.ggggyy .nnnm.rrrrrr ..nn..RRrrrr ......mRRrrr ......mMMm.. ......mMMm.. .....kkkkk..`)]},
    demon:{colors:{v:'#6a2fb0',V:'#a860f4',d:'#3a1a6b',h:'#ffe0a8',y:'#ffe45e',k:'#17122b',w:'#ffffff'},eyes:'#ffe45e',legs:17,split:13,frames:[
      half(`....h....... ....hh...... d....hh.vvvv dv...hhvVVVV dvv...vVVVVV dvvv..vVyyVV dvdvv.vVyyyV .dvdvvvVVVVV .dvdvv.vVkwk ..dvdvvvVkkk ..dv.dv.vVVV ...d..vvvVVV ....vVVvVVVV ....vVvvVVVV ....vVv.vVVV ....hhh.yyyy ........vVVV .......vVVv. .......vVv.. ......hhhv..`)]},
  };
  MONSTERS.batswarm=MONSTERS.bat;

  // Regional monsters share anatomy but are recoloured to belong to their stage.
  const REGION_RAMPS={hard:[['#2a1420','#a85a2c','#f0b860','#fff0c0'],.72],boss:[['#101c3a','#3f78b8','#9adcf4','#ffffff'],.82],dungeon:[['#180f30','#64409c','#b98cec','#fbe8ff'],.72]};
  const made=new Map();
  function monster(type,region='normal',elite=false){
    const key=type+region+elite;let art=made.get(key);
    if(!art){
      const def=MONSTERS[type]||MONSTERS.zombie,ramp=REGION_RAMPS[region],k=elite?2:1,pad=def.inked?0:1;
      const canvases=def.frames.map(frame=>{
        let c=sprite(frame,def.colors);
        if(ramp&&!elite)c=recolor(c,ramp[0],ramp[1],[def.eyes,'#ffffff','#17122b','#150d26','#141a24','#1a1626','#102236']);
        if(elite)c=double(c);
        return def.inked&&!elite?c:outline(c);
      });
      const shift=elite?1:pad;
      art={canvases,eyes:def.eyes,float:(def.float||0)*k,alpha:def.alpha,legs:def.legs&&def.legs*k+shift,split:def.split&&def.split*k+shift,rate:type==='ghost'?4:type==='dragon'?5:9};
      made.set(key,art);
    }
    return art;
  }

  // ── Bosses: sculpted from shaded volumes at native resolution ──
  const INK=[18,13,34,255],hex=v=>[parseInt(v.slice(1,3),16),parseInt(v.slice(3,5),16),parseInt(v.slice(5,7),16),255];
  const ramps=new Map(),ramp=text=>{let r=ramps.get(text);if(!r)ramps.set(text,r=text.split(' ').map(hex));return r;};
  function sculptor(scale){
    const W=Math.round(116*scale),H=Math.round(104*scale),c=canvas(W,H),g=c.getContext('2d'),img=g.createImageData(W,H),d=img.data,ox=W/2,oy=H-3;
    let side=1;
    const put=(x,y,v)=>{if(x<0||y<0||x>=W||y>=H)return;const i=(y*W+x)*4;d[i]=v[0];d[i+1]=v[1];d[i+2]=v[2];d[i+3]=v[3];};
    // shade(x,y) returns null outside the volume, otherwise 0 (dark) … 1 (lit)
    function part(x0,y0,x1,y1,colors,shade,ink=true){
      const tones=ramp(colors);x0=Math.floor(x0)-2;y0=Math.floor(y0)-2;x1=Math.ceil(x1)+2;y1=Math.ceil(y1)+2;
      const w=x1-x0+1,values=[];
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)values.push(shade(x+.5,y+.5));
      const at=(x,y)=>x<x0||y<y0||x>x1||y>y1?null:values[(y-y0)*w+x-x0];
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const v=at(x,y);
        if(v===null){if(ink&&(at(x-1,y)!==null||at(x+1,y)!==null||at(x,y-1)!==null||at(x,y+1)!==null))put(x,y,INK);continue;}
        const t=v*tones.length+((x+y)&1?.16:-.16);put(x,y,tones[Math.max(0,Math.min(tones.length-1,Math.floor(t)))]);
      }
    }
    const X=x=>ox+x*side*scale,Y=y=>oy+y*scale;
    const api={
      ball(x,y,rx,ry,colors,ink){
        const cx=X(x),cy=Y(y);rx*=scale;ry*=scale;
        part(cx-rx,cy-ry,cx+rx,cy+ry,colors,(px,py)=>{const u=(px-cx)/rx,v=(py-cy)/ry,q=u*u+v*v;return q>1?null:Math.max(0,Math.min(.99,.5-u*.3-v*.44+(1-q)*.12));},ink);
      },
      limb(x0,y0,x1,y1,r0,r1,colors,ink){
        const ax=X(x0),ay=Y(y0),bx=X(x1),by=Y(y1),dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy||1,m=Math.max(r0,r1)*scale;r0*=scale;r1*=scale;
        part(Math.min(ax,bx)-m,Math.min(ay,by)-m,Math.max(ax,bx)+m,Math.max(ay,by)+m,colors,(px,py)=>{
          const t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/l)),qx=px-ax-dx*t,qy=py-ay-dy*t,r=r0+(r1-r0)*t,q=Math.hypot(qx,qy)/r;
          return q>1?null:Math.max(0,Math.min(.99,.55-qx/r*.32-qy/r*.36));
        },ink);
      },
      poly(points,colors,ink){
        const p=points.map(([x,y])=>[X(x),Y(y)]),xs=p.map(v=>v[0]),ys=p.map(v=>v[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
        part(x0,y0,x1,y1,colors,(px,py)=>{
          let inside=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>py)!==(p[j][1]>py)&&px<(p[j][0]-p[i][0])*(py-p[i][1])/(p[j][1]-p[i][1])+p[i][0])inside=!inside;
          return inside?Math.max(0,Math.min(.99,.95-(py-y0)/(y1-y0||1)*.62-(px-x0)/(x1-x0||1)*.3)):null;
        },ink);
      },
      both(fn){side=1;fn(1);side=-1;fn(-1);side=1;},
      done(){g.putImageData(img,0,0);return c;},
    };
    return api;
  }
  const FUR='#4a4a78 #7f8ec4 #c0d4f0 #ffffff',BARK='#33201f #5f3b2a #8f6038 #c08e52',LEAF='#1c4c40 #2f7a4a #5fae50 #b4e468',STONE='#343c58 #5a6880 #8d9eb0 #cddbe0';
  const GOLD='#7a3f16 #c07a22 #ffc34a #fff2ae',BONE='#7a6058 #c2ab90 #f2e6cc #ffffff',STEEL='#262c48 #4a587c #8596b4 #dce8f2',VIOLET='#241748 #4a2c8c #7c50cc #b894ff';
  const ICE='#1f3f86 #3f86cc #8fdcf6 #ffffff',RED='#5a1230 #a32440 #e8483f #ff9a7a',SAND='#5a2c22 #a05c30 #dca050 #ffe09a',DARK='#100b20 #1d1636 #30264e #4a3d70';
  const eye=(f,x,y,r,color)=>{f.ball(x,y,r+1.2,r+1.2,'#120d22',false);f.ball(x,y,r,r,color,false);f.ball(x,y,r*.45,r*.45,'#ffffff',false);};
  const BOSSES={
    treant:{name:'林地守卫',eyes:'#c8ff5a',scale:.74,draw(f,a){
      const sway=Math.sin(a)*2;
      f.both(()=>{f.limb(9,-10,22,-2,7,4,BARK);f.limb(14,-6,30,-1,3.5,1.6,BARK);});
      f.both(s=>{f.limb(14,-44,33,-36+sway*s,6,5,BARK);f.limb(33,-36+sway*s,39,-16+sway*s,5.5,6.5,BARK);for(const k of [-4,1,6])f.limb(39+k,-12+sway*s,41+k*1.5,-3+sway*s,2.4,.8,BARK);f.ball(28,-43+sway*s,6,5,LEAF);});
      f.limb(0,-14,0,-52,15,17,BARK);
      for(const [x,y,l] of [[-8,-22,12],[7,-18,9],[2,-34,8]])f.limb(x,y,x+1,y-l,1,.6,'#33201f',false);
      for(const [x,y,r] of [[-22,-66,11],[22,-66,11],[-12,-78,13],[13,-78,13],[0,-84,12],[0,-68,13]])f.ball(x+sway*.5,y,r,r*.88,LEAF);
      f.both(()=>{f.poly([[2,-46],[15,-52],[14,-42],[5,-39]],'#120d22',false);f.ball(9,-45,3.4,2.6,'#6fd03a #c8ff5a #ffffff',false);});
      f.poly([[-9,-32],[9,-32],[6,-26],[3,-29],[0,-25],[-3,-29],[-6,-26]],'#120d22',false);
      for(const x of [-11,12])f.ball(x,-12,3,2.4,'#3f7a3c #74b04a #b4e468',false);
    }},
    dusk:{name:'暮色统领',eyes:'#ff5f8a',scale:.74,draw(f,a){
      const flap=Math.sin(a)*4;
      f.both(()=>f.poly([[8,-52],[26,-74-flap],[52,-80-flap],[46,-62],[50,-46],[38,-46],[36,-30],[26,-36],[14,-24]],VIOLET));
      f.both(()=>{f.limb(26,-73-flap,49,-79-flap,1.6,.8,'#8a62d8 #d6bcff',false);f.limb(26,-73-flap,44,-52,1.2,.7,'#241748',false);f.limb(26,-73-flap,34,-38,1.2,.7,'#241748',false);});
      f.poly([[-15,-46],[15,-46],[22,-4],[12,-8],[6,-1],[0,-7],[-6,-1],[-12,-8],[-22,-4]],RED);
      f.both(()=>{f.limb(7,-18,8,-5,5,4.4,STEEL);f.ball(10,-3,6,3,STEEL);});
      f.poly([[-14,-50],[14,-50],[11,-20],[-11,-20]],STEEL);f.poly([[-4,-46],[4,-46],[3,-26],[0,-22],[-3,-26]],GOLD,false);
      f.both(()=>{f.ball(18,-47,8,7,STEEL);f.poly([[16,-52],[30,-62],[25,-46]],GOLD);});
      f.limb(18,-42,25,-28,4.4,4,STEEL);f.limb(-18,-42,-24,-30,4.4,4,STEEL);
      f.poly([[24,-34],[29,-34],[31,-86],[27,-93],[23,-86]],'#5a3aa0 #b18cff #ffffff');f.poly([[18,-36],[36,-36],[34,-31],[20,-31]],GOLD);f.ball(26.5,-28,3.6,3.6,GOLD);
      f.ball(0,-62,12,12,STEEL);f.both(()=>f.poly([[6,-70],[20,-90],[17,-68],[11,-62]],BONE));
      f.poly([[-9,-63],[9,-63],[7,-57],[0,-52],[-7,-57]],'#120d22',false);f.both(()=>f.ball(4.4,-60.5,2.8,1.8,'#ff5f8a #ffd0dc',false));
    }},
    stag:{name:'绿野领主',eyes:'#8dffb0',scale:1,draw(f,a){
      const breath=Math.sin(a)*1.4;
      f.both(()=>{
        f.limb(8,-66,22,-78,2.6,2.2,BONE);f.limb(22,-78,32,-92,2.2,1.2,BONE);f.limb(22,-78,38,-78,2,1,BONE);f.limb(15,-72,19,-90,1.9,.9,BONE);f.limb(38,-78,46,-87,1.3,.7,BONE);
        f.ball(27,-83,3.4,2.8,LEAF);f.ball(41,-80,2.6,2.2,LEAF);
      });
      f.both(()=>{f.limb(13,-22,18,-6,8,5.5,BARK);f.poly([[11,-6],[26,-6],[27,0],[18,-2],[10,0]],DARK);});
      f.ball(0,-34+breath,25,21,BARK);
      f.both(s=>{f.limb(23,-46+breath,37,-32,8,7,BARK);f.limb(37,-32,39,-14+Math.sin(a+s)*2,7.5,8,BARK);for(const k of [-5,0,5])f.limb(39+k,-9+Math.sin(a+s)*2,40+k*1.4,-1+Math.sin(a+s)*2,2.6,.8,BONE);});
      for(const [x,y,r] of [[-26,-48,10],[26,-48,10],[-15,-54,11],[15,-54,11],[0,-55,12]])f.ball(x,y+breath,r,r*.78,LEAF);
      f.both(()=>{f.ball(29,-51+breath,3,2.6,'#e8528f #ff9ac2 #ffffff',false);f.ball(17,-46+breath,2.2,2,'#ffd257 #fff3b0',false);});
      f.ball(0,-31+breath,8.5,8.5,'#0f3a34');f.ball(0,-31+breath,6.4,6.4,'#22b070 #63f5b0 #d8ffe4 #ffffff',false);
      for(let i=0;i<6;i++){const t=i/6*TAU+a*.25;f.ball(Math.cos(t)*11,-31+breath+Math.sin(t)*11,1.2,1.2,'#b4e468 #ffffff',false);}
      f.poly([[-12,-74],[12,-74],[14,-64],[7,-54],[5,-44],[-5,-44],[-7,-54],[-14,-64]],BONE);
      f.both(()=>{f.poly([[3,-66],[12,-69],[11,-61],[5,-60]],'#120d22',false);f.ball(8,-64.5,2.5,2,'#3fe08a #c8ffd8',false);f.ball(2.4,-48,1.3,1.8,'#3b2430',false);f.poly([[11,-72],[24,-70],[14,-64]],BARK);});
      f.limb(0,-72,0,-58,1.2,.6,'#c2ab90',false);
    }},
    warden:{name:'遗迹守卫',eyes:'#d07bff',scale:.74,draw(f,a){
      const lift=Math.sin(a)*2;
      f.both(()=>{f.poly([[5,-22],[19,-22],[21,-3],[4,-3]],STONE);f.poly([[2,-7],[24,-7],[25,0],[2,0]],STONE);});
      f.poly([[-24,-62],[24,-62],[18,-20],[-18,-20]],STONE);f.poly([[-19,-24],[19,-24],[17,-17],[-17,-17]],GOLD);
      f.both(s=>{f.ball(30,-56+lift,11,10,STONE);f.limb(32,-46+lift,37,-30+lift*s,6,7,STONE);f.poly([[28,-32+lift*s],[48,-32+lift*s],[49,-14+lift*s],[43,-9+lift*s],[31,-10+lift*s]],STONE);f.poly([[24,-66+lift],[38,-66+lift],[31,-80+lift]],STONE);f.limb(33,-26+lift*s,44,-26+lift*s,1.2,1.2,'#8a4ae0 #e0b0ff',false);});
      f.poly([[0,-54],[9,-43],[0,-30],[-9,-43]],'#2a1650');f.poly([[0,-50],[6,-43],[0,-34],[-6,-43]],'#6a35c8 #b070ff #f0d8ff',false);
      f.poly([[-12,-82],[12,-82],[14,-64],[8,-58],[-8,-58],[-14,-64]],STONE);f.poly([[-14,-79],[14,-79],[12,-88],[5,-83],[0,-92],[-5,-83],[-12,-88]],GOLD);
      f.poly([[-10,-73],[10,-73],[9,-67],[-9,-67]],'#120d22',false);f.both(()=>f.ball(5,-70,2.8,1.8,'#b060ff #f0d0ff',false));
      for(const [x,y] of [[-17,-54],[15,-36],[-13,-30],[19,-52]])f.limb(x,y,x+4,y+5,.8,.5,'#343c58',false);
    }},
    watcher:{name:'遗迹守望者',eyes:'#ffb0ff',scale:1,float:6,draw(f,a){
      for(let i=0;i<8;i++){const t=i/8*TAU+a*.25,x=Math.cos(t)*43,y=-48+Math.sin(t)*38;f.poly([[x-4,y],[x,y-8],[x+4,y],[x,y+8]],i&1?STONE:VIOLET);}
      f.both(s=>{f.limb(22,-38,34,-22+Math.sin(a+s)*3,6,4,DARK);f.limb(34,-22+Math.sin(a+s)*3,30,-6+Math.sin(a+s)*3,4,3,DARK);for(const k of [-3,1,5])f.limb(30+k,-5+Math.sin(a+s)*3,29+k*1.6,3+Math.sin(a+s)*3,1.6,.6,GOLD);});
      f.poly([[-20,-34],[20,-34],[13,-12],[6,-16],[0,0],[-6,-16],[-13,-12]],VIOLET);
      f.ball(0,-50,29,27,VIOLET);
      f.poly([[-31,-58],[-24,-74],[-12,-70],[-8,-86],[0,-75],[8,-86],[12,-70],[24,-74],[31,-58],[18,-66],[0,-70],[-18,-66]],GOLD);
      f.ball(0,-46,20,17,'#120d22',false);f.ball(0,-46,18.4,15.4,'#c8b0d8 #efe0f6 #ffffff',false);
      const look=Math.sin(a)*2.4;f.ball(look,-45,10.4,11.4,'#5a1a90 #a83ae0 #ff7af0');f.ball(look,-45,3.4,8.6,'#120d22',false);f.ball(look-4,-50,2.4,2.4,'#ffffff',false);
      for(let i=0;i<7;i++){const x=-15+i*5;f.limb(x,-32+Math.abs(x)*.12,x*1.05,-27,1.1,.6,GOLD,false);}
      f.both(()=>f.ball(24,-44,2.6,2.6,'#ff7af0 #ffffff',false));
    }},
    scorpion:{name:'沙海蝎王',eyes:'#ff5030',scale:.95,draw(f,a){
      const sway=Math.sin(a)*3,snap=Math.cos(a)*3;
      const tail=[[0,-30],[12,-46],[16,-62],[9,-77],[-5,-83]];
      for(let i=0;i<4;i++){const [x,y]=tail[i],[u,v]=tail[i+1];f.ball((x+u)/2+sway*(i+.5)*.3,(y+v)/2,8.4-i*.9,7.6-i*.8,SAND);f.ball(x+sway*i*.3,y,9-i*.9,8-i*.8,SAND);}
      f.ball(tail[4][0]+sway,tail[4][1],7,6.4,RED);f.poly([[-9+sway,-86],[-22+sway,-78],[-20+sway,-66],[-12+sway,-76]],RED);
      f.both(s=>{for(let i=0;i<4;i++){const x=16+i*5,lift=Math.sin(a+i*1.6+s)*1.6;f.limb(12+i*2,-20+i*2,x+9,-28+i*6+lift,2.8,2.2,SAND);f.limb(x+9,-28+i*6+lift,x+13+i,-3+i*.6,2.2,.8,SAND);}});
      f.ball(0,-23,23,17,SAND);f.ball(0,-27,17,12,SAND);
      for(const y of [-34,-27])f.limb(-12,y,12,y,.8,.8,'#a05c30',false);
      f.both(()=>{
        f.limb(16,-20,31,-31,4.4,4,SAND);f.ball(37,-39,10,9,RED);
        f.poly([[31,-44],[37,-66],[45,-60-snap*.4],[42,-46]],RED);f.poly([[42,-40],[54,-56+snap],[54,-40],[45,-33]],RED);
      });
      f.poly([[-14,-20],[14,-20],[16,-10],[8,-3],[-8,-3],[-16,-10]],SAND);f.poly([[-9,-22],[9,-22],[0,-31]],GOLD);f.ball(0,-24,2.4,2.4,'#22b0a0 #9ff5e0',false);
      f.both(()=>{eye(f,6,-14,2.7,'#ff5030');f.ball(12,-12,1.2,1.2,'#ff5030',false);f.poly([[2,-6],[7,-6],[4,2]],BONE);});
    }},
    pharaoh:{name:'烈日法老',eyes:'#5ff0ff',scale:1,float:4,draw(f,a){
      const pulse=Math.sin(a)*1.5;
      for(let i=0;i<12;i++){const t=i/12*TAU+a*.125;f.poly([[Math.cos(t-.12)*27,-64+Math.sin(t-.12)*27],[Math.cos(t)*(36+pulse),-64+Math.sin(t)*(36+pulse)],[Math.cos(t+.12)*27,-64+Math.sin(t+.12)*27]],GOLD);}
      f.ball(0,-64,27,27,'#a8401c #f0802c #ffc34a #fff2ae');f.ball(0,-64,21,21,'#c85a20 #ff9a34 #ffd870',false);
      f.poly([[-13,-42],[13,-42],[10,-10],[15,2],[4,-3],[0,3],[-5,-3],[-14,1],[-10,-10]],BONE);
      for(const [x,y,w] of [[-11,-36,20],[-10,-29,22],[-10,-22,18],[-9,-15,20]])f.limb(x,y,x+w,y+3,.7,.7,'#8a7060',false);
      f.poly([[-5,-32],[5,-32],[6,-3],[0,1],[-6,-3]],'#1f4c9c #3f86dc #8fdcf6');f.poly([[-14,-34],[14,-34],[12,-29],[-12,-29]],GOLD);
      f.both(s=>{f.limb(15,-44,29,-34+pulse*s,5,4,BONE);f.limb(29,-34+pulse*s,31,-46+pulse*s,4,3.4,BONE);f.ball(15,-45,7,5.4,GOLD);});
      f.limb(32,-20+pulse,32,-78+pulse,1.8,1.8,GOLD);f.ball(32,-82+pulse,5,5,'#1a7a9a #5ff0ff #ffffff');
      f.limb(-32,-26-pulse,-32,-66-pulse,1.8,1.8,'#1f4c9c #3f86dc #8fdcf6');f.poly([[-38,-66-pulse],[-32,-76-pulse],[-26,-66-pulse],[-32,-62-pulse]],GOLD);
      f.poly([[-15,-76],[-10,-86],[10,-86],[15,-76],[19,-46],[10,-44],[-10,-44],[-19,-46]],GOLD);
      f.both(()=>{for(let i=0;i<4;i++)f.limb(12+i*1.2,-73+i*7,17+i*.6,-72+i*7,1.2,1.2,'#1f4c9c #3f86dc',false);});
      f.poly([[-9,-77],[9,-77],[10,-62],[5,-54],[-5,-54],[-10,-62]],'#a8651c #e8a838 #ffdc80');
      f.both(()=>{f.poly([[2,-69],[9,-71],[8,-66],[3,-65]],'#120d22',false);f.ball(5.4,-67.8,1.9,1.4,'#5ff0ff #ffffff',false);});
      f.poly([[-3,-55],[3,-55],[1.6,-45],[-1.6,-45]],'#1f4c9c #3f86dc');f.poly([[-3,-85],[3,-85],[2,-95],[-2,-95]],RED);
    }},
    yeti:{name:'霜牙巨兽',eyes:'#5fe8ff',scale:.95,draw(f,a){
      const heave=Math.sin(a)*2;
      f.both(()=>{f.ball(14,-9,12,9,FUR);f.poly([[4,-4],[26,-4],[27,0],[3,0]],'#4a4a78 #7f8ec4');});
      f.ball(0,-37+heave*.5,29,26,FUR);
      f.both(()=>{f.poly([[14,-62],[24,-84],[27,-60]],ICE);f.poly([[24,-58],[39,-76],[35,-52]],ICE);});
      f.both(s=>{f.ball(31,-47+heave*s,13,12,FUR);f.limb(35,-38+heave*s,40,-18+heave*s,9,10,FUR);f.ball(41,-10+heave*s,12,10,FUR);for(const k of [-7,-1,5])f.poly([[39+k,-5+heave*s],[44+k,-5+heave*s],[42+k,4+heave*s]],ICE);});
      f.ball(0,-29+heave*.5,16,14,'#7f8ec4 #c0d4f0 #ffffff',false);for(const [x,y] of [[-8,-24],[4,-22],[-2,-33],[9,-31]])f.limb(x,y,x+2,y+4,.8,.4,'#7f8ec4',false);
      f.ball(0,-59+heave,18,16,FUR);f.ball(0,-56+heave,12.5,11,'#2c3a78 #4a68b8 #7f9ae0');
      f.both(()=>{f.poly([[10,-68+heave],[20,-72+heave],[31,-86+heave],[27,-65+heave],[15,-60+heave]],ICE);eye(f,5,-60+heave,2.4,'#5fe8ff');f.limb(2,-65+heave,10,-67+heave,1.4,1,'#ffffff',false);});
      f.poly([[-9,-53+heave],[9,-53+heave],[7,-46+heave],[-7,-46+heave]],'#120d22',false);f.both(()=>{f.poly([[4,-47+heave],[8,-47+heave],[7,-57+heave]],BONE,false);f.poly([[1,-53+heave],[4,-53+heave],[2.5,-49+heave]],BONE,false);});
    }},
    empress:{name:'永冬女皇',eyes:'#8ff4ff',scale:1,float:3,draw(f,a){
      for(let i=0;i<6;i++){const t=i/6*TAU+a*.25,x=Math.cos(t)*45,y=-42+Math.sin(t)*17-Math.sin(a+i)*2;f.poly([[x-3.4,y],[x,y-10],[x+3.4,y],[x,y+7]],ICE);}
      f.both(()=>f.poly([[4,-58],[22,-86],[35,-88],[31,-68],[36,-52],[24,-46],[14,-36]],'#2f5cae #6cb8ec #c8f4ff'));
      f.poly([[-9,-48],[9,-48],[15,-28],[27,-3],[15,-6],[8,2],[0,-4],[-8,2],[-15,-6],[-27,-3],[-15,-28]],'#28408c #4a86d0 #a0dcf6 #ffffff');
      f.poly([[-4,-34],[4,-34],[8,-6],[0,-9],[-8,-6]],'#a0dcf6 #ffffff',false);f.both(()=>f.limb(9,-24,17,-7,1,1,'#ffffff',false));
      f.poly([[-9,-58],[9,-58],[7,-42],[-7,-42]],'#3a2f7c #6a5cc8 #b0a8f4');f.poly([[-9,-45],[9,-45],[8,-41],[-8,-41]],GOLD);f.ball(0,-51,2.6,2.6,ICE,false);
      f.both(s=>{f.limb(9,-55,21,-47+Math.sin(a+s)*2,3.4,2.8,'#8aa0d0 #d0dcf4 #ffffff');f.limb(21,-47+Math.sin(a+s)*2,29,-57+Math.sin(a+s)*2,2.8,2.4,'#8aa0d0 #d0dcf4 #ffffff');f.ball(30,-61+Math.sin(a+s)*2,4.2,4.2,ICE);});
      f.poly([[-12,-78],[12,-78],[15,-58],[10,-50],[-10,-50],[-15,-58]],'#6c84c4 #b4ccf0 #ffffff');
      f.ball(0,-68,9.4,10.4,'#9ab0dc #dce8fa #ffffff');f.both(()=>{f.ball(4,-67,2.3,1.8,'#2a3f9c',false);f.ball(4,-67,1.2,1.2,'#8ff4ff',false);f.limb(2,-71,7,-73,.7,.5,'#5a6cb0',false);});f.limb(-1.8,-61.5,1.8,-61.5,.7,.7,'#6a5cc8',false);
      f.poly([[-13,-76],[-16,-90],[-8,-82],[-6,-97],[0,-84],[6,-97],[8,-82],[16,-90],[13,-76]],ICE);f.ball(0,-79,2.6,2.6,'#ff6fb0 #ffd8ec',false);
    }},
    reaper:{name:'终末死神',eyes:'#ff3f5a',scale:1,float:5,draw(f,a){
      const sway=Math.sin(a)*2;
      f.limb(34,0,28,-86+sway,1.8,1.8,BARK);f.poly([[30,-88+sway],[12,-98+sway],[-14,-92+sway],[-30,-76+sway],[-10,-83+sway],[10,-84+sway],[29,-78+sway]],'#4a587c #a8bcd4 #ffffff');
      f.poly([[-14,-60],[14,-60],[25,-24],[29+sway,-2],[20,-10],[14+sway,2],[6,-7],[0+sway,4],[-7,-7],[-14+sway,2],[-20,-10],[-29+sway,-2],[-25,-24]],DARK);
      f.both(()=>f.limb(8,-46,13,-12,1.2,1,'#4a3d70 #7060a0',false));
      f.limb(13,-54,31,-44,6.4,5,DARK);f.ball(32,-43,3.6,3.6,BONE);f.limb(-13,-54,-27,-40+sway,6.4,5,DARK);for(const k of [-3,0,3])f.limb(-28+k,-37+sway,-30+k*1.6,-29+sway,1.2,.6,BONE);
      f.poly([[0,-90],[13,-80],[17,-64],[11,-52],[-11,-52],[-17,-64],[-13,-80]],DARK);f.ball(0,-66,10.6,12,'#120d22',false);
      f.ball(0,-67,8,8.4,BONE);f.poly([[-5,-60],[5,-60],[4,-55],[-4,-55]],BONE);for(const x of [-2,0,2])f.limb(x,-59,x,-56,.5,.5,'#120d22',false);
      f.both(()=>{f.ball(3.6,-67,2.8,3,'#120d22',false);f.ball(3.6,-67,1.5,1.5,'#ff3f5a #ffd0d8',false);});f.poly([[-1.2,-61],[1.2,-61],[0,-64]],'#120d22',false);
      f.poly([[-8,-52],[8,-52],[0,-44]],GOLD);f.ball(0,-49,2.2,2.2,'#ff3f5a #ffffff',false);
    }},
  };
  const bossArt=new Map();
  function boss(id){
    let art=bossArt.get(id);
    if(!art){
      const def=BOSSES[id],frames=[];
      for(let i=0;i<8;i++){const f=sculptor(def.scale);def.draw(f,i/8*TAU);frames.push(f.done());}
      // Trim shared empty margins so shadows and health bars sit on the visible figure.
      const w=frames[0].width,h=frames[0].height;let x0=w,x1=0,y0=h,y1=0;
      for(const c of frames){const d=c.getContext('2d').getImageData(0,0,w,h).data;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}}
      const m=Math.min(x0,w-1-x1);x0=m;x1=w-1-m;
      art={eyes:def.eyes,float:def.float||0,rate:6,boss:true,canvases:frames.map(c=>{const t=canvas(x1-x0+1,y1-y0+1);t.getContext('2d').drawImage(c,-x0,-y0);return t;})};
      bossArt.set(id,art);
    }
    return art;
  }
  // Which boss appears for a stage, encounter type and wave.
  function bossLook(mission,tier,wave){
    const id=mission==='dungeon'?(tier==='final'?'watcher':'warden'):mission==='hard'?(wave%30?'scorpion':'pharaoh'):mission==='boss'?(wave%30?'yeti':'empress'):tier==='final'?'stag':wave===5?'treant':'dusk';
    return {id,name:BOSSES[id].name};
  }
  function forEnemy(e,region){
    if(e.isReaper)return boss('reaper');
    if(e.isBoss)return boss(e.look||'stag');
    return monster(e.look||e.typeId,region,e.isElite);
  }
  return {hero,hydrate,HERO_W,monster,boss,bossLook,forEnemy,flip,monsterIds:Object.keys(MONSTERS).filter(id=>id!=='batswarm'),bossIds:Object.keys(BOSSES),bossName:id=>BOSSES[id].name};
})();
