'use strict';

// The same six drawings are used in equipment slots, inventory and detail cards.
function equipmentIcon(slot){
  return PixelIcons.html(EQUIP_SLOTS[slot]?.icon||'ring',0,'gear-icon');
}

function migrateEquipmentSave(data){
  const oldEquips=data.equips||{},oldInventory=Array.isArray(data.inventory)?data.inventory:[];
  const allItems=[...Object.values(oldEquips),...oldInventory].filter(item=>item&&typeof item==='object');
  _equipUid=Math.max(1000,...allItems.map(item=>Number.isSafeInteger(item.uid)?item.uid:0));
  const usedIds=new Set(),equips=Object.fromEntries(Object.keys(EQUIP_SLOTS).map(slot=>[slot,null])),inventory=[];
  function normalize(item,fallback){
    if(!item||typeof item!=='object') return null;
    const oldSlot=item.slotType||fallback;
    let slot={pants:'boots',cape:'ring'}[oldSlot]||oldSlot;
    if(!EQUIP_SLOTS[slot]) slot={damage:'weapon',maxHp:'helmet',armor:'armor',speed:'boots',regen:'ring'}[Object.keys(item.stats||{})[0]]||'ring';
    const eq={...item,slotType:slot,icon:EQUIP_SLOTS[slot].icon,stats:{...item.stats}};
    if(!EQUIP_RARITIES[eq.rarity]) eq.rarity='common';
    if(slot!==oldSlot||!eq.name) eq.name=EQUIP_NAMES[slot][{common:0,rare:1,epic:2,legend:3}[eq.rarity]];
    if(!Number.isSafeInteger(eq.uid)||usedIds.has(eq.uid)) eq.uid=++_equipUid;
    usedIds.add(eq.uid);
    normalizeEquipmentProgression(eq);
    return eq;
  }
  // Keep an already equipped modern item in place; move a converted spare to the bag.
  const slots=[...Object.keys(EQUIP_SLOTS),...Object.keys(oldEquips).filter(slot=>!EQUIP_SLOTS[slot])];
  for(const slot of slots){
    const eq=normalize(oldEquips[slot],slot);if(!eq)continue;
    if(!equips[eq.slotType])equips[eq.slotType]=eq;else inventory.push(eq);
  }
  for(const item of oldInventory){const eq=normalize(item);if(eq)inventory.push(eq);}
  data.equips=equips;data.inventory=inventory;data.equipmentVersion=4;
  data.gold=normalizeResourceCount(data.gold);
  const materials=emptyUpgradeMaterials();
  for(const slot in materials) materials[slot]=normalizeResourceCount(data.upgradeMaterials?.[slot]);
  data.upgradeMaterials=materials;
  data.dungeonClears=Number.isFinite(data.dungeonClears)?Math.max(0,Math.floor(data.dungeonClears)):0;
  delete data.blueprints;
}

function renderDungeonTab(){
  document.getElementById('dungeonClearCount').textContent=save.dungeonClears||0;
}
