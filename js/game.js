// 블록 전선: 게임 본체
import { WEAPONS, PRIMARIES, falloff } from './weapons.js';
import { buildMap, SPAWNS } from './map.js';
import { GRAVITY, rayBox, hitboxes } from './physics.js';
import { makeGun, makeCharacter, setCharacterGun, setCharacterColor, animateCharacter, setTag } from './models.js';
import { initAudio, playShot, playSfx, setVolume } from './audio.js';
import { roomApi, joinRoom, lobbyRoom } from './net.js';
import { Bot } from './bots.js';

const $ = (id) => document.getElementById(id);
const V3 = THREE.Vector3;
const MATCH_TIME = 480;
const TEAM_COLORS = [0xd9473a, 0x3478d6];
const FFA_COLORS = [0xd9473a, 0x3478d6, 0x3fa34d, 0xd9a21e, 0x8b4fd1, 0x22a3a3, 0xd1569b, 0x7a8a99];

// ---------- 설정 ----------
const settings = { sens: 1, fov: 85, vol: 0.7, gfx: 'mid', name: '', primary: 'rifle', mode: 'ffa', lim: 20, bots: 4, diff: 1 };
try { Object.assign(settings, JSON.parse(localStorage.getItem('bf-settings') || '{}')); } catch (e) { /* 저장소 없음 */ }
function saveSettings() { try { localStorage.setItem('bf-settings', JSON.stringify(settings)); } catch (e) { /* 무시 */ } }
if (!PRIMARIES.includes(settings.primary)) settings.primary = 'rifle';

// ---------- 화면 ----------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.autoClear = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9c7de);
scene.fog = new THREE.Fog(0xa9c7de, 45, 120);
const camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.05, 300);
scene.add(camera);
const hemi = new THREE.HemisphereLight(0xdcebf7, 0x8a7a63, 1.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.position.set(28, 50, 18);
sun.shadow.camera.left = sun.shadow.camera.bottom = -42;
sun.shadow.camera.right = sun.shadow.camera.top = 42;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 120;
sun.shadow.bias = -0.0008;
scene.add(sun);

const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
vmScene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 2.2));
const vmSun = new THREE.DirectionalLight(0xffffff, 1.6); vmSun.position.set(1, 2, 1); vmScene.add(vmSun);

const { world, nav } = buildMap(scene);
const spawnPts = SPAWNS.filter(([x, z]) => !world.bodyHit({ x, y: 0.05, z }, 0.35, 1.8));

function applyGfx() {
  const q = settings.gfx;
  const dpr = window.devicePixelRatio || 1;
  renderer.setPixelRatio(q === 'low' ? Math.min(dpr, 1) * 0.7 : q === 'mid' ? Math.min(dpr, 1.25) : Math.min(dpr, 2));
  const sh = q !== 'low';
  if (renderer.shadowMap.enabled !== sh) {
    renderer.shadowMap.enabled = sh;
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  sun.castShadow = sh;
  const size = q === 'high' ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  resize();
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = vmCam.aspect = w / h;
  camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
applyGfx();

// ---------- 1인칭 총 ----------
const vm = { group: new THREE.Group(), guns: {}, kick: 0, rot: 0, bob: 0, swing: 0 };
vmCam.add(vm.group); vmScene.add(vmCam);
const sleeve = new THREE.MeshLambertMaterial({ color: 0x3c4a3a });
const handMat = new THREE.MeshLambertMaterial({ color: 0xe0b48f });
for (const id in WEAPONS) {
  const g = makeGun(id);
  const knife = WEAPONS[id].melee;
  const hand = (x, y, z, ry) => {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.34), sleeve); a.position.set(x, y - 0.02, z + 0.17); a.rotation.y = ry;
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), handMat); h.position.set(x, y, z);
    g.add(a, h);
  };
  hand(0.01, -0.07, knife ? 0.1 : 0.12, 0);
  if (!knife && id !== 'pistol') hand(-0.03, -0.05, -0.2, 0.35);
  if (id === 'pistol') hand(-0.02, -0.08, 0.1, 0.25);
  g.visible = false;
  g.scale.setScalar(0.6);
  vm.group.add(g);
  vm.guns[id] = g;
}
const flashTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.3, 'rgba(255,190,80,0.9)'); gr.addColorStop(1, 'rgba(255,120,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const vmFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
vmFlash.scale.setScalar(0.18); vmFlash.visible = false; vm.group.add(vmFlash);

// ---------- 효과: 탄 궤적, 파편, 탄흔, 총구 불꽃 ----------
const fx = { tracers: [], bits: [], holes: [], flashes: [] };
const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.85 });
const unitBox = new THREE.BoxGeometry(1, 1, 1);
for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(unitBox, tracerMat); m.visible = false; scene.add(m); fx.tracers.push({ m, life: 0 }); }
const bitMats = { wall: new THREE.MeshBasicMaterial({ color: 0xc9c0b0 }), hit: new THREE.MeshBasicMaterial({ color: 0xff5a2a }) };
for (let i = 0; i < 80; i++) { const m = new THREE.Mesh(unitBox, bitMats.wall); m.visible = false; m.scale.setScalar(0.06); scene.add(m); fx.bits.push({ m, life: 0, v: new V3() }); }
const holeMat = new THREE.MeshBasicMaterial({ color: 0x1b1b1b, transparent: true, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -4 });
const holeGeo = new THREE.PlaneGeometry(0.09, 0.09);
let holeIdx = 0;
for (let i = 0; i < 90; i++) { const m = new THREE.Mesh(holeGeo, holeMat); m.visible = false; scene.add(m); fx.holes.push(m); }
for (let i = 0; i < 12; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.visible = false; s.scale.setScalar(0.7); scene.add(s); fx.flashes.push({ s, life: 0 }); }

