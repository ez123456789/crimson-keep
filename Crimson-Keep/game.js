'use strict';
/* Crimson Keep — a lane-strategy homage to Red Reign.
   Original code and art; game design inspired by Ninja Kiwi's Red Reign. */

// ---------- World ----------
const WORLD_W = 2000, WORLD_H = 1040;
const PLAYER_POS = { x: 150, y: 520 };
const ENEMY_POS = { x: 1850, y: 520 };
const GUARD_RADIUS = 345;          // radius around the muster ground, covering all road entrances
const MUSTER_DIST = 150;          // staging area offset from castle
const CASTLE_ZONE = 80;           // end-of-lane distance that counts as "at the castle"

const BANNER_RADIUS = 150;
const BANNER_HEAL = 14, BANNER_BURN = 11;
const BANNER_HARVEST_DIST = 320;
const HARVEST_BOOST = 1.75;

const CAPTURE_RADIUS = 120;       // troops must be this close to a point
const CAPTURE_TIME = 1.35;        // even a fast scout can complete a hold while passing
const SITE_STYLE = {
  mine:{height:74,name:'Mine'}, mill:{height:98,name:'Sawmill'},
  tower:{height:118,name:'Watchtower'}, wizard:{height:141,name:'Wizard tower'},
};
const WIZARD_BLAST_RADIUS = 110;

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
  zombies: {
    label: 'Zombies', tint: '#90c460', shot: '#a9e77d',
    mods: {hp:1.12, dmg:1, speed:.88},
    units: [
      {id:'shambler', name:'Shambler', role:'Biting infantry · life steal', tier:1, cost:45, cd:1.0, hp:115, dps:18, speed:49, range:34, size:15, drain:.18},
      {id:'spitter', name:'Spore Spitter', role:'Ranged spore thrower', tier:1, cost:80, cd:1.6, hp:81, dps:20, speed:45, range:172, size:14, projectile:true},
      {id:'gravedigger', name:'Gravedigger', role:'Armored shovel fighter · life steal', tier:2, cost:160, cd:2.7, hp:256, dps:35, speed:45, range:41, size:17, drain:.26},
      {id:'stitcher', name:'Stitch Witch', role:'Graveyard healer', tier:2, cost:145, cd:3.1, hp:100, dps:0, speed:42, range:170, size:15, healer:true, heal:22},
      {id:'colossus', name:'Grave Golem', role:'Heavy siege brute · life steal', tier:3, cost:305, cd:5.8, hp:455, dps:42, speed:27, range:44, size:22, siege:2.1, drain:.13},
    ],
  },
  fairies: {
    label:'Fairies', tint:'#db83bd', shot:'#f2acd9',
    mods:{hp:.88,dmg:1,speed:1.24},
    units:[
      {id:'duelist', name:'Thorn Fencer', role:'Fast thornblade infantry', tier:1, cost:52, cd:1.0, hp:105, dps:22, speed:62, range:37, size:14},
      {id:'dewdart', name:'Dew Archer', role:'Winged ranged scout', tier:1, cost:82, cd:1.5, hp:76, dps:19, speed:58, range:204, size:14, projectile:true},
      {id:'warden', name:'Briar Warden', role:'Heavy leaf-shield guard', tier:2, cost:165, cd:2.6, hp:275, dps:32, speed:54, range:39, size:17},
      {id:'bloom', name:'Bloom Tender', role:'Fast blossom healer', tier:2, cost:140, cd:3.0, hp:85, dps:0, speed:57, range:196, size:14, healer:true, heal:24},
      {id:'moonmoth', name:'Moon Moth', role:'Winged siege caster', tier:3, cost:290, cd:5.4, hp:174, dps:40, speed:47, range:216, size:20, projectile:true, siege:2.1},
    ],
  },
  astronauts: {
    label:'Astronauts', tint:'#62d4ef', shot:'#69e6ff',
    mods:{hp:1,dmg:1,speed:1},
    units:[
      {id:'cadet', name:'Mag Cadet', role:'Armored baton infantry', tier:1, cost:65, cd:1.2, hp:152, dps:21, speed:51, range:38, size:15},
      {id:'photon', name:'Photon Scout', role:'Long-range pulse rifle', tier:1, cost:96, cd:1.7, hp:83, dps:21, speed:51, range:220, size:14, projectile:true},
      {id:'orbit', name:'Orbit Guard', role:'Heavy powered gauntlets', tier:2, cost:188, cd:3.0, hp:325, dps:36, speed:48, range:44, size:18},
      {id:'medic', name:'Field Medic', role:'Medical beam specialist', tier:2, cost:155, cd:3.2, hp:105, dps:0, speed:49, range:187, size:15, healer:true, heal:23},
      {id:'walker', name:'Lunar Walker', role:'Long-range siege mech', tier:3, cost:345, cd:6.1, hp:300, dps:47, speed:30, range:265, size:21, projectile:true, siege:2.35},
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
  return map.points.map(([type,fraction,laneIndex], index) => {
    const lane = laneIndex ?? index;
    const s = LANES[lane].total * fraction;
    const {x,y} = lanePos(LANES[lane],s);
    return {type,lane,s,x,y,owner:0,progress:0,progOwner:0,cd:0};
  });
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
    spent: 0, unitsBuilt: 0, iceColumns: {front:0, back:0},
  };
}

