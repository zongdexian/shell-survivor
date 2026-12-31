'use strict';

// ════════════════════════════════════════════════════════════════════════════
//  PUNKO.IO 竖版城墙卡牌塔防 + 肉鸽卡组升级核心模块 (punko.js)
//  参考录屏: ScreenRecording_12-27-2026 17-42-59_1.MP4
// ════════════════════════════════════════════════════════════════════════════

// ── 微信小游戏 (WeChat Mini Game) 兼容与安全区适配 ──
const WxMini = (() => {
  const isWx = typeof window.wx !== 'undefined' && typeof window.wx.getSystemInfoSync === 'function';
  function vibrate(type = 'light') {
    try {
      if (isWx && window.wx.vibrateShort) window.wx.vibrateShort({ type });
      else if (navigator.vibrate) navigator.vibrate(type === 'heavy' ? 28 : 10);
    } catch {}
  }
  function adaptSafeArea() {
    try {
      if (isWx && window.wx.getMenuButtonBoundingClientRect) {
        const rect = window.wx.getMenuButtonBoundingClientRect();
        if (rect && rect.bottom) {
          document.documentElement.style.setProperty('--wx-top-offset', rect.bottom + 'px');
        }
      }
    } catch {}
  }
  return { isWx, vibrate, adaptSafeArea };
})();

// ── 6种核心战斗卡牌定义（还原录屏底部手牌与升级卡） ──
const PUNKO_CARDS = {
  archer: {
    id: 'archer',
    name: '弓箭手',
    kind: 'tower',
    cost: 4,
    range: 270,
    cd: 0.72,
    damage: 24,
    maxHp: 140,
    color: '#58d638',
    desc: '召唤弓箭手炮塔，高速射击前方敌人',
    upgDesc: ['攻击频率 +20%', '伤害 +35% · 双发箭矢', '攻击频率 +30%', '暴击箭矢 · 伤害 +50%'],
  },
  fireball: {
    id: 'fireball',
    name: '火球',
    kind: 'spell',
    cost: 2,
    aoeRadius: 78,
    damage: 95,
    color: '#ff6b2b',
    desc: '降下一颗炽热火球，造成范围爆炸伤害',
    upgDesc: ['爆炸伤害 +35%', '爆炸范围 +25% · 伤害 +40%', '连降 2 颗火球', '毁灭陨石 · 伤害 +80%'],
  },
  icemage: {
    id: 'icemage',
    name: '冰法师',
    kind: 'tower',
    cost: 6,
    range: 255,
    cd: 1.05,
    damage: 32,
    maxHp: 150,
    color: '#38b6ff',
    desc: '发射寒冰枪穿透敌人，并造成显著减速',
    upgDesc: ['冰冻减速提升 · 伤害 +30%', '攻击频率 +25%', '双重冰枪齐射', '极寒领域 · 伤害 +65%'],
  },
  electromage: {
    id: 'electromage',
    name: '电法师',
    kind: 'tower',
    cost: 6,
    range: 245,
    cd: 1.15,
    damage: 36,
    maxHp: 155,
    color: '#c542ff',
    desc: '会射出闪电链，可以连锁电晕多个敌人',
    upgDesc: ['攻击伤害 +25% · 连锁 +1', '攻击频率 +25%', '连锁目标 +2 · 伤害 +40%', '雷暴主宰 · 伤害 +80%'],
  },
  golem: {
    id: 'golem',
    name: '魔像',
    kind: 'tower',
    cost: 4,
    range: 135,
    cd: 1.35,
    damage: 52,
    maxHp: 280,
    color: '#95a5a6',
    desc: '重甲巨锤魔像，震击周围敌人并击退',
    upgDesc: ['攻击伤害 +40%', '耐久 +60% · 震波扩大', '攻击伤害 +60%', '泰坦重锤 · 伤害 +100%'],
  },
  barricade: {
    id: 'barricade',
    name: '路障',
    kind: 'wall',
    cost: 2,
    range: 48,
    cd: 0.8,
    damage: 14,
    maxHp: 380,
    color: '#b87333',
    desc: '架设尖刺木栅栏，阻挡怪物并反弹尖刺伤害',
    upgDesc: ['耐久 +30%', '耐久 +50% · 尖刺反伤提升', '耐久 +70%', '钢铁壁垒 · 耐久 +100%'],
  },
};

// ── 6种蓝色符文被动卡（还原录屏蓝色升级卡） ──
const PUNKO_RUNES = {
  mana_rate: {
    id: 'mana_rate',
    name: '魔能恢复速度+',
    desc: '魔能获取速度加快 +18%',
    evoIcon: '🏹',
    apply() { pkState.manaRegenMult = +(pkState.manaRegenMult + 0.18).toFixed(2); },
  },
  lightning_rune: {
    id: 'lightning_rune',
    name: '闪电符文',
    desc: '所有朋柯攻击频率提升 +20%',
    evoIcon: '⚡',
    apply() { pkState.towerSpeedMult = +(pkState.towerSpeedMult + 0.20).toFixed(2); },
  },
  resist_rune: {
    id: 'resist_rune',
    name: '抗性符文',
    desc: '所有朋柯和基地的生命与耐久增加 +25%',
    evoIcon: '🛡️',
    apply() {
      pkState.towerHpMult = +(pkState.towerHpMult + 0.25).toFixed(2);
      player.maxHp = Math.round(player.maxHp * 1.18);
      player.hp = Math.min(player.maxHp, player.hp + Math.round(player.maxHp * 0.18));
      pkState.towers.forEach(t => { t.maxHp = Math.round(t.maxHp * 1.2); t.hp = Math.min(t.maxHp, t.hp + 40); });
    },
  },
  potion_rune: {
    id: 'potion_rune',
    name: '魔能药水掉率+',
    desc: '提升敌人掉落魔能药水与烤肉的几率',
    evoIcon: '🧪',
    apply() { pkState.itemDropBonus = +(pkState.itemDropBonus + 0.05).toFixed(2); },
  },
  xp_rune: {
    id: 'xp_rune',
    name: '经验+',
    desc: '升级速度加快，经验获取 +25%',
    evoIcon: '💎',
    apply() { playerStats.xpGain = +(playerStats.xpGain * 1.25).toFixed(2); },
  },
  might_rune: {
    id: 'might_rune',
    name: '烈焰符文',
    desc: '所有朋柯和主角攻击伤害提升 +22%',
    evoIcon: '🔥',
    apply() { pkState.towerDmgMult = +(pkState.towerDmgMult + 0.22).toFixed(2); player.dmgMult *= 1.15; },
  },
};

// ── 战场网格常量（5列 × 6行，位于城墙上方） ──
const PK_GRID = {
  cols: 5,
  rows: 6,
  cellW: 56,
  cellH: 52,
  offsetY: -222, // 相对城墙(arenaOriginY)的中心偏移
};

const pkState = {
  enabled: true,
  arenaX: 0,
  arenaY: 0,
  mana: 8,
  maxMana: 20,
  manaRegenBase: 1.15,
  manaRegenMult: 1.2,
  towerSpeedMult: 1.0,
  towerDmgMult: 1.0,
  towerHpMult: 1.0,
  itemDropBonus: 0,
  battleSpeed: 1,
  autoPlace: false,
  autoPlaceTimer: 0,
  meatCount: 1,
  potionCount: 1,
  deck: { archer: 1, fireball: 1 }, // 已解锁卡牌与星级 (1~5)
  runes: {},                       // 已选符文与星级 (1~5)
  towers: [],                      // 场上已放置的炮塔/路障
  lightnings: [],                  // 电法师紫电链特效
  meteors: [],                     // 火球陨石特效
  fieldItems: [],                  // 场上掉落的烤肉/魔能药水
  selectedCardId: null,
  draggingCardId: null,
  dragWorldX: 0,
  dragWorldY: 0,
  hoverCol: -1,
  hoverRow: -1,
  heroCastAnim: 0,
  petCastAnim: 0,
  heroShootCd: 0,
  petShootCd: 0,
  initialGiftGiven: false,
};

