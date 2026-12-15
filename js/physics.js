// 상자(AABB)로만 이루어진 간단한 물리: 이동 충돌, 계단 오르기, 광선 판정
export const GRAVITY = 22;
export const STEP = 0.55;

export class World {
  constructor(boxes) {
    this.boxes = boxes; // {min:[x,y,z], max:[x,y,z]}
  }

  overlaps(minx, miny, minz, maxx, maxy, maxz) {
    for (const b of this.boxes) {
      if (minx < b.max[0] && maxx > b.min[0] && miny < b.max[1] && maxy > b.min[1] && minz < b.max[2] && maxz > b.min[2]) return b;
    }
    return null;
  }

  bodyHit(p, r, h) {
    return this.overlaps(p.x - r, p.y, p.z - r, p.x + r, p.y + h, p.z + r);
  }

  // body: {pos, vel, r, h, onGround}
  move(body, dt) {
    const dist = Math.hypot(body.vel.x, body.vel.y, body.vel.z) * dt;
    const n = Math.max(1, Math.ceil(dist / 0.25));
    const sdt = dt / n;
    body.onGround = false;
    for (let i = 0; i < n; i++) {
      this.axis(body, 0, body.vel.x * sdt);
      this.axis(body, 2, body.vel.z * sdt);
      this.axis(body, 1, body.vel.y * sdt);
    }
  }

  axis(body, ax, d) {
    if (d === 0) return;
    const p = body.pos, r = body.r, h = body.h;
    const key = ax === 0 ? 'x' : ax === 1 ? 'y' : 'z';
    p[key] += d;
    let b = this.bodyHit(p, r, h);
    let guard = 0;
    while (b && guard++ < 6) {
      if (ax !== 1) {
        // 계단 오르기
        const rise = b.max[1] - p.y;
        if (rise > 0 && rise <= STEP && (body.onGround || body.wasGround)) {
          const oldY = p.y;
          p.y = b.max[1] + 0.001;
          if (!this.bodyHit(p, r, h)) { body.stepped = true; return; }
          p.y = oldY;
        }
        p[key] = d > 0 ? b.min[ax] - r - 0.001 : b.max[ax] + r + 0.001;
        if (ax === 0) body.vel.x = 0; else body.vel.z = 0;
      } else {
        if (d < 0) { p.y = b.max[1] + 0.0005; body.onGround = true; }
        else p.y = b.min[1] - h - 0.001;
        body.vel.y = 0;
      }
      b = this.bodyHit(p, r, h);
    }
  }

  // 광선 vs 상자. 가장 가까운 거리 반환
  raycast(o, d, maxDist) {
    let best = maxDist, normal = null;
    for (const b of this.boxes) {
      const t = rayBox(o, d, b.min, b.max, best);
      if (t !== null && t < best) { best = t; normal = b; }
    }
    return { dist: best, hit: normal !== null, box: normal };
  }

  visible(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.01) return true;
    const r = this.raycast(a, { x: dx / len, y: dy / len, z: dz / len }, len);
    return !r.hit;
  }
}

export function rayBox(o, d, mn, mx, maxT) {
  let tmin = 0, tmax = maxT;
  const os = [o.x, o.y, o.z], ds = [d.x, d.y, d.z];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ds[i]) < 1e-9) {
      if (os[i] < mn[i] || os[i] > mx[i]) return null;
    } else {
      const inv = 1 / ds[i];
      let t1 = (mn[i] - os[i]) * inv, t2 = (mx[i] - os[i]) * inv;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}

// 캐릭터 피격 상자: 머리와 몸통
export function hitboxes(x, y, z, crouch) {
  const r = 0.32, top = crouch ? 1.3 : 1.82, neck = top - 0.42;
  return {
    head: { min: [x - 0.22, y + neck, z - 0.22], max: [x + 0.22, y + top, z + 0.22] },
    body: { min: [x - r, y, z - r], max: [x + r, y + neck, z + r] },
  };
}