function startGame() {
  pointer = null;
  document.body.classList.add('in-battle');
  document.getElementById('pauseBtn').hidden = false;
  const map = BATTLEFIELDS[selectedMap];
  LANES = mapLanes(map);
  const terrain = document.createElement('canvas');
  terrain.width = WORLD_W; terrain.height = WORLD_H;
  paintTerrain(terrain.getContext('2d'),map);
  const rivals = Object.keys(FACTIONS).filter(key => key !== playerFaction);
  // A campaign stage has a consistent rival. Skirmishes draw a new opponent.
  const rival = battleMode === 'campaign' ? rivals[selectedMap % rivals.length] : rivals[Math.floor(Math.random()*rivals.length)];
  G = {
    map, terrain, mode: battleMode, mapIndex: selectedMap,
    player: newSide(1, playerFaction),
    enemy: newSide(-1, rival),
    units: [], projectiles: [], particles: [], blasts: [],
    points: makeControlPoints(map),
    decor: DECOR.filter(([, ,kind])=>!map.foliage || kind==='tree').map(([x,y,kind])=>({x,y,kind:map.biome==='caldera' && kind!=='tree' ? 'rock' : kind})),
    wall: map.wallHP ? {isWall:true,x:WORLD_W/2,y:520,halfWidth:34,hp:map.wallHP,maxHp:map.wallHP,dead:false,brokenAt:0} : null,
    draftIn: map.draftInterval,
    time: 0, over: false,
    aiThink: 2, aiBanner: 4, aiDeploy: 6,
    diff: DIFF[difficulty],
    channel: null,               // control point the player is holding
  };
  if (G.wall) { G.player.gold = 220; G.enemy.gold = 220; }
  buildHud();
  document.getElementById('menu').classList.add('hidden');
  document.getElementById('end').classList.add('hidden');
}

