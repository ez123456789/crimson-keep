'use strict';
/* Crimson Keep — a lane-strategy homage to Red Reign.
   Original code and art; game design inspired by Ninja Kiwi's Red Reign. */

// ---------- World ----------
const WORLD_W = 2000, WORLD_H = 1040;
const PLAYER_POS = { x: 150, y: 520 };
const ENEMY_POS = { x: 1850, y: 520 };
const MUSTER_DIST = 150;          // staging area offset from castle
const CASTLE_ZONE = 80;           // end-of-lane distance that counts as "at the castle"

const BANNER_RADIUS = 150;
const BANNER_HEAL = 14, BANNER_BURN = 11;
const BANNER_HARVEST_DIST = 320;
const HARVEST_BOOST = 1.75;

const CAPTURE_RADIUS = 120;       // troops must be this close to a point
const CAPTURE_TIME = 2.5;         // seconds of holding to claim
const POINT_TAP_RADIUS = 70;      // world-units around a point that counts as pressing it

// ---------- Lanes ----------
function makeLane(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, cum, total: cum[cum.length - 1] };
}
function mapLanes(map) {
  return map.routes.map(route => makeLane(route.map(([x,y]) => ({x,y}))));
}
let LANES = mapLanes(BATTLEFIELDS[0]);
const LANE_NAMES = ['High Road', 'Middle Road', 'Low Road'];

function lanePos(lane, s) {
  s = Math.max(0, Math.min(lane.total, s));
  let i = 1;
  while (i < lane.cum.length - 1 && lane.cum[i] < s) i++;
  const t = (s - lane.cum[i - 1]) / (lane.cum[i] - lane.cum[i - 1]);
  const a = lane.pts[i - 1], b = lane.pts[i];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, nx: -(b.y - a.y), ny: b.x - a.x, segLen: lane.cum[i] - lane.cum[i - 1] };
}

// ---------- Factions & units ----------
const FACTIONS = {
  humans: {
    label: 'Humans', tint: '#3b6fd4',
    mods: { hp: 1.15, dmg: 1.0, speed: 1.12 },
    units: [
      { id: 'footman', name: 'Footman', art: 'footman', tier: 1, cost: 60,  cd: 1.2, hp: 130, dps: 22, speed: 52, range: 34,  size: 15 },
      { id: 'archer',  name: 'Archer',  art: 'archer',  tier: 1, cost: 90,  cd: 1.6, hp: 75,  dps: 18, speed: 48, range: 190, size: 14, projectile: true },
      { id: 'knight',  name: 'Knight',  art: 'knight',  tier: 2, cost: 180, cd: 3.0, hp: 320, dps: 34, speed: 64, range: 36,  size: 17 },
      { id: 'cleric',  name: 'Cleric',  art: 'cleric',  tier: 2, cost: 150, cd: 3.5, hp: 90,  dps: 0,  speed: 46, range: 170, size: 14, healer: true, heal: 20 },
      { id: 'cannon',  name: 'Cannon',  art: 'cannon',  tier: 3, cost: 320, cd: 6.0, hp: 160, dps: 55, speed: 30, range: 250, size: 17, projectile: true, siege: 2.2 },
    ],
  },
  orcs: {
    label: 'Orcs', tint: '#c1272d',
    mods: { hp: 1.0, dmg: 1.22, speed: 0.95 },
    units: [
      { id: 'grunt',    name: 'Grunt',        art: 'grunt',     tier: 1, cost: 60,  cd: 1.2, hp: 150, dps: 24, speed: 46, range: 34,  size: 15 },
      { id: 'spear',    name: 'Spearthrower', art: 'spear',     tier: 1, cost: 90,  cd: 1.6, hp: 85,  dps: 17, speed: 44, range: 175, size: 14, projectile: true },
      { id: 'berserker',name: 'Berserker',    art: 'berserker', tier: 2, cost: 180, cd: 3.0, hp: 260, dps: 48, speed: 56, range: 34,  size: 17 },
      { id: 'warlock',  name: 'Warlock',      art: 'warlock',   tier: 2, cost: 150, cd: 3.5, hp: 95,  dps: 0,  speed: 42, range: 170, size: 14, healer: true, heal: 18 },
      { id: 'troll',    name: 'Siege Troll',  art: 'troll',     tier: 3, cost: 340, cd: 6.5, hp: 520, dps: 40, speed: 26, range: 40,  size: 22, siege: 2.5 },
    ],
  },
};

const UPGRADES = [{ cost: 280, label: 'Stronghold II' }, { cost: 560, label: 'Stronghold III' }];
const CASTLE_HP = 2600, UPGRADE_BONUS_HP = 700;
const CASTLE_TOWER_DPS = 14, CASTLE_TOWER_RANGE = 270;

const BASE_GOLD_RATE = 7, BASE_WOOD_RATE = 3.2, MINE_GOLD_RATE = 3.5;

const DIFF = [
  { label: 'Easy',   income: 0.65, think: 2.4, wave: 7 },
  { label: 'Normal', income: 1.0,  think: 1.6, wave: 5 },
  { label: 'Hard',   income: 1.3,  think: 1.1, wave: 5 },
  { label: 'Brutal', income: 1.65, think: 0.8, wave: 4 },
];

function makeControlPoints(map) {
  return map.points.map(([type,fraction], lane) => {
    const s = LANES[lane].total * fraction;
    const {x,y} = lanePos(LANES[lane],s);
    return {type,lane,s,x,y,owner:0,progress:0,progOwner:0,cd:0};
  });
}

// how far along its lane (in its own direction) a unit may march:
// halt short of a control point the unit's side doesn't own
function marchLimit(u) {
  const p = G.points[u.lane];
  if (p.owner === u.side.dir) return Infinity;
  const lane = LANES[u.lane];
  const sOwn = u.side.dir === 1 ? p.s : lane.total - p.s;
  const haltAt = sOwn - 55 - (u.id % 3) * 15;
  return u.prog > sOwn ? Infinity : Math.max(u.prog, haltAt);
}

// scenery: hand-placed away from lanes  [x, y, kind]
const DECOR = [
  [180, 180, 'tree'], [420, 120, 'bush'], [700, 80, 'tree'], [1350, 90, 'bush'], [1650, 150, 'tree'],
  [820, 380, 'rock'], [1180, 380, 'bush'], [620, 400, 'flower'], [1420, 400, 'flower'],
  [820, 710, 'bush'], [1180, 710, 'rock'], [560, 690, 'flower'], [1480, 690, 'flower'],
  [220, 900, 'tree'], [520, 960, 'bush'], [1000, 985, 'flower'], [1480, 960, 'rock'], [1780, 900, 'tree'],
  [70, 350, 'bush'], [1930, 350, 'bush'], [70, 700, 'rock'], [1930, 700, 'rock'],
];

// ---------- State ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let DPR = 1, VW = 0, VH = 0, scale = 1, groundScaleX = 1, offX = 0, offY = 0;
let G = null;
let playerFaction = 'humans', difficulty = 1;