// ── 卡牌与符文 SVG 矢量立绘（还原录屏粗描边卡通风格） ──
function pkCardSvg(id, size = 46) {
  const svgs = {
    archer: `<svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <g stroke="#111" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M16 48c2-11 26-11 28 0Z" fill="#3a8c28"/>
        <rect x="16" y="18" width="26" height="24" rx="7" fill="#ffe2bd"/>
        <path d="M14 26c0-11 30-11 30 0v-6H14Z" fill="#5e3a24"/>
        <path d="M14 22l-5 4 5 3" fill="#ffe2bd"/>
        <circle cx="24" cy="31" r="2.4" fill="#111" stroke="none"/>
        <circle cx="35" cy="31" r="2.4" fill="#111" stroke="none"/>
        <path d="M44 14c9 9 9 27 0 36" fill="none" stroke="#a86428" stroke-width="4"/>
        <line x1="44" y1="14" x2="44" y2="50" stroke="#e6eef8" stroke-width="2"/>
        <line x1="32" y1="32" x2="54" y2="32" stroke="#69e81c" stroke-width="3.5"/>
        <polygon points="56,32 48,27 48,37" fill="#69e81c"/>
      </g>
    </svg>`,
    fireball: `<svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <g stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <path d="M8 12l22 8-12 5 18 10-16 4 10 10" fill="none" stroke="#ff9f1a" stroke-width="5"/>
        <path d="M14 10l28 12-8 18-18-8Z" fill="#ff6b2b"/>
        <circle cx="40" cy="38" r="15" fill="#7f8c8d"/>
        <circle cx="35" cy="34" r="3.5" fill="#464f57"/>
        <circle cx="45" cy="36" r="2.8" fill="#464f57"/>
        <circle cx="39" cy="44" r="4" fill="#464f57"/>
      </g>
    </svg>`,
    icemage: `<svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <g stroke="#111" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M16 50c2-12 30-12 32 0Z" fill="#2596ff"/>
        <path d="M14 36V20c0-8 36-8 36 0v16Z" fill="#29b6f6"/>
        <rect x="19" y="21" width="26" height="20" rx="5" fill="#ffe2bd"/>
        <path d="M19 24c6-5 20-5 26 0" fill="#a86428"/>
        <circle cx="26" cy="31" r="2.4" fill="#111" stroke="none"/>
        <circle cx="38" cy="31" r="2.4" fill="#111" stroke="none"/>
        <line x1="48" y1="48" x2="54" y2="20" stroke="#4dd0e1" stroke-width="3.5"/>
        <polygon points="54,14 48,22 54,20 60,22" fill="#b2ebf2"/>
      </g>
    </svg>`,
    electromage: `<svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <g stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <path d="M18 52c2-12 26-12 28 0Z" fill="#9c27b0"/>
        <polygon points="32,8 38,16 48,11 45,21 55,22 47,30 53,38 42,38 32,44 22,38 11,38 17,30 9,22 19,21 16,11 26,16" fill="#fff"/>
        <rect x="21" y="21" width="22" height="18" rx="4" fill="#f3e5f5"/>
        <path d="M24 27l5 2m11-2-5 2" stroke="#111" stroke-width="2.6"/>
        <circle cx="14" cy="44" r="6" fill="#e056fd"/>
        <circle cx="50" cy="44" r="6" fill="#e056fd"/>
      </g>
    </svg>`,
    golem: `<svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <g stroke="#111" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="16" y="34" width="28" height="18" rx="4" fill="#7f8c8d"/>
        <path d="M16 18h28v18H16Z" fill="#95a5a6"/>
        <rect x="20" y="24" width="20" height="7" rx="2" fill="#2c3e50"/>
        <circle cx="25" cy="27.5" r="2" fill="#fff" stroke="none"/>
        <circle cx="35" cy="27.5" r="2" fill="#fff" stroke="none"/>
        <line x1="14" y1="42" x2="50" y2="26" stroke="#8d6e63" stroke-width="4.5"/>
        <rect x="44" y="16" width="14" height="20" rx="2" transform="rotate(-18 51 26)" fill="#bdc3c7"/>
      </g>
    </svg>`,
    barricade: `<svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <g stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <polygon points="10,24 14,14 18,24 18,48 10,48" fill="#c67d3b"/>
        <polygon points="18,24 22,14 26,24 26,48 18,48" fill="#d98c46"/>
        <polygon points="26,24 30,14 34,24 34,48 26,48" fill="#c67d3b"/>
        <polygon points="34,24 38,14 42,24 42,48 34,48" fill="#d98c46"/>
        <polygon points="42,24 46,14 50,24 50,48 42,48" fill="#c67d3b"/>
        <polygon points="50,24 54,14 58,24 58,48 50,48" fill="#d98c46"/>
        <rect x="8" y="28" width="52" height="6" rx="2" fill="#8c5220"/>
        <rect x="8" y="40" width="52" height="6" rx="2" fill="#8c5220"/>
      </g>
    </svg>`,
    mana_rate: `<svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <g stroke="#111" stroke-width="3" stroke-linejoin="round">
        <path d="M32 10C22 24 18 32 18 40a14 14 0 0 0 28 0c0-8-4-16-14-30Z" fill="#ff66f5"/>
        <text x="32" y="45" text-anchor="middle" font-size="16" font-weight="900" fill="#69e81c" stroke="#111" stroke-width="1.5">X</text>
      </g>
    </svg>`,
    lightning_rune: `<svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <g stroke="#111" stroke-width="3" stroke-linejoin="round">
        <polygon points="24,10 44,14 48,38 32,54 16,42" fill="#2e7d6b"/>
        <path d="M34 18 24 33h8l-3 13 13-16h-8Z" fill="#69e81c"/>
      </g>
    </svg>`,
    resist_rune: `<svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <g stroke="#111" stroke-width="3" stroke-linejoin="round">
        <polygon points="22,10 44,12 48,38 32,54 16,40" fill="#1b6ca8"/>
        <circle cx="32" cy="30" r="8" fill="none" stroke="#38f2ff" stroke-width="3"/>
      </g>
    </svg>`,
    potion_rune: `<svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <g stroke="#111" stroke-width="3" stroke-linejoin="round">
        <rect x="28" y="10" width="10" height="8" rx="2" fill="#a86428"/>
        <path d="M27 18h12l8 16a14 14 0 1 1-28 0Z" fill="#ff78f0"/>
        <path d="M18 18h10M23 13v10" stroke="#69e81c" stroke-width="4" stroke-linecap="round"/>
      </g>
    </svg>`,
    xp_rune: `<svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <g stroke="#111" stroke-width="3" stroke-linejoin="round">
        <polygon points="32,10 50,22 50,42 32,54 14,42 14,22" fill="#29b6f6"/>
        <path d="M18 18h10M23 13v10" stroke="#69e81c" stroke-width="4" stroke-linecap="round"/>
      </g>
    </svg>`,
    might_rune: `<svg viewBox="0 0 64 64" width="${size}" height="${size}">
      <g stroke="#111" stroke-width="3" stroke-linejoin="round">
        <path d="M32 10c8 12 18 18 16 32a16 16 0 1 1-32 0c0-10 8-18 16-32Z" fill="#ff5722"/>
        <path d="M32 24c5 7 9 12 8 20a8 8 0 1 1-16 0c0-6 4-11 8-20Z" fill="#ffd61a"/>
      </g>
    </svg>`,
  };
  return svgs[id] || svgs.archer;
}

// ── 网格坐标与世界坐标互转 ──
function pkGridOrigin() {
  const totalW = PK_GRID.cols * PK_GRID.cellW;
  const totalH = PK_GRID.rows * PK_GRID.cellH;
  return {
    left: pkState.arenaX - totalW / 2,
    top: pkState.arenaY + PK_GRID.offsetY - totalH / 2,
    totalW,
    totalH,
  };
}

function pkCellCenter(col, row) {
  const g = pkGridOrigin();
  return {
    x: g.left + (col + 0.5) * PK_GRID.cellW,
    y: g.top + (row + 0.5) * PK_GRID.cellH,
  };
}

