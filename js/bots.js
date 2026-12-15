// 봇: 방장 화면에서만 움직이고, 다른 사람에게는 방장이 위치를 보내 줍니다.
import { WEAPONS } from './weapons.js';
import { GRAVITY } from './physics.js';
import { navPath } from './map.js';

export const BOT_NAMES = ['알파', '브라보', '찰리', '델타', '에코', '폭스', '골프', '호텔'];
const BOT_GUNS = ['rifle', 'smg', 'shotgun', 'lmg', 'rifle', 'smg', 'sniper'];
// 쉬움, 보통, 어려움
const DIFF = [
  { react: 0.75, turn: 3.2, err: 0.085, see: 38, burst: 0.5 },
  { react: 0.45, turn: 5.5, err: 0.05, see: 55, burst: 0.8 },
  { react: 0.25, turn: 9, err: 0.026, see: 75, burst: 1 },
];

const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

export class Bot {
  constructor(i, team, diff) {
    this.id = 'b' + i;
    this.name = '봇 ' + BOT_NAMES[i % BOT_NAMES.length];
    this.team = team;
    this.diff = diff;
    this.body = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), r: 0.3, h: 1.8, onGround: false };
    this.yaw = 0; this.pitch = 0;
    this.alive = false; this.hp = 100; this.k = 0; this.d = 0;
    this.deadAt = -10; this.lastHurt = -10;
    this.weapon = BOT_GUNS[Math.floor(Math.random() * BOT_GUNS.length)];
    this.mag = WEAPONS[this.weapon].mag;
    this.reloadT = 0; this.shotT = 0;
    this.path = []; this.target = null; this.seenT = 0; this.scanT = 0;
    this.err = { y: 0, p: 0, t: 0 }; this.strafe = 1; this.strafeT = 0;
    this.stuck = { t: 0, x: 0, z: 0 };
    this.hurtBy = null; this.burstT = 0; this.restT = 0;
    this.speed = 0; this.model = null; this.spawnProt = 0;
  }

  spawn(x, z) {
    this.body.pos.set(x, 0.05, z);
    this.body.vel.set(0, 0, 0);
    this.alive = true; this.hp = 100; this.path = []; this.target = null;
    this.mag = WEAPONS[this.weapon].mag; this.reloadT = 0;
    this.yaw = Math.atan2(x, z); // 가운데 쪽을 보게
    this.spawnProt = 1.5;
  }

  hurt(dmg, from, now) {
    if (!this.alive || this.spawnProt > 0) return false;
    this.hp -= dmg;
    this.lastHurt = now;
    this.hurtBy = from;
    if (this.hp <= 0) { this.alive = false; this.d++; this.deadAt = now; return true; }
    return false;
  }

  // ctx: { world, nav, now, targets(), fire(bot, yaw, pitch), spawn(bot) }
  update(dt, ctx) {
    const D = DIFF[this.diff] || DIFF[1];
    const w = WEAPONS[this.weapon];
    const p = this.body.pos;
    if (!this.alive) {
      if (ctx.now - this.deadAt > 3) ctx.spawn(this);
      return;
    }
    if (this.spawnProt > 0) this.spawnProt -= dt;
    if (ctx.now - this.lastHurt > 4 && this.hp < 100) this.hp = Math.min(100, this.hp + 25 * dt);
    const eye = { x: p.x, y: p.y + 1.6, z: p.z };

    // 목표 찾기 (0.2초마다)
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = 0.2;
      let best = null, bd = 1e9;
      for (const t of ctx.targets(this)) {
        const dx = t.pos.x - p.x, dz = t.pos.z - p.z, dist = Math.hypot(dx, dz);
        if (dist > D.see) continue;
        const ang = Math.abs(wrap(Math.atan2(-dx, -dz) - this.yaw));
        const alerted = this.hurtBy === t.id && ctx.now - this.lastHurt < 2;
        if (ang > 1.15 && !alerted && dist > 4) continue;
        if (!ctx.world.visible(eye, { x: t.pos.x, y: t.pos.y + (t.crouch ? 1.0 : 1.4), z: t.pos.z })) continue;
        if (dist < bd) { bd = dist; best = t; }
      }
      if (best && (!this.target || this.target.id !== best.id)) this.seenT = D.react * (0.8 + Math.random() * 0.5);
      this.target = best;
    }

    let moveX = 0, moveZ = 0, want = 5.2 * w.speed;
    const t = this.target;
    if (t) {
      const dx = t.pos.x - p.x, dz = t.pos.z - p.z, dist = Math.hypot(dx, dz);
      const dy = t.pos.y + (t.crouch ? 0.9 : 1.25) - eye.y;
      this.err.t -= dt;
      if (this.err.t <= 0) {
        this.err.t = 0.45;
        const e = D.err * (dist > 25 ? 1.3 : 1);
        this.err.y = (Math.random() - 0.5) * 2 * e; this.err.p = (Math.random() - 0.5) * 2 * e;
      }
      const ty = Math.atan2(-dx, -dz) + this.err.y, tp = Math.atan2(dy, dist) + this.err.p;
      const dyaw = wrap(ty - this.yaw);
      const step = D.turn * dt;
      this.yaw = wrap(this.yaw + Math.max(-step, Math.min(step, dyaw)));
      this.pitch += Math.max(-step, Math.min(step, tp - this.pitch));
      this.seenT -= dt;
      // 이동: 옆걸음 + 거리 맞추기
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafe = Math.random() < 0.5 ? -1 : 1; this.strafeT = 0.6 + Math.random() * 0.9; }
      const fx = dx / (dist || 1), fz = dz / (dist || 1);
      const prefer = this.weapon === 'shotgun' ? 5 : this.weapon === 'sniper' ? 28 : this.weapon === 'smg' ? 10 : 16;
      const approach = dist > prefer + 3 ? 1 : dist < prefer - 3 ? -0.6 : 0;
      moveX = fx * approach - fz * this.strafe * 0.8;
      moveZ = fz * approach + fx * this.strafe * 0.8;
      want *= this.weapon === 'sniper' ? 0.6 : 0.85;
      // 사격
      this.shotT -= dt;
      if (this.reloadT > 0) {
        this.reloadT -= dt;
        if (this.reloadT <= 0) this.mag = w.mag;
      } else if (this.mag <= 0) this.reloadT = w.reload;
      else if (this.seenT <= 0 && Math.abs(dyaw) < 0.12 && this.shotT <= 0) {
        if (this.restT > 0) this.restT -= dt;
        else {
          ctx.fire(this, this.yaw, this.pitch);
          this.mag--;
          this.shotT = 60 / w.rpm * (w.auto ? 1 : 1.25);
          if (w.auto) {
            this.burstT += this.shotT;
            if (this.burstT > D.burst) { this.burstT = 0; this.restT = 0.25 + Math.random() * 0.35; }
          }
        }
      }
      this.path = [];
    } else {
      if (this.restT > 0) this.restT -= dt;
      this.pitch *= 0.9;
      if (this.mag < w.mag * 0.5 && this.reloadT <= 0) this.reloadT = w.reload;
      if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.mag = w.mag; }
      if (this.hurtBy && ctx.now - this.lastHurt < 1.5) {
        const src = ctx.targets(this).find(c => c.id === this.hurtBy);
        if (src) this.yaw = wrap(this.yaw + Math.max(-4 * dt, Math.min(4 * dt, wrap(Math.atan2(-(src.pos.x - p.x), -(src.pos.z - p.z)) - this.yaw))));
      }
      if (!this.path.length) this.path = navPath(ctx.nav, p.x, p.z, Math.floor(Math.random() * ctx.nav.length));
      const n = this.path[0];
      if (n) {
        const dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz);
        if (d < 1.2) this.path.shift();
        else {
          moveX = dx / d; moveZ = dz / d;
          if (!(this.hurtBy && ctx.now - this.lastHurt < 1.5)) {
            const ty = Math.atan2(-dx, -dz);
            this.yaw = wrap(this.yaw + Math.max(-5 * dt, Math.min(5 * dt, wrap(ty - this.yaw))));
          }
        }
      }
    }

    // 물리
    const b = this.body;
    const ml = Math.hypot(moveX, moveZ);
    const tx = ml > 0 ? moveX / Math.max(1, ml) * want : 0, tz = ml > 0 ? moveZ / Math.max(1, ml) * want : 0;
    const k = Math.min(1, dt * (b.onGround ? 10 : 2));
    b.vel.x += (tx - b.vel.x) * k; b.vel.z += (tz - b.vel.z) * k;
    b.vel.y -= GRAVITY * dt;
    b.wasGround = b.onGround;
    ctx.world.move(b, dt);
    if (p.y < -5) ctx.spawn(this);
    this.speed = Math.hypot(b.vel.x, b.vel.z);

    // 끼임 확인
    this.stuck.t += dt;
    if (this.stuck.t > 1.2) {
      const moved = Math.hypot(p.x - this.stuck.x, p.z - this.stuck.z);
      if (moved < 0.4 && ml > 0.3) {
        this.path = [];
        if (b.onGround) b.vel.y = 7.4;
        this.strafe *= -1;
      }
      this.stuck.t = 0; this.stuck.x = p.x; this.stuck.z = p.z;
    }
  }
}