function newSide(dir, factionKey) {
  const pos = dir === 1 ? PLAYER_POS : ENEMY_POS;
  return {
    dir, faction: FACTIONS[factionKey], factionKey,
    gold: 120, wood: 0,
    castleHp: CASTLE_HP, castleMax: CASTLE_HP,
    level: 1, banner: null, cooldowns: {}, towerCd: 0,
    x: pos.x, y: pos.y,
    musterX: pos.x + dir * MUSTER_DIST, musterY: pos.y,
    spent: 0, unitsBuilt: 0,
  };
}

function startGame() {
  pointer = null;
  document.getElementById('pauseBtn').hidden = false;
  const map = BATTLEFIELDS[selectedMap];
  LANES = mapLanes(map);
  const terrain = document.createElement('canvas');
  terrain.width = WORLD_W; terrain.height = WORLD_H;
  paintTerrain(terrain.getContext('2d'),map);
  G = {
    map, terrain, mode: battleMode, mapIndex: selectedMap,
    player: newSide(1, playerFaction),
    enemy: newSide(-1, playerFaction === 'humans' ? 'orcs' : 'humans'),
    units: [], projectiles: [], particles: [],
    points: makeControlPoints(map),
    time: 0, over: false,
    aiThink: 2, aiBanner: 4, aiDeploy: 6,
    diff: DIFF[difficulty],
    channel: null,               // control point the player is holding
  };
  buildHud();
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('end').classList.add('hidden');
}

// ---------- Units ----------
let unitSeq = 0;
function spawnUnit(side, def) {
  const m = side.faction.mods;
  const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 45;
  G.units.push({
    id: ++unitSeq, side, def,
    staged: true, lane: -1, prog: 0,
    lat: (Math.random() * 2 - 1) * 16,          // lateral offset on the road
    x: side.musterX + Math.cos(a) * r, y: side.musterY + Math.sin(a) * r * 0.6,
    hp: def.hp * m.hp, maxHp: def.hp * m.hp,
    dps: def.dps * m.dmg, speed: def.speed * m.speed,
    atkCd: 0, flash: 0, bob: Math.random() * 10, moving: false,
  });
  side.unitsBuilt++;
}

function tryBuy(side, def) {
  if (G.over || def.tier > side.level || (side.cooldowns[def.id] || 0) > 0 || side.gold < def.cost) return false;
  side.gold -= def.cost; side.spent += def.cost;
  side.cooldowns[def.id] = def.cd;
  spawnUnit(side, def);
  return true;
}

function tryUpgrade(side) {
  if (side.level >= 3) return false;
  const up = UPGRADES[side.level - 1];
  if (side.wood < up.cost) return false;
  side.wood -= up.cost; side.level++;
  side.castleMax += UPGRADE_BONUS_HP; side.castleHp += UPGRADE_BONUS_HP;
  burst(side.x, side.y - 80, '#ffd76b', 24);
  return true;
}

function stagedCount(side) {
  let n = 0;
  for (const u of G.units) if (u.side === side && u.staged) n++;
  return n;
}

function deploy(side, laneIdx) {
  let i = 0;
  for (const u of G.units) {
    if (u.side !== side || !u.staged) continue;
    u.staged = false; u.lane = laneIdx;
    u.prog = -(i++) * 22 * Math.random();   // stagger the column
  }
}

// world position of a deployed unit
function unitWorldPos(u) {
  const lane = LANES[u.lane];
  const s = u.side.dir === 1 ? Math.max(0, u.prog) : lane.total - Math.max(0, u.prog);
  const p = lanePos(lane, s);
  const nl = Math.hypot(p.nx, p.ny) || 1;
  return { x: p.x + (p.nx / nl) * u.lat, y: p.y + (p.ny / nl) * u.lat };
}

// ---------- Simulation ----------
function harvestRate(side) {
  let boost = 1;
  if (side.banner && Math.hypot(side.banner.x - side.x, side.banner.y - side.y) < BANNER_HARVEST_DIST) boost = HARVEST_BOOST;
  let gold = BASE_GOLD_RATE * boost, wood = BASE_WOOD_RATE * boost;
  for (const p of G.points) {
    if (p.owner !== side.dir) continue;
    if (p.type === 'mine') gold += MINE_GOLD_RATE;
    if (p.type === 'mill') wood += 2.5;
  }
  return { gold, wood };
}