function addTracer(a, b) {
  const t = fx.tracers.find(t => t.life <= 0) || fx.tracers[0];
  const len = a.distanceTo(b);
  if (len < 0.5) return;
  t.m.position.copy(a).lerp(b, 0.5);
  t.m.scale.set(0.025, 0.025, len);
  t.m.lookAt(b);
  t.m.visible = true; t.life = 0.06;
}
function addBits(p, n, kind) {
  for (let i = 0; i < n; i++) {
    const b = fx.bits.find(b => b.life <= 0) || fx.bits[(Math.random() * fx.bits.length) | 0];
    b.m.material = bitMats[kind]; b.m.position.copy(p); b.m.visible = true; b.life = 0.3 + Math.random() * 0.2;
    b.v.set((Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4);
  }
}
function addHole(p, box) {
  if (!box) return;
  const n = faceNormal(p, box);
  const m = fx.holes[holeIdx++ % fx.holes.length];
  m.position.copy(p).addScaledVector(n, 0.01);
  m.lookAt(m.position.x + n.x, m.position.y + n.y, m.position.z + n.z);
  m.visible = true;
}
function addFlash(p) {
  const f = fx.flashes.find(f => f.life <= 0) || fx.flashes[0];
  f.s.position.copy(p); f.s.visible = true; f.life = 0.05;
}
function faceNormal(p, b) {
  const d = [p.x - b.min[0], b.max[0] - p.x, p.y - b.min[1], b.max[1] - p.y, p.z - b.min[2], b.max[2] - p.z];
  let k = 0; for (let i = 1; i < 6; i++) if (d[i] < d[k]) k = i;
  return [new V3(-1, 0, 0), new V3(1, 0, 0), new V3(0, -1, 0), new V3(0, 1, 0), new V3(0, 0, -1), new V3(0, 0, 1)][k];
}
function updateFx(dt) {
  for (const t of fx.tracers) if (t.life > 0) { t.life -= dt; if (t.life <= 0) t.m.visible = false; }
  for (const b of fx.bits) if (b.life > 0) {
    b.life -= dt; b.v.y -= 14 * dt; b.m.position.addScaledVector(b.v, dt);
    if (b.life <= 0) b.m.visible = false;
  }
  for (const f of fx.flashes) if (f.life > 0) { f.life -= dt; if (f.life <= 0) f.s.visible = false; }
}

// ---------- 상태 ----------
const P = {
  id: 'me', name: '', team: -1, pos: new V3(), vel: new V3(), r: 0.3, h: 1.8, onGround: false, wasGround: false,
  yaw: 0, pitch: 0, recP: 0, recY: 0, crouch: false, eye: 1.62, alive: false, hp: 100, k: 0, d: 0, streak: 0,
  slots: { 1: 'rifle', 2: 'pistol', 3: 'knife' }, cur: 1, prev: 2, ammo: {}, shotT: 0, reloadT: 0, switchT: 0,
  ads: 0, bloom: 0, lastHurt: -10, deadAt: -10, prot: 0, killer: null, stepT: 0, airT: 0, triggerQueued: false,
};
const G = {
  state: 'menu', solo: true, room: null, lobby: null, code: null, joinT: 0, matchN: 0,
  match: { n: 1, mode: 'ffa', lim: 20, bots: 4, diff: 1, t: MATCH_TIME, st: 'play', et: 0 },
  bots: [], remotes: new Map(), seen: new Map(), names: new Map(), host: true,
  hitSeq: 0, shotSeq: 0, evSeq: 0, myHits: [], myShots: [], myEv: [], feed: [], lastPub: 0, msgT: 0,
};
const input = { keys: new Set(), fire: false, aim: false, locked: false };
let now = 0;

function resetAmmo() {
  for (const id in WEAPONS) P.ammo[id] = { mag: WEAPONS[id].mag, res: WEAPONS[id].reserve };
}

// ---------- 참가자 목록 ----------
function combatants() {
  const list = [];
  if (P.alive) list.push({ id: P.id, team: P.team, pos: P.pos, crouch: P.crouch, yaw: P.yaw, alive: true, me: true, prot: P.prot > 0 });
  if (G.host) for (const b of G.bots) if (b.alive) list.push({ id: b.id, team: b.team, pos: b.body.pos, crouch: false, yaw: b.yaw, alive: true, bot: b });
  for (const r of G.remotes.values()) if (r.alive) list.push({ id: r.id, team: r.team, pos: r.pos, crouch: r.crouch, yaw: r.yaw, alive: true, remote: r });
  return list;
}
const isTdm = () => G.match.mode === 'tdm';
const enemyOf = (a, b) => !isTdm() || a !== b;

// ---------- 사격 판정 ----------
function trace(shooterId, team, o, d, maxDist) {
  const wr = world.raycast(o, d, maxDist);
  let best = wr.dist, target = null, head = false;
  for (const c of combatants()) {
    if (c.id === shooterId || !enemyOf(team, c.team)) continue;
    const hb = hitboxes(c.pos.x, c.pos.y, c.pos.z, c.crouch);
    const th = rayBox(o, d, hb.head.min, hb.head.max, best);
    if (th !== null && th < best) { best = th; target = c; head = true; }
    const tb = rayBox(o, d, hb.body.min, hb.body.max, best);
    if (tb !== null && tb < best) { best = tb; target = c; head = false; }
  }
  return { dist: best, target, head, wall: !target && wr.hit, box: target ? null : wr.box };
}

function spreadDir(yaw, pitch, spread) {
  const f = new V3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  if (spread <= 0) return f;
  const right = new V3(Math.cos(yaw), 0, -Math.sin(yaw));
  const up = new V3().crossVectors(right, f);
  const a = Math.random() * Math.PI * 2, r = spread * Math.sqrt(Math.random());
  return f.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
}

// 한 번 쏘기. 사람과 봇이 같이 씁니다.
function shoot(shooter, wid, eye, yaw, pitch, spread, muzzle) {
  const w = WEAPONS[wid];
  const agg = new Map();
  let first = null;
  for (let i = 0; i < (w.pellets || 1); i++) {
    const d = spreadDir(yaw, pitch, spread);
    const r = trace(shooter.id, shooter.team, eye, d, 220);
    const end = eye.clone().addScaledVector(d, r.dist);
    if (!first) first = end;
    if (i < 4) addTracer(muzzle, end);
    if (r.target) {
      const dmg = w.dmg * falloff(w, r.dist) * (r.head ? w.head : 1);
      const a = agg.get(r.target.id) || { c: r.target, dmg: 0, head: false };
      a.dmg += dmg; a.head = a.head || r.head; agg.set(r.target.id, a);
      addBits(end, 3, 'hit');
    } else if (r.wall) {
      if (i < 3) addBits(end, 2, 'wall');
      addHole(end, r.box);
    }
  }
  const results = [];
  for (const a of agg.values()) results.push({ id: a.c.id, head: a.head, ...dealDamage(shooter.id, a.c, a.dmg, a.head, wid, eye) });
  G.myShots.push([++G.shotSeq, shooter.id, r2(muzzle.x), r2(muzzle.y), r2(muzzle.z), r2(first.x), r2(first.y), r2(first.z), wid]);
  if (G.myShots.length > 8) G.myShots.shift();
  return results;
}

function dealDamage(shooterId, c, dmg, head, wid, from) {
  dmg = Math.round(dmg);
  if (c.me) return { killed: hurtMe(dmg, shooterId, wid, head, from) };
  if (c.bot && G.host) {
    const killed = c.bot.hurt(dmg, shooterId, now);
    if (killed) onDeath(c.bot.id, shooterId, wid, head);
    return { killed };
  }
  G.myHits.push([++G.hitSeq, shooterId, c.id, dmg, head ? 1 : 0, wid, Math.round(from.x), Math.round(from.z)]);
  if (G.myHits.length > 16) G.myHits.shift();
  return { killed: false };
}

function hurtMe(dmg, shooterId, wid, head, from) {
  if (!P.alive || P.prot > 0) return false;
  P.hp -= dmg;
  P.lastHurt = now;
  playSfx('hurt', 0.6);
  showHurtDir(from.x, from.z);
  if (P.hp <= 0) {
    P.hp = 0; P.alive = false; P.d++; P.streak = 0; P.deadAt = now;
    P.killer = { id: shooterId, wid, head, x: from.x, z: from.z };
    playSfx('death', 0.5);
    onDeath(P.id, shooterId, wid, head);
    showDeath();
    return true;
  }
  return false;
}

function onDeath(victim, killer, wid, head) {
  const ev = [++G.evSeq, killer, victim, wid, head ? 1 : 0];
  G.myEv.push(ev);
  if (G.myEv.length > 8) G.myEv.shift();
  handleEvent(ev);
}

function handleEvent(ev) {
  const [, killer, victim, wid, head] = ev;
  addFeed(killer, victim, wid, head);
  if (killer === P.id && victim !== P.id) {
    P.k++; P.streak++;
    playSfx('kill', 0.6);
    flashHit('k');
    showMsg(nameOf(victim) + ' 처치', (head ? '머리 맞춤 · ' : '') + (P.streak > 1 ? P.streak + '연속 처치' : ''));
  } else if (G.host) {
    const b = G.bots.find(b => b.id === killer);
    if (b && victim !== killer) b.k++;
  }
}

// ---------- 내 캐릭터 ----------
function pickSpawn(team, selfId) {
  const enemies = combatants().filter(c => c.id !== selfId && enemyOf(team, c.team));
  const scored = spawnPts.map(([x, z]) => {
    let m = 60;
    for (const e of enemies) m = Math.min(m, Math.hypot(e.pos.x - x, e.pos.z - z));
    if (isTdm()) m += (team === 0 ? -x : x) * 0.6;
    return { x, z, s: m + Math.random() * 6 };
  }).sort((a, b) => b.s - a.s);
  return scored[0] || { x: 0, z: 20 };
}

function spawnMe() {
  const s = pickSpawn(P.team, P.id);
  P.pos.set(s.x, 0.05, s.z); P.vel.set(0, 0, 0);
  P.yaw = Math.atan2(s.x, s.z); P.pitch = 0; P.recP = P.recY = 0;
  P.alive = true; P.hp = 100; P.prot = 1.5; P.crouch = false; P.h = 1.8;
  P.slots[1] = settings.primary;
  resetAmmo();
  P.cur = 1; P.prev = 2; P.reloadT = 0; P.switchT = 0.4; P.ads = 0; P.bloom = 0;
  $('death').classList.add('hide');
  playSfx('spawn', 0.4);
}

function switchTo(slot) {
  if (!P.alive || slot === P.cur || !P.slots[slot]) return;
  P.prev = P.cur; P.cur = slot; P.reloadT = 0; P.switchT = 0.35;
  playSfx('switch', 0.4);
}

function startReload() {
  const id = P.slots[P.cur], w = WEAPONS[id], a = P.ammo[id];
  if (w.melee || P.reloadT > 0 || a.mag >= w.mag || a.res <= 0) return;
  P.reloadT = w.reload;
  playSfx('reload', 0.5);
}

function updatePlayer(dt) {
  if (!P.alive) {
    if (G.match.st === 'play' && now - P.deadAt > 3) spawnMe();
    return;
  }
  if (P.prot > 0) P.prot -= dt;
  if (now - P.lastHurt > 4 && P.hp < 100) P.hp = Math.min(100, P.hp + 25 * dt);
  const id = P.slots[P.cur], w = WEAPONS[id], a = P.ammo[id];
  const playing = G.match.st === 'play';
  const k = input.keys;
  // 앉기
  const wantCrouch = k.has('KeyC');
  if (wantCrouch && !P.crouch) { P.crouch = true; P.h = 1.3; }
  else if (!wantCrouch && P.crouch && !world.bodyHit(P.pos, P.r, 1.8)) { P.crouch = false; P.h = 1.8; }
  P.eye += ((P.crouch ? 1.15 : 1.62) - P.eye) * Math.min(1, dt * 14);
  // 이동
  let fx_ = 0, fz = 0;
  if (k.has('KeyW')) fz -= 1; if (k.has('KeyS')) fz += 1;
  if (k.has('KeyA')) fx_ -= 1; if (k.has('KeyD')) fx_ += 1;
  const len = Math.hypot(fx_, fz);
  const aiming = input.aim && !w.melee && P.reloadT <= 0 && playing;
  const sprint = k.has('ShiftLeft') && fz < 0 && !P.crouch && !aiming;
  let speed = 5.6 * w.speed * (sprint ? 1.42 : 1) * (P.crouch ? 0.5 : 1) * (aiming ? 0.68 : 1);
  if (!playing) speed = 0;
  let tx = 0, tz = 0;
  if (len > 0) {
    const sx = fx_ / len, sz = fz / len, cy = Math.cos(P.yaw), sy = Math.sin(P.yaw);
    tx = (sx * cy + sz * sy) * speed; tz = (-sx * sy + sz * cy) * speed;
  }
  const acc = P.onGround ? 14 : 2.5;
  const kk = Math.min(1, dt * acc);
  P.vel.x += (tx - P.vel.x) * kk; P.vel.z += (tz - P.vel.z) * kk;
  if (k.has('Space') && P.onGround && playing) { P.vel.y = 7.6; P.onGround = false; playSfx('jump', 0.25); }
  P.vel.y -= GRAVITY * dt;
  const wasAir = !P.onGround, vy = P.vel.y;
  P.wasGround = P.onGround;
  world.move(P, dt);
  if (P.onGround && wasAir && vy < -6) playSfx('land', 0.35);
  if (P.pos.y < -5) spawnMe();
  const hs = Math.hypot(P.vel.x, P.vel.z);
  if (P.onGround && hs > 2) {
    P.stepT -= dt * hs / 5.6;
    if (P.stepT <= 0) { P.stepT = sprint ? 0.3 : 0.4; if (!P.crouch) playSfx('step', 0.18); }
  }
  // 정조준
  P.ads += ((aiming ? 1 : 0) - P.ads) * Math.min(1, dt * 12);
  // 무기 교체·장전
  if (P.switchT > 0) P.switchT -= dt;
  if (P.reloadT > 0) {
    P.reloadT -= dt;
    if (P.reloadT <= 0) { const n = Math.min(w.mag - a.mag, a.res); a.mag += n; a.res -= n; playSfx('reloadEnd', 0.5); }
  }
  // 반동 회복
  const rec = Math.min(1, dt * (input.fire ? 3 : 7));
  P.recP -= P.recP * rec; P.recY -= P.recY * rec;
  P.bloom = Math.max(0, P.bloom - dt * 0.12);
  // 사격
  P.shotT -= dt;
  const pull = w.auto ? input.fire : P.triggerQueued;
  if (pull && playing && P.switchT <= 0 && P.reloadT <= 0 && P.shotT <= 0) {
    P.triggerQueued = false;
    if (w.melee) knifeAttack(w);
    else if (a.mag <= 0) { playSfx('empty', 0.5); P.shotT = 0.25; if (a.res > 0) startReload(); }
    else fireGun(id, w, a, hs, sprint);
  }
  if (P.shotT < -0.3) P.triggerQueued = false;
}

function fireGun(id, w, a, hs, sprint) {
  a.mag--;
  P.shotT = 60 / w.rpm;
  P.prot = 0;
  const spread = (w.spread[0] + (w.spread[1] - w.spread[0]) * P.ads) + w.moveSpread * Math.min(1, hs / 5.6) * (1 - P.ads * 0.5)
    + (P.onGround ? 0 : 0.05) + (sprint ? 0.03 : 0) + P.bloom;
  const eye = camera.getWorldPosition(new V3());
  const muzzle = muzzleWorld();
  const res = shoot({ id: P.id, team: P.team }, id, eye, P.yaw + P.recY, P.pitch + P.recP, spread, muzzle);
  P.recP += w.recoil[0] * (1 - P.ads * 0.35);
  P.recY += (Math.random() - 0.5) * 2 * w.recoil[1];
  if (w.auto) P.bloom = Math.min(0.03, P.bloom + 0.003);
  vm.kick = Math.min(0.12, vm.kick + 0.035 + w.recoil[0]); vm.rot = Math.min(0.4, vm.rot + w.recoil[0] * 4);
  vmFlash.visible = true; vmFlash.userData.t = 0.04;
  playShot(w.sound, 1);
  if (res.length) {
    const killed = res.some(r => r.killed), head = res.some(r => r.head);
    if (!killed) { flashHit(head ? 'h' : ''); playSfx(head ? 'head' : 'hit', 0.5); }
  }
  if (a.mag <= 0 && a.res > 0) setTimeout(() => { if (P.slots[P.cur] === id) startReload(); }, 200);
}

function knifeAttack(w) {
  P.shotT = 60 / w.rpm;
  P.prot = 0;
  vm.swing = 1;
  playSfx('swing', 0.4);
  const eye = camera.getWorldPosition(new V3());
  let best = null, bd = 9;
  for (const c of combatants()) {
    if (c.id === P.id || !enemyOf(P.team, c.team)) continue;
    const dx = c.pos.x - P.pos.x, dz = c.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > w.range[0] || Math.abs(c.pos.y - P.pos.y) > 1.6) continue;
    let ang = Math.atan2(-dx, -dz) - P.yaw; ang = Math.atan2(Math.sin(ang), Math.cos(ang));
    if (Math.abs(ang) > 0.65 || d >= bd) continue;
    if (!world.visible(eye, { x: c.pos.x, y: c.pos.y + 1.2, z: c.pos.z })) continue;
    best = c; bd = d;
  }
  if (!best) return;
  // 등 뒤에서 찌르면 두 배
  const fwdx = -Math.sin(best.yaw || 0), fwdz = -Math.cos(best.yaw || 0);
  const back = (fwdx * (best.pos.x - P.pos.x) + fwdz * (best.pos.z - P.pos.z)) / bd > 0.5;
  const r = dealDamage(P.id, best, w.dmg * (back ? 2 : 1), false, 'knife', P.pos);
  addBits(new V3(best.pos.x, best.pos.y + 1.2, best.pos.z), 4, 'hit');
  if (!r.killed) { flashHit(''); playSfx('hit', 0.5); }
}

