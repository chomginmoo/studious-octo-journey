// 경기장 "항만 창고" : 상자 목록으로 정의하고, 같은 목록을 충돌과 화면에 함께 씁니다.
import { World } from './physics.js';

const MATS = {
  floor: { color: 0x9a958c, tex: 'concrete', scale: 4 },
  wall: { color: 0xb9b2a5, tex: 'panel', scale: 3 },
  roof: { color: 0x6e6a64, tex: 'concrete', scale: 3 },
  tower: { color: 0xc8c0b0, tex: 'concrete', scale: 2 },
  step: { color: 0x8d8a84, tex: 'concrete', scale: 1 },
  steel: { color: 0x4d5560, tex: 'plate', scale: 1.5 },
  crate: { color: 0xb88a4a, tex: 'crate', scale: 1.2 },
  cover: { color: 0x7f8b73, tex: 'concrete', scale: 1.5 },
  orange: { color: 0xd8692e, tex: 'ribs', scale: 2.6 },
  teal: { color: 0x2c8c87, tex: 'ribs', scale: 2.6 },
  blue: { color: 0x3a62a8, tex: 'ribs', scale: 2.6 },
  red: { color: 0xa83a35, tex: 'ribs', scale: 2.6 },
  house: { color: 0xd9cdb5, tex: 'brick', scale: 2 },
};

const boxes = [];
// x,z는 중심, y는 바닥 높이
function B(x, y, z, w, h, d, mat) {
  boxes.push({ min: [x - w / 2, y, z - d / 2], max: [x + w / 2, y + h, z + d / 2], mat });
}