// ---------- Units ----------
let unitSeq = 0;
function spawnUnit(side, def) {
  const m = side.faction.mods;
  const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 45;
  const homeX = side.musterX + Math.cos(a)*r, homeY = side.musterY + Math.sin(a)*r*.6;
  G.units.push({
    id: ++unitSeq, side, def,
    staged: true, lane: -1, prog: 0,
    lat: (Math.random() * 2 - 1) * 16,          // lateral offset on the road
    x:homeX, y:homeY, homeX, homeY, facing:side.dir,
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
  if (!LANES[laneIdx]) return;
  let i = 0;
  for (const u of G.units) {
    if (u.side !== side || !u.staged) continue;
    u.staged = false; u.lane = laneIdx; u.facing = side.dir;
    if (G.wall) {
      const line = u.def.projectile || u.def.healer ? 'back' : 'front';
      const slot = side.iceColumns[line]++;
      u.iceRank = Math.floor(slot / 9) % 6;
      u.lat = ((slot * 4) % 9 - 4) * 14;
    }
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
function plantBanner(side,x,y) {
  if (G.wall && !G.wall.dead) {
    x = side.dir === 1 ? Math.min(x,G.wall.x-G.wall.halfWidth) : Math.max(x,G.wall.x+G.wall.halfWidth);
  }
  const tree = G.decor.find(d => d.kind==='tree' && Math.hypot(x-d.x,y-(d.y-25)) <= 64);
  const nearKeep = Math.hypot(x-side.x,y-side.y) < BANNER_HARVEST_DIST;
  const work = tree ? {kind:'tree',x:tree.x,y:tree.y} : nearKeep ? {kind:'keep',x:side.x,y:side.y} : null;
  side.banner = {x:tree ? tree.x : x, y:tree ? tree.y : y, work};
}

function harvestRate(side) {
  const work = side.banner?.work?.kind;
  let gold = BASE_GOLD_RATE * (work === 'keep' ? HARVEST_BOOST : 1);
  let wood = BASE_WOOD_RATE * (work ? HARVEST_BOOST : 1);
  for (const p of G.points) {
    if (p.owner !== side.dir) continue;
    if (p.type === 'mine') gold += MINE_GOLD_RATE;
    if (p.type === 'mill') wood += 2.5;
  }
  return { gold, wood };
}

function walkTo(u,x,y,dt,stop=0) {
  const dx=x-u.x, dy=y-u.y, dist=Math.hypot(dx,dy);
  const step=Math.min(u.speed*dt,dist-stop);
  if (step<=0.01) return;
  u.x+=dx*step/dist; u.y+=dy*step/dist; u.moving=true;
  if(Math.abs(dx)>3) u.facing=Math.sign(dx);
}

function nearestFoe(u,atHome=false) {
  let target=null, distance=Infinity;
  for(const foe of G.units) {
    if(foe.side===u.side || foe.hp<=0) continue;
    if(atHome && (foe.staged || Math.hypot(foe.x-u.side.musterX,foe.y-u.side.musterY)>GUARD_RADIUS)) continue;
    const dx=foe.x-u.x, dy=foe.y-u.y, squared=dx*dx+dy*dy;
    if(squared<distance){distance=squared;target=foe;}
  }
  return {target,distance:Math.sqrt(distance)};
}

function healNearby(u,dt) {
  let target=null, worst=.999;
  for(const ally of G.units) {
    if(ally.side!==u.side || ally===u || ally.hp<=0) continue;
    const frac=ally.hp/ally.maxHp;
    if(frac<worst && Math.hypot(ally.x-u.x,ally.y-u.y)<=u.def.range){worst=frac;target=ally;}
  }
  if(!target) return false;
  u.fighting=true; target.hp=Math.min(target.maxHp,target.hp+u.def.heal*dt);
  if(Math.random()<dt*6) spark(target.x,target.y-26,'#7CFC98');
  return true;
}

function guardKeep(u,dt) {
  if(u.def.healer) {
    if(healNearby(u,dt)) return;
    const wounded=G.units.find(ally=>ally.side===u.side && ally!==u && ally.hp>0 && ally.hp<ally.maxHp*.999 &&
      Math.hypot(ally.x-u.side.musterX,ally.y-u.side.musterY)<GUARD_RADIUS);
    if(wounded){walkTo(u,wounded.x,wounded.y,dt,u.def.range*.9);return;}
  } else {
    const {target,distance}=nearestFoe(u,true);
    if(target) {
      if(Math.abs(target.x-u.x)>2) u.facing=Math.sign(target.x-u.x);
      if(distance<=u.def.range+.1){u.fighting=true;attack(u,target,dt);}
      else walkTo(u,target.x,target.y,dt,u.def.range*.93);
      return;
    }
  }
  walkTo(u,u.homeX,u.homeY,dt);
  if(!u.moving) u.facing=u.side.dir;
}

function besiegeWall(u,dt) {
  const wall=G.wall;
  const distanceToFace=LANES[0].total/2-wall.halfWidth;
  const reach=u.def.healer ? 125 : u.def.range;
  const rank=u.iceRank || 0;
  // Melee files fan out along the face. The deeper ranks remain within striking reach.
  const standAt=distanceToFace-reach*(.67+rank*.056);
  if(u.prog<standAt) {
    u.prog=Math.min(standAt,u.prog+u.speed*dt);u.moving=true;
  }
  Object.assign(u,unitWorldPos(u));
  if(u.def.healer) { healNearby(u,dt);return; }
  if(distanceToFace-u.prog<=reach+.5) {u.fighting=true;attack(u,wall,dt);}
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

  if(G.wall && !G.wall.dead) {
    G.draftIn-=dt;
    if(G.draftIn<=0){
      G.draftIn+=G.map.draftInterval;
      for(const side of [G.player,G.enemy]) spawnUnit(side,side.faction.units[0]);
    }
  }
  aiUpdate(dt);

  // banner auras
  for (const side of [G.player, G.enemy]) {
    if (!side.banner) continue;
    for (const u of G.units) {
      if (G.wall && !G.wall.dead && u.side !== side) continue;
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

    if(u.hp<=0) continue;
    if(u.staged){guardKeep(u,dt);continue;}
    const lane = LANES[u.lane];
    const marchFromX = u.x;
    if(G.wall && !G.wall.dead){besiegeWall(u,dt);continue;}

    if(u.def.healer) {
      if(!healNearby(u,dt) && u.prog<lane.total-180) {
        const next=Math.min(u.prog+u.speed*.85*dt,lane.total-180);
        u.moving=next>u.prog; u.prog=next;
      }
      Object.assign(u,unitWorldPos(u));
      if(u.moving && Math.abs(u.x-marchFromX)>.01)u.facing=Math.sign(u.x-marchFromX);
      continue;
    }
    const {target,distance:best}=nearestFoe(u);
    const atCastle = u.prog >= lane.total - CASTLE_ZONE;
    if (target && best <= u.def.range) {
      u.fighting = true;
      if(Math.abs(target.x-u.x)>2) u.facing=Math.sign(target.x-u.x);
      attack(u, target, dt);
    } else if (atCastle) {
      u.fighting = true;
      foeSide.castleHp -= u.dps * (u.def.siege || 1) * dt;
      if (Math.random() < dt * 3) spark(foeSide.x + (Math.random() - .5) * 70, foeSide.y - 40 - Math.random() * 60, '#ff8c5a');
    } else {
      // Melee files close sideways on nearby fighters on the wide ice road.
      const closeRanks = G.wall && target && best<150 && !u.def.projectile;
      if(closeRanks) {
        const step=Math.min(u.speed*dt,best-u.def.range*.95);
        u.lat+=(target.y-u.y)*step/best;
        u.prog=Math.max(0,Math.min(lane.total,u.prog+u.side.dir*(target.x-u.x)*step/best));
        u.facing=target.x<u.x ? -1 : 1;
        u.moving=true;
      } else {
        const next=Math.min(u.prog+u.speed*dt,lane.total);
        u.moving=next>u.prog;
        u.prog=next;
      }
    }
    const wp = unitWorldPos(u); u.x = wp.x; u.y = wp.y;
    if(u.moving && Math.abs(u.x-marchFromX)>.01)u.facing=Math.sign(u.x-marchFromX);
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

  // A watchtower picks off a single enemy. The wizard's charge bursts on the ground.
  for (const p of G.points) {
    const wizard = p.type === 'wizard';
    if ((!wizard && p.type !== 'tower') || p.owner === 0) continue;
    p.cd = Math.max(0, (p.cd || 0) - dt);
    if (p.cd > 0) continue;
    let target = null, best = Infinity;
    for (const e of G.units) {
      if (e.side.dir === p.owner || e.staged || e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < (wizard ? 255 : 230) && d < best) { best = d; target = e; }
    }
    if (target) {
      p.cd = wizard ? 2.1 : 1.1;
      if(wizard) G.projectiles.push({x0:p.x,y0:p.y-115,tx:target.x,ty:target.y,t:0,spellOwner:p.owner,color:'#d6b4ff'});
      else fireProjectile(p.x,p.y-70,target,16,'#ff9a5b');
    }
  }

  // projectiles
  for (const pr of G.projectiles) {
    pr.t += dt * 2.4;
    if (pr.t >= 1) {
      pr.dead = true;
      if(pr.spellOwner) {
        for(const u of G.units){
          if(u.side.dir!==pr.spellOwner && u.hp>0 && Math.hypot(u.x-pr.tx,u.y-pr.ty)<=WIZARD_BLAST_RADIUS)dealDamage(u,32);
        }
        G.blasts.push({x:pr.tx,y:pr.ty,born:G.time});
        burst(pr.tx,pr.ty,'#efd5ff',12);
      } else if (pr.target && !pr.target.dead) {
        dealDamage(pr.target,pr.dmg);
        spark(pr.target.x, pr.target.y - 20, pr.color);
      }
    } else if (pr.target) { pr.tx = pr.target.x; pr.ty = pr.target.y - 20; }
  }
  G.projectiles = G.projectiles.filter(p => !p.dead);
  G.blasts = G.blasts.filter(b=>G.time-b.born<.42);

  for (const u of G.units) if (u.hp <= 0 && !u.dead) { u.dead = true; burst(u.x, u.y - 12, '#e8e8e8', 10); }
  G.units = G.units.filter(u => !u.dead);

  for (const p of G.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 220 * dt; }
  G.particles = G.particles.filter(p => p.life > 0);

  if (G.player.castleHp <= 0) endGame(false);
  else if (G.enemy.castleHp <= 0) endGame(true);
}

function dealDamage(target,damage) {
  target.hp=Math.max(0,target.hp-damage);
  if(!target.isWall){target.flash=.18;return;}
  if(target.hp===0 && !target.dead){
    target.dead=true;target.brokenAt=G.time;
    burst(target.x,target.y-45,'#c9f8ff',45,'ice');
  }
}

function attack(u, target, dt) {
  const power=u.dps*(target.isWall ? u.def.siege || 1 : 1);
  if (u.def.projectile) {
    if (u.atkCd <= 0) {
      u.atkCd = 0.9;
      fireProjectile(u.x, u.y - 18, target, power * .9, u.side.faction.shot || (u.side === G.player ? '#9ecbff' : '#ffb59e'));
    }
  } else {
    const damage=Math.min(power*dt,target.hp);
    dealDamage(target,damage);
    if(u.def.drain && !target.isWall) u.hp=Math.min(u.maxHp,u.hp+damage*u.def.drain);
    if (Math.random() < dt * 4) spark((u.x + target.x) / 2, u.y - 16, target.isWall?'#beefff':'#ffe27a');
  }
}

function fireProjectile(x, y, target, dmg, color) {
  G.projectiles.push({ x0: x, y0: y, tx: target.x, ty: target.y - 20, t: 0, target, dmg, color });
}

function troopsNear(p, side) {
  let n = 0;
  for (const u of G.units)
    if (u.side === side && u.hp>0 && !u.staged && Math.hypot(u.x - p.x, u.y - p.y) < CAPTURE_RADIUS) n++;
  return n;
}

function updateControlPoints(dt) {
  for (const p of G.points) {
    const pl = troopsNear(p, G.player), en = troopsNear(p, G.enemy);
    let rate = 0, who = 0;
    if(G.channel===p && !pl)G.channel=null;

    // player captures by pressing and holding on the point with troops nearby
    if (G.channel === p && pl > 0 && en === 0 && p.owner !== 1) { rate = 1; who = 1; }
    // the AI channels automatically (a bit slower, to reward the player's attention)
    else if (en > 0 && pl === 0 && p.owner !== -1) { rate = 0.55; who = -1; }

    if (who !== 0) {
      if (p.progOwner !== who) { p.progOwner = who; p.progress = 0; }
      p.progress += rate * dt;
      if (p.progress >= CAPTURE_TIME) {
        p.owner = who; p.progress = 0; p.cd=0; p.capturedAt=G.time;
        if (G.channel === p) G.channel = null;
        burst(p.x, p.y - 30, who === 1 ? '#5aa2ff' : '#ff5b4b', 18);
      }
    } else {
      p.progress = 0;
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
    const pressure = LANES.map(()=>0);
    for (const u of G.units) if (u.side === G.player && !u.staged) pressure[u.lane]++;
    let laneIdx;
    const maxP = Math.max(...pressure);
    if (maxP >= 3 && Math.random() < 0.55) laneIdx = pressure.indexOf(maxP);
    else laneIdx = Math.floor(Math.random() * LANES.length);
    deploy(ai, laneIdx);
  }

  if (G.aiBanner <= 0) {
    G.aiBanner = 7 + Math.random() * 5;
    const mine = G.units.filter(u => u.side === ai && !u.staged);
    const foes = G.units.filter(u => u.side !== ai && !u.staged);
    const wounded = mine.filter(u => u.hp < u.maxHp * 0.7);
    if (wounded.length >= 3) { const c = wounded[Math.floor(wounded.length / 2)]; plantBanner(ai,c.x,c.y); }
    else if (foes.length >= 4) { const c = foes[Math.floor(foes.length / 2)]; plantBanner(ai,c.x,c.y); }
    else plantBanner(ai,ai.x - 80*ai.dir,ai.y);
  }
}

// ---------- Effects ----------
function spark(x, y, color) {
  G.particles.push({ x, y, vx: (Math.random() - .5) * 90, vy: -60 - Math.random() * 60, life: .4 + Math.random() * .3, color, r: 2 + Math.random() * 2 });
}
function burst(x, y, color, n, kind='dust') {
  for (let i = 0; i < n; i++)
    G.particles.push({ x, y, vx: (Math.random() - .5) * 240, vy: -140 * Math.random() - 40, life: .5 + Math.random() * .5, kind, color, r: 2 + Math.random() * 3 });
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
const CASTLE_PALETTES = {
  humans:['#d9dbe4','#b7bac7','#c1272d'], orcs:['#b8a98e','#98876b','#e07b2a'],
  zombies:['#a8ae9a','#626974','#674b77'], fairies:['#f7e7c5','#c89eb0','#b15e94'],
  astronauts:['#d5e4ec','#798aa1','#33869e']
};
function drawCastle(c, side) {
  const palette = CASTLE_PALETTES[side.factionKey];
  const [wall,wallDark,roof]=palette;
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
  if (side.factionKey==='orcs') {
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
function drawWizardTower(c,p) {
  c.save();c.translate(wx(p.x),wy(p.y));c.scale(scale,scale);
  shadow(c,43,13);
  const rim='#4a3764', t=reducedScenery.matches?0:G.time;
  shape(c,[[-27,1],[-19,-65],[18,-65],[28,1]],'#a28ab5',rim);
  shape(c,[[4,0],[7,-62],[18,-65],[28,1]],'#776695');
  for(let y=-9;y>=-48;y-=15)line(c,[[-21,y],[-3,y+2],[20,y]],'#c9abcc',2);
  shape(c,[[-10,0],[-9,-18],[0,-29],[9,-18],[10,0]],'#523e68',rim,2);
  shape(c,[[-35,-58],[-12,-82],[-1,-110],[17,-84],[34,-60],[3,-52]],'#7962a7',rim,3);
  shape(c,[[-34,-59],[-11,-82],[-1,-110],[2,-85],[-6,-65]],'#b996d1');
  line(c,[[-31,-59],[0,-53],[31,-60]],'#f4cd83',4);
  const lift=Math.sin(t*2.3)*3,cy=-111+lift;
  c.save();c.translate(0,cy);
  oval(c,0,0,22,22,p.owner?'#e3b3ff4d':'#e3b3ff24');
  shape(c,[[0,-16],[10,-2],[1,14],[-9,0]],'#d2adff',rim,2);
  shape(c,[[0,-15],[0,7],[-8,0]],'#fff0ff');
  star(c,17*Math.cos(t*2),5*Math.sin(t*2),4,'#ffe2a3');c.restore();
  c.translate(-23,0);drawPointFlag(c,p,-75);c.restore();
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
    const chopped=[G.player.banner?.work,G.enemy.banner?.work].some(job=>job?.kind==='tree' && job.x===x && job.y===y);
    c.rotate(chopped ? Math.sin(G.time*5)*.085 : 0);
    const ice=G.map.biome==='ice', ember=G.map.biome==='caldera';
    const [crown,leaf]=G.map.foliage || (ice?['#569394','#8bbbbb']:ember?['#945548','#c07956']:['#4f9e3f','#5cae4a']);
    ball(c,0,-34,22,crown);ball(c,-14,-24,13,leaf);ball(c,14,-24,13,leaf);
    if(ice){c.fillStyle='#e7f9fa';c.beginPath();c.ellipse(-2,-47,16,6,-.18,0,Math.PI*2);c.fill();}
    if(chopped){c.fillStyle='#e5bd7a';for(let i=0;i<3;i++){const f=(G.time*1.6+i*.31)%1;c.fillRect(12+23*f,-14-21*Math.sin(f*Math.PI),4,3);}}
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
  const wave = Math.sin(G.time*5.5) * 3;
  ctx.beginPath(); ctx.moveTo(0, -30); ctx.quadraticCurveTo(14, -28 + wave, 24, -24 + wave);
  ctx.quadraticCurveTo(13, -21 + wave, 0, -17); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
}

function drawCaptureRing(p) {
  const holding=pointer?.site===p, friendly=troopsNear(p,G.player)>0;
  const won=p.capturedAt!==undefined && G.time-p.capturedAt<1.2;
  if(!holding && !won && !p.progress && (!friendly || p.owner===1))return;
  const hostile=troopsNear(p,G.enemy)>0, x=wx(p.x), y=wy(p.y);
  const r=Math.max(13,46*scale), cy=y-26*scale;
  ctx.save();
  if(p.progress>0){
    ctx.lineWidth=Math.max(3,6*scale);ctx.strokeStyle='#362a48a8';
    ctx.beginPath();ctx.arc(x,cy,r,0,TAU);ctx.stroke();
    ctx.strokeStyle=p.progOwner===1?'#83e9fd':'#ff9788';
    ctx.beginPath();ctx.arc(x,cy,r,-Math.PI/2,-Math.PI/2+TAU*p.progress/CAPTURE_TIME);ctx.stroke();
  } else if(friendly && p.owner!==1){
    ctx.setLineDash([4,4]);ctx.lineWidth=2;ctx.strokeStyle='#194c80';
    ctx.beginPath();ctx.arc(x,cy,r,0,TAU);ctx.stroke();ctx.setLineDash([]);
  }
  let label='';
  if(won)label=p.owner===1?SITE_STYLE[p.type].name+' captured!':'Enemy captured';
  else if(holding){
    if(p.owner===1)label='Your '+SITE_STYLE[p.type].name.toLowerCase();
    else if(!friendly)label='Bring troops closer';
    else if(G.channel!==p)label='Lift and hold again';
    else label=hostile?'Contested':'Capturing…';
  }
  else if(friendly && p.owner!==1)label=hostile?'Contested':'Hold to capture';
  if(label){
    ctx.font='bold '+Math.max(11,15*scale)+'px -apple-system, sans-serif';
    const width=ctx.measureText(label).width+14,height=Math.max(18,23*scale);
    const top=holding?y-SITE_STYLE[p.type].height*scale-height-3:y+6*scale;
    ctx.fillStyle='#2a253bea';ctx.beginPath();ctx.roundRect(x-width/2,top,width,height,7);ctx.fill();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff3d6';ctx.fillText(label,x,top+height/2);
  }
  ctx.restore();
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
  ctx.save();ctx.translate(offX,offY);ctx.scale(groundScaleX,scale);
  paintLandmarks(ctx,G.map.biome,reducedScenery.matches?0:G.time);ctx.restore();
  drawWeather(ctx,G.map.biome,G.time);
  for (const {x,y,kind} of G.decor) drawDecor(ctx,x,y,kind);
  if(G.wall) drawIceWall(ctx,G.wall,G.time);
  drawBanner(G.enemy); drawBanner(G.player);

  for (const p of G.points) ({mine:drawMine,tower:drawTower,mill:drawMill,wizard:drawWizardTower})[p.type](ctx,p);

  drawCastle(ctx, G.player); drawCastle(ctx, G.enemy);
  drawHarvest(ctx,G.enemy,G.time);drawHarvest(ctx,G.player,G.time);

  // units, painter's order
  const sorted = [...G.units].sort((a, b) => a.y - b.y);
  const now = G.time;
  for (const u of sorted) {
    ctx.save();
    ctx.translate(wx(u.x), wy(u.y));
    ctx.scale(scale, scale);
    const anim = u.fighting ? 'attack' : u.moving ? 'walk' : 'idle';
    ctx.fillStyle = u.side === G.player ? '#345f9d99' : '#963d4499';
    ctx.beginPath();ctx.ellipse(0,0,u.def.size*1.04,u.def.size*.35,0,0,Math.PI*2);ctx.fill();
    TroopArt.draw(ctx,u.def.art || u.def.id,0,0,u.def.size*4.15,anim,now+u.bob,u.facing===-1);
    if (u.flash > 0) {
      ctx.fillStyle = `rgba(255,60,40,${u.flash * 1.8})`;
      ctx.beginPath(); ctx.arc(0, -16, u.def.size + 6, 0, Math.PI * 2); ctx.fill();
    }
    if (u.hp < u.maxHp) {
      const w = 26;
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(-w / 2, -u.def.size * 3.35 - 6, w, 4);
      ctx.fillStyle = u.side === G.player ? '#4ade80' : '#ff5b4b';
      ctx.fillRect(-w / 2, -u.def.size * 3.35 - 6, w * (u.hp / u.maxHp), 4);
    }
    ctx.restore();
  }

  for(const blast of G.blasts){
    const f=(G.time-blast.born)/.42, r=WIZARD_BLAST_RADIUS*(.3+.7*Math.min(1,f*2.5));
    ctx.save();ctx.globalAlpha=Math.max(0,1-f);ctx.fillStyle='#cb8aff55';ctx.strokeStyle='#f4d7ff';ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(wx(blast.x),wy(blast.y),r*groundScaleX,r*scale,0,0,TAU);ctx.fill();ctx.stroke();ctx.restore();
  }
  for (const pr of G.projectiles) {
    const t = pr.t;
    const x = pr.x0 + (pr.tx - pr.x0) * t;
    const y = pr.y0 + (pr.ty - pr.y0) * t - Math.sin(t * Math.PI) * 46;
    ctx.fillStyle = pr.color; ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1;
    if(pr.spellOwner){
      oval(ctx,wx(x),wy(y),Math.max(5,13*scale),Math.max(5,13*scale),'#b26bff88');
      star(ctx,wx(x),wy(y),Math.max(4,10*scale),'#fcdeff');
    } else {ctx.beginPath(); ctx.arc(wx(x),wy(y),4*scale,0,TAU);ctx.fill();ctx.stroke();}
  }

  for (const p of G.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
    ctx.fillStyle = p.color;
    if(p.kind==='ice'){
      ctx.save();ctx.translate(wx(p.x),wy(p.y));ctx.rotate(p.life*4+p.vx);
      const r=p.r*scale;terrainPath(ctx,[[-r,-3*r],[2*r,0],[0,2*r],[-r,r]]);ctx.closePath();ctx.fill();ctx.restore();
    } else {ctx.beginPath();ctx.arc(wx(p.x),wy(p.y),p.r*scale,0,Math.PI*2);ctx.fill();}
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
  const arrows = LANES.length===2 ? ['▲','▼'] : ['▲','▶','▼'];
  (G.map.laneNames || LANE_NAMES).forEach((name, i) => {
    const b = document.createElement('button');
    b.style.cssText = `background:linear-gradient(#5aa2ff,#3b6fd4);border:2.5px solid #fff;border-radius:14px;color:#fff;
      font-weight:800;font-size:13px;padding:7px 14px;cursor:pointer;box-shadow:0 3px 0 #24488f,0 5px 8px rgba(0,0,0,.25);
      display:flex;gap:6px;align-items:center;`;
    b.style.whiteSpace = 'nowrap';
    if(G.map.foliage)b.style.background=ROUTE_INKS[i];
    b.innerHTML = `<span style="font-size:15px">${LANES.length===1 ? '▶' : arrows[i]}</span>${name.replace(' Road', '')}`;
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
    b.querySelector('.troopPortrait').appendChild(TroopArt.portrait(def.art || def.id));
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

  const job=p.banner?.work?.kind;
  document.getElementById('hudGold').style.color=job==='keep'?'#ffe18b':'';
  document.getElementById('hudWood').style.color=job?'#d3f6ae':'';
  const n = stagedCount(p);
  document.getElementById('musterChip').textContent = G.wall && !G.wall.dead ? `Mustered: ${n} · Draft ${Math.ceil(G.draftIn)}s` : `Mustered: ${n}`;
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
// Hit the drawn flag, roof, doorway, or the capture prompt in screen pixels.
// This keeps the touch target usable even when the world is squeezed into portrait.
function siteAt(px,py) {
  let closest=null, best=Infinity;
  for(const p of G.points){
    const x=wx(p.x),base=wy(p.y),top=base-SITE_STYLE[p.type].height*scale;
    const offsetY=py-Math.max(top,Math.min(base,py));
    const dist=Math.hypot(px-x,offsetY);
    const hint=p.owner!==1 && troopsNear(p,G.player)>0 && Math.abs(px-x)<=Math.max(46,62*scale)
      && py>=base && py<=base+Math.max(25,32*scale);
    if((dist<=Math.max(23,44*scale)||hint) && dist<best){closest=p;best=dist;}
  }
  return closest;
}
function clearPress(){
  if(G){
    if(G.channel?.progOwner===1)G.channel.progress=0;
    G.channel=null;
  }
  pointer=null;
}
canvas.addEventListener('pointerdown',e=>{
  if(!G || G.over || G.paused || pointer || e.button!==0 || !e.isPrimary)return;
  e.preventDefault();
  const site=siteAt(e.clientX,e.clientY);
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,site};
  canvas.setPointerCapture(e.pointerId);
  G.channel=site && site.owner!==1 && troopsNear(site,G.player)>0 ? site : null;
});
canvas.addEventListener('pointermove',e=>{
  if(!pointer || e.pointerId!==pointer.id)return;
  if(Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>16){
    pointer.moved=true;
    if(pointer.site && siteAt(e.clientX,e.clientY)!==pointer.site)clearPress();
  }
});
canvas.addEventListener('pointerup',e=>{
  if(!pointer || e.pointerId!==pointer.id)return;
  e.preventDefault();
  const plant=!pointer.site && !pointer.moved;
  clearPress();
  if(!plant || !G || G.over || G.paused)return;
  const x=Math.max(60,Math.min(WORLD_W-60,sx(e.clientX)));
  const y=Math.max(100,Math.min(WORLD_H-60,sy(e.clientY)));
  plantBanner(G.player,x,y);
});
for(const event of ['pointercancel','lostpointercapture']){
  canvas.addEventListener(event,e=>{if(pointer?.id===e.pointerId)clearPress();});
}
for(const event of ['selectstart','contextmenu','dragstart']){
  canvas.addEventListener(event,e=>e.preventDefault());
}
window.addEventListener('blur',clearPress);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearPress();});

// ---------- Menu wiring ----------
const progressKey = 'crimson-keep-campaign-v1';
let progress = Object.fromEntries(Object.keys(FACTIONS).map(key=>[key,0]));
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
const mapThumbnails=new Map();
function mapThumbnail(map){
  if(!mapThumbnails.has(map)){
    const thumb=document.createElement('canvas');thumb.width=240;thumb.height=110;
    const painter=thumb.getContext('2d');painter.scale(240/WORLD_W,110/WORLD_H);paintTerrain(painter,map,true);
    mapThumbnails.set(map,thumb);
  }
  return mapThumbnails.get(map);
}
function refreshMapPicker(){
  const campaign = battleMode === 'campaign';
  const wins = progress[playerFaction];
  document.getElementById('campaignProgress').textContent = campaign ? wins+' / '+BATTLEFIELDS.length+' cleared' : 'All maps open';
  document.getElementById('mission').textContent = BATTLEFIELDS[selectedMap].mission;
  const row = document.getElementById('mapRow'); row.replaceChildren();
  BATTLEFIELDS.forEach((map,index)=>{
    const b=document.createElement('button');
    b.className='map-card'+(index===selectedMap?' selected':'');
    b.disabled=campaign && index>campaignFrontier();b.setAttribute('aria-pressed',String(index===selectedMap));
    const name=document.createElement('strong');name.textContent=map.name;
    const state=document.createElement('small');state.textContent=b.disabled?'Locked':campaign && index<wins?'Cleared':campaign?'Available':map.routes.length+(map.routes.length===1?' road':' roads');
    b.append(mapThumbnail(map),name,state); b.onclick=()=>{selectedMap=index;refreshMapPicker();};row.appendChild(b);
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
  clearPress();document.body.classList.remove('in-battle');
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
  G.paused=true;clearPress(); pauseDialog.showModal();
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