function muzzleWorld() {
  const g = vm.guns[P.slots[P.cur]];
  const m = g.userData.muzzle.clone();
  g.localToWorld(m);
  // 1인칭 카메라 공간 → 실제 카메라 공간
  vmCam.worldToLocal(m);
  m.applyMatrix4(camera.matrixWorld);
  return m;
}

// ---------- 봇 (방장만) ----------
const botCtx = {
  world, nav,
  get now() { return now; },
  targets: (bot) => combatants().filter(c => c.id !== bot.id && enemyOf(bot.team, c.team) && !c.prot),
  fire: (bot, yaw, pitch) => {
    const w = WEAPONS[bot.weapon];
    const eye = new V3(bot.body.pos.x, bot.body.pos.y + 1.6, bot.body.pos.z);
    const muzzle = eye.clone().add(new V3(-Math.sin(yaw) * 0.6, -0.2, -Math.cos(yaw) * 0.6));
    shoot({ id: bot.id, team: bot.team }, bot.weapon, eye, yaw, pitch, w.spread[0] * 0.45 + w.spread[1] * 0.55, muzzle);
    addFlash(muzzle);
    soundAt(w.sound, bot.body.pos);
  },
  spawn: (bot) => { const s = pickSpawn(bot.team, bot.id); bot.spawn(s.x, s.z); },
};