function buildLayout() {
  boxes.length = 0;
  B(0, -1, 0, 74, 1, 74, 'floor');
  // 외벽
  B(0, 0, -35.5, 72, 7, 1, 'wall'); B(0, 0, 35.5, 72, 7, 1, 'wall');
  B(-35.5, 0, 0, 1, 7, 72, 'wall'); B(35.5, 0, 0, 1, 7, 72, 'wall');

  // 가운데 탑 (위 3.5m)
  B(0, 3, 0, 10, 0.5, 10, 'tower');
  for (const sx of [-4.4, 4.4]) for (const sz of [-4.4, 4.4]) B(sx, 0, sz, 0.9, 3, 0.9, 'tower');
  for (let i = 0; i < 7; i++) {
    const top = 0.5 * (i + 1);
    const zn = -5 - 0.7 * (6 - i) - 0.35; // 북쪽 계단
    B(0, 0, zn, 3, top, 0.7, 'step');
    B(0, 0, -zn, 3, top, 0.7, 'step'); // 남쪽 계단
  }
  B(-4.8, 3.5, 0, 0.4, 1.1, 10, 'cover'); B(4.8, 3.5, 0, 0.4, 1.1, 10, 'cover');
  for (const sz of [-4.8, 4.8]) { B(-3.25, 3.5, sz, 3.5, 1.1, 0.4, 'cover'); B(3.25, 3.5, sz, 3.5, 1.1, 0.4, 'cover'); }

  // 컨테이너
  B(-20, 0, -21, 6, 2.6, 2.5, 'orange');
  B(20, 0, 21, 6, 2.6, 2.5, 'teal');
  B(-22, 0, 14, 2.5, 2.6, 6, 'blue');
  B(22, 0, -14, 2.5, 2.6, 6, 'red');
  B(9, 0, -26, 6, 2.6, 2.5, 'teal');
  B(-9, 0, 26, 6, 2.6, 2.5, 'orange');
  B(-27, 0, -16, 2.5, 2.6, 6, 'red'); B(-27, 2.6, -16, 2.5, 2.6, 6, 'blue');
  B(27, 0, 13, 2.5, 2.6, 6, 'orange');
  // 컨테이너 위로 오르는 상자 계단
  B(-18.4, 0, -23.1, 1.2, 0.9, 1.2, 'crate'); B(-17.2, 0, -23.1, 1.2, 1.8, 1.2, 'crate');

  // 상자 무더기
  const crates = [[11, 8], [12.2, 8], [11, 9.2], [-11, -8], [-12.2, -8], [-11, -9.2], [-10, 11], [10, -11],
    [-15, 22], [15, -22], [-3, 20], [3, -20], [24, 2], [-21, -4]];
  crates.forEach(([x, z]) => B(x, 0, z, 1.2, 1.2, 1.2, 'crate'));
  [[11, 8], [-11, -8], [24, 2], [-21, -4]].forEach(([x, z]) => B(x, 1.2, z, 1.2, 1.2, 1.2, 'crate'));

  // 낮은 엄폐벽
  B(0, 0, -16, 5, 1.1, 0.5, 'cover'); B(0, 0, 16, 5, 1.1, 0.5, 'cover');
  B(-16, 0, 0, 0.5, 1.1, 5, 'cover'); B(16, 0, 0, 0.5, 1.1, 5, 'cover');
  B(-8, 0, -30, 0.5, 1.1, 5, 'cover'); B(8, 0, 30, 0.5, 1.1, 5, 'cover');

  // 동쪽 벽 통로 (위 3.5m)
  B(32.5, 3, 0, 3, 0.5, 40, 'steel');
  for (let z = -18; z <= 18; z += 9) B(31.3, 0, z, 0.4, 3, 0.4, 'steel');
  B(30.9, 3.5, -1.5, 0.15, 1.0, 37, 'steel');
  for (let i = 0; i < 7; i++) {
    const top = 0.5 * (i + 1);
    B(32.5, 0, 20 + 0.7 * (6 - i) + 0.35, 3, top, 0.7, 'step');
  }

  // 서쪽 건물
  const hx0 = -35, hx1 = -24, hz0 = -3, hz1 = 9, H = 3.2, T = 0.4;
  B((hx0 + hx1) / 2, H, (hz0 + hz1) / 2, hx1 - hx0, 0.3, hz1 - hz0, 'roof');
  // 동쪽 벽: 가운데 문
  B(hx1 - T / 2, 0, hz0 + 2.5, T, H, 5, 'house');
  B(hx1 - T / 2, 0, hz1 - 2.5, T, H, 5, 'house');
  B(hx1 - T / 2, 2.4, 3, T, H - 2.4, 2, 'house');
  // 북쪽 벽: 문
  B(hx0 + 3, 0, hz0 + T / 2, 6, H, T, 'house');
  B(hx1 - 1.25, 0, hz0 + T / 2, 2.5, H, T, 'house');
  B(hx0 + 7.25, 2.4, hz0 + T / 2, 2.5, H - 2.4, T, 'house');
  // 남쪽 벽: 창문
  B((hx0 + hx1) / 2, 0, hz1 - T / 2, hx1 - hx0, 1.1, T, 'house');
  B((hx0 + hx1) / 2, 2.1, hz1 - T / 2, hx1 - hx0, H - 2.1, T, 'house');
  B(hx0 + 1, 1.1, hz1 - T / 2, 2, 1, T, 'house'); B(hx1 - 1, 1.1, hz1 - T / 2, 2, 1, T, 'house');
  B((hx0 + hx1) / 2, 1.1, hz1 - T / 2, 1.5, 1, T, 'house');
  B(-29, 0, 3, 1.2, 1.2, 1.2, 'crate');
}

export const SPAWNS = [
  [-30, -30], [30, -30], [-30, 30], [30, 30], [0, -31], [0, 31], [-31, 22], [29, -22],
  [-14, -14], [14, 14], [-14, 14], [14, -14], [-32, 5], [26, 6], [6, 24], [-6, -24],
];

function texture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const rnd = mulberry(kind.length * 977);
  g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, 128, 128);
  const speck = (n, a) => { for (let i = 0; i < n; i++) { const v = 200 + rnd() * 55 | 0; g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(rnd() * 128, rnd() * 128, 2, 2); } };
  if (kind === 'concrete') {
    speck(900, 0.5);
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; g.strokeRect(1, 1, 126, 126);
  } else if (kind === 'panel') {
    speck(500, 0.4);
    g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(0, 0, 128, 3); g.fillRect(0, 62, 128, 2);
    g.fillRect(0, 0, 3, 128);
  } else if (kind === 'plate') {
    g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(255,255,255,0.4)';
    for (let y = 8; y < 128; y += 16) for (let x = (y / 16 % 2) * 8; x < 128; x += 16) g.fillRect(x, y, 6, 2);
  } else if (kind === 'crate') {
    g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < 128; y += 21) g.fillRect(0, y, 128, 2);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 10; g.strokeRect(5, 5, 118, 118);
    g.lineWidth = 9; g.beginPath(); g.moveTo(8, 8); g.lineTo(120, 120); g.stroke();
  } else if (kind === 'ribs') {
    for (let x = 0; x < 128; x += 16) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x, 0, 5, 128); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x + 6, 0, 3, 128); }
    speck(200, 0.4);
  } else if (kind === 'brick') {
    g.fillStyle = 'rgba(0,0,0,0.15)';
    for (let r = 0; r < 8; r++) { g.fillRect(0, r * 16, 128, 2); for (let x = (r % 2) * 16; x < 128; x += 32) g.fillRect(x, r * 16, 2, 16); }
    speck(300, 0.3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function scaledBox(w, h, d, s) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i;
    uv.setXY(k, uv.getX(k) * dims[f][0] / s, uv.getY(k) * dims[f][1] / s);
  }
  return g;
}