function pkWorldToCell(wx, wy) {
  const g = pkGridOrigin();
  const col = Math.floor((wx - g.left) / PK_GRID.cellW);
  const row = Math.floor((wy - g.top) / PK_GRID.cellH);
  if (col < 0 || col >= PK_GRID.cols || row < 0 || row >= PK_GRID.rows) return null;
  return { col, row };
}

function pkClientToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const sx = ((clientX - rect.left) / rect.width) * CW;
  const sy = ((clientY - rect.top) / rect.height) * CH;
  return {
    sx,
    sy,
    wx: (sx - CW / 2) / camZoom + cam.x,
    wy: (sy - CH / 2) / camZoom + cam.y,
  };
}

// ── 初始化 / 重置单局城墙塔防状态 ──
function initPunkoBattle() {
  pkState.arenaX = player.x;
  pkState.arenaY = player.y;
  pkState.mana = 8;
  pkState.maxMana = 20;
  pkState.manaRegenBase = 1.15;
  pkState.manaRegenMult = 1.2 + (getEquipBonus().speed || 0) * 0.5;
  pkState.towerSpeedMult = 1.0 + (getEquipBonus().damage || 0) * 0.25;
  pkState.towerDmgMult = 1.0 + (getEquipBonus().damage || 0);
  pkState.towerHpMult = 1.0 + (getEquipBonus().armor || 0);
  pkState.itemDropBonus = 0;
  pkState.battleSpeed = 1;
  pkState.autoPlace = false;
  pkState.autoPlaceTimer = 0;
  pkState.meatCount = 1;
  pkState.potionCount = 1;
  pkState.deck = { archer: 1, fireball: 1 };
  pkState.runes = {};
  pkState.towers = [];
  pkState.lightnings = [];
  pkState.meteors = [];
  pkState.fieldItems = [];
  pkState.selectedCardId = null;
  pkState.draggingCardId = null;
  pkState.hoverCol = -1;
  pkState.hoverRow = -1;
  pkState.heroShootCd = 0.2;
  pkState.petShootCd = 0.5;
  pkState.initialGiftGiven = false;

  // 相机固定对准城墙与上方5×6墓地棋盘
  cam.x = pkState.arenaX;
  cam.y = pkState.arenaY - 125;
  camZoom = 1.0;
  camZoomTarget = 1.0;

  // 开局默认在场地中央放一座1星弓箭手炮塔（还原录屏 frame_01 开局引导）
  placePunkoCard('archer', 2, 3, true);

  renderPunkoManaSegments();
  renderPunkoHand();
  updatePunkoBattleHUD();
}

// ── 放置炮塔或释放法术 ──
function placePunkoCard(cardId, col, row, free = false) {
  const def = PUNKO_CARDS[cardId];
  if (!def) return false;
  const stars = pkState.deck[cardId] || 1;
  if (!free && pkState.mana < def.cost) {
    showBattleHint('魔能不足！');
    return false;
  }

  const pos = pkCellCenter(
    clamp(col, 0, PK_GRID.cols - 1),
    clamp(row, 0, PK_GRID.rows - 1)
  );

  if (def.kind === 'spell') {
    if (!free) pkState.mana = Math.max(0, pkState.mana - def.cost);
    castFireballSpell(pos.x, pos.y, stars);
    WxMini.vibrate('light');
    renderPunkoHand();
    updatePunkoBattleHUD();
    return true;
  }

  const existing = pkState.towers.find(t => t.alive && t.col === col && t.row === row);
  if (existing) {
    if (existing.id === cardId && existing.stars < 5) {
      if (!free) pkState.mana = Math.max(0, pkState.mana - def.cost);
      existing.stars++;
      existing.maxHp = Math.round(existing.maxHp * 1.3);
      existing.hp = existing.maxHp;
      existing.spawnScale = 1.35;
      spawnParticles(existing.x, existing.y, '#ffd61a', 14, 120, 0.45);
      Audio.levelUp();
      WxMini.vibrate('light');
      renderPunkoHand();
      updatePunkoBattleHUD();
      return true;
    }
    if (!free) showBattleHint('该格已有其他防御单位');
    return false;
  }

  if (!free) pkState.mana = Math.max(0, pkState.mana - def.cost);
  const starScale = 1 + (stars - 1) * 0.28;
  const maxHp = Math.round(def.maxHp * starScale * pkState.towerHpMult);
  pkState.towers.push({
    uid: ++_uid,
    id: cardId,
    kind: def.kind,
    col,
    row,
    x: pos.x,
    y: pos.y,
    r: def.kind === 'wall' ? 24 : 18,
    stars,
    hp: maxHp,
    maxHp,
    cd: 0.15,
    attackAnim: 0,
    spawnScale: 1.3,
    alive: true,
  });
  spawnParticles(pos.x, pos.y, '#69e81c', 12, 100, 0.35);
  Audio.pickup();
  WxMini.vibrate('light');
  renderPunkoHand();
  updatePunkoBattleHUD();
  return true;
}

function castFireballSpell(tx, ty, stars = 1) {
  const def = PUNKO_CARDS.fireball;
  const count = stars >= 3 ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const ox = i === 0 ? 0 : rng(-32, 32);
    const oy = i === 0 ? 0 : rng(-28, 28);
    pkState.meteors.push({
      sx: tx + ox - 90,
      sy: ty + oy - 240,
      tx: tx + ox,
      ty: ty + oy,
      progress: -i * 0.22,
      radius: def.aoeRadius * (stars >= 2 ? 1.25 : 1),
      damage: def.damage * (1 + (stars - 1) * 0.38) * pkState.towerDmgMult * player.dmgMult,
    });
  }
  Audio.shoot('grenade');
}

function showBattleHint(msg) {
  const el = document.getElementById('waveAnnounce');
  if (!el) return;
  document.getElementById('waveAnnTitle').textContent = msg;
  document.getElementById('waveAnnSub').textContent = '';
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

// ── 城墙左侧道具使用（烤肉回血 & 魔能药水） ──
function useWallMeat() {
  if (gState !== 'play' || pkState.meatCount <= 0) return;
  pkState.meatCount--;
  const heal = Math.round(player.maxHp * 0.35);
  player.hp = Math.min(player.maxHp, player.hp + heal);
  spawnDmgText(player.x, player.y - 28, '+' + heal + ' HP', '#69e81c');
  spawnParticles(player.x, player.y, '#69e81c', 14, 110, 0.45);
  Audio.pickup();
  WxMini.vibrate('light');
  updatePunkoBattleHUD();
}

function useWallPotion() {
  if (gState !== 'play' || pkState.potionCount <= 0) return;
  pkState.potionCount--;
  pkState.mana = Math.min(pkState.maxMana, pkState.mana + 8);
  spawnDmgText(player.x, player.y - 28, '+8 魔能', '#ff78f0');
  spawnParticles(player.x, player.y, '#ff78f0', 14, 110, 0.45);
  Audio.pickup();
  WxMini.vibrate('light');
  renderPunkoHand();
  updatePunkoBattleHUD();
}

function toggleBattleSpeed() {
  pkState.battleSpeed = pkState.battleSpeed === 1 ? 2 : 1;
  const btn = document.getElementById('speedBtn');
  if (btn) {
    btn.classList.toggle('fast', pkState.battleSpeed === 2);
    const lbl = btn.querySelector('.speed-lbl');
    if (lbl) lbl.textContent = pkState.battleSpeed + 'x';
  }
  WxMini.vibrate('light');
}

function toggleAutoPlace() {
  pkState.autoPlace = !pkState.autoPlace;
  const btn = document.getElementById('pkAutoPlaceBtn');
  if (btn) btn.classList.toggle('on', pkState.autoPlace);
  showBattleHint(pkState.autoPlace ? '智能布防：已开启' : '智能布防：已关闭');
}

// ── 手牌栏渲染与拖拽/点击交互 ──
function renderPunkoHand() {
  const row = document.getElementById('pkHandRow');
  if (!row) return;
  row.innerHTML = '';
  const unlockedIds = Object.keys(pkState.deck);
  for (let i = 0; i < 6; i++) {
    const cid = unlockedIds[i];
    if (!cid || !PUNKO_CARDS[cid]) {
      const empty = document.createElement('div');
      empty.className = 'pk-hand-card empty-slot';
      row.appendChild(empty);
      continue;
    }
    const def = PUNKO_CARDS[cid];
    const stars = pkState.deck[cid] || 1;
    const affordable = pkState.mana >= def.cost;
    const card = document.createElement('div');
    card.className = `pk-hand-card${def.kind === 'spell' ? ' spell-card' : ''}${affordable ? '' : ' unaffordable'}${pkState.selectedCardId === cid ? ' selected' : ''}`;
    card.dataset.cardId = cid;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `${def.name}，消耗${def.cost}魔能，${stars}星`);

    const starsStr = '★'.repeat(stars);
    card.innerHTML = `
      <div class="pk-card-art">
        <span class="pk-card-type-badge">${def.kind === 'spell' ? '🎯' : '🏰'}</span>
        ${pkCardSvg(cid, 44)}
      </div>
      <div class="pk-card-wall">
        <div class="pk-card-stars">${starsStr}</div>
        <div class="pk-card-cost">${def.cost}</div>
      </div>`;

    card.addEventListener('pointerdown', ev => {
      if (gState !== 'play') return;
      ev.preventDefault();
      ev.stopPropagation();
      Audio.init();
      if (pkState.mana < def.cost) {
        showBattleHint('魔能不足！');
        return;
      }
      pkState.selectedCardId = pkState.selectedCardId === cid ? null : cid;
      pkState.draggingCardId = cid;
      const pt = pkClientToWorld(ev.clientX, ev.clientY);
      pkState.dragWorldX = pt.wx;
      pkState.dragWorldY = pt.wy;
      const cell = pkWorldToCell(pt.wx, pt.wy);
      pkState.hoverCol = cell ? cell.col : 2;
      pkState.hoverRow = cell ? cell.row : 2;
      renderPunkoHand();
    });

    row.appendChild(card);
  }
}