function syncBots() {
  const want = G.host ? G.match.bots : 0;
  while (G.bots.length > want) { const b = G.bots.pop(); if (b.model) scene.remove(b.model); }
  while (G.bots.length < want) {
    const b = new Bot(G.bots.length, -1, G.match.diff);
    b.model = makeCharacter(0x888888); scene.add(b.model);
    G.bots.push(b);
    assignBotTeam(b);
    b.deadAt = now - 2.5;
  }
  for (const b of G.bots) b.diff = G.match.diff;
}

function assignBotTeam(b) {
  if (!isTdm()) { b.team = -1; return; }
  const cnt = [0, 0];
  for (const p of humanList()) if (p.team >= 0) cnt[p.team]++;
  for (const o of G.bots) if (o !== b && o.team >= 0) cnt[o.team]++;
  b.team = cnt[0] <= cnt[1] ? 0 : 1;
}

function updateBots(dt) {
  if (!G.host) return;
  if (G.match.st !== 'play') return;
  for (const b of G.bots) b.update(dt, botCtx);
}

// ---------- 다른 사람과 주고받기 ----------
const r2 = (v) => Math.round(v * 100) / 100;
function humanList() {
  const list = [{ id: P.id, team: P.team, j: G.joinT }];
  for (const r of G.remotes.values()) if (!r.isBot) list.push({ id: r.id, team: r.team, j: r.j });
  return list;
}

function decideHost() {
  if (!G.room) { G.host = true; return; }
  let best = { id: P.id, j: G.joinT };
  for (const p of G.room.peers()) {
    if (p.sameTab || !p.presence || !p.presence.j) continue;
    const j = p.presence.j;
    if (j < best.j || (j === best.j && p.peer < best.id)) best = { id: p.peer, j };
  }
  const was = G.host;
  G.host = !!G.ready && best.id === P.id;
  G.hostId = best.id;
  if (G.host !== was) {
    if (!G.host) { for (const b of G.bots) if (b.model) scene.remove(b.model); G.bots = []; }
    else syncBots();
  }
}

function readNet() {
  if (!G.room) return;
  if (G.room.me && P.id !== G.room.me) P.id = G.room.me;
  decideHost();
  const alive = new Set();
  for (const peer of G.room.peers()) {
    if (peer.sameTab) continue;
    const pr = peer.presence;
    if (!pr || pr.v !== 1) continue;
    const id = peer.peer;
    // 방장의 경기 정보
    if (id === G.hostId && pr.m && !G.host) {
      const m = pr.m;
      if (m.n !== G.match.n) newMatch(m);
      Object.assign(G.match, m);
    }
    // 사람
    if (pr.p) {
      alive.add(id);
      updateRemote(id, pr, false, pr);
    }
    // 방장이 움직이는 봇
    if (id === G.hostId && !G.host && Array.isArray(pr.b)) {
      for (const b of pr.b) {
        const bid = b[0];
        alive.add(bid);
        updateRemote(bid, { n: b[1], tm: b[2], p: [b[3], b[4], b[5], b[6], b[7]], a: b[8], hp: b[9], w: b[10], k: b[11], d: b[12], mn: G.match.n }, true, pr);
      }
    }
    // 맞힘, 죽음, 사격 기록
    const seen = G.seen.get(id) || { hi: -1, ev: -1, sh: -1, first: true };
    const lists = { hi: pr.hi || [], ev: pr.ev || [], sh: pr.sh || [] };
    if (seen.first) {
      for (const k of ['hi', 'ev', 'sh']) for (const e of lists[k]) seen[k] = Math.max(seen[k], e[0]);
      seen.first = false;
    }
    for (const h of lists.hi) if (h[0] > seen.hi) {
      seen.hi = h[0];
      const [, shooter, target, dmg, head, wid, fx2, fz2] = h;
      if (target === P.id) hurtMe(dmg, shooter, wid, head, { x: fx2, z: fz2 });
      else if (G.host) {
        const b = G.bots.find(b => b.id === target);
        if (b && b.hurt(dmg, shooter, now)) onDeath(b.id, shooter, wid, head);
      }
    }
    for (const e of lists.ev) if (e[0] > seen.ev) { seen.ev = e[0]; handleEvent(e); }
    for (const s of lists.sh) if (s[0] > seen.sh) {
      seen.sh = s[0];
      if (s[1] === P.id) continue;
      const a = new V3(s[2], s[3], s[4]), b = new V3(s[5], s[6], s[7]);
      addTracer(a, b); addFlash(a);
      const w = WEAPONS[s[8]];
      if (w) soundAt(w.sound, a);
    }
    G.seen.set(id, seen);
  }
  for (const [id, r] of G.remotes) if (!alive.has(id)) { scene.remove(r.model); G.remotes.delete(id); }
}

function updateRemote(id, pr, isBot, src) {
  let r = G.remotes.get(id);
  if (!r) {
    r = { id, isBot, samples: [], pos: new V3(pr.p[0], pr.p[1], pr.p[2]), yaw: 0, pitch: 0, model: makeCharacter(0x888888), stepT: 0, last: null, speed: 0 };
    scene.add(r.model);
    G.remotes.set(id, r);
  }
  r.name = String(pr.n || '이름 없음').slice(0, 12);
  r.team = typeof pr.tm === 'number' ? pr.tm : -1;
  r.alive = !!pr.a; r.hp = pr.hp | 0; r.w = WEAPONS[pr.w] ? pr.w : 'rifle';
  r.k = pr.k | 0; r.d = pr.d | 0; r.crouch = !!pr.c; r.j = pr.j || 0; r.mn = pr.mn;
  const key = isBot ? pr.p.join() : src;
  if (key !== r.last) {
    r.last = key;
    r.samples.push({ t: performance.now(), p: pr.p.slice() });
    if (r.samples.length > 12) r.samples.shift();
  }
}

function updateRemotes(dt) {
  const renderT = performance.now() - 110;
  for (const r of G.remotes.values()) {
    const s = r.samples;
    if (!s.length) continue;
    let a = s[0], b = s[s.length - 1];
    for (let i = 0; i < s.length - 1; i++) if (s[i].t <= renderT && s[i + 1].t >= renderT) { a = s[i]; b = s[i + 1]; break; }
    const span = b.t - a.t;
    const k = span > 0 ? Math.max(0, Math.min(1, (renderT - a.t) / span)) : 1;
    const px = r.pos.x, pz = r.pos.z;
    r.pos.set(a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k, a.p[2] + (b.p[2] - a.p[2]) * k);
    let dy = b.p[3] - a.p[3]; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    r.yaw = a.p[3] + dy * k; r.pitch = a.p[4] + (b.p[4] - a.p[4]) * k;
    if (renderT > b.t + 300) r.pos.set(b.p[0], b.p[1], b.p[2]);
    r.speed += (Math.hypot(r.pos.x - px, r.pos.z - pz) / Math.max(dt, 0.001) - r.speed) * Math.min(1, dt * 10);
    drawCharacter(r.model, r, dt);
    // 발소리
    if (r.alive && r.speed > 3 && !r.crouch) {
      r.stepT -= dt;
      const dist = r.pos.distanceTo(P.pos);
      if (r.stepT <= 0 && dist < 22) { r.stepT = 0.38; playSfx('step', 0.25 * (1 - dist / 22), panOf(r.pos)); }
    }
  }
  if (G.host) for (const b of G.bots) drawCharacter(b.model, { pos: b.body.pos, yaw: b.yaw, pitch: b.pitch, team: b.team, alive: b.alive, crouch: false, w: b.weapon, name: b.name, id: b.id, speed: b.speed, deadAt: b.deadAt }, dt);
}