let lastDt = 1 / 60;
function update(dt) {
  if (!G || G.over || G.paused) return;
  G.time += dt;

  for (const side of [G.player, G.enemy]) {
    const mult = side === G.enemy ? G.diff.income : 1;
    const r = harvestRate(side);
    side.gold += r.gold * mult * dt;
    side.wood += r.wood * mult * dt;
    for (const k in side.cooldowns) side.cooldowns[k] = Math.max(0, side.cooldowns[k] - dt);
    side.towerCd = Math.max(0, side.towerCd - dt);
  }

  aiUpdate(dt);

  // banner auras
  for (const side of [G.player, G.enemy]) {
    if (!side.banner) continue;
    for (const u of G.units) {
      if (Math.hypot(u.x - side.banner.x, u.y - side.banner.y) > BANNER_RADIUS) continue;
      if (u.side === side) u.hp = Math.min(u.maxHp, u.hp + BANNER_HEAL * dt);
      else { u.hp -= BANNER_BURN * dt; u.flash = Math.max(u.flash, 0.15); }
    }
  }

  // units
  for (const u of G.units) {
    u.atkCd = Math.max(0, u.atkCd - dt);
    u.flash = Math.max(0, u.flash - dt);
    u.moving = false; u.fighting = false;
    const foeSide = u.side === G.player ? G.enemy : G.player;

    if (u.staged) {  // mill about the muster ground
      const dx = u.side.musterX - u.x, dy = u.side.musterY - u.y;
      const d = Math.hypot(dx, dy);
      if (d > 60) { u.x += dx / d * 20 * dt; u.y += dy / d * 20 * dt; }
      continue;
    }

    const lane = LANES[u.lane];

    if (u.def.healer) {
      let target = null, worst = 0.999;
      for (const a of G.units) {
        if (a.side !== u.side || a === u || a.staged) continue;
        const frac = a.hp / a.maxHp;
        if (frac < worst && Math.hypot(a.x - u.x, a.y - u.y) < u.def.range) { worst = frac; target = a; }
      }
      if (target) {
        u.fighting = true;
        target.hp = Math.min(target.maxHp, target.hp + u.def.heal * dt);
        if (Math.random() < dt * 6) spark(target.x, target.y - 26, '#7CFC98');
      } else if (u.prog < lane.total - 180) {
        const np = Math.min(u.prog + u.speed * 0.85 * dt, marchLimit(u));
        u.moving = np > u.prog;
        u.prog = np;
      }
      const hp = unitWorldPos(u); u.x = hp.x; u.y = hp.y;
      continue;
    }

    // nearest deployed foe
    let target = null, best = Infinity;
    for (const e of G.units) {
      if (e.side === u.side || e.staged) continue;
      const d = Math.hypot(e.x - u.x, e.y - u.y);
      if (d < best) { best = d; target = e; }
    }

    const atCastle = u.prog >= lane.total - CASTLE_ZONE;
    if (target && best <= u.def.range) {
      u.fighting = true;
      attack(u, target, dt);
    } else if (atCastle) {
      u.fighting = true;
      foeSide.castleHp -= u.dps * (u.def.siege || 1) * dt;
      if (Math.random() < dt * 3) spark(foeSide.x + (Math.random() - .5) * 70, foeSide.y - 40 - Math.random() * 60, '#ff8c5a');
    } else {
      // halt at unclaimed points — unless a foe is close enough to charge
      let limit = marchLimit(u);
      if (target && best < 160) limit = Infinity;
      const np = Math.min(u.prog + u.speed * dt, limit);
      u.moving = np > u.prog;
      u.prog = np;
    }
    const wp = unitWorldPos(u); u.x = wp.x; u.y = wp.y;
  }

  updateControlPoints(dt);

  // castle defenses (level >= 2)
  for (const side of [G.player, G.enemy]) {
    if (side.level < 2 || side.towerCd > 0) continue;
    let target = null, best = Infinity;
    for (const e of G.units) {
      if (e.side === side || e.staged) continue;
      const d = Math.hypot(e.x - side.x, e.y - side.y);
      if (d < CASTLE_TOWER_RANGE && d < best) { best = d; target = e; }
    }
    if (target) {
      side.towerCd = 1.0;
      fireProjectile(side.x, side.y - 120, target, CASTLE_TOWER_DPS * (side.level - 1), '#ffd76b');
    }
  }

  // captured watchtower shots
  for (const p of G.points) {
    if (p.type !== 'tower' || p.owner === 0) continue;
    p.cd = Math.max(0, (p.cd || 0) - dt);
    if (p.cd > 0) continue;
    let target = null, best = Infinity;
    for (const e of G.units) {
      if (e.side.dir === p.owner || e.staged) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < 230 && d < best) { best = d; target = e; }
    }
    if (target) { p.cd = 1.1; fireProjectile(p.x, p.y - 70, target, 16, '#ff9a5b'); }
  }

  // projectiles
  for (const pr of G.projectiles) {
    pr.t += dt * 2.4;
    if (pr.t >= 1) {
      pr.dead = true;
      if (pr.target && !pr.target.dead) {
        pr.target.hp -= pr.dmg; pr.target.flash = 0.18;
        spark(pr.target.x, pr.target.y - 20, pr.color);
      }
    } else if (pr.target) { pr.tx = pr.target.x; pr.ty = pr.target.y - 20; }
  }
  G.projectiles = G.projectiles.filter(p => !p.dead);

  for (const u of G.units) if (u.hp <= 0 && !u.dead) { u.dead = true; burst(u.x, u.y - 12, '#e8e8e8', 10); }
  G.units = G.units.filter(u => !u.dead);

  for (const p of G.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 220 * dt; }
  G.particles = G.particles.filter(p => p.life > 0);

  if (G.player.castleHp <= 0) endGame(false);
  else if (G.enemy.castleHp <= 0) endGame(true);
}

function attack(u, target, dt) {
  if (u.def.projectile) {
    if (u.atkCd <= 0) {
      u.atkCd = 0.9;
      fireProjectile(u.x, u.y - 18, target, u.dps * 0.9, u.side === G.player ? '#9ecbff' : '#ffb59e');
    }
  } else {
    target.hp -= u.dps * dt;
    target.flash = Math.max(target.flash, 0.12);
    if (Math.random() < dt * 4) spark((u.x + target.x) / 2, u.y - 16, '#ffe27a');
  }
}

function fireProjectile(x, y, target, dmg, color) {
  G.projectiles.push({ x0: x, y0: y, tx: target.x, ty: target.y - 20, t: 0, target, dmg, color });
}

function troopsNear(p, side) {
  let n = 0;
  for (const u of G.units)
    if (u.side === side && !u.staged && Math.hypot(u.x - p.x, u.y - p.y) < CAPTURE_RADIUS) n++;
  return n;
}

function updateControlPoints(dt) {
  for (const p of G.points) {
    const pl = troopsNear(p, G.player), en = troopsNear(p, G.enemy);
    let rate = 0, who = 0;

    // player captures by pressing and holding on the point with troops nearby
    if (G.channel === p && pl > 0 && en === 0 && p.owner !== 1) { rate = 1; who = 1; }
    // the AI channels automatically (a bit slower, to reward the player's attention)
    else if (en > 0 && pl === 0 && p.owner !== -1) { rate = 0.55; who = -1; }

    if (who !== 0) {
      if (p.progOwner !== who) { p.progOwner = who; p.progress = 0; }
      p.progress += rate * dt;
      if (p.progress >= CAPTURE_TIME) {
        p.owner = who; p.progress = 0;
        if (G.channel === p) G.channel = null;
        burst(p.x, p.y - 30, who === 1 ? '#5aa2ff' : '#ff5b4b', 18);
      }
    } else {
      p.progress = Math.max(0, p.progress - dt * 0.7);
    }
  }
}

// ---------- AI ----------
function aiUpdate(dt) {
  const ai = G.enemy;
  G.aiThink -= dt; G.aiBanner -= dt; G.aiDeploy -= dt;

  if (G.aiThink <= 0) {
    G.aiThink = G.diff.think * (0.7 + Math.random() * 0.6);
    if (ai.level < 3 && ai.wood >= UPGRADES[ai.level - 1].cost * 1.05) tryUpgrade(ai);
    const avail = ai.faction.units.filter(u => u.tier <= ai.level && (ai.cooldowns[u.id] || 0) <= 0 && ai.gold >= u.cost);
    if (avail.length) {
      let pick;
      const army = G.units.filter(u => u.side === ai).length;
      const healers = G.units.filter(u => u.side === ai && u.def.healer).length;
      const healer = avail.find(u => u.healer);
      if (healer && army >= 4 && healers < Math.floor(army / 5)) pick = healer;
      else {
        const fighters = avail.filter(u => !u.healer).sort((a, b) => b.cost - a.cost);
        pick = Math.random() < 0.6 ? fighters[0] : fighters[Math.floor(Math.random() * fighters.length)];
      }
      if (pick) tryBuy(ai, pick);
    }
  }

  // deploy waves
  if (G.aiDeploy <= 0 && stagedCount(ai) >= G.diff.wave) {
    G.aiDeploy = 6 + Math.random() * 6;
    // favor the lane where the player is pushing hardest; otherwise pick one at random
    const pressure = [0, 0, 0];
    for (const u of G.units) if (u.side === G.player && !u.staged) pressure[u.lane]++;
    let laneIdx;
    const maxP = Math.max(...pressure);
    if (maxP >= 3 && Math.random() < 0.55) laneIdx = pressure.indexOf(maxP);
    else laneIdx = Math.floor(Math.random() * 3);
    deploy(ai, laneIdx);
  }

  if (G.aiBanner <= 0) {
    G.aiBanner = 7 + Math.random() * 5;
    const mine = G.units.filter(u => u.side === ai && !u.staged);
    const foes = G.units.filter(u => u.side !== ai && !u.staged);
    const wounded = mine.filter(u => u.hp < u.maxHp * 0.7);
    if (wounded.length >= 3) { const c = wounded[Math.floor(wounded.length / 2)]; ai.banner = { x: c.x, y: c.y }; }
    else if (foes.length >= 4) { const c = foes[Math.floor(foes.length / 2)]; ai.banner = { x: c.x, y: c.y }; }
    else ai.banner = { x: ai.x - 80 * ai.dir, y: ai.y };
  }
}