function updateHandAffordability() {
  const cards = document.querySelectorAll('#pkHandRow .pk-hand-card[data-card-id]');
  cards.forEach(el => {
    const cid = el.dataset.cardId;
    const def = PUNKO_CARDS[cid];
    if (!def) return;
    el.classList.toggle('unaffordable', pkState.mana < def.cost);
    el.classList.toggle('selected', pkState.selectedCardId === cid || pkState.draggingCardId === cid);
  });
}

function renderPunkoManaSegments() {
  const wrap = document.getElementById('pkManaSegments');
  if (!wrap || wrap.children.length === 20) return;
  wrap.innerHTML = '';
  for (let i = 0; i < 20; i++) {
    const seg = document.createElement('div');
    seg.className = 'pk-mana-seg';
    seg.innerHTML = '<i></i>';
    wrap.appendChild(seg);
  }
}

// ── 战场全局指针事件（支持拖拽卡牌到网格 & 点击网格放置） ──
function bindPunkoBattleInput() {
  const screen = document.getElementById('gameScreen');
  if (!screen || screen._pkBound) return;
  screen._pkBound = true;

  window.addEventListener('pointermove', ev => {
    if (gState !== 'play' || !pkState.draggingCardId) return;
    const pt = pkClientToWorld(ev.clientX, ev.clientY);
    pkState.dragWorldX = pt.wx;
    pkState.dragWorldY = pt.wy;
    const cell = pkWorldToCell(pt.wx, pt.wy);
    if (cell) {
      pkState.hoverCol = cell.col;
      pkState.hoverRow = cell.row;
    } else {
      pkState.hoverCol = -1;
      pkState.hoverRow = -1;
    }
  });

  window.addEventListener('pointerup', ev => {
    if (gState !== 'play') return;
    if (pkState.draggingCardId) {
      const cid = pkState.draggingCardId;
      pkState.draggingCardId = null;
      const pt = pkClientToWorld(ev.clientX, ev.clientY);
      const cell = pkWorldToCell(pt.wx, pt.wy);
      if (cell) {
        if (placePunkoCard(cid, cell.col, cell.row)) {
          pkState.selectedCardId = null;
        }
      }
      pkState.hoverCol = -1;
      pkState.hoverRow = -1;
      updateHandAffordability();
    }
  });

  // 点击战场网格直接放置已选中的手牌，或拾取地面上的烤肉/药水
  const area = document.getElementById('joystickArea');
  if (area) {
    area.addEventListener('pointerdown', ev => {
      if (gState !== 'play') return;
      const pt = pkClientToWorld(ev.clientX, ev.clientY);

      // 优先检查是否点中地面上的烤肉/魔能药水
      for (let i = pkState.fieldItems.length - 1; i >= 0; i--) {
        const it = pkState.fieldItems[i];
        if (Math.hypot(pt.wx - it.x, pt.wy - it.y) < 32) {
          collectFieldItem(i);
          return;
        }
      }

      if (pkState.selectedCardId) {
        const cell = pkWorldToCell(pt.wx, pt.wy);
        if (cell && placePunkoCard(pkState.selectedCardId, cell.col, cell.row)) {
          pkState.selectedCardId = null;
          updateHandAffordability();
        }
      }
    });
  }
}

function collectFieldItem(idx) {
  const it = pkState.fieldItems[idx];
  if (!it) return;
  pkState.fieldItems.splice(idx, 1);
  if (it.kind === 'meat') {
    pkState.meatCount++;
    spawnDmgText(it.x, it.y, '烤肉 +1', '#ffd61a');
  } else {
    pkState.potionCount++;
    spawnDmgText(it.x, it.y, '魔能药水 +1', '#ff78f0');
  }
  Audio.pickup();
  updatePunkoBattleHUD();
}