function colorOf(id, team) {
  if (isTdm() && team >= 0) return TEAM_COLORS[team];
  let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return FFA_COLORS[Math.abs(h) % FFA_COLORS.length];
}

function drawCharacter(m, e, dt) {
  m.position.copy(e.pos);
  m.rotation.y = e.yaw;
  setCharacterColor(m, colorOf(e.id, e.team));
  setCharacterGun(m, e.w);
  const friend = isTdm() && e.team === P.team;
  setTag(m, e.name, friend ? '#9fdcff' : '#ffffff');
  animateCharacter(m, dt, e.speed || 0, e.pitch || 0, e.crouch, e.alive);
  if (!e.alive) {
    m.userData.deadT = (m.userData.deadT || 0) + dt;
    m.visible = m.userData.deadT < 2.5;
  } else { m.userData.deadT = 0; m.visible = true; }
}

function writeNet() {
  if (!G.room) return;
  const t = performance.now();
  if (t - G.lastPub < 33) return;
  G.lastPub = t;
  const patch = {
    v: 1, n: P.name, j: G.joinT, tm: P.team, mn: G.match.n,
    p: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z), r2(P.yaw), r2(P.pitch)],
    c: P.crouch ? 1 : 0, a: P.alive ? 1 : 0, hp: Math.round(P.hp), w: P.slots[P.cur], k: P.k, d: P.d,
    hi: G.myHits, sh: G.myShots, ev: G.myEv,
    m: G.host ? { n: G.match.n, mode: G.match.mode, lim: G.match.lim, bots: G.match.bots, diff: G.match.diff, t: Math.round(G.match.t), st: G.match.st, et: Math.round(G.match.et) } : null,
    b: G.host && G.bots.length ? G.bots.map(b => [b.id, b.name, b.team, r2(b.body.pos.x), r2(b.body.pos.y), r2(b.body.pos.z), r2(b.yaw), r2(b.pitch), b.alive ? 1 : 0, Math.round(b.hp), b.weapon, b.k, b.d]) : null,
  };
  G.room.set(patch);
}

function soundAt(snd, pos) {
  const d = pos.distanceTo ? pos.distanceTo(P.pos) : 0;
  const v = Math.max(0, 1 - d / 90);
  if (v <= 0) return;
  playShot(snd, v * v * 0.8 + 0.05, panOf(pos), Math.min(1, d / 50));
}
function panOf(pos) {
  const dx = pos.x - P.pos.x, dz = pos.z - P.pos.z;
  const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  const len = Math.hypot(dx, dz) || 1;
  return (dx * rx + dz * rz) / len * 0.8;
}

// ---------- 경기 진행 ----------
function scores() {
  const list = [{ id: P.id, name: P.name, team: P.team, k: P.k, d: P.d, me: true }];
  for (const r of G.remotes.values()) if (r.mn === G.match.n || r.isBot) list.push({ id: r.id, name: r.name, team: r.team, k: r.k, d: r.d, bot: r.isBot });
  if (G.host) for (const b of G.bots) list.push({ id: b.id, name: b.name, team: b.team, k: b.k, d: b.d, bot: true });
  list.sort((a, b) => b.k - a.k || a.d - b.d);
  const teams = [0, 0];
  for (const s of list) if (s.team >= 0) teams[s.team] += s.k;
  return { list, teams };
}

function updateMatch(dt) {
  const m = G.match;
  if (!G.host) {
    // 방장 시계를 따라가되 화면은 부드럽게
    if (m.st === 'play') m.t = Math.max(0, m.t - dt); else m.et = Math.max(0, m.et - dt);
    return;
  }
  if (m.st === 'play') {
    m.t -= dt;
    const sc = scores();
    const top = isTdm() ? Math.max(sc.teams[0], sc.teams[1]) : (sc.list[0] ? sc.list[0].k : 0);
    if (m.t <= 0 || top >= m.lim) { m.st = 'end'; m.et = 9; m.t = Math.max(0, m.t); }
  } else {
    m.et -= dt;
    if (m.et <= 0) newMatch({ ...m, n: m.n + 1, st: 'play', t: MATCH_TIME, et: 0 });
  }
}

function newMatch(m) {
  Object.assign(G.match, m);
  G.matchN = m.n;
  P.k = 0; P.d = 0; P.streak = 0;
  chooseTeam();
  if (G.host) {
    for (const b of G.bots) { b.k = 0; b.d = 0; b.alive = false; b.deadAt = now - 2.5; assignBotTeam(b); }
    syncBots();
  }
  if (G.state === 'play') { spawnMe(); P.prot = 2; }
  G.feed = []; renderFeed();
  delete $('endBox').dataset.played;
}

function chooseTeam() {
  if (!isTdm()) { P.team = -1; return; }
  const cnt = [0, 0];
  for (const r of G.remotes.values()) if (!r.isBot && r.team >= 0 && r.mn === G.match.n) cnt[r.team]++;
  P.team = cnt[0] <= cnt[1] ? 0 : 1;
}

// ---------- 화면 표시 ----------
function nameOf(id) {
  if (id === P.id) return P.name;
  const r = G.remotes.get(id); if (r) return r.name;
  const b = G.bots.find(b => b.id === id); if (b) return b.name;
  return G.names.get(id) || '누군가';
}

function addFeed(killer, victim, wid, head) {
  const w = WEAPONS[wid];
  G.names.set(killer, nameOf(killer)); G.names.set(victim, nameOf(victim));
  G.feed.push({ k: nameOf(killer), v: nameOf(victim), w: w ? w.name : '', head, me: killer === P.id || victim === P.id, t: now });
  if (G.feed.length > 5) G.feed.shift();
  renderFeed();
}
function renderFeed() {
  const el = $('feed');
  el.replaceChildren(...G.feed.map(f => {
    const d = document.createElement('div');
    if (f.me) d.className = 'me';
    const a = document.createElement('b'); a.textContent = f.k;
    const m = document.createElement('em'); m.textContent = f.w + (f.head ? ' · 머리' : '');
    const v = document.createElement('span'); v.textContent = f.v;
    d.append(a, m, v);
    d.dataset.t = f.t;
    return d;
  }));
}

let hitT = 0, hurtA = 0;
function flashHit(kind) { const h = $('hit'); h.className = kind; hitT = 0.18; }
function showMsg(a, b) {
  const el = $('msg');
  el.textContent = a;
  if (b) { const s = document.createElement('small'); s.textContent = b; el.append(s); }
  el.style.opacity = 1; G.msgT = 1.6;
}
function showHurtDir(x, z) {
  hurtA = 0.9;
  const ang = Math.atan2(-(x - P.pos.x), -(z - P.pos.z)) - P.yaw;
  const i = document.createElement('i');
  i.style.transform = `rotate(${-ang}rad)`;
  i.dataset.t = now;
  $('dirs').append(i);
}