// ---------- Effects ----------
function spark(x, y, color) {
  G.particles.push({ x, y, vx: (Math.random() - .5) * 90, vy: -60 - Math.random() * 60, life: .4 + Math.random() * .3, color, r: 2 + Math.random() * 2 });
}
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++)
    G.particles.push({ x, y, vx: (Math.random() - .5) * 240, vy: -140 * Math.random() - 40, life: .5 + Math.random() * .5, color, r: 2 + Math.random() * 3 });
}

function endGame(won) {
  document.getElementById('pauseBtn').hidden = true;
  G.over = true;
  if (hud.root) hud.root.style.display = 'none';
  if (hud.res) hud.res.style.display = 'none';
  document.getElementById('endTitle').textContent = won ? 'Victory!' : 'Defeat';
  document.getElementById('endStats').innerHTML =
    `Battle lasted ${Math.floor(G.time / 60)}m ${Math.floor(G.time % 60)}s<br>` +
    `Troops fielded: ${G.player.unitsBuilt} &nbsp;·&nbsp; Gold spent: ${Math.floor(G.player.spent)}`;
  const campaign = G.mode === 'campaign';
  const next = G.mapIndex + 1;
  if (campaign && won) saveVictory(G.player.factionKey, next);
  document.getElementById('endProgress').textContent = campaign && won
    ? (next === BATTLEFIELDS.length ? 'Campaign complete · ' + G.player.faction.label : 'Next battlefield · ' + BATTLEFIELDS[next].name)
    : G.map.name;
  const advance = document.getElementById('continueBtn');
  advance.hidden = campaign && won && next === BATTLEFIELDS.length;
  advance.textContent = campaign && won ? 'Next battle' : 'Rematch';
  advance.onclick = () => { if (campaign && won) selectedMap = next; startGame(); };
  document.getElementById('end').classList.remove('hidden');
}

// ============================================================
//                        VECTOR ART
// ============================================================
const OUTLINE = '#3a2a14';

function shadow(c, w, h) {
  c.fillStyle = 'rgba(40,30,10,.22)';
  c.beginPath(); c.ellipse(0, 2, w, h, 0, 0, Math.PI * 2); c.fill();
}
function ball(c, x, y, r, fill, hi = true) {   // glossy sphere
  const g = c.createRadialGradient(x - r * .35, y - r * .45, r * .15, x, y, r);
  g.addColorStop(0, hi ? lighten(fill, .35) : fill);
  g.addColorStop(1, fill);
  c.fillStyle = g;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  c.lineWidth = 1.6; c.strokeStyle = OUTLINE; c.stroke();
}
function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + 255 * amt), g = Math.min(255, ((n >> 8) & 255) + 255 * amt), b = Math.min(255, (n & 255) + 255 * amt);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// --- castles ---
function drawCastle(c, side) {
  const human = side.factionKey === 'humans';
  const wall = human ? '#d9dbe4' : '#b8a98e';
  const wallDark = human ? '#b7bac7' : '#98876b';
  const roof = human ? '#c1272d' : '#e07b2a';
  const flip = side.dir === -1;
  c.save();
  c.translate(wx(side.x), wy(side.y));
  c.scale((flip ? -1 : 1) * scale * 1.05, scale * 1.05);
  shadow(c, 95, 26);
  c.lineWidth = 2; c.strokeStyle = OUTLINE;
  // side towers
  for (const tx of [-62, 62]) {
    const g = c.createLinearGradient(tx - 16, 0, tx + 16, 0);
    g.addColorStop(0, wall); g.addColorStop(1, wallDark);
    c.fillStyle = g;
    c.beginPath(); c.roundRect(tx - 16, -95, 32, 95, 5); c.fill(); c.stroke();
    c.fillStyle = roof;
    c.beginPath(); c.moveTo(tx - 22, -93); c.lineTo(tx, -128); c.lineTo(tx + 22, -93); c.closePath(); c.fill(); c.stroke();
  }
  // main wall
  const g2 = c.createLinearGradient(0, -70, 0, 0);
  g2.addColorStop(0, wall); g2.addColorStop(1, wallDark);
  c.fillStyle = g2;
  c.beginPath(); c.roundRect(-52, -68, 104, 68, 4); c.fill(); c.stroke();
  // crenellations
  c.fillStyle = wall;
  for (let i = -2; i <= 2; i++) { c.fillRect(i * 20 - 7, -80, 14, 14); c.strokeRect(i * 20 - 7, -80, 14, 14); }
  // keep tower (grows with level)
  const kh = 95 + side.level * 18;
  const g3 = c.createLinearGradient(-20, 0, 20, 0);
  g3.addColorStop(0, wall); g3.addColorStop(1, wallDark);
  c.fillStyle = g3;
  c.beginPath(); c.roundRect(-20, -kh, 40, kh, 5); c.fill(); c.stroke();
  c.fillStyle = roof;
  c.beginPath(); c.moveTo(-27, -kh + 2); c.lineTo(0, -kh - 42); c.lineTo(27, -kh + 2); c.closePath(); c.fill(); c.stroke();
  // gate
  c.fillStyle = '#6b4a22';
  c.beginPath(); c.moveTo(-14, 0); c.lineTo(-14, -22); c.quadraticCurveTo(0, -36, 14, -22); c.lineTo(14, 0); c.closePath(); c.fill(); c.stroke();
  // windows
  c.fillStyle = '#3a2a14';
  c.beginPath(); c.ellipse(0, -kh + 30, 5, 8, 0, 0, Math.PI * 2); c.fill();
  // flag
  c.strokeStyle = OUTLINE; c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, -kh - 42); c.lineTo(0, -kh - 66); c.stroke();
  c.fillStyle = side.dir === 1 ? '#3b6fd4' : '#c1272d';
  c.beginPath(); c.moveTo(0, -kh - 66); c.quadraticCurveTo(20, -kh - 62, 30, -kh - 56); c.quadraticCurveTo(18, -kh - 54, 0, -kh - 48); c.closePath();
  c.fill(); c.lineWidth = 1.5; c.stroke();
  // orc spikes on walls
  if (!human) {
    c.fillStyle = '#5a4a32';
    for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 20 - 4, -80); c.lineTo(i * 20, -96); c.lineTo(i * 20 + 4, -80); c.closePath(); c.fill(); }
  }
  c.restore();
}