// ── 每帧更新城墙塔防逻辑 ──
function updatePunkoBattle(delta) {
  // 1. 保持相机锁定在城墙与5×6战场中心
  cam.x = lerp(cam.x, pkState.arenaX, 10 * delta);
  cam.y = lerp(cam.y, pkState.arenaY - 125, 10 * delta);

  // 2. 开局 1.2 秒赠送一次初始「升级」选卡体验（还原录屏 00:03 选卡）
  if (!pkState.initialGiftGiven && gameTime >= 1.2 && gState === 'play' && levelUpQueue === 0) {
    pkState.initialGiftGiven = true;
    levelUpQueue++;
  }

  // 如果不在拖拽手牌且有待升级队列，自动弹出三选一界面
  if (pendingChapterBoss === 'final') return;
  const bubble = document.getElementById('pkHeroUpgradeBubble');
  if (levelUpQueue > 0) {
    if (bubble) bubble.style.display = 'flex';
    if (!pkState.draggingCardId && !levelUpActive && gState === 'play') {
      showNextLevelUp();
    }
  } else if (bubble) {
    bubble.style.display = 'none';
  }

  // 3. 魔能实时恢复
  if (pkState.mana < pkState.maxMana) {
    pkState.mana = Math.min(
      pkState.maxMana,
      pkState.mana + pkState.manaRegenBase * pkState.manaRegenMult * delta
    );
  }
  updateHandAffordability();

  // 4. 智能布防（可选开启）
  if (pkState.autoPlace) {
    pkState.autoPlaceTimer -= delta;
    if (pkState.autoPlaceTimer <= 0) {
      pkState.autoPlaceTimer = 0.6;
      tryAutoPlaceCard();
    }
  }

  // 5. 城墙主角与小恶魔宠物自动射击前方敌人
  pkState.heroCastAnim = Math.max(0, pkState.heroCastAnim - delta * 3);
  pkState.petCastAnim = Math.max(0, pkState.petCastAnim - delta * 3);
  pkState.heroShootCd -= delta;
  if (pkState.heroShootCd <= 0 && enemies.length > 0) {
    const target = findFrontEnemy(player.x, player.y, 420);
    if (target) {
      pkState.heroShootCd = 0.65 / Math.max(0.5, pkState.towerSpeedMult);
      pkState.heroCastAnim = 1;
      const ang = Math.atan2(target.y - (player.y - 14), target.x - player.x);
      const dmg = 18 * player.dmgMult * pkState.towerDmgMult;
      spawnBulletCustom(player.x, player.y - 14, ang, dmg, 460, 460, 5, '#ff78f0', 1, 0, false);
    }
  }
  pkState.petShootCd -= delta;
  if (pkState.petShootCd <= 0 && enemies.length > 0) {
    const target = findFrontEnemy(player.x + 22, player.y + 4, 380);
    if (target) {
      pkState.petShootCd = 1.15 / Math.max(0.5, pkState.towerSpeedMult);
      pkState.petCastAnim = 1;
      const ang = Math.atan2(target.y - player.y, target.x - (player.x + 22));
      const dmg = 22 * player.dmgMult * pkState.towerDmgMult;
      spawnBulletCustom(player.x + 22, player.y, ang, dmg, 380, 420, 6, '#ff6b2b', 1, 28, false);
    }
  }

  // 6. 更新所有已放置的炮塔与路障
  for (let i = pkState.towers.length - 1; i >= 0; i--) {
    const t = pkState.towers[i];
    if (!t.alive || t.hp <= 0) {
      spawnParticles(t.x, t.y, '#95a5a6', 10, 90, 0.35);
      pkState.towers.splice(i, 1);
      continue;
    }
    if (t.spawnScale > 1) t.spawnScale = Math.max(1, t.spawnScale - delta * 2.5);
    if (t.attackAnim > 0) t.attackAnim = Math.max(0, t.attackAnim - delta * 3.5);

    const def = PUNKO_CARDS[t.id];
    if (!def || def.kind === 'wall') continue;

    t.cd -= delta * pkState.towerSpeedMult * (1 + (t.stars - 1) * 0.15);
    if (t.cd > 0) continue;

    const target = findFrontEnemy(t.x, t.y, def.range);
    if (!target) continue;

    t.cd = def.cd;
    t.attackAnim = 1;
    const starDmg = def.damage * (1 + (t.stars - 1) * 0.35) * pkState.towerDmgMult * player.dmgMult;
    const ang = Math.atan2(target.y - t.y, target.x - t.x);

    if (t.id === 'archer') {
      const shots = t.stars >= 4 ? 3 : t.stars >= 2 ? 2 : 1;
      for (let s = 0; s < shots; s++) {
        const spread = (s - (shots - 1) / 2) * 0.12;
        spawnBulletCustom(t.x, t.y - 10, ang + spread, starDmg, 520, def.range + 60, 4.5, '#7bed9f', 1, 0, false);
      }
      Audio.shoot('pistol');
    } else if (t.id === 'icemage') {
      const shots = t.stars >= 3 ? 2 : 1;
      for (let s = 0; s < shots; s++) {
        const spread = (s - (shots - 1) / 2) * 0.14;
        spawnBulletCustom(t.x, t.y - 12, ang + spread, starDmg, 420, def.range + 60, 6, '#38f2ff', 2, 0, false);
      }
      target._slowTimer = 2.4;
      Audio.shoot('pistol');
    } else if (t.id === 'electromage') {
      fireChainLightning(t, target, starDmg, 2 + Math.floor(t.stars / 2));
      Audio.shoot('laser');
    } else if (t.id === 'golem') {
      spawnShockwave(t.x, t.y, 72 + t.stars * 8, '#ffd61a');
      spawnParticles(t.x, t.y, '#d2dae2', 12, 120, 0.35);
      enemies.forEach(e => {
        if (!e.alive) return;
        if (Math.hypot(e.x - t.x, e.y - t.y) <= 78 + t.stars * 8 + e.r) {
          dealDmg(e, starDmg);
          e.y -= e.isBoss ? 6 : 22;
        }
      });
      Audio.shoot('grenade');
    }
  }

  // 7. 更新火球陨石飞行与爆炸
  for (let i = pkState.meteors.length - 1; i >= 0; i--) {
    const m = pkState.meteors[i];
    m.progress += delta * 2.8;
    if (m.progress >= 1) {
      spawnShockwave(m.tx, m.ty, m.radius, '#ff6b2b');
      spawnShockwave(m.tx, m.ty, m.radius * 0.6, '#ffd61a');
      spawnParticles(m.tx, m.ty, '#ff6b2b', 22, 180, 0.5);
      spawnParticles(m.tx, m.ty, '#ffd61a', 14, 120, 0.4);
      kickCamera(3.5);
      enemies.forEach(e => {
        if (!e.alive) return;
        if (Math.hypot(e.x - m.tx, e.y - m.ty) <= m.radius + e.r) {
          dealDmg(e, m.damage);
        }
      });
      pkState.meteors.splice(i, 1);
    }
  }

  // 8. 更新电法师紫电链特效寿命
  for (let i = pkState.lightnings.length - 1; i >= 0; i--) {
    pkState.lightnings[i].life -= delta;
    if (pkState.lightnings[i].life <= 0) pkState.lightnings.splice(i, 1);
  }

  // 9. 更新地面烤肉/魔能药水自动飞向城墙左侧槽位
  for (let i = pkState.fieldItems.length - 1; i >= 0; i--) {
    const it = pkState.fieldItems[i];
    it.age += delta;
    if (it.age > 1.1) {
      const targetX = pkState.arenaX - 150;
      const targetY = pkState.arenaY + 8;
      const dx = targetX - it.x;
      const dy = targetY - it.y;
      const d = Math.hypot(dx, dy);
      if (d < 18) {
        collectFieldItem(i);
        continue;
      }
      it.x += (dx / d) * 340 * delta;
      it.y += (dy / d) * 340 * delta;
    }
  }

  // 10. 自动吸附战场上的经验宝石、碎片与装备掉落（城墙驻守无需离开城墙即可拾取）
  for (const g of gems) {
    if (Math.hypot(g.x - player.x, g.y - player.y) > 45) g.magnetized = true;
  }
  for (const f of fragPickups) {
    const ang = Math.atan2(player.y - f.y, player.x - f.x);
    f.x += Math.cos(ang) * 280 * delta;
    f.y += Math.sin(ang) * 280 * delta;
  }
  for (const eq of equipDrops) {
    const ang = Math.atan2(player.y - eq.y, player.x - eq.x);
    eq.x += Math.cos(ang) * 240 * delta;
    eq.y += Math.sin(ang) * 240 * delta;
  }

  // 11. 推进敌人向城墙行进并与路障/炮塔/城墙交互
  updatePunkoEnemyMarch(delta);
  updatePunkoBattleHUD();
}

function fireChainLightning(tower, firstTarget, dmg, maxTargets) {
  const visited = new Set([firstTarget.uid]);
  const chain = [{ x: tower.x, y: tower.y - 16 }, { x: firstTarget.x, y: firstTarget.y }];
  dealDmg(firstTarget, dmg);
  firstTarget._stunTimer = 0.35;

  let cur = firstTarget;
  for (let c = 1; c < maxTargets; c++) {
    let next = null;
    let bestD = 135;
    for (const e of enemies) {
      if (!e.alive || visited.has(e.uid)) continue;
      const d = Math.hypot(e.x - cur.x, e.y - cur.y);
      if (d < bestD) { bestD = d; next = e; }
    }
    if (!next) break;
    visited.add(next.uid);
    chain.push({ x: next.x, y: next.y });
    dealDmg(next, dmg * Math.pow(0.85, c));
    next._stunTimer = 0.3;
    cur = next;
  }
  pkState.lightnings.push({ points: chain, life: 0.24, maxLife: 0.24 });
}