function weaponStats(id) {
  const w = WEAPONS[id];
  const dps = w.dmg * (w.pellets || 1) * w.rpm / 60;
  return [['위력', Math.min(1, w.dmg * (w.pellets || 1) / 110)], ['연사', Math.min(1, w.rpm / 900)], ['사거리', Math.min(1, w.range[1] / 160)], ['기동', (w.speed - 0.75) / 0.35], ['DPS', Math.min(1, dps / 320)]];
}
function renderCards(el) {
  el.replaceChildren(...PRIMARIES.map((id, i) => {
    const w = WEAPONS[id];
    const b = document.createElement('button');
    b.type = 'button';
    if (settings.primary === id) b.className = 'on';
    const n = document.createElement('span'); n.className = 'n'; n.textContent = (i + 1) + '. ' + w.name;
    const d = document.createElement('span'); d.className = 'd'; d.textContent = w.desc;
    b.append(n, d);
    for (const [label, v] of weaponStats(id)) {
      const r = document.createElement('span'); r.className = 'bar';
      r.innerHTML = `<span>${label}</span><i><b style="width:${Math.round(Math.max(0.05, v) * 100)}%"></b></i>`;
      b.append(r);
    }
    b.addEventListener('click', (e) => { e.stopPropagation(); pickPrimary(id); });
    return b;
  }));
}
function pickPrimary(id) {
  settings.primary = id; saveSettings();
  renderCards($('deathCards')); renderCards($('pauseCards'));
  if (P.alive && P.prot > 0) { P.slots[1] = id; P.ammo[id] = { mag: WEAPONS[id].mag, res: WEAPONS[id].reserve }; }
}

function showDeath() {
  const k = P.killer;
  const el = $('killedBy');
  el.textContent = '';
  if (k) {
    const b = document.createElement('b'); b.textContent = nameOf(k.id);
    el.append(b, document.createTextNode(` 님에게 쓰러졌습니다 · ${WEAPONS[k.wid] ? WEAPONS[k.wid].name : ''}${k.head ? ' · 머리' : ''}`));
  }
  renderCards($('deathCards'));
  $('death').classList.remove('hide');
}

function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

function updateHud(dt) {
  const id = P.slots[P.cur], w = WEAPONS[id], a = P.ammo[id] || { mag: 0, res: 0 };
  $('hpnum').textContent = Math.ceil(P.hp);
  $('hpbar').firstElementChild.style.width = P.hp + '%';
  $('hpbar').firstElementChild.style.background = P.hp < 35 ? '#e8483a' : '#f2efe8';
  const am = $('ammo');
  if (w.melee) am.textContent = '—';
  else { am.textContent = a.mag + ' '; const s = document.createElement('small'); s.textContent = '/ ' + a.res; am.append(s); }
  $('wname').textContent = w.name;
  const slots = $('slots');
  if (slots.dataset.k !== P.cur + P.slots[1]) {
    slots.dataset.k = P.cur + P.slots[1];
    slots.replaceChildren(...[1, 2, 3].map(s => { const e = document.createElement('span'); e.textContent = s + ' ' + WEAPONS[P.slots[s]].name.split(' ').pop(); if (s === P.cur) e.className = 'on'; return e; }));
  }
  // 조준점
  const hs = Math.hypot(P.vel.x, P.vel.z);
  const spread = w.melee ? 0.01 : (w.spread[0] + (w.spread[1] - w.spread[0]) * P.ads) + w.moveSpread * Math.min(1, hs / 5.6) + (P.onGround ? 0 : 0.05) + P.bloom;
  const px = Math.max(3, spread / Math.tan(camera.fov * Math.PI / 360) * window.innerHeight / 2);
  const scoped = w.scope && P.ads > 0.85;
  $('cross').style.display = (P.ads > 0.6 && !w.melee) || !P.alive ? 'none' : '';
  $('ch1').style.left = (-px - 9) + 'px'; $('ch2').style.left = px + 'px';
  $('cv1').style.top = (-px - 9) + 'px'; $('cv2').style.top = px + 'px';
  $('scope').classList.toggle('hide', !scoped);
  $('dot').classList.toggle('hide', !(P.alive && P.ads > 0.6 && !w.melee && !scoped));
  vm.group.visible = !scoped && P.alive;
  hitT -= dt; $('hit').style.opacity = hitT > 0 ? 1 : 0;
  hurtA = Math.max(P.hp < 30 && P.alive ? 0.35 : 0, hurtA - dt * 1.5);
  $('hurt').style.opacity = hurtA;
  for (const i of [...$('dirs').children]) { const age = now - i.dataset.t; if (age > 1.2) i.remove(); else i.style.opacity = 1 - age / 1.2; }
  G.msgT -= dt; if (G.msgT <= 0) $('msg').style.opacity = 0;
  for (const d of $('feed').children) if (now - d.dataset.t > 6) d.style.opacity = 0;
  $('reload').classList.toggle('hide', !(P.reloadT > 0));
  if (P.reloadT > 0) $('reload').firstElementChild.style.width = (1 - P.reloadT / w.reload) * 100 + '%';
  $('prot').classList.toggle('hide', !(P.alive && P.prot > 0));
  // 위쪽 정보
  const m = G.match;
  $('clock').textContent = m.st === 'play' ? fmtTime(m.t) : '끝';
  const sc = scores();
  const sEl = $('score');
  if (isTdm()) sEl.innerHTML = `<b class="r">빨강 ${sc.teams[0]}</b> · <b class="b">파랑 ${sc.teams[1]}</b> · 목표 ${m.lim}`;
  else { const rank = sc.list.findIndex(s => s.me) + 1; sEl.textContent = `내 처치 ${P.k} · ${rank}등 / ${sc.list.length}명 · 목표 ${m.lim}`; }
  const info = $('info');
  const infoText = G.room ? `방 ${G.code} · ${humanList().length}명${G.host ? ' · 내가 방장' : ''}` : '혼자 연습';
  if (info.textContent !== infoText) info.textContent = infoText;
  // 죽었을 때
  if (!P.alive && G.state === 'play') {
    const left = 3 - (now - P.deadAt);
    $('respawnCd').textContent = m.st === 'play' ? (left > 0 ? `${left.toFixed(1)}초 뒤 다시 시작` : '곧 다시 시작') : '판이 끝났습니다';
  }
  // 점수판
  const showBoard = input.keys.has('Tab') || m.st === 'end';
  $('board').classList.toggle('hide', !showBoard || m.st === 'end');
  if (showBoard && m.st !== 'end') renderBoard($('boardBox'), sc);
  $('end').classList.toggle('hide', m.st !== 'end' || G.state !== 'play');
  if (m.st === 'end') renderEnd(sc);
}

function renderBoard(box, sc) {
  const rows = (list) => list.map(s => `<tr class="${s.me ? 'me' : ''}"><td class="${s.team >= 0 && isTdm() ? 'tm' + s.team : ''}">${esc(s.name)}${s.bot ? ' (봇)' : ''}</td><td class="n">${s.k}</td><td class="n">${s.d}</td></tr>`).join('');
  const head = '<tr><th>이름</th><th class="n">처치</th><th class="n">쓰러짐</th></tr>';
  const key = JSON.stringify(sc);
  if (box.dataset.k === key) return;
  box.dataset.k = key;
  if (isTdm()) {
    box.innerHTML = `<h2>점수판</h2><div class="grid2">${[0, 1].map(t => `<div><h3 class="tm${t}">${t ? '파랑' : '빨강'} ${sc.teams[t]}</h3><table>${head}${rows(sc.list.filter(s => s.team === t))}</table></div>`).join('')}</div>`;
  } else box.innerHTML = `<h2>점수판</h2><table>${head}${rows(sc.list)}</table>`;
}