// --- control points ---
function ownerColor(o) { return o === 1 ? '#3b6fd4' : o === -1 ? '#c1272d' : '#9a9a92'; }

function drawMine(c, p) {
  c.save(); c.translate(wx(p.x), wy(p.y)); c.scale(scale, scale);
  shadow(c, 42, 13);
  c.lineWidth = 2; c.strokeStyle = OUTLINE;
  const g = c.createLinearGradient(0, -46, 0, 0);
  g.addColorStop(0, '#c7c2b4'); g.addColorStop(1, '#8f8a7c');
  c.fillStyle = g;
  c.beginPath(); c.moveTo(-40, 0); c.quadraticCurveTo(-34, -44, 0, -46); c.quadraticCurveTo(34, -44, 40, 0); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#2b2018';
  c.beginPath(); c.moveTo(-16, 0); c.lineTo(-16, -18); c.quadraticCurveTo(0, -32, 16, -18); c.lineTo(16, 0); c.closePath(); c.fill();
  c.strokeStyle = '#6b4a22'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(-18, 0); c.lineTo(-18, -20); c.moveTo(18, 0); c.lineTo(18, -20); c.moveTo(-20, -20); c.lineTo(20, -20); c.stroke();
  if (p.owner !== 0) {   // golden nuggets when owned
    c.fillStyle = '#ffd76b'; c.strokeStyle = OUTLINE; c.lineWidth = 1;
    for (const [nx, ny] of [[-28, -6], [26, -10], [30, -3]]) { c.beginPath(); c.arc(nx, ny, 4, 0, Math.PI * 2); c.fill(); c.stroke(); }
  }
  drawPointFlag(c, p, -52);
  c.restore();
}
function drawTower(c, p) {
  c.save(); c.translate(wx(p.x), wy(p.y)); c.scale(scale, scale);
  shadow(c, 30, 11);
  c.lineWidth = 2; c.strokeStyle = OUTLINE;
  const g = c.createLinearGradient(-14, 0, 14, 0);
  g.addColorStop(0, '#d9dbe4'); g.addColorStop(1, '#a9adbc');
  c.fillStyle = g;
  c.beginPath(); c.moveTo(-16, 0); c.lineTo(-12, -58); c.lineTo(12, -58); c.lineTo(16, 0); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#c9ccd6';
  c.beginPath(); c.roundRect(-18, -70, 36, 14, 3); c.fill(); c.stroke();
  c.fillStyle = ownerColor(p.owner);
  c.beginPath(); c.moveTo(-22, -68); c.lineTo(0, -92); c.lineTo(22, -68); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#3a2a14';
  c.beginPath(); c.ellipse(0, -40, 4, 7, 0, 0, Math.PI * 2); c.fill();
  drawPointFlag(c, p, -96);
  c.restore();
}
function drawMill(c,p) {
  c.save();c.translate(wx(p.x),wy(p.y));c.scale(scale,scale);
  shadow(c,40,11);c.strokeStyle=OUTLINE;c.lineWidth=2;
  c.fillStyle='#c49c68';c.fillRect(-24,-45,48,45);c.strokeRect(-24,-45,48,45);
  c.fillStyle='#69545b';c.beginPath();c.moveTo(-31,-43);c.lineTo(0,-76);c.lineTo(32,-43);c.closePath();c.fill();c.stroke();
  c.save();c.translate(14,-20);c.rotate(p.owner ? G.time : 0);c.strokeStyle='#6a4635';c.lineWidth=6;
  c.beginPath();c.arc(0,0,22,0,Math.PI*2);c.stroke();
  for(let i=0;i<4;i++){c.rotate(Math.PI/4);c.beginPath();c.moveTo(-21,0);c.lineTo(21,0);c.stroke();}c.restore();
  drawPointFlag(c,p,-76);c.restore();
}
function drawPointFlag(c, p, topY) {
  c.strokeStyle = OUTLINE; c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, topY); c.lineTo(0, topY - 22); c.stroke();
  c.fillStyle = ownerColor(p.owner);
  c.beginPath(); c.moveTo(0, topY - 22); c.lineTo(17, topY - 17); c.lineTo(0, topY - 11); c.closePath(); c.fill();
  c.lineWidth = 1.3; c.stroke();
}

function drawDecor(c, x, y, kind) {
  c.save(); c.translate(wx(x), wy(y)); c.scale(scale, scale);
  c.lineWidth = 1.6; c.strokeStyle = OUTLINE;
  if (kind === 'tree') {
    shadow(c, 24, 8);
    c.fillStyle = '#8a5a2a'; c.fillRect(-4, -16, 8, 16); c.strokeRect(-4, -16, 8, 16);
    ball(c, 0, -34, 22, '#4f9e3f');
    ball(c, -14, -24, 13, '#5cae4a'); ball(c, 14, -24, 13, '#5cae4a');
  } else if (kind === 'bush') {
    shadow(c, 16, 6);
    ball(c, 0, -8, 12, '#5cae4a'); ball(c, -9, -5, 8, '#4f9e3f'); ball(c, 9, -5, 8, '#4f9e3f');
  } else if (kind === 'rock') {
    shadow(c, 14, 5);
    const g = c.createLinearGradient(0, -16, 0, 0);
    g.addColorStop(0, '#c7c2b4'); g.addColorStop(1, '#8f8a7c');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(-13, 0); c.lineTo(-9, -13); c.lineTo(2, -16); c.lineTo(12, -8); c.lineTo(13, 0); c.closePath();
    c.fill(); c.stroke();
  } else if (kind === 'flower') {
    for (const [fx, fy, col] of [[-8, 0, '#ff8fb3'], [4, -4, '#ffd76b'], [10, 2, '#fff']]) {
      c.fillStyle = col;
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        c.beginPath(); c.arc(fx + Math.cos(a) * 3, fy + Math.sin(a) * 3, 2.2, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = '#e8933f'; c.beginPath(); c.arc(fx, fy, 1.8, 0, Math.PI * 2); c.fill();
    }
  }
  c.restore();
}

// ============================================================
//                        RENDER
// ============================================================
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  VW = window.innerWidth; VH = window.innerHeight;
  canvas.width = VW * DPR; canvas.height = VH * DPR;
  canvas.style.width = VW + 'px'; canvas.style.height = VH + 'px';
  const hudH = VH < 520 ? 99 : 137, topH = VH < 520 ? 39 : 54;
  scale = Math.min(VW / WORLD_W, (VH - hudH - topH) / WORLD_H);
  groundScaleX = Math.min(VW / WORLD_W, scale * 1.42);
  offX = (VW - WORLD_W * groundScaleX) / 2;
  offY = topH + ((VH - hudH - topH) - WORLD_H * scale) / 2;
}
function wx(x) { return x * groundScaleX + offX; }
function wy(y) { return y * scale + offY; }
function sx(px) { return (px - offX) / groundScaleX; }   // screen -> world
function sy(py) { return (py - offY) / scale; }

