// 상자로 만든 캐릭터와 총 모델
import { WEAPONS, GUN_COLORS } from './weapons.js';

const gunMatCache = {};
function gunMat(key) {
  return gunMatCache[key] ||= new THREE.MeshLambertMaterial({ color: GUN_COLORS[key] });
}

export function makeGun(id) {
  const g = new THREE.Group();
  for (const [w, h, d, x, y, z, c] of WEAPONS[id].model) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gunMat(c));
    m.position.set(x, y, z);
    g.add(m);
  }
  // 총구 위치
  let front = 0;
  for (const p of WEAPONS[id].model) front = Math.min(front, p[5] - p[2] / 2);
  g.userData.muzzle = new THREE.Vector3(0, 0.01, front - 0.02);
  return g;
}

const skin = new THREE.MeshLambertMaterial({ color: 0xe0b48f });
const boots = new THREE.MeshLambertMaterial({ color: 0x2a2a2e });
const visor = new THREE.MeshLambertMaterial({ color: 0x1d2a33 });

function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// 위치는 발 기준, 앞쪽은 -z
export function makeCharacter(color) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const suit = new THREE.MeshLambertMaterial({ color });
  const dark = new THREE.MeshLambertMaterial({ color: new THREE.Color(color).multiplyScalar(0.55) });

  const hips = new THREE.Group(); hips.position.y = 0.85; body.add(hips);
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(0.12 * s, 0, 0);
    leg.add(box(0.2, 0.75, 0.24, dark, 0, -0.38, 0));
    leg.add(box(0.22, 0.12, 0.3, boots, 0, -0.79, -0.03));
    hips.add(leg); legs.push(leg);
  }
  const torso = new THREE.Group(); torso.position.y = 0.85; body.add(torso);
  torso.add(box(0.5, 0.58, 0.3, suit, 0, 0.3, 0));
  torso.add(box(0.52, 0.12, 0.32, dark, 0, 0.04, 0));
  const head = new THREE.Group(); head.position.y = 0.62; torso.add(head);
  head.add(box(0.36, 0.36, 0.36, skin, 0, 0.18, 0));
  head.add(box(0.4, 0.14, 0.4, suit, 0, 0.36, 0));
  head.add(box(0.3, 0.09, 0.05, visor, 0, 0.2, -0.18));
  const arms = new THREE.Group(); arms.position.y = 0.52; torso.add(arms);
  arms.add(box(0.14, 0.14, 0.42, suit, 0.27, -0.06, -0.18));
  arms.add(box(0.14, 0.14, 0.42, suit, -0.2, -0.08, -0.26));
  const gunHolder = new THREE.Group(); gunHolder.position.set(0.05, -0.05, -0.42); arms.add(gunHolder);

  const tag = makeTag();
  tag.position.y = 2.15;
  root.add(tag);

  root.userData = { body, legs, torso, head, arms, gunHolder, gunId: null, tag, suit, dark, walk: 0, fall: 0 };
  return root;
}

export function setCharacterGun(ch, id) {
  const u = ch.userData;
  if (u.gunId === id) return;
  u.gunId = id;
  u.gunHolder.clear();
  if (!id) return;
  const g = makeGun(id);
  g.scale.setScalar(1.3);
  u.gunHolder.add(g);
}

export function setCharacterColor(ch, color) {
  const u = ch.userData;
  if (u.color === color) return;
  u.color = color;
  u.suit.color.set(color);
  u.dark.color.set(color).multiplyScalar(0.55);
}

// 걷기·조준·쓰러짐 애니메이션
export function animateCharacter(ch, dt, speed, pitch, crouch, alive) {
  const u = ch.userData;
  u.walk += dt * speed * 2.2;
  const sw = Math.sin(u.walk) * Math.min(1, speed / 4) * 0.7;
  u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw;
  u.arms.rotation.x = -pitch;
  u.head.rotation.x = -pitch * 0.6;
  const cy = crouch ? -0.38 : 0;
  u.body.position.y += (cy - u.body.position.y) * Math.min(1, dt * 12);
  u.legs.forEach(l => { l.scale.y = crouch ? 0.6 : 1; });
  u.fall = alive ? 0 : Math.min(1, u.fall + dt * 3);
  u.body.rotation.x = u.fall * -Math.PI / 2 * 0.98;
  u.body.position.z = u.fall * 0.9;
  u.tag.visible = alive;
}

function makeTag() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(1.6, 0.4, 1);
  s.userData = { c, tex, text: null };
  return s;
}

export function setTag(ch, text, color) {
  const s = ch.userData.tag;
  const key = text + color;
  if (s.userData.text === key) return;
  s.userData.text = key;
  const g = s.userData.c.getContext('2d');
  g.clearRect(0, 0, 256, 64);
  g.font = '600 30px "Inter Tight", "Noto Sans KR", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(text, 128, 32);
  g.fillStyle = color; g.fillText(text, 128, 32);
  s.userData.tex.needsUpdate = true;
}