function renderEnd(sc) {
  const box = $('endBox');
  let title;
  if (isTdm()) title = sc.teams[0] === sc.teams[1] ? '무승부' : (sc.teams[0] > sc.teams[1] ? '빨강 팀 승리' : '파랑 팀 승리');
  else title = sc.list[0] ? `${sc.list[0].name} 승리` : '판 종료';
  const key = title + JSON.stringify(sc) + Math.ceil(G.match.et);
  if (box.dataset.k === key) return;
  if (!box.dataset.played) { playSfx('end', 0.5); box.dataset.played = 1; }
  box.dataset.k = key;
  const rows = sc.list.slice(0, 8).map((s, i) => `<tr class="${s.me ? 'me' : ''}"><td>${i + 1}</td><td class="${isTdm() && s.team >= 0 ? 'tm' + s.team : ''}">${esc(s.name)}${s.bot ? ' (봇)' : ''}</td><td class="n">${s.k}</td><td class="n">${s.d}</td></tr>`).join('');
  box.innerHTML = `<h2>${esc(title)}</h2><table><tr><th>순위</th><th>이름</th><th class="n">처치</th><th class="n">쓰러짐</th></tr>${rows}</table><p class="note">${Math.ceil(G.match.et)}초 뒤 새 판이 시작됩니다.</p>`;
}
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- 카메라와 1인칭 총 ----------
function updateView(dt) {
  const id = P.slots[P.cur], w = WEAPONS[id];
  const baseFov = settings.fov;
  const zoom = 1 + (w.zoom - 1) * P.ads;
  camera.fov = baseFov / zoom;
  camera.updateProjectionMatrix();
  if (P.alive) {
    camera.position.set(P.pos.x, P.pos.y + P.eye, P.pos.z);
    camera.rotation.set(P.pitch + P.recP, P.yaw + P.recY, 0, 'YXZ');
  } else {
    // 쓰러진 뒤: 낮은 자리에서 쏜 사람 쪽을 봅니다
    const t = Math.min(1, (now - P.deadAt) * 2);
    camera.position.set(P.pos.x, P.pos.y + P.eye - t * 1.1, P.pos.z);
    let yaw = P.yaw;
    if (P.killer) {
      const tgt = G.remotes.get(P.killer.id) || G.bots.find(b => b.id === P.killer.id);
      const kp = tgt ? (tgt.pos || tgt.body.pos) : { x: P.killer.x, z: P.killer.z };
      yaw = Math.atan2(-(kp.x - P.pos.x), -(kp.z - P.pos.z));
    }
    camera.rotation.set(0, yaw, t * 0.35, 'YXZ');
  }
  // 1인칭 총
  for (const k in vm.guns) vm.guns[k].visible = k === id;
  const hs = Math.hypot(P.vel.x, P.vel.z);
  vm.bob += dt * hs * 1.7 * (P.onGround ? 1 : 0.2);
  const bobA = Math.min(1, hs / 6) * (1 - P.ads * 0.85);
  vm.kick -= vm.kick * Math.min(1, dt * 14); vm.rot -= vm.rot * Math.min(1, dt * 10);
  const hip = w.melee ? [0.2, -0.2, -0.42] : id === 'pistol' ? [0.15, -0.15, -0.4] : [0.16, -0.16, -0.48];
  const ads = id === 'pistol' ? [0, -0.07, -0.34] : [0, -0.062, -0.4];
  const g = vm.guns[id];
  let x = hip[0] + (ads[0] - hip[0]) * P.ads, y = hip[1] + (ads[1] - hip[1]) * P.ads, z = hip[2] + (ads[2] - hip[2]) * P.ads;
  x += Math.sin(vm.bob) * 0.014 * bobA; y += Math.abs(Math.cos(vm.bob)) * 0.012 * bobA;
  z += vm.kick;
  let rx = vm.rot, ry = 0, rz = 0;
  if (P.reloadT > 0) { const p = Math.sin((1 - P.reloadT / w.reload) * Math.PI); y -= p * 0.12; rx -= p * 0.5; rz = p * 0.4; }
  if (P.switchT > 0) { y -= P.switchT * 0.6; rx -= P.switchT * 1.2; }
  if (w.melee) {
    vm.swing = Math.max(0, vm.swing - dt * 4.5);
    const s = Math.sin(vm.swing * Math.PI);
    x -= s * 0.18; z -= s * 0.12; ry = s * 0.9; rx += s * -0.3; rz = -0.2;
  }
  if (input.keys.has('ShiftLeft') && hs > 4 && !w.melee && P.ads < 0.1) { ry += 0.5; rx -= 0.15; x -= 0.03; }
  g.position.set(x, y, z);
  g.rotation.set(rx, ry, rz);
  vmFlash.position.copy(g.userData.muzzle).multiplyScalar(g.scale.x).applyEuler(g.rotation).add(g.position);
  if (vmFlash.visible) { vmFlash.userData.t -= dt; vmFlash.material.rotation = Math.random() * 6; if (vmFlash.userData.t <= 0) vmFlash.visible = false; }
}

// ---------- 첫 화면 ----------
let menuT = 0;
function menuCamera(dt) {
  menuT += dt * 0.06;
  camera.fov = 60; camera.updateProjectionMatrix();
  camera.position.set(Math.sin(menuT) * 30, 13, Math.cos(menuT) * 30);
  camera.lookAt(0, 2, 0);
}

function setStatus(text, bad) {
  const el = $('netStatus');
  el.textContent = text;
  el.classList.toggle('bad', !!bad);
}

$('nick').value = settings.name || '';
function getName() {
  let n = $('nick').value.replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim().replace(/\s+/g, ' ').slice(0, 12);
  if (!n) n = '플레이어' + Math.floor(Math.random() * 90 + 10);
  $('nick').value = n;
  settings.name = n; saveSettings();
  return n;
}

let netOk = false;
roomApi().then(async (r) => {
  netOk = !!r;
  if (!r) { setStatus('이 화면에서는 친구와 연결할 수 없습니다. Claude에 로그인한 채로, 이 게임을 공유받은 링크로 열어야 합니다. 혼자 연습은 됩니다.', true); return; }
  setStatus(r.kind === 'local' ? '시험 모드: 같은 브라우저의 다른 탭과 연결됩니다.' : '온라인 연결 준비 완료. 방을 만들고 코드를 친구에게 알려 주세요.');
  G.lobby = await lobbyRoom();
  if (G.lobby) { G.lobby.set({ v: 1, n: settings.name || '', rm: null }); setInterval(renderRooms, 1000); }
});

function renderRooms() {
  if (!G.lobby || G.state !== 'menu') return;
  const rooms = new Map();
  for (const p of G.lobby.peers()) {
    if (p.sameTab || !p.presence) continue;
    const code = p.presence.rm;
    if (typeof code !== 'string' || !/^[A-Z0-9]{4}$/.test(code)) continue;
    const r = rooms.get(code) || { code, names: [] };
    r.names.push(String(p.presence.n || '').slice(0, 12));
    rooms.set(code, r);
  }
  const el = $('rooms');
  const key = JSON.stringify([...rooms.values()]);
  if (el.dataset.k === key) return;
  el.dataset.k = key;
  if (!rooms.size) { el.innerHTML = '<p class="note">아직 없습니다.</p>'; return; }
  el.replaceChildren(...[...rooms.values()].map(r => {
    const b = document.createElement('button');
    const a = document.createElement('span'); a.textContent = `방 ${r.code} · ${r.names.length}명`;
    const n = document.createElement('span'); n.className = 'note'; n.textContent = r.names.join(', ');
    b.append(a, n);
    b.addEventListener('click', () => startOnline(r.code));
    return b;
  }));
}

function genCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = ''; for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