function merge(geos) {
  let nv = 0, ni = 0;
  for (const g of geos) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  let v = 0, i = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, v * 3); nor.set(g.attributes.normal.array, v * 3); uv.set(g.attributes.uv.array, v * 2);
    const gi = g.index.array;
    for (let k = 0; k < gi.length; k++) idx[i + k] = gi[k] + v;
    v += g.attributes.position.count; i += gi.length;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

export function buildMap(scene) {
  buildLayout();
  // 같은 재질끼리 하나로 합쳐서 그리기 횟수를 줄입니다 (크롬북 성능)
  const texCache = {}, groups = {};
  for (const b of boxes) {
    const m = MATS[b.mat];
    const w = b.max[0] - b.min[0], h = b.max[1] - b.min[1], d = b.max[2] - b.min[2];
    const g = scaledBox(w, h, d, m.scale);
    g.translate((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
    (groups[b.mat] ||= []).push(g);
  }
  for (const key in groups) {
    const m = MATS[key];
    texCache[m.tex] ||= texture(m.tex);
    const mesh = new THREE.Mesh(merge(groups[key]), new THREE.MeshLambertMaterial({ color: m.color, map: texCache[m.tex] }));
    mesh.castShadow = key !== 'floor';
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }
  // 바닥 선(주차 구획 같은 노란 줄)
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xd9b23a });
  for (const [x, z, w, d] of [[0, -10, 20, 0.15], [0, 10, 20, 0.15], [-10, 0, 0.15, 20], [10, 0, 0.15, 20]]) {
    const l = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat);
    l.rotation.x = -Math.PI / 2; l.position.set(x, 0.01, z); scene.add(l);
  }
  const world = new World(boxes.map(b => ({ min: b.min, max: b.max })));
  return { world, nav: buildNav(world) };
}

// 봇 이동용 길찾기 점
function buildNav(world) {
  const pts = [], idx = new Map(), S = 3;
  for (let x = -33; x <= 33; x += S) for (let z = -33; z <= 33; z += S) {
    if (!world.overlaps(x - 0.5, 0.05, z - 0.5, x + 0.5, 1.8, z + 0.5)) { idx.set(x + ',' + z, pts.length); pts.push({ x, z, n: [] }); }
  }
  pts.forEach((p, pi) => {
    for (const [dx, dz] of [[S, 0], [0, S], [S, S], [S, -S]]) {
      const j = idx.get((p.x + dx) + ',' + (p.z + dz));
      if (j === undefined) continue;
      const q = pts[j];
      let ok = true;
      for (let t = 0.25; t < 1; t += 0.25) {
        const x = p.x + dx * t, z = p.z + dz * t;
        if (world.overlaps(x - 0.45, 0.05, z - 0.45, x + 0.45, 1.8, z + 0.45)) { ok = false; break; }
      }
      if (ok) { p.n.push(j); q.n.push(pi); }
    }
  });
  return pts;
}

export function navPath(nav, fromX, fromZ, toIdx) {
  let start = 0, bd = 1e9;
  nav.forEach((p, i) => { const d = (p.x - fromX) ** 2 + (p.z - fromZ) ** 2; if (d < bd) { bd = d; start = i; } });
  const prev = new Int32Array(nav.length).fill(-1);
  prev[start] = start;
  const q = [start];
  while (q.length) {
    const c = q.shift();
    if (c === toIdx) break;
    for (const n of nav[c].n) if (prev[n] < 0) { prev[n] = c; q.push(n); }
  }
  if (prev[toIdx] < 0) return [];
  const path = [];
  for (let c = toIdx; c !== start; c = prev[c]) path.push(nav[c]);
  path.reverse();
  return path;
}
