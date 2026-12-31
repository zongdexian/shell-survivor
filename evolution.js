'use strict';

// Evolution recipes as shown to the player: card hints, the ready banner and the pause-screen codex.
const Evolutions=(()=>{
  let announced=new Set();
  const icon=(id,size,on=true)=>PixelIcons.html(id,size,on?'':'px-off');
  const held=id=>player.weapons.find(w=>w.defId===id);
  function recipes(){
    return Object.entries(EVOLVE_RECIPES).filter(([,r])=>r.weapon!=='mana'||currentMission!=='normal').map(([id,r])=>{
      // the two birds merge with each other, every other weapon needs a passive
      const pair=id==='vandalier',w=held(r.weapon),done=pair?!!held('vandalier'):!!w?.evolved&&w.evolvedInto===id;
      const partner=pair?WEAPON_DEFS[r.passive]:PASSIVE_DEFS[r.passive],partnerLevel=pair?held(r.passive)?.level||0:playerPassives[r.passive]||0;
      const hasPartner=done||(pair?partnerLevel>=MAX_WEAPON_LEVEL:partnerLevel>0),level=done?MAX_WEAPON_LEVEL:Math.min(MAX_WEAPON_LEVEL,w?.level||0);
      const blocked=!done&&!!w?.evolved;
      return {id,name:r.name,icon:r.icon,weapon:WEAPON_DEFS[r.weapon],partner,pair,level,done,blocked,hasPartner,owned:done||!!w,partnerOwned:done||partnerLevel>0,ready:!done&&!blocked&&level>=MAX_WEAPON_LEVEL&&hasPartner};
    });
  }
  function cardHint(upg){
    if(upg.type==='supply')return '';
    if(upg.type==='super')return '<div class="card-evo ready"><span>进化</span></div>';
    const all=recipes(),chip=(def,on)=>`<b class="${on?'on':''}">${icon(def.icon,20,on)}${def.name}${on?PixelIcons.html('check',12):''}</b>`;
    if(upg.type==='weapon'){
      const chips=all.filter(r=>r.weapon.id===upg.weaponId).map(r=>chip(r.partner,r.partnerOwned)).concat(all.filter(r=>r.pair&&r.partner.id===upg.weaponId).map(r=>chip(r.weapon,r.owned)));
      return chips.length?`<div class="card-evo"><span>进化需要</span>${chips.join('')}</div>`:'';
    }
    const uses=all.filter(r=>!r.pair&&r.partner.id===upg.passiveId);
    return uses.length?`<div class="card-evo"><span>可进化</span>${uses.map(r=>chip(r.weapon,r.owned)).join('')}</div>`:'';
  }
  // Tells the player once per recipe, because the skill bar is no longer on the battle screen.
  function notify(){
    const fresh=recipes().filter(r=>r.ready&&!announced.has(r.id));if(!fresh.length)return;
    fresh.forEach(r=>announced.add(r.id));
    const el=document.getElementById('evoToast');
    el.innerHTML=`${icon(fresh[0].weapon.icon,34)}<span><b>${fresh.map(r=>r.weapon.name).filter((v,i,a)=>a.indexOf(v)===i).join('、')}可以进化了！</b>下次升级或打开宝箱时进化</span>`;
    el.classList.remove('show');void el.offsetWidth;el.classList.add('show');
  }
  function reset(){announced=new Set();document.getElementById('evoToast').classList.remove('show');}

  const pips=(n,max)=>`<i class="pips" aria-label="${n} / ${max} 星">${Array.from({length:max},(_,i)=>`<u class="${i<n?'on':''}"></u>`).join('')}</i>`;
  function renderSkills(){
    const cells=[...player.weapons.map(w=>{const d=weaponInfo(w);return `<div class="skill-cell${w.evolved?' evolved':''}">${icon(d.icon,34)}<span>${d.name}</span>${w.evolved?'<em>已进化</em>':pips(w.level,MAX_WEAPON_LEVEL)}</div>`;}),
      ...Object.keys(playerPassives).filter(id=>playerPassives[id]>0).map(id=>{const d=PASSIVE_DEFS[id];return `<div class="skill-cell passive">${icon(d.icon,34)}<span>${d.name}</span>${pips(playerPassives[id],d.max)}</div>`;})];
    document.getElementById('pauseSkills').innerHTML=cells.join('');
  }
  function renderCodex(){
    const order=r=>r.ready?0:r.done?1:r.owned?2:r.partnerOwned?3:4;
    document.getElementById('codexList').innerHTML=recipes().sort((a,b)=>order(a)-order(b)||b.level-a.level).map(r=>{
      const status=r.done?'已进化':r.ready?'可以进化':r.blocked?'已选其他进化':!r.owned?'未获得武器':r.level<MAX_WEAPON_LEVEL?`还差 ${MAX_WEAPON_LEVEL-r.level} 星`:'缺少'+r.partner.name;
      return `<div class="codex-row${r.ready?' ready':r.done?' done':r.owned?' owned':''}">
        <div>${icon(r.weapon.icon,38,r.owned)}<span>${r.weapon.name}</span>${pips(r.level,MAX_WEAPON_LEVEL)}</div><strong>+</strong>
        <div>${icon(r.partner.icon,38,r.partnerOwned)}<span>${r.partner.name}</span><small>${r.pair?'同样满星':r.partnerOwned?'已拥有':'1 星即可'}</small></div><strong>→</strong>
        <div class="codex-result">${icon(r.icon,44,r.done||r.ready)}<span>${r.name}</span><small>${status}</small></div>
      </div>`;}).join('');
  }
  function openCodex(){renderCodex();document.getElementById('codexPanel').hidden=false;}
  function closeCodex(){document.getElementById('codexPanel').hidden=true;}
  return {cardHint,notify,reset,renderSkills,openCodex,closeCodex,recipes};
})();