$('solo').addEventListener('click', () => startSolo());
$('create').addEventListener('click', () => startOnline(genCode()));
$('joinBtn').addEventListener('click', () => {
  const c = $('codeIn').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(c)) { setStatus('방 코드는 영어와 숫자 4자리입니다.', true); return; }
  startOnline(c);
});
$('codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });

function baseStart() {
  initAudio(); setVolume(settings.vol);
  P.name = getName();
  G.remotes.forEach(r => scene.remove(r.model)); G.remotes.clear();
  G.seen.clear(); G.myHits = []; G.myShots = []; G.myEv = []; G.feed = []; renderFeed();
  for (const b of G.bots) if (b.model) scene.remove(b.model);
  G.bots = [];
  G.joinT = Date.now();
  $('menu').classList.add('hide'); $('hud').classList.remove('hide');
  G.state = 'play';
  renderCards($('deathCards')); renderCards($('pauseCards'));
}

function startSolo() {
  baseStart();
  G.solo = true; G.room = null; G.code = null; G.host = true; G.ready = true; P.id = 'me';
  newMatch({ n: 1, mode: settings.mode, lim: settings.lim, bots: settings.bots, diff: settings.diff, t: MATCH_TIME, st: 'play', et: 0 });
  syncBots();
  requestLock();
}

async function startOnline(code) {
  if (!netOk) { setStatus('지금은 친구와 연결할 수 없습니다. 혼자 연습을 눌러 주세요.', true); return; }
  setStatus('방에 들어가는 중…');
  let room;
  try { room = await joinRoom('g-' + code.toLowerCase()); } catch (e) { setStatus('방에 들어가지 못했습니다. 잠시 뒤 다시 해 주세요.', true); return; }
  baseStart();
  G.solo = false; G.room = room; G.code = code; G.host = false; G.hostId = null; G.ready = false;
  P.id = room.me || 'pending';
  if (G.lobby) G.lobby.set({ v: 1, n: P.name, rm: code });
  // 잠깐 기다렸다가 기존 방장이 있으면 그 경기 정보를 따릅니다
  G.match = { n: 0, mode: settings.mode, lim: settings.lim, bots: settings.bots, diff: settings.diff, t: MATCH_TIME, st: 'play', et: 0 };
  P.alive = false; P.deadAt = now - 1.5;
  setTimeout(() => {
    if (G.room !== room) return;
    G.ready = true;
    readNet();
    if (G.match.n === 0) newMatch({ ...G.match, n: 1 });
  }, 1200);
  requestLock();
}

function quit() {
  if (G.room) { G.room.leave(); G.room = null; }
  if (G.lobby) G.lobby.set({ v: 1, n: P.name, rm: null });
  G.remotes.forEach(r => scene.remove(r.model)); G.remotes.clear();
  for (const b of G.bots) if (b.model) scene.remove(b.model);
  G.bots = [];
  G.state = 'menu'; P.alive = false;
  for (const id of ['hud', 'death', 'pause', 'end', 'board', 'lock']) $(id).classList.add('hide');
  $('menu').classList.remove('hide');
  if (document.pointerLockElement) document.exitPointerLock();
  setStatus(netOk ? '온라인 연결 준비 완료.' : '혼자 연습만 할 수 있습니다.', !netOk);
}

// ---------- 메뉴와 설정 ----------
function syncSettingsUI() {
  $('sens').value = settings.sens; $('sensV').textContent = (+settings.sens).toFixed(2);
  $('fov').value = settings.fov; $('fovV').textContent = settings.fov + '°';
  $('vol').value = settings.vol; $('volV').textContent = Math.round(settings.vol * 100) + '%';
  $('gfx').value = settings.gfx;
  $('mode').value = G.match.mode; $('lim').value = String(G.match.lim); $('botsN').value = String(G.match.bots); $('diff').value = String(G.match.diff);
  const host = G.host;
  for (const id of ['mode', 'lim', 'botsN', 'diff', 'apply']) $(id).disabled = !host;
  $('hostNote').textContent = host ? (G.room ? '규칙을 바꾸면 방 전체가 새 판을 시작합니다.' : '') : '경기 규칙은 방장만 바꿀 수 있습니다.';
  const ri = $('roomInfo');
  ri.innerHTML = '';
  if (G.room) {
    const c = document.createElement('div'); c.className = 'code'; c.textContent = G.code;
    const n = document.createElement('p'); n.className = 'note'; n.textContent = '친구에게 이 방 코드를 알려 주세요. 친구도 이 게임 링크를 열고 "코드로 참가"를 누르면 됩니다.';
    ri.append(c, n);
  }
}
for (const id of ['sens', 'fov', 'vol']) $(id).addEventListener('input', (e) => {
  settings[id] = +e.target.value; saveSettings(); syncSettingsUI();
  if (id === 'vol') setVolume(settings.vol);
});
$('gfx').addEventListener('change', (e) => { settings.gfx = e.target.value; saveSettings(); applyGfx(); });
$('resume').addEventListener('click', () => requestLock());
$('quit').addEventListener('click', quit);
$('apply').addEventListener('click', () => {
  if (!G.host) return;
  settings.mode = $('mode').value; settings.lim = +$('lim').value; settings.bots = +$('botsN').value; settings.diff = +$('diff').value;
  saveSettings();
  newMatch({ n: G.match.n + 1, mode: settings.mode, lim: settings.lim, bots: settings.bots, diff: settings.diff, t: MATCH_TIME, st: 'play', et: 0 });
  syncBots();
  syncSettingsUI();
  requestLock();
});

function requestLock() {
  $('pause').classList.add('hide');
  try {
    const r = canvas.requestPointerLock();
    if (r && r.catch) r.catch(() => { input.locked = false; $('lock').classList.remove('hide'); });
  } catch (e) { $('lock').classList.remove('hide'); }
}
$('lock').addEventListener('click', () => { $('lock').classList.add('hide'); requestLock(); });
canvas.addEventListener('click', () => { if (G.state === 'play' && !input.locked) requestLock(); });
document.addEventListener('pointerlockchange', () => {
  input.locked = document.pointerLockElement === canvas;
  if (input.locked) { $('lock').classList.add('hide'); $('pause').classList.add('hide'); }
  else if (G.state === 'play') { input.fire = false; input.aim = false; input.keys.clear(); syncSettingsUI(); renderCards($('pauseCards')); $('pause').classList.remove('hide'); }
});
document.addEventListener('pointerlockerror', () => { if (G.state === 'play') $('lock').classList.remove('hide'); });

document.addEventListener('mousemove', (e) => {
  if (!input.locked || G.state !== 'play') return;
  const scale = 0.0022 * settings.sens * (camera.fov / settings.fov);
  P.yaw -= e.movementX * scale;
  P.pitch = Math.max(-1.5, Math.min(1.5, P.pitch - e.movementY * scale));
});
document.addEventListener('mousedown', (e) => {
  if (!input.locked) return;
  initAudio();
  if (e.button === 0) { input.fire = true; P.triggerQueued = true; }
  if (e.button === 2) input.aim = true;
});
document.addEventListener('mouseup', (e) => { if (e.button === 0) input.fire = false; if (e.button === 2) input.aim = false; });
document.addEventListener('contextmenu', (e) => { if (G.state === 'play') e.preventDefault(); });
document.addEventListener('wheel', (e) => {
  if (!input.locked || !P.alive) return;
  const order = [1, 2, 3];
  const i = order.indexOf(P.cur);
  switchTo(order[(i + (e.deltaY > 0 ? 1 : 2)) % 3]);
}, { passive: true });
document.addEventListener('keydown', (e) => {
  if (G.state !== 'play') return;
  if (e.code === 'Tab') e.preventDefault();
  if (!input.locked && e.code !== 'Tab') return;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  input.keys.add(e.code);
  if (!P.alive && /^Digit[1-5]$/.test(e.code)) { pickPrimary(PRIMARIES[+e.code.slice(5) - 1]); return; }
  if (e.code === 'Digit1') switchTo(1);
  if (e.code === 'Digit2') switchTo(2);
  if (e.code === 'Digit3') switchTo(3);
  if (e.code === 'KeyQ') switchTo(P.prev);
  if (e.code === 'KeyR') startReload();
});
document.addEventListener('keyup', (e) => { input.keys.delete(e.code); });
window.addEventListener('blur', () => { input.keys.clear(); input.fire = false; input.aim = false; });

// ---------- 반복 ----------
let lastT = performance.now();
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (t - lastT) / 1000));
  lastT = t;
  now += dt;
  if (G.state === 'menu') {
    menuCamera(dt);
    renderer.clear();
    renderer.render(scene, camera);
    return;
  }
  readNet();
  updateMatch(dt);
  updateBots(dt);
  updatePlayer(dt);
  updateRemotes(dt);
  updateView(dt);
  updateFx(dt);
  updateHud(dt);
  writeNet();
  renderer.clear();
  renderer.render(scene, camera);
  if (P.alive) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
}
requestAnimationFrame(frame);

// 시험용 손잡이 (화면에는 영향 없음)
window.__bf = { P, G, settings, input, startSolo, startOnline, combatants, world, trace };