function findFrontEnemy(x, y, range) {
  let best = null;
  let bestScore = -Infinity;
  for (const e of enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d > range + e.r) continue;
    // 优先攻击最靠近城墙(y最大)的敌人
    const score = e.y - d * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

function updatePunkoEnemyMarch(delta) {
  const wallLineY = pkState.arenaY - 18;
  const g = pkGridOrigin();
  const minX = g.left + 14;
  const maxX = g.left + g.totalW - 14;

  for (const e of enemies) {
    if (!e.alive) continue;
    // 把刷在屏幕两侧或下方的怪物引导到上方墓地战线内
    if (e.y > pkState.arenaY + 12) {
      e.y = g.top - rng(15, 45);
      e.x = clamp(e.x, minX, maxX);
    }
    e.x = clamp(e.x, minX, maxX);

    if (e._stunTimer > 0) {
      e._stunTimer -= delta;
      continue;
    }
    const slowMult = e._slowTimer > 0 ? 0.48 : 1;
    if (e._slowTimer > 0) e._slowTimer -= delta;

    // 检测前方是否有路障或炮塔阻挡
    let blocker = null;
    for (const t of pkState.towers) {
      if (!t.alive) continue;
      const hitW = t.kind === 'wall' ? 32 : 20;
      if (Math.abs(e.x - t.x) < hitW + e.r * 0.6 && Math.abs(e.y - t.y) < 22 + e.r * 0.6) {
        blocker = t;
        break;
      }
    }

    if (blocker) {
      // 攻击路障或炮塔，不继续下移
      e.y = Math.min(e.y, blocker.y - 18);
      blocker.hp -= e.dmg * delta * 1.4;
      if (blocker.kind === 'wall') {
        dealDmg(e, (PUNKO_CARDS.barricade.damage + blocker.stars * 5) * delta);
      }
      continue;
    }

    // 向下朝着城墙推进（抵消旧 updateEnemies 向圆心的聚合移动）
    if (e.y < wallLineY) {
      e.y = Math.min(wallLineY, e.y + e.speed * slowMult * delta * 0.55);
    } else {
      e.y = wallLineY;
      hurtPlayerContact(e.dmg * delta * 1.8);
    }
  }
}

function tryAutoPlaceCard() {
  const unlocked = Object.keys(pkState.deck);
  for (const cid of unlocked) {
    const def = PUNKO_CARDS[cid];
    if (!def || pkState.mana < def.cost) continue;
    if (def.kind === 'spell') {
      const target = findFrontEnemy(player.x, player.y, 360);
      if (target) {
        const cell = pkWorldToCell(target.x, target.y) || { col: 2, row: 2 };
        placePunkoCard(cid, cell.col, cell.row);
        return;
      }
    } else {
      const preferredRows = def.kind === 'wall' ? [1, 2] : [3, 4, 2, 5];
      for (const r of preferredRows) {
        for (const c of [2, 1, 3, 0, 4]) {
          if (!pkState.towers.some(t => t.alive && t.col === c && t.row === r)) {
            placePunkoCard(cid, c, r);
            return;
          }
        }
      }
    }
  }
}

// ── 更新顶部双排 HUD、底部护盾条与 20格魔能条 ──
function updatePunkoBattleHUD() {
  const rules = getMissionRules();
  const waveSub = document.getElementById('pkWaveSub');
  if (waveSub) waveSub.textContent = `第 ${wave} / ${rules.maxWaves} 波`;

  const lvBadge = document.getElementById('lvBadge');
  const xpBar = document.getElementById('xpBar');
  const activeBoss = enemies.find(e => e.alive && e.isBoss);

  if (activeBoss && lvBadge && xpBar) {
    lvBadge.textContent = '💀';
    lvBadge.classList.add('boss-mode');
    lvBadge.classList.remove('ready');
    xpBar.classList.add('boss-hp');
    xpBar.classList.remove('ready');
    xpBar.style.width = clamp((activeBoss.hp / activeBoss.maxHp) * 100, 0, 100) + '%';
  } else if (lvBadge && xpBar) {
    lvBadge.textContent = String(player.level);
    lvBadge.classList.remove('boss-mode');
    lvBadge.classList.toggle('ready', levelUpQueue > 0);
    xpBar.classList.remove('boss-hp');
    xpBar.classList.toggle('ready', levelUpQueue > 0);
    xpBar.style.width = (levelUpQueue > 0 ? 100 : clamp((player.xp / player.xpNext) * 100, 0, 100)) + '%';
  }

  // 城墙护盾血条
  const hpPct = clamp((player.hp / player.maxHp) * 100, 0, 100);
  const wallFill = document.getElementById('pkWallHpFill');
  const wallTxt = document.getElementById('pkWallHpText');
  if (wallFill) wallFill.style.width = hpPct + '%';
  if (wallTxt) wallTxt.textContent = `${Math.ceil(player.hp)} / ${Math.round(player.maxHp)}`;

  // 魔能倍率与20格魔能条
  const multiEl = document.getElementById('pkManaMulti');
  if (multiEl) multiEl.textContent = 'X ' + pkState.manaRegenMult.toFixed(2).replace(/0$/, '');
  const manaValEl = document.getElementById('pkManaVal');
  if (manaValEl) manaValEl.textContent = String(Math.floor(pkState.mana));

  const segWrap = document.getElementById('pkManaSegments');
  if (segWrap && segWrap.children.length === 20) {
    for (let i = 0; i < 20; i++) {
      const fill = clamp(pkState.mana - i, 0, 1) * 100;
      const bar = segWrap.children[i].firstElementChild;
      if (bar) bar.style.width = fill + '%';
    }
  }

  // 城墙左侧道具数量
  const meatBtn = document.getElementById('pkMeatBtn');
  const meatCnt = document.getElementById('pkMeatCnt');
  if (meatBtn && meatCnt) {
    meatBtn.classList.toggle('empty', pkState.meatCount <= 0);
    meatCnt.textContent = 'x' + pkState.meatCount;
  }
  const potBtn = document.getElementById('pkPotionBtn');
  const potCnt = document.getElementById('pkPotionCnt');
  if (potBtn && potCnt) {
    potBtn.classList.toggle('empty', pkState.potionCount <= 0);
    potCnt.textContent = 'x' + pkState.potionCount;
  }
}

// ── 绘制墓地棋盘、放置十字绿光、尖刺炮塔、电弧与石砌城墙 ──
function drawPunkoBattlefield() {
  const g = pkGridOrigin();
  const viewLeft = cam.x - CW / 2 - 20;
  const viewRight = cam.x + CW / 2 + 20;
  const viewTop = cam.y - CH / 2 - 20;
  const viewBot = cam.y + CH / 2 + 20;

  // 1. 深蓝墓地背景地砖（还原录屏夜色墓地棋盘）
  ctx.fillStyle = '#20377d';
  ctx.fillRect(viewLeft, viewTop, viewRight - viewLeft, viewBot - viewTop);

  // 2. 5×6 中央战区棋盘格
  for (let r = 0; r < PK_GRID.rows; r++) {
    for (let c = 0; c < PK_GRID.cols; c++) {
      const x = g.left + c * PK_GRID.cellW;
      const y = g.top + r * PK_GRID.cellH;
      const even = (r + c) % 2 === 0;
      ctx.fillStyle = even ? '#264396' : '#213b86';
      ctx.fillRect(x, y, PK_GRID.cellW, PK_GRID.cellH);
      ctx.strokeStyle = 'rgba(12, 22, 56, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, PK_GRID.cellW, PK_GRID.cellH);
    }
  }

  // 3. 左右两侧墓地松树与十字墓碑装饰（还原录屏两侧景物）
  const sideProps = [
    [-176, -320, 'pine'], [-156, -280, 'pine'], [-172, -235, 'cross'],
    [-154, -180, 'cross'], [-166, -125, 'cross'], [-158, -58, 'tree'],
    [174, -320, 'pine'], [156, -276, 'pine'], [172, -225, 'cross'],
    [154, -165, 'cross'], [168, -110, 'cross'], [158, -54, 'tree'],
  ];
  for (const [dx, dy, kind] of sideProps) {
    const px = pkState.arenaX + dx;
    const py = pkState.arenaY + dy;
    if (kind === 'pine') drawPunkoPine(px, py, 18);
    else if (kind === 'cross') drawPunkoCross(px, py);
    else drawPunkoRoundTree(px, py);
  }

  // 4. 拖拽或选中卡牌时的绿色放置网格与十字高亮（还原录屏 frame_01, frame_02, frame_03）
  const activeCardId = pkState.draggingCardId || pkState.selectedCardId;
  if (activeCardId) {
    ctx.save();
    ctx.fillStyle = 'rgba(46, 204, 113, 0.34)';
    ctx.fillRect(g.left, g.top, g.totalW, g.totalH);

    for (let r = 0; r < PK_GRID.rows; r++) {
      for (let c = 0; c < PK_GRID.cols; c++) {
        const x = g.left + c * PK_GRID.cellW;
        const y = g.top + r * PK_GRID.cellH;
        const isRowOrCol = c === pkState.hoverCol || r === pkState.hoverRow;
        if (isRowOrCol) {
          ctx.fillStyle = 'rgba(105, 232, 28, 0.26)';
          ctx.fillRect(x, y, PK_GRID.cellW, PK_GRID.cellH);
        }
        ctx.strokeStyle = 'rgba(105, 232, 28, 0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, PK_GRID.cellW, PK_GRID.cellH);
      }
    }

    if (pkState.hoverCol >= 0 && pkState.hoverRow >= 0) {
      const center = pkCellCenter(pkState.hoverCol, pkState.hoverRow);
      const def = PUNKO_CARDS[activeCardId];
      if (def && def.kind === 'spell') {
        ctx.beginPath();
        ctx.arc(center.x, center.y, def.aoeRadius, 0, TAU);
        ctx.fillStyle = 'rgba(255, 107, 43, 0.28)';
        ctx.fill();
        ctx.strokeStyle = '#ff6b2b';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else {
        drawPunkoTower({ id: activeCardId, x: center.x, y: center.y, stars: pkState.deck[activeCardId] || 1, hp: 100, maxHp: 100, kind: def?.kind || 'tower' }, true);
      }
    }
    ctx.restore();
  }

  // 5. 绘制已放置的炮塔与路障
  for (const t of pkState.towers) {
    if (t.alive) drawPunkoTower(t, false);
  }

  // 6. 绘制地面掉落的烤肉与魔能药水
  for (const it of pkState.fieldItems) {
    ctx.save();
    ctx.translate(it.x, it.y + Math.sin(shockRingTime * 5 + it.x) * 3);
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, TAU);
    ctx.fillStyle = it.kind === 'meat' ? 'rgba(255, 180, 30, 0.35)' : 'rgba(255, 100, 240, 0.35)';
    ctx.fill();
    ctx.font = '20px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(it.kind === 'meat' ? '🍗' : '🧪', 0, 0);
    ctx.restore();
  }
}

function drawPunkoPine(x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 14, 12, 5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#4e342e'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
  ctx.fillRect(-3, 4, 6, 10); ctx.strokeRect(-3, 4, 6, 10);
  for (let i = 0; i < 3; i++) {
    const yy = 4 - i * 8;
    const w = r - i * 3.5;
    ctx.beginPath();
    ctx.moveTo(-w, yy);
    ctx.lineTo(0, yy - 13);
    ctx.lineTo(w, yy);
    ctx.closePath();
    ctx.fillStyle = i === 0 ? '#1abc9c' : i === 1 ? '#26de81' : '#55efc4';
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawPunkoRoundTree(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 14, 14, 5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5d4037'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
  ctx.fillRect(-3, 2, 6, 12); ctx.strokeRect(-3, 2, 6, 12);
  for (const [ox, oy, rr, col] of [[-7, 0, 9, '#20bf6b'], [7, 0, 9, '#20bf6b'], [0, -6, 11, '#26de81']]) {
    ctx.beginPath(); ctx.arc(ox, oy, rr, 0, TAU);
    ctx.fillStyle = col; ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawPunkoCross(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(x < pkState.arenaX ? -0.1 : 0.1);
  ctx.fillStyle = '#82ccdd';
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-3.5, -12, 7, 22, 2);
  ctx.roundRect(-8, -7, 16, 6, 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// 绘制粉色尖刺炮塔底座与驻守朋柯单位（还原录屏 frame_07, frame_08, frame_13）
function drawPunkoTower(t, isPreview = false) {
  ctx.save();
  ctx.translate(t.x, t.y);
  const sc = (t.spawnScale || 1) * (t.attackAnim ? 1 + Math.sin(t.attackAnim * Math.PI) * 0.12 : 1);
  ctx.scale(sc, sc);
  if (isPreview) ctx.globalAlpha = 0.78;

  if (t.kind === 'wall' || t.id === 'barricade') {
    // 横向尖刺木栅栏路障
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(0, 14, 28, 7, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2.4;
    for (let i = -3; i <= 3; i++) {
      const px = i * 7.5;
      ctx.fillStyle = i % 2 === 0 ? '#c67d3b' : '#df934e';
      ctx.beginPath();
      ctx.moveTo(px - 4, 12);
      ctx.lineTo(px - 4, -6);
      ctx.lineTo(px, -16);
      ctx.lineTo(px + 4, -6);
      ctx.lineTo(px + 4, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#8c5220';
    ctx.fillRect(-26, -3, 52, 5);
    ctx.strokeRect(-26, -3, 52, 5);
    ctx.fillRect(-26, 5, 52, 5);
    ctx.strokeRect(-26, 5, 52, 5);
  } else {
    // 粉色/绿色尖刺圆桶炮台底座
    const baseMain = isPreview ? '#2ecc71' : '#f368e0';
    const baseDark = isPreview ? '#27ae60' : '#be2edd';
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 16, 22, 9, 0, 0, TAU); ctx.fill();

    // 底座周围6颗白银尖刺
    ctx.fillStyle = '#dfe6e9';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 2;
    for (const ang of [0.2, 0.9, 2.2, 2.9, 3.6, 5.8]) {
      const sx = Math.cos(ang) * 20;
      const sy = 8 + Math.sin(ang) * 9;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }

    // 炮塔下层圆桶
    ctx.fillStyle = baseDark;
    ctx.beginPath();
    ctx.roundRect(-19, -2, 38, 18, 9);
    ctx.fill();
    ctx.stroke();

    // 炮塔上层垛口圆环
    ctx.fillStyle = baseMain;
    ctx.beginPath();
    ctx.ellipse(0, -2, 18, 10, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#576574';
    ctx.beginPath();
    ctx.ellipse(0, -3, 12, 6.5, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // 炮塔上的卡通角色
    drawTowerUnitFigure(t.id, isPreview);
  }

  // 受伤时显示炮塔血条
  if (!isPreview && t.hp < t.maxHp) {
    const bw = 34;
    const pct = clamp(t.hp / t.maxHp, 0, 1);
    ctx.fillStyle = '#111';
    ctx.fillRect(-bw / 2, -32, bw, 5);
    ctx.fillStyle = pct > 0.4 ? '#69e81c' : '#ff4757';
    ctx.fillRect(-bw / 2 + 1, -31, (bw - 2) * pct, 3);
  }
  ctx.restore();
}

function drawTowerUnitFigure(id, isPreview) {
  ctx.save();
  ctx.translate(0, -12);
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';

  if (id === 'archer') {
    ctx.fillStyle = isPreview ? '#2ecc71' : '#3a8c28';
    ctx.beginPath(); ctx.roundRect(-7, 0, 14, 10, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe2bd';
    ctx.beginPath(); ctx.roundRect(-8, -11, 16, 12, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5e3a24';
    ctx.beginPath(); ctx.roundRect(-8, -12, 16, 5, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.fillRect(-4, -6, 2.2, 2.2); ctx.fillRect(2, -6, 2.2, 2.2);
  } else if (id === 'icemage') {
    ctx.fillStyle = '#29b6f6';
    ctx.beginPath(); ctx.roundRect(-8, -12, 16, 21, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe2bd';
    ctx.beginPath(); ctx.roundRect(-6, -9, 12, 10, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.fillRect(-3.5, -5, 2, 2); ctx.fillRect(1.5, -5, 2, 2);
  } else if (id === 'electromage') {
    ctx.fillStyle = '#9c27b0';
    ctx.beginPath(); ctx.roundRect(-7, -1, 14, 11, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const r1 = 11, r2 = 7;
      ctx.lineTo(Math.cos(a) * r1, -6 + Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a + 0.39) * r2, -6 + Math.sin(a + 0.39) * r2);
    }
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.fillRect(-3.5, -6, 2, 2); ctx.fillRect(1.5, -6, 2, 2);
  } else if (id === 'golem') {
    ctx.fillStyle = '#95a5a6';
    ctx.beginPath(); ctx.roundRect(-9, -12, 18, 21, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2c3e50';
    ctx.fillRect(-6, -8, 12, 4);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-4, -7, 2, 2); ctx.fillRect(2, -7, 2, 2);
    // 巨锤
    ctx.strokeStyle = '#6d4c41'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(9, 4); ctx.lineTo(13, -16); ctx.stroke();
    ctx.fillStyle = '#bdc3c7'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(7, -21, 12, 7, 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// 绘制电法师锯齿紫电、火球陨石、顶部迷雾与底部石砌城墙
function drawPunkoForegroundFX() {
  // 1. 锯齿紫色闪电链（还原录屏 frame_08, frame_13）
  for (const lb of pkState.lightnings) {
    const alpha = clamp(lb.life / lb.maxLife, 0, 1);
    ctx.save();
    for (let p = 0; p < lb.points.length - 1; p++) {
      const a = lb.points[p];
      const b = lb.points[p + 1];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const segs = 6;
      for (let s = 1; s < segs; s++) {
        const t = s / segs;
        const jx = (Math.random() - 0.5) * 14;
        const jy = (Math.random() - 0.5) * 14;
        ctx.lineTo(lerp(a.x, b.x, t) + jx, lerp(a.y, b.y, t) + jy);
      }
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = `rgba(197, 66, 255, ${alpha * 0.85})`;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. 火球陨石降落轨迹
  for (const m of pkState.meteors) {
    if (m.progress < 0) continue;
    const t = clamp(m.progress, 0, 1);
    const x = lerp(m.sx, m.tx, t);
    const y = lerp(m.sy, m.ty, t);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 107, 43, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(m.tx, m.ty, m.radius * (0.4 + 0.6 * t), 0, TAU); ctx.stroke();
    ctx.translate(x, y);
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.4, '#ffd61a');
    grad.addColorStop(1, 'rgba(255, 82, 32, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // 3. 顶部墓地蓝雾（怪物从雾中走出）
  const topY = cam.y - CH / 2 + 95;
  ctx.save();
  ctx.fillStyle = 'rgba(38, 66, 150, 0.52)';
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.arc(pkState.arenaX + i * 62, topY, 46, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // 4. 底部石砌城墙与小恶魔宠物（还原录屏底部城墙）
  const wy = pkState.arenaY + 4;
  const left = pkState.arenaX - CW / 2 - 10;
  const width = CW + 20;
  ctx.save();
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 2.4;

  // 城墙走道底板
  ctx.fillStyle = '#89abe0';
  ctx.fillRect(left, wy, width, 46);
  ctx.strokeRect(left, wy, width, 46);

  // 上排城垛（中央留出主角站位豁口）
  for (let x = left + 6; x < left + width - 10; x += 22) {
    if (Math.abs(x + 8 - pkState.arenaX) < 28) continue;
    ctx.fillStyle = '#7388a8';
    ctx.beginPath();
    ctx.roundRect(x, wy - 8, 16, 13, 2);
    ctx.fill();
    ctx.stroke();
  }

  // 下排城垛与砖墙阴影
  ctx.fillStyle = '#596a85';
  ctx.fillRect(left, wy + 38, width, 16);
  ctx.strokeRect(left, wy + 38, width, 16);
  for (let x = left + 6; x < left + width - 10; x += 22) {
    ctx.fillStyle = '#6c7f9e';
    ctx.beginPath();
    ctx.roundRect(x, wy + 32, 16, 13, 2);
    ctx.fill();
    ctx.stroke();
  }

  // 主角身旁的小红恶魔宠物（还原录屏主角右侧小红龙/小恶魔）
  const petX = player.x + 18;
  const petY = player.y + 4 - Math.abs(Math.sin(shockRingTime * 5)) * 2;
  ctx.translate(petX, petY);
  ctx.fillStyle = '#ff4757';
  ctx.beginPath(); ctx.roundRect(-8, -8, 16, 15, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd61a';
  ctx.beginPath(); ctx.moveTo(-6, -7); ctx.lineTo(-10, -14); ctx.lineTo(-2, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, -7); ctx.lineTo(10, -14); ctx.lineTo(2, -8); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#111';
  ctx.fillRect(-4, -3, 2.2, 2.2); ctx.fillRect(2, -3, 2.2, 2.2);
  ctx.restore();
}

// ── 覆写三选一升级界面（还原录屏紫色「升级」横幅 + 橙/蓝卡片 + 底部双排12格「卡组」） ──
function pickPunkoUpgrades(n = 3) {
  const pool = [];
  const deckCount = Object.keys(pkState.deck).length;
  for (const [id, def] of Object.entries(PUNKO_CARDS)) {
    const lv = pkState.deck[id] || 0;
    if (lv >= 5) continue;
    if (lv === 0 && deckCount >= 6) continue;
    pool.push({
      kind: 'card',
      id,
      name: def.name,
      cost: def.cost,
      stars: lv + 1,
      isNew: lv === 0,
      desc: lv === 0 ? def.desc : def.upgDesc[Math.min(lv - 1, def.upgDesc.length - 1)],
    });
  }
  const runeCount = Object.keys(pkState.runes).length;
  for (const [id, def] of Object.entries(PUNKO_RUNES)) {
    const lv = pkState.runes[id] || 0;
    if (lv >= 5) continue;
    if (lv === 0 && runeCount >= 6) continue;
    pool.push({
      kind: 'rune',
      id,
      name: def.name,
      stars: lv + 1,
      isNew: lv === 0,
      desc: def.desc,
      evoIcon: def.evoIcon,
    });
  }
  return shuffle(pool).slice(0, n);
}

function applyPunkoUpgrade(upg) {
  if (upg.kind === 'card') {
    pkState.deck[upg.id] = Math.min(5, (pkState.deck[upg.id] || 0) + 1);
    // 场上同名炮塔同步升星与强化
    pkState.towers.forEach(t => {
      if (t.id === upg.id) {
        t.stars = pkState.deck[upg.id];
        t.maxHp = Math.round(t.maxHp * 1.22);
        t.hp = t.maxHp;
      }
    });
    // 若是新解锁的防御塔且场上有空位，自动赠送1座上场！
    if (upg.isNew && PUNKO_CARDS[upg.id]?.kind !== 'spell') {
      for (const r of [3, 2, 4, 1]) {
        let placed = false;
        for (const c of [2, 1, 3, 0, 4]) {
          if (!pkState.towers.some(t => t.alive && t.col === c && t.row === r)) {
            placePunkoCard(upg.id, c, r, true);
            placed = true;
            break;
          }
        }
        if (placed) break;
      }
    }
  } else if (upg.kind === 'rune') {
    pkState.runes[upg.id] = Math.min(5, (pkState.runes[upg.id] || 0) + 1);
    PUNKO_RUNES[upg.id]?.apply();
  }
  renderPunkoHand();
  updatePunkoBattleHUD();
}

function renderPunkoDeckPreview() {
  const wrap = document.getElementById('pkDeckPreview');
  if (!wrap) return;
  const cardIds = Object.keys(pkState.deck);
  const runeIds = Object.keys(pkState.runes);

  let topRow = '';
  for (let i = 0; i < 6; i++) {
    const cid = cardIds[i];
    if (cid && PUNKO_CARDS[cid]) {
      const stars = '★'.repeat(pkState.deck[cid]);
      topRow += `<div class="pk-deck-slot tower-slot filled">${pkCardSvg(cid, 34)}<div class="slot-stars">${stars}</div></div>`;
    } else {
      topRow += `<div class="pk-deck-slot tower-slot"><span style="opacity:.25;font-size:22px">🏰</span></div>`;
    }
  }

  let botRow = '';
  for (let i = 0; i < 6; i++) {
    const rid = runeIds[i];
    if (rid && PUNKO_RUNES[rid]) {
      const stars = '★'.repeat(pkState.runes[rid]);
      botRow += `<div class="pk-deck-slot rune-slot filled">${pkCardSvg(rid, 34)}<div class="slot-stars">${stars}</div></div>`;
    } else {
      botRow += `<div class="pk-deck-slot rune-slot"><span style="opacity:.25;font-size:22px">🔮</span></div>`;
    }
  }

  wrap.innerHTML = `
    <div class="pk-deck-title">卡组</div>
    <div class="pk-deck-grid">${topRow}</div>
    <div class="pk-deck-grid">${botRow}</div>`;
}