function drawGround() {
  ctx.fillStyle = G.map.colors[1]; ctx.fillRect(0,0,VW,VH);
  ctx.drawImage(G.terrain, offX, offY, WORLD_W*groundScaleX, WORLD_H*scale);
  // muster grounds
  for (const side of [G.player, G.enemy]) {
    ctx.fillStyle = side.dir === 1 ? 'rgba(59,111,212,.14)' : 'rgba(193,39,45,.12)';
    ctx.strokeStyle = side.dir === 1 ? 'rgba(59,111,212,.4)' : 'rgba(193,39,45,.35)';
    ctx.setLineDash([7, 7]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(wx(side.musterX), wy(side.musterY), 85 * scale, 60 * scale, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
  }
}

function drawBanner(side) {
  if (!side.banner) return;
  const own = side === G.player;
  const bx = wx(side.banner.x), by = wy(side.banner.y);
  ctx.beginPath(); ctx.ellipse(bx,by,BANNER_RADIUS*groundScaleX,BANNER_RADIUS*scale,0,0,Math.PI*2);
  ctx.fillStyle = own ? 'rgba(90,140,255,0.13)' : 'rgba(255,80,60,0.11)';
  ctx.fill();
  ctx.strokeStyle = own ? 'rgba(70,120,255,0.55)' : 'rgba(255,90,70,0.5)';
  ctx.setLineDash([7, 7]); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
  // little flag
  ctx.save(); ctx.translate(bx, by); ctx.scale(scale, scale);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, -30); ctx.stroke();
  ctx.fillStyle = own ? '#3b6fd4' : '#c1272d';
  const wave = Math.sin(performance.now() / 180) * 3;
  ctx.beginPath(); ctx.moveTo(0, -30); ctx.quadraticCurveTo(14, -28 + wave, 24, -24 + wave);
  ctx.quadraticCurveTo(13, -21 + wave, 0, -17); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
}

function drawCaptureRing(p) {
  const holding = G.channel === p;
  const pl = troopsNear(p, G.player);
  // hint ring when the player's troops are in range and the point isn't theirs
  if (p.owner !== 1 && pl > 0 && !holding) {
    const pulse = 1 + Math.sin(performance.now() / 220) * 0.06;
    ctx.strokeStyle = 'rgba(59,111,212,.75)'; ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.arc(wx(p.x), wy(p.y) - 30 * scale, 46 * scale * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.font = `700 ${13 * Math.max(scale, .7)}px -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('hold to capture', wx(p.x), wy(p.y) + 34 * scale);
  }
  if (p.progress > 0) {
    const frac = p.progress / CAPTURE_TIME;
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 7 * Math.max(scale, .6);
    ctx.beginPath(); ctx.arc(wx(p.x), wy(p.y) - 30 * scale, 46 * scale, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = p.progOwner === 1 ? '#4a8cff' : '#ff5b4b';
    ctx.beginPath(); ctx.arc(wx(p.x), wy(p.y) - 30 * scale, 46 * scale, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke();
  }
}

function drawTopBars() {
  const bw = Math.max(34,Math.min(280, VW / 2 - (VW < 580 ? 139 : 170))), bh = 18, gap = 24, y = 14;
  const cx = VW / 2;
  for (const [side, x0, col] of [[G.player, cx - gap / 2 - bw, '#3b6fd4'], [G.enemy, cx + gap / 2, '#c1272d']]) {
    const frac = Math.max(0, side.castleHp / side.castleMax);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.roundRect(x0 - 2, y - 2, bw + 4, bh + 4, 9); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.roundRect(x0, y, bw, bh, 7); ctx.fill();
    const fx = side === G.player ? x0 + bw * (1 - frac) : x0;  // both bars drain toward the center
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.roundRect(side === G.player ? x0 + bw - bw * frac : x0, y, bw * frac, bh, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.beginPath(); ctx.roundRect(side === G.player ? x0 + bw - bw * frac : x0, y, bw * frac, bh / 2, 7); ctx.fill();
    // level pips
    ctx.fillStyle = '#ffd76b';
    for (let i = 0; i < side.level; i++) {
      const px = side === G.player ? x0 + bw - 12 - i * 12 : x0 + 12 + i * 12;
      ctx.beginPath(); ctx.arc(px, y + bh + 9, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // center crest
  ctx.fillStyle = '#ffd76b'; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, y + bh / 2, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = OUTLINE; ctx.font = '700 12px -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('VS', cx, y + bh / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!G) { ctx.fillStyle = '#79c94f'; ctx.fillRect(0, 0, VW, VH); return; }

  drawGround();
  for (const [x,y,kind] of DECOR) {
    const feature = G.map.biome === 'caldera' ? 'rock' : kind;
    drawDecor(ctx,x,y,feature);
  }
  drawBanner(G.enemy); drawBanner(G.player);

  for (const p of G.points) ({mine:drawMine,tower:drawTower,mill:drawMill})[p.type](ctx,p);

  drawCastle(ctx, G.player); drawCastle(ctx, G.enemy);

  // units, painter's order
  const sorted = [...G.units].sort((a, b) => a.y - b.y);
  const now = performance.now() / 1000;
  for (const u of sorted) {
    ctx.save();
    ctx.translate(wx(u.x), wy(u.y));
    ctx.scale(scale, scale);
    const anim = u.fighting ? 'attack' : u.moving ? 'walk' : 'idle';
    ctx.fillStyle = u.side === G.player ? '#345f9d99' : '#963d4499';
    ctx.beginPath();ctx.ellipse(0,0,u.def.size*1.04,u.def.size*.35,0,0,Math.PI*2);ctx.fill();
    TroopArt.draw(ctx,u.def.art,0,0,u.def.size*4.15,anim,now+u.bob,u.side.dir===-1);
    if (u.flash > 0) {
      ctx.fillStyle = `rgba(255,60,40,${u.flash * 1.8})`;
      ctx.beginPath(); ctx.arc(0, -16, u.def.size + 6, 0, Math.PI * 2); ctx.fill();
    }
    if (u.hp < u.maxHp && !u.staged) {
      const w = 26;
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(-w / 2, -u.def.size * 3.35 - 6, w, 4);
      ctx.fillStyle = u.side === G.player ? '#4ade80' : '#ff5b4b';
      ctx.fillRect(-w / 2, -u.def.size * 3.35 - 6, w * (u.hp / u.maxHp), 4);
    }
    ctx.restore();
  }

  for (const pr of G.projectiles) {
    const t = pr.t;
    const x = pr.x0 + (pr.tx - pr.x0) * t;
    const y = pr.y0 + (pr.ty - pr.y0) * t - Math.sin(t * Math.PI) * 46;
    ctx.fillStyle = pr.color; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(wx(x), wy(y), 4 * scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(wx(p.x), wy(p.y), p.r * scale, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const p of G.points) drawCaptureRing(p);
  if (!G.over) drawTopBars();
}

// ============================================================
//                        HUD (DOM)
// ============================================================
const hud = { root: null, res: null, unitBtns: [], upBtn: null, deployBtns: [] };

function buildHud() {
  if (hud.root) hud.root.remove();
  if (hud.res) hud.res.remove();

  const res = document.createElement('div');
  res.style.cssText = `position:fixed;top:calc(8px + env(safe-area-inset-top));left:12px;z-index:5;display:flex;gap:10px;
    color:#fff;font-weight:800;font-size:15px;text-shadow:0 1px 3px rgba(0,0,0,.5);pointer-events:none;align-items:center;`;
  res.innerHTML = `
    <span style="display:flex;align-items:center;gap:5px;background:rgba(0,0,0,.28);border-radius:20px;padding:4px 12px 4px 6px">
      <span style="width:16px;height:16px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffe9a0,#e8b84b 60%,#b8862b);border:1.5px solid #8a5f14;display:inline-block"></span>
      <span id="hudGold">0</span></span>
    <span style="display:flex;align-items:center;gap:5px;background:rgba(0,0,0,.28);border-radius:20px;padding:4px 12px 4px 6px">
      <span style="width:16px;height:14px;border-radius:4px;background:linear-gradient(#a06b32,#6b4a22);border:1.5px solid #4a3010;display:inline-block"></span>
      <span id="hudWood">0</span></span>`;
  document.body.appendChild(res);
  hud.res = res;

  const root = document.createElement('div');
  root.style.cssText = `position:fixed;left:0;right:0;bottom:0;z-index:5;display:flex;flex-direction:column;gap:7px;
    padding:8px 10px calc(10px + env(safe-area-inset-bottom));pointer-events:none;align-items:center;`;

  // deploy row
  const dep = document.createElement('div');
  dep.style.cssText = `display:flex;gap:8px;pointer-events:auto;align-items:center;`;
  const musterChip = document.createElement('span');
  musterChip.id = 'musterChip';
  musterChip.style.cssText = `color:#fff;font-weight:800;font-size:13px;text-shadow:0 1px 3px rgba(0,0,0,.5);
    background:rgba(0,0,0,.28);border-radius:14px;padding:5px 12px;`;
  dep.appendChild(musterChip);
  hud.deployBtns = [];
  const arrows = ['▲', '▶', '▼'];
  LANE_NAMES.forEach((name, i) => {
    const b = document.createElement('button');
    b.style.cssText = `background:linear-gradient(#5aa2ff,#3b6fd4);border:2.5px solid #fff;border-radius:14px;color:#fff;
      font-weight:800;font-size:13px;padding:7px 14px;cursor:pointer;box-shadow:0 3px 0 #24488f,0 5px 8px rgba(0,0,0,.25);
      display:flex;gap:6px;align-items:center;`;
    b.style.whiteSpace = 'nowrap';
    b.innerHTML = `<span style="font-size:15px">${arrows[i]}</span>${name.replace(' Road', '')}`;
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); deploy(G.player, i); });
    dep.appendChild(b);
    hud.deployBtns.push(b);
  });
  root.appendChild(dep);

  // build row
  const bar = document.createElement('div');
  bar.style.cssText = `display:flex;gap:6px;justify-content:center;pointer-events:auto;width:100%;max-width:600px;`;
  hud.unitBtns = [];
  for (const def of G.player.faction.units) {
    const b = document.createElement('button');
    b.style.cssText = `flex:1;min-width:0;max-width:88px;background:#fffdf5;border:2.5px solid #d9c9a3;border-radius:14px;color:#3a2a14;
      padding:4px 2px 6px;font-size:10px;font-weight:700;line-height:1.2;cursor:pointer;position:relative;overflow:hidden;
      box-shadow:0 3px 0 rgba(0,0,0,.12);white-space:nowrap;`;
    b.innerHTML = `<span class="troopPortrait" aria-hidden="true"></span>
      ${def.name}<br><b style="color:#b8862b">${def.cost}g</b>
      <div class="cdveil" style="position:absolute;inset:0;background:rgba(0,0,0,.5);transform-origin:bottom;display:none"></div>
      <div class="lock" style="position:absolute;inset:0;background:rgba(58,42,20,.55);display:none;color:#fff;font-weight:800;
        font-size:11px;align-items:center;justify-content:center;text-align:center">Tier ${def.tier}</div>`;
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); tryBuy(G.player, def); });
    b.querySelector('.troopPortrait').appendChild(TroopArt.portrait(def.art));
    bar.appendChild(b);
    hud.unitBtns.push({ btn: b, def, veil: b.querySelector('.cdveil'), lock: b.querySelector('.lock') });
  }
  const up = document.createElement('button');
  up.style.cssText = `flex:1.1;min-width:0;max-width:96px;background:#eef7e4;border:2.5px solid #a4c96b;border-radius:14px;color:#2a4014;
    padding:4px 2px 6px;font-size:10px;font-weight:700;line-height:1.2;cursor:pointer;box-shadow:0 3px 0 rgba(0,0,0,.12);white-space:nowrap;`;
  up.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); tryUpgrade(G.player); });
  bar.appendChild(up);
  hud.upBtn = up;
  root.appendChild(bar);

  document.body.appendChild(root);
  hud.root = root;
  root.style.display = 'flex';
  res.style.display = 'flex';
}

