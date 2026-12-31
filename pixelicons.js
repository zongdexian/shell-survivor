'use strict';

// Shared pixel-art helpers. Art is written as character grids; each character is a palette key.
const PixelArt=(()=>{
  const INK='#17122b';
  function canvas(w,h){const c=document.createElement('canvas');c.width=Math.max(1,w);c.height=Math.max(1,h);return c;}
  const mirror=rows=>rows.map(row=>row+[...row].reverse().join(''));
  function sprite(rows,colors){
    const c=canvas(Math.max(...rows.map(r=>r.length)),rows.length),g=c.getContext('2d');
    rows.forEach((row,y)=>{for(let x=0;x<row.length;x++){const v=colors[row[x]];if(v){g.fillStyle=v;g.fillRect(x,y,1,1);}}});
    return c;
  }
  const flips=new WeakMap(),tints=new WeakMap();
  function flip(img){
    let c=flips.get(img);
    if(!c){c=canvas(img.width,img.height);const g=c.getContext('2d');g.translate(img.width,0);g.scale(-1,1);g.drawImage(img,0,0);flips.set(img,c);}
    return c;
  }
  function tint(img,color){
    let set=tints.get(img);if(!set)tints.set(img,set={});
    if(!set[color]){
      const c=set[color]=canvas(img.width,img.height),g=c.getContext('2d');
      g.drawImage(img,0,0);g.globalCompositeOperation='source-in';g.fillStyle=color;g.fillRect(0,0,c.width,c.height);
    }
    return set[color];
  }
  function outline(img,color=INK){
    const c=canvas(img.width+2,img.height+2),g=c.getContext('2d'),dark=tint(img,color);
    for(const [x,y] of [[0,1],[2,1],[1,0],[1,2]])g.drawImage(dark,x,y);
    g.drawImage(img,1,1);return c;
  }
  // Doubles a sprite while rounding its diagonals, so large monsters keep one-pixel detail.
  function double(img){
    const w=img.width,h=img.height,src=canvas(w,h).getContext('2d',{willReadFrequently:true});src.drawImage(img,0,0);
    const s=new Uint32Array(src.getImageData(0,0,w,h).data.buffer),c=canvas(w*2,h*2),g=c.getContext('2d'),out=g.createImageData(w*2,h*2),d=new Uint32Array(out.data.buffer);
    const at=(x,y)=>x<0||y<0||x>=w||y>=h?0:s[y*w+x];
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const p=at(x,y),a=at(x,y-1),b=at(x+1,y),l=at(x-1,y),n=at(x,y+1),i=y*2*w*2+x*2;
      d[i]=l===a&&l!==n&&a!==b?a:p;d[i+1]=a===b&&a!==l&&b!==n?b:p;
      d[i+w*2]=n===l&&n!==b&&l!==a?l:p;d[i+w*2+1]=b===n&&b!==a&&n!==l?n:p;
    }
    g.putImageData(out,0,0);return c;
  }
  function recolor(img,ramp,amount,keep=[]){
    const c=canvas(img.width,img.height),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);
    const parse=v=>[1,3,5].map(i=>parseInt(v.slice(i,i+2),16)),stops=ramp.map(parse),fixed=keep.map(v=>parse(v).join());
    const data=g.getImageData(0,0,c.width,c.height),d=data.data;
    for(let i=0;i<d.length;i+=4){
      if(!d[i+3]||fixed.includes(d[i]+','+d[i+1]+','+d[i+2]))continue;
      const t=(d[i]*.3+d[i+1]*.59+d[i+2]*.11)/255*(stops.length-1),k=Math.min(stops.length-2,Math.floor(t)),f=t-k;
      for(let j=0;j<3;j++){const v=stops[k][j]+(stops[k+1][j]-stops[k][j])*f;d[i+j]=Math.round(d[i+j]+(v-d[i+j])*amount);}
    }
    g.putImageData(data,0,0);return c;
  }
  // Rotates onto the pixel grid; results are cached per angle step.
  const spins=new WeakMap();
  function rotated(img,angle,scale=1,px=.5,py=.5){
    const step=((Math.round(angle/(Math.PI*2)*32)%32)+32)%32,key=step+'_'+scale.toFixed(1);
    let set=spins.get(img);if(!set)spins.set(img,set={});
    if(!set[key]){
      const r=Math.ceil(Math.hypot(Math.max(px,1-px)*img.width,Math.max(py,1-py)*img.height)*scale)+1,c=canvas(r*2+1,r*2+1),g=c.getContext('2d');
      const src=canvas(img.width,img.height).getContext('2d',{willReadFrequently:true});src.drawImage(img,0,0);
      const s=new Uint32Array(src.getImageData(0,0,img.width,img.height).data.buffer),out=g.createImageData(c.width,c.height),d=new Uint32Array(out.data.buffer);
      const a=step/32*Math.PI*2,cos=Math.cos(a),sin=Math.sin(a);
      for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
        const u=Math.floor((x*cos+y*sin)/scale+img.width*px),v=Math.floor((-x*sin+y*cos)/scale+img.height*py);
        if(u>=0&&v>=0&&u<img.width&&v<img.height)d[(y+r)*c.width+x+r]=s[v*img.width+u];
      }
      g.putImageData(out,0,0);set[key]=c;
    }
    return set[key];
  }
  return {INK,canvas,mirror,sprite,flip,tint,outline,double,recolor,rotated};
})();