function updateHud() {
  if (!G || !hud.root || G.over) return;
  const p = G.player;
  document.getElementById('hudGold').textContent = Math.floor(p.gold);
  document.getElementById('hudWood').textContent = Math.floor(p.wood);

  const n = stagedCount(p);
  document.getElementById('musterChip').textContent = `Mustered: ${n}`;
  for (const b of hud.deployBtns) {
    b.style.opacity = n > 0 ? 1 : 0.45;
    b.style.pointerEvents = n > 0 ? 'auto' : 'none';
  }

  for (const { btn, def, veil, lock } of hud.unitBtns) {
    const locked = def.tier > p.level;
    lock.style.display = locked ? 'flex' : 'none';
    const cd = p.cooldowns[def.id] || 0;
    btn.style.opacity = !locked && p.gold >= def.cost ? 1 : 0.6;
    btn.style.borderColor = !locked && p.gold >= def.cost && cd <= 0 ? '#e8b84b' : '#d9c9a3';
    if (cd > 0) { veil.style.display = 'block'; veil.style.transform = `scaleY(${cd / def.cd})`; }
    else veil.style.display = 'none';
  }
  if (p.level >= 3) {
    hud.upBtn.innerHTML = `<div style="font-size:22px;line-height:1.4">III</div>Stronghold<br><b>MAX</b>`;
    hud.upBtn.style.opacity = 0.45;
  } else {
    const upDef = UPGRADES[p.level - 1];
    hud.upBtn.innerHTML = `<div style="font-size:22px;line-height:1.4">⬆</div>${upDef.label}<br><b style="color:#4a7a1e">${upDef.cost} wood</b>`;
    hud.upBtn.style.opacity = p.wood >= upDef.cost ? 1 : 0.6;
  }
}