const PixelIcons=(()=>{
  const COLORS={k:'#17122b',w:'#fff6e4',W:'#d3dde6',s:'#93a7ba',S:'#56687e',d:'#333a55',r:'#e8483f',R:'#97263f',p:'#ff9fa6',o:'#ff8b2b',O:'#b8501d',
    y:'#ffd257',Y:'#fff3b0',g:'#b06f22',l:'#b4ea63',e:'#4fb250',E:'#256b46',c:'#8fe6f0',b:'#4a8fe8',B:'#2b4a9c',v:'#b894ff',V:'#7448d4',u:'#3d2676',
    m:'#a8703f',M:'#5f382a',n:'#ecc58c',N:'#c98a5a'};
  const full=text=>text.trim().split(/\s+/),half=text=>PixelArt.mirror(full(text));
  const SHAPES={
    sword:full(`............wW ...........wWs ..........wWs. .........wWs.. ........wWs... .......wWs.... ......wWs..... .g...wWs...... .yg.wWs....... ..ygWs........ ...yg......... ..mMyg........ .mM..y........ yM............`),
    knife:full(`...........wW. ..........wWs. .........wWs.. ........wWWs.. .......wWWs... ......wWWs.... .....wWWs..... ....gWWs...... ....ygs....... ...mMyg....... ..mMM......... .mMM.......... .MM...........`),
    wand:full(`.........y.... ........yYy... ......yyYwYyy. ........yYy... .......m.y.... ......mM...v.. .....mM....... ....mM...v.... ...mM......... ..mM.......... .mM........... .M............`),
    firewand:full(`........r..... .......rr.r... ......roor.r.. .....royyorr.. .....oyYYyor.. .....oyYYyo... ......oyyo.... .....gyggy.... ....mMgg...... ...mM......... ..mM.......... .mM........... .M............`),
    fire:full(`......r....... ......rr...... .....rro.r.... ....rroo.rr... ...rrooorrr... ...rooyoorr... ..rrooyyoorr.. ..rooyyyyoor.. ..rooyYYyoor.. ..rooyYYyoor.. ...rooyyoor... ....rroorr....`),
    whip:full(`.....MMMM..... ...MMmmmmMM... ..Mmm....mmM.. ..Mm......mM.. ..Mm..MM..mM.. ..Mm.Mmm..mM.. ...MmmM..mmM.. ....MM..mmM... .......mmM.... .....gymM..... ....gyym...... ...Mmyg....... ..Mmg......... ..MM..........`),
    axe:full(`....mM........ ....mMsWWw.... ...SmMsWWWw... ..SSmMssWWWw.. ..SSmMssWWWw.. ...SmMssWWWw.. ....mMsWWWw... ....mM.WWw.... ....mM........ ....mM........ ....mM........ ....yg........ ....mM........ ....yg........`),
    cross:half(`.....gy .....gy .....gY ..gggyY ..yyyYw ..gggyY .....gY .....gy .....gy .....gy .....gy ....ggg`),
    book:full(`..BBBBBBBBBB.. .BbbbbbbbbbbW. .BbbbbyybbbbW. .BbbbbyybbbbW. .BbbyyyyyybbW. .BbbyyyyyybbW. .BbbbbyybbbbW. .BbbbbyybbbbW. .BbbbbyybbbbW. .BbbbbbbbbbbW. .BBBBBBBBBBBW. .BwWwWwWwWwWW. ..BBBBBBBBBB..`),
    garlic:half(`......e ......e .....wW ....wwW ..wwwWw .wwwWww .wwwWww .wwWwww .WwWwww ..WwWww ...WWWW .....mm`),
    flask:half(`.....mm .....MM .....WW .....Wc ....Wcc ...Wccc ..Wcbbb ..Wbbbb ..Wbwbb ..Wbbbb ..BbbbB ...BBBB`),
    orb:half(`....vvv ..vvvvV .vwvVVV .vvVVVc vvVVVcV vVVVcVV vVVcccc vVVVcVV vVVVVcV .VVVVVu .uVVVuu ..uuuuu ....uuu`),
    bolt:full(`........yy.... .......yYy.... ......yYy..... .....yYy...... ....yYYyyyy... ...yYYYYYy.... ......yYy..... .....yYy...... ....yYy....... ....yy........ ...yy......... ...y..........`),
    lyre:half(`..yg... .yg.... .yg.... .yYgggg .yg.W.W .yg.W.W .yg.W.W ..yg.W. ..yYgW. ...yYgg ....yyy .....gg ....ggg`),
    gem:half(`..ccccc .cwccbb cwcccbb ccbbbbb .cbbcbb ..cbbcb ...cbbb ....cbb .....cb ......B`),
    bird:full(`..........ww.. .........wkwo. ...W....wwww.. ..WWW..wwww... ..WWWWwwwww... ...WWWWwwww... ....WwWWwww... .WWwwwwwwww... WWWwwwwwww.... ....wwwww..... .....o.o......`),
    leaf:full(`..........ll.. .......lleel.. .....leeeEel.. ....leeeEeel.. ...leeeEeeel.. ...leeEeeee... ..leeEeeeel... ..leEeeeel.... ..eEeeeel..... ..Eeelll...... .E............ E.............`),
    shield:half(`......W ..WWWWb .Wbbbbb .Wbbbby .Wbbbyy .Wbbyyy .WbbByy .WbbBBy ..WbBBB ..WbbBB ...WbBB ....WbB .....WW`),
    candles:half(`......o .o....y .y....y .w....w .w....w .y....y .yg...y ..yy..y ...yyyy ......g ......g ....ggy ...yyyy`),
    bracer:full(`...gyyyyyg.... ..gyYYyyyyg... ..MmmmmmmmM... ..MmnmmmnmM... ...MmmmmmmM... ...MmWWWmmM... ...MmWcWmmM... ...MmWWWmmM... ....MmmmmM.... ....MmnnmM.... ....gyyyyg.... ....gyYyyg....`),
    amulet:half(`...vvvv ..v.... .v..... .v..... .v..... ..v.... ...v... ....v.. .....yy ....yvv ....yvw .....yy ......y`),
    cards:full(`.bbbbbbb...... .bwwwwwb...... .bwcccwb...... .bwcBcwrrrrrr. .bwcccwrwwwwr. .bwwwwwrwoowr. .bbbbbbrwoowr. .......rwwwwr. .......rwoowr. .......rwwwwr. .......rrrrrr.`),
    heart:full(`..rrr....rrr.. .rpwrr..rrrrR. rpwrrrrrrrrrrR rprrrrrrrrrrrR rrrrrrrrrrrrrR rrrrrrrrrrrrRR .rrrrrrrrrrrR. ..rrrrrrrrrR.. ...rrrrrrRR... ....rrrrRR.... .....rrRR..... ......RR......`),
    mask:half(`..nnnnn .nwwwww .nwwwww .nkkwww .nkkkww .nwkkww .nwwwwn ..nwwwn ..nwkkk ..nwwkk ...nwww ....nnn`),
    crown:half(`......y y....yY yy..yyr yyy.yyr yYyyyyy yYyyYyy yyyyyyy gbgyggr ggggggg`),
    magnet:half(`WWWW... WWWW... rrrr... rprr... rprr... rprr... rprrr.. rrrrrrr .rrrrrr .Rrrrrr ..RRRRR`),
    cake:full(`......rr...... .....rprr..... ..wwwwwrwwww.. .wwwwwwwwwwww. .MMMMMMMMMMMM. .nnnnnnnnnnnn. .wwwwwwwwwwww. .MMMMMMMMMMMM. .nnnnnnnnnnnn. .nNnnNnnNnnNn. WWWWWWWWWWWWWW`),
    clover:half(`...eee. ..ellee ..eleee .eeeeee eelleee elleeeE eeeeeEe .eeeeee ..eleee ..eeee. ...ee.E ......E`),
    ring:half(`.....cc ....cww ....bcc .....bb ...yyyy ..yy... .yY.... .yY.... .yy.... .gyy... ..gyyyy ...gggg`),
    gloves:full(`....nn.nn..... ...nNnnNnn.... ...nNnnNnnn... ...nNnnNnNn... nn.nnnnnnNn... nNnnnnnnnnn... .nnnnnnnnnn... ..nnnnnnnn.... ...nnnnnnn.... ...MmmmmmM.... ...MyyyyyM.... ...MmmmmmM....`),
    helmet:half(`......r .....rr ...sssr ..sWWss .sWWsss .sWssss .sssssS .skkkkS .skkkkS .sssssS .sSsssS ..SSs.S`),
    armor:half(`.ss.... ssWss.. sWWWsss ssWWWsy .SsWWWy ..SssWy ..SsWWy ..SsWWs ..ygggg ..SssWs ..SsssS ...SSSS`),
    boots:full(`....mmmmm..... ....mnnnM..... ....mmmmM..... ....mmmmM..... ....yyyyg..... ....mmmmM..... ....mmmmMm.... ....mnmmmmmm.. ....mmmmmmmmM. ....mmmmmmmmM. ....gggggggggg`),
    pistol:full(`..SSSSSSSSSSS. .SssssssssssW. .SsWWWWWWWsss. .SSSSSSSSSSS.. ..mmmS.yS..... ..mmMSyS...... ..mmM.S....... .mmMM......... .mmM.......... .mMM.......... .MMM..........`),
    star:half(`......y ......y .....yY .....yY yyyyyYY .yYYYYY ..yYYYY ...yYYY ..yyYYy ..yYyyg .yyyg.. .yg....`),
    coin:half(`....ggg ..ggyyy .gyYYyy .gYyyyy gyYyyyg gyYyygg gyYyyyg gyYyygg gyyyyyg .gyyyyy .ggyyyy ..ggggg ....ggg`),
    moneybag:half(`...mm.m ....mmm .....yy ....mmm ...mnmm ..mnmmy .mnmmyy .mnmmmy .mmmyyy .mmmmmy .MmmmMM ..MMMMM`),
    chicken:full(`.......mmmm... .....mmnnnmm.. ....mnnwnnnmm. ....mnnnnnnmM. ....mnnnnnmmM. ....mmnnnmmMM. .....mmmmmMM.. ....wMmMMM.... ...wW......... ..wW.......... .wwW.......... .wW...........`),
    watch:half(`.....yy ......g ....ggg ..ggwww .gwwwww .gwwwwk gwwwwwk gwwwwwk gwwwwkk .gwwwww .gwwwww ..ggwww ....ggg`),
    daggers:full(`......wW...... ..w...wW...w.. ..Ww..wW..wW.. ..sWw.wW.wWs.. ...sW.wW.Ws... ...sWwwWwWs... ....sWWWWs.... .....gggg..... ....gyyyyg.... ......mM...... ......mM......`),
    cape:half(`....yyy ...rrRy ..rrrrR ..rrrrR .rrprrr .rrprrR .rrprrR rrrprrR rrprrrR rrprrRr rRrrRrr .R.rR.R`),
    lock:half(`...ssss ..sW... ..s.... ..s.... .yyyyyy .yYYyyy .yYyykk .yyyykk .yyyyyk .gyyyyk .ggyyyy ..ggggg`),
    skull:half(`...wwww ..wwwww .wwwwww .wwwwww .wkkkww .wkrkww .wkkkwk .Wwwwwk ..WWwww ...wkwk ...wkwk ...WWWW`),
    demon:half(`w...... ww.rrrr .wrrrrr ..rrrrr .rrrrrr .rkkrrr .rkykkr .rrkkrr .Rrrrrr ..RrkkK ..RrwkW ...RRRR`.replace('K','k')),
    chest:full(`..oooooooooo.. .ommmmmmmmmmO. .ommmmmmmmmmO. .yyyyyyyyyyyy. .MMMMMyyMMMMM. .mmmmyYYymmmm. .mnnmygkymnnm. .mmmmmyymmmmm. .mmmmmmmmmmmm. .ggmmmmmmmmgg. .MMMMMMMMMMMM.`),
    gift:half(`..rr... .rprr.r .rr.rrr ..rrrry bbbbbyy bccccyy BBBBByY .bbbbyy .bcccyy .bcccyy .bbbbyy .BBBBgg`),
    ticket:full(`.oooooooooooo. .oyyyyyyyyyyo. .oyYYYYYYYYyo. ..yYrYYYYrYy.. ..yYrrYYrrYy.. ..yYrYrrYrYy.. ..yYrYYYYrYy.. .oyYYYYYYYYyo. .oyyyyyyyyyyo. .oooooooooooo.`),
    growth:full(`......r....... .....rpr...... ....rprrr..... ...rprrrrr.... ....RrrrR..... .....rrr...... .....rrr.yy... .....rrryYYy.. ..yy.RRRyYgy.. .yYYy...yyyy.. .yYgy...gyyg.. .gyyg....gg...`),
    cart:full(`mm............ .mm..y.ro..... ..myyyrroob... ..mbbbbbbbbb.. ..mbcbcbcbcb.. ...bcbcbcbb... ...bbbbbbbb... ...mM......... ...mmmmmmmm... ....SS..SS.... ...SWWSSWWS... ....SS..SS....`),
    piggy:full(`......yy...... ......yy...... ..pp.....pp... ..ppppppppp... .pppppppppppr. .pkppppppppprr ppppppppppppp. rrpppppppppp.. rrpppppppppp.. .pppppppppp... ..pp.pp.pp.... ..RR.RR.RR....`),
    tasks:full(`..nnnnnnnn.... .nwwwwwwwwn... .nwrwkkkkwn..w .nwwwwwwwwn.wW .nwrwkkkkwnwWs .nwwwwwwwwwWs. .nwrwkkkwwWs.. .nwwwwwwwWs... .nwwwwwwkswn.. .nNNNNNNNNNn.. ..nnnnnnnnn...`),
    castle:half(`......r .....rr s.s...S sss.s.s sWs.sss sWssssW ssssWWW sWsssss ssssSkk sWssSkk ssssSkk SSSSSkk`),
    friends:full(`...MM....mm... ..MMMM..mmmm.. ..nnnn..nnnn.. ..nknk..nknk.. ..nnnn..nnnn.. ...nn....nn... .bbbbbb.rrrrr. bbcbbbbrrprrrr bbbbbbbrrrrrrr BBBBBBBRRRRRRR`),
    backpack:half(`....mmm ....m.. ..mmmmm .mnnmmm .mnmmmm .mmmmmm MMMMMyy MmmmmyY MmmmmMM MmMMMMM MmMmmmm .mMmmmm .MMMMMM`),
    trophy:half(`.yyyyyy yyYyyyy y.yYyyy y.yYyyr yyyYyrr ..yyYyr ...yyyy ....ygg ......g .....yy ....mmm ...mMMM`),
    balloons:full(`..rrr...bbb... .rprrr.bcbbb.. .rrrrr.bbbbb.. ..rrreeebbb... ...n.elee.n... ....neeen..... .....nen...... .bbbbyybbbb... .bcccyycccb... .BBBByyBBBB... .bcccyycccb... .bbbbyybbbb...`),
    compass:half(`....ggg ..ggnnn .gnwwwr .gwwwwr gnwwwrr gwwwwrr gwwwwkk gwwwwbb gnwwwbb .gwwwwb .gnwwwb ..ggnnn ....ggg`),
    battle:half(`wW..... WWs.... .sWs... ..sWs.. ...sWs. ....sWs .....sW ....sWs y..sWs. .ysWs.. ..yy... .mgyy.. mM..y.. M......`),
    map:full(`..rr.......... .rrrr......... .rwwr.nnnnnn.. .rwwrnwwwenwn. .rrrrwweeewwn. ..rrnweeeewwn. ..rr.wwweewbn. ...rnwwwwbbbn. ..nwwwrwbbbwn. ..nwrrwwwbwwn. ..nwwwwwwwwwn. ..nnnnnnnnnnn.`),
    stall:half(`.rrwwrr .rrwwrr rrwwrrw rrwwrrw RR.WW.R .m..... .m..y.r .m.yy.r .mmmmmm .mnnnnn .mmmmmm .MMMMMM`),
    anvil:full(`.....y...o.... ...o..yo...... .......Y...... ..ssssssssss.. sssWWWWWWWss.. .sssssssssss.. ...SssssSS.... ....SssS...... ....SssS...... ...SssssS..... ..SsssssssS... ..SSSSSSSSS...`),
    portal:half(`...ssss ..sWsss .sWsvvv .ssvVVV .svVuVV .ssVVuv .sWVuvw .ssVVuv .svVuVV .ssvVVV .sWvvVV .SSSSSS SSSSSSS`),
    back:full(`......w....... .....ww....... ....www....... ...wwwwwwwww.. ..wwwwwwwwww.. ...wwwwwwwWW.. ....www....... .....ww....... ......w.......`),
    check:full(`............l. ...........ll. ..........lle. .l.......lle.. .ll.....lle... ..lle..lle.... ...llllle..... ....llle...... .....le.......`),
    shard:half(`......l .....ll ....lwl ...llwe ..llwle ..llwee ..elwee ..elleE ..eeleE ...eeEE ....eEE .....EE`),
    ray:full(`............VV ...........VvV ..........VvwV .v......VvwvV. ..v....VvwvV.. ...v..VvwvV... ....vVvwvV.... ....VvwwvV.... ...VvwwwvvVv.. ..VvwYYwvV..v. ..VvwYYwvV.... ..VvvwwvvV.... ...VVvvVV..... .....VV.......`),
    spark:half(`......v ......v .....vw ...vvww vvvwwww vvvwwww ...vvww .....vw ......v ......v`),
  };
  // Each game id maps to a drawing plus optional colour swaps, so an evolved weapon stays recognisable.
  const GOLD={s:'#e0a030',W:'#ffe27a',w:'#ffffff',g:'#4a8fe8',y:'#8fe6f0'};
  const ICONS={
    bible:['book'],emptytome:['book',{b:COLORS.r,B:COLORS.R,y:COLORS.R}],unholyvespers:['book',{b:COLORS.V,B:COLORS.u,y:COLORS.v}],
    holywater:['flask'],laborra:['flask',{b:COLORS.V,c:COLORS.v,B:COLORS.u}],potion:['flask',{b:COLORS.r,c:COLORS.p,B:COLORS.R}],
    runetracer:['orb'],nofuture:['ray'],lightning:['bolt',{y:COLORS.v,Y:'#ffffff'}],thunderloop:['bolt',{y:COLORS.c,Y:'#ffffff'}],energy:['bolt'],
    mana:['lyre'],mannajewel:['gem',{c:COLORS.Y,b:COLORS.y,B:COLORS.g}],
    peachone:['bird'],ebonywings:['bird',{w:'#5a5282',W:'#7f76b0',k:COLORS.y,o:'#d9995a'}],vandalier:['bird',{w:COLORS.v,W:COLORS.y}],
    bloodytear:['whip',{m:COLORS.r,M:COLORS.R}],holywand:['wand',{y:COLORS.c,Y:'#ffffff',m:COLORS.W,M:COLORS.s,v:COLORS.b}],
    thousandedge:['daggers'],deathspiral:['axe',{s:COLORS.V,W:COLORS.v,w:'#f0e2ff',S:COLORS.u}],heavensword:['sword',GOLD],
    hellfire:['fire',{r:COLORS.u,o:COLORS.V,y:COLORS.v,Y:'#ffffff'}],souleater:['garlic',{w:COLORS.V,W:COLORS.u,e:COLORS.r,m:COLORS.r}],
shroud:['cape'],
    spinach:['leaf'],candelabrador:['candles'],spellbinder:['amulet'],rosary:['amulet',{v:COLORS.r}],duplicator:['cards'],pummarola:['heart'],stonemask:['mask'],
    attractorb:['magnet'],tiramisu:['cake'],speed:['boots',{m:COLORS.b,M:COLORS.B,n:COLORS.c}],
    staroff:['star',{y:'#4a5170',Y:'#5a6284',g:'#3b4260'}],starsuper:['star',{y:COLORS.r,Y:COLORS.p,g:COLORS.R}],stopwatch:['watch'],
    heartplus:['heart',null,[4,3,['..ww..','..ww..','wwwwww','wwwwww','..ww..','..ww..']]],
    event:['trophy'],
  };
  const canvases=new Map(),urls=new Map();
  function canvas(id){
    let c=canvases.get(id);
    if(!c){
      const [shape,swap,stamp]=ICONS[id]||[id];
      if(!SHAPES[shape])throw new Error('Unknown pixel icon: '+id);
      const colors={...COLORS,...swap},art=PixelArt.sprite(SHAPES[shape],colors),square=PixelArt.canvas(14,14),g=square.getContext('2d');
      g.drawImage(art,(14-art.width)>>1,(14-art.height)>>1);
      if(stamp)g.drawImage(PixelArt.sprite(stamp[2],colors),stamp[0],stamp[1]);
      c=PixelArt.outline(square);canvases.set(id,c);
    }
    return c;
  }
  // Exported at 8× so browsers without crisp scaling still show square pixels.
  function url(id,source=canvas(id),zoom=8){
    if(!urls.has(id)){
      const c=PixelArt.canvas(source.width*zoom,source.height*zoom),g=c.getContext('2d');g.imageSmoothingEnabled=false;
      g.drawImage(source,0,0,c.width,c.height);urls.set(id,c.toDataURL());
    }
    return urls.get(id);
  }
  function html(id,size,className=''){
    return `<img class="px-icon ${className}" src="${url(id)}" alt="" draggable="false"${size?` style="width:${size}px;height:${size}px"`:''}>`;
  }
  function draw(target,id,x,y,size){
    target.imageSmoothingEnabled=false;target.drawImage(canvas(id),x-size/2,y-size/2,size,size);target.imageSmoothingEnabled=true;
  }
  function hydrate(root=document){
    for(const el of root.querySelectorAll('[data-px]'))el.outerHTML=html(el.dataset.px,el.dataset.size,el.className);
  }
  return {canvas,html,draw,hydrate,url,ids:()=>[...new Set([...Object.keys(ICONS),...Object.keys(SHAPES)])],shapes:SHAPES};
})();