// ============================================================
//                        INPUT
// ============================================================
let pointer = null;
canvas.addEventListener('pointerdown', e => {
  if (!G || G.over || G.paused) return;
  canvas.setPointerCapture(e.pointerId);
  const x = sx(e.clientX), y = sy(e.clientY);
  pointer = { x: e.clientX, y: e.clientY, moved: false };
  // pressing a control point starts a capture channel
  for (const p of G.points) {
    if (Math.hypot(p.x - x, p.y - y - 20) < Math.max(POINT_TAP_RADIUS,20/scale)) { G.channel = p; pointer.onPoint = true; return; }
  }
});
canvas.addEventListener('pointermove', e => {
  if (!pointer) return;
  if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 16) pointer.moved = true;
});
function releasePointer(e) {
  if (!pointer) return;
  const wasOnPoint = pointer.onPoint, moved = pointer.moved;
  pointer = null;
  if (G) G.channel = null;
  if (!G || G.over || wasOnPoint || moved) return;
  // otherwise: plant the banner
  const x = Math.max(60, Math.min(WORLD_W - 60, sx(e.clientX)));
  const y = Math.max(100, Math.min(WORLD_H - 60, sy(e.clientY)));
  G.player.banner = { x, y };
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', () => { pointer=null; if(G) G.channel=null; });

// ---------- Menu wiring ----------
const progressKey = 'crimson-keep-campaign-v1';
let progress = {humans:0,orcs:0};
try {
  const stored = JSON.parse(localStorage.getItem(progressKey));
  for (const faction of Object.keys(progress)) {
    if (Number.isInteger(stored?.[faction])) progress[faction] = Math.max(0,Math.min(BATTLEFIELDS.length,stored[faction]));
  }
} catch { document.getElementById('saveWarning').hidden = false; }
let battleMode = 'campaign', selectedMap = campaignFrontier();
function campaignFrontier(){ return Math.min(BATTLEFIELDS.length-1,progress[playerFaction]); }
function saveVictory(faction,count){
  progress[faction] = Math.max(progress[faction],count);
  try {
    const latest = JSON.parse(localStorage.getItem(progressKey)) || {};
    for(const key of Object.keys(progress)) if(Number.isInteger(latest[key])) progress[key]=Math.max(progress[key],Math.min(BATTLEFIELDS.length,latest[key]));
    localStorage.setItem(progressKey,JSON.stringify(progress));
  } catch { document.getElementById('saveWarning').hidden=false; }
}
function refreshMapPicker(){
  const campaign = battleMode === 'campaign';
  const wins = progress[playerFaction];
  document.getElementById('campaignProgress').textContent = campaign ? wins+' / '+BATTLEFIELDS.length+' cleared' : 'All maps open';
  document.getElementById('mission').textContent = BATTLEFIELDS[selectedMap].mission;
  const row = document.getElementById('mapRow'); row.replaceChildren();
  BATTLEFIELDS.forEach((map,index)=>{
    const b=document.createElement('button'), thumb=document.createElement('canvas');
    b.className='map-card'+(index===selectedMap?' selected':'');
    b.disabled=campaign && index>campaignFrontier();b.setAttribute('aria-pressed',String(index===selectedMap));
    thumb.width=240;thumb.height=110;
    const painter=thumb.getContext('2d');painter.scale(240/WORLD_W,110/WORLD_H);paintTerrain(painter,map);
    const name=document.createElement('strong');name.textContent=map.name;
    const state=document.createElement('small');state.textContent=b.disabled?'Locked':campaign && index<wins?'Cleared':campaign?'Available':'Skirmish';
    b.append(thumb,name,state); b.onclick=()=>{selectedMap=index;refreshMapPicker();};row.appendChild(b);
  });
}
function wireChoices(rowId, cb) {
  const row = document.getElementById(rowId);
  row.querySelectorAll('.choice').forEach(x=>x.setAttribute('aria-pressed',String(x.classList.contains('selected'))));
  row.addEventListener('click', e => {
    const b = e.target.closest('.choice');
    if (!b) return;
    row.querySelectorAll('.choice').forEach(x => {x.classList.remove('selected');x.setAttribute('aria-pressed','false');});
    b.setAttribute('aria-pressed','true');
    b.classList.add('selected');
    cb(b);
  });
}
const resetRoster = setupRoster();
refreshMapPicker();
wireChoices('modeRow', b => { battleMode=b.dataset.mode; if(battleMode==='campaign') selectedMap=campaignFrontier(); refreshMapPicker(); });
wireChoices('factionRow', b => { playerFaction = b.dataset.faction; if(battleMode==='campaign') selectedMap=campaignFrontier(); resetRoster();refreshMapPicker(); });
wireChoices('diffRow', b => { difficulty = +b.dataset.diff; });
const startButton=document.getElementById('startBtn');
startButton.disabled=true;
TroopArt.ready.then(()=>{startButton.disabled=false;}).catch(()=>{startButton.textContent='Reload to load troop art';});
startButton.addEventListener('click', startGame);
document.getElementById('openHelp').onclick=()=>document.getElementById('help').showModal();
document.getElementById('closeHelp').onclick=()=>document.getElementById('help').close();
function returnToSetup() {
  document.getElementById('pauseBtn').hidden=true;
  if(hud.root) hud.root.style.display='none';
  if(hud.res) hud.res.style.display='none';
  document.getElementById('end').classList.add('hidden');
  if(battleMode==='campaign') selectedMap=campaignFrontier();
  G=null;refreshMapPicker();
  document.getElementById('menu').classList.remove('hidden');
}
document.getElementById('againBtn').onclick=returnToSetup;
const pauseDialog=document.getElementById('pauseDialog');
document.getElementById('pauseBtn').onclick=()=>{
  if(!G || G.over) return;
  G.paused=true; G.channel=null; pointer=null; pauseDialog.showModal();
};
pauseDialog.addEventListener('close',()=>{if(G)G.paused=false;});
document.getElementById('resumeBtn').onclick=()=>pauseDialog.close();
document.getElementById('leaveBtn').onclick=()=>{pauseDialog.close();returnToSetup();};

// ---------- Main loop ----------
let last = performance.now(), hudTimer = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now; lastDt = dt;
  update(dt);
  draw();
  hudTimer -= dt;
  if (hudTimer <= 0) { hudTimer = 0.15; updateHud(); }
  requestAnimationFrame(frame);
}
window.addEventListener('resize', resize);
resize();
requestAnimationFrame(frame);
