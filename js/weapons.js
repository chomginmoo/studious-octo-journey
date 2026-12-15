// 무기 데이터. 숫자를 바꾸면 게임에 바로 반영됩니다.
// spread: [허리 사격, 정조준] 퍼짐(라디안), recoil: [위로 튀는 양, 좌우 흔들림]
// range: [데미지 감소 시작 거리, 끝 거리, 끝에서의 배율]
// model: 총 모양 상자 목록 [가로, 세로, 길이, x, y, z, 색 이름] (총구는 -z 방향)
export const WEAPONS = {
  smg: {
    name: 'V-9 기관단총', slot: 1, dmg: 19, head: 1.5, rpm: 850, auto: true,
    mag: 30, reserve: 150, reload: 1.7, spread: [0.032, 0.012], moveSpread: 0.012,
    recoil: [0.011, 0.007], range: [10, 32, 0.55], speed: 1.0, zoom: 1.25,
    sound: { freq: 1500, body: 150, len: 0.07, vol: 0.55 }, desc: '빠른 연사. 가까운 거리에서 강합니다.',
    model: [[0.07, 0.09, 0.32, 0, 0, 0, 'dark'], [0.035, 0.035, 0.16, 0, 0.015, -0.23, 'metal'],
      [0.05, 0.16, 0.06, 0, -0.11, -0.04, 'dark'], [0.045, 0.12, 0.05, 0, -0.08, 0.1, 'grip'],
      [0.05, 0.06, 0.14, 0, -0.01, 0.2, 'grip']],
  },
  rifle: {
    name: 'AR-7 돌격소총', slot: 1, dmg: 26, head: 1.6, rpm: 620, auto: true,
    mag: 30, reserve: 120, reload: 2.1, spread: [0.038, 0.004], moveSpread: 0.03,
    recoil: [0.015, 0.006], range: [28, 65, 0.7], speed: 0.94, zoom: 1.45,
    sound: { freq: 1000, body: 110, len: 0.11, vol: 0.7 }, desc: '어느 거리에서나 무난합니다.',
    model: [[0.07, 0.1, 0.5, 0, 0, 0, 'olive'], [0.04, 0.04, 0.3, 0, 0.01, -0.39, 'metal'],
      [0.05, 0.17, 0.07, 0, -0.12, -0.08, 'dark'], [0.045, 0.12, 0.05, 0, -0.09, 0.12, 'grip'],
      [0.06, 0.1, 0.22, 0, -0.02, 0.33, 'olive'], [0.04, 0.05, 0.14, 0, 0.08, -0.02, 'dark']],
  },
  shotgun: {
    name: 'M3 산탄총', slot: 1, dmg: 13, pellets: 9, head: 1.25, rpm: 72, auto: false,
    mag: 6, reserve: 36, reload: 2.5, spread: [0.085, 0.065], moveSpread: 0.01,
    recoil: [0.06, 0.012], range: [6, 20, 0.25], speed: 0.96, zoom: 1.15,
    sound: { freq: 700, body: 80, len: 0.22, vol: 0.95 }, desc: '근접에서 한두 방. 멀면 약합니다.',
    model: [[0.08, 0.09, 0.42, 0, 0, 0, 'wood'], [0.05, 0.05, 0.4, 0, 0.02, -0.38, 'metal'],
      [0.05, 0.04, 0.2, 0, -0.04, -0.3, 'wood'], [0.045, 0.11, 0.05, 0, -0.09, 0.08, 'grip'],
      [0.065, 0.1, 0.24, 0, -0.03, 0.3, 'wood']],
  },
  sniper: {
    name: 'LR-50 저격총', slot: 1, dmg: 100, head: 2.5, rpm: 46, auto: false,
    mag: 5, reserve: 25, reload: 2.8, spread: [0.11, 0.0006], moveSpread: 0.06,
    recoil: [0.07, 0.01], range: [90, 160, 0.8], speed: 0.88, zoom: 4.2, scope: true,
    sound: { freq: 600, body: 70, len: 0.32, vol: 1.0 }, desc: '정조준하면 한 방. 연사는 느립니다.',
    model: [[0.07, 0.09, 0.6, 0, 0, 0, 'dark'], [0.035, 0.035, 0.45, 0, 0.01, -0.52, 'metal'],
      [0.06, 0.06, 0.24, 0, 0.1, -0.03, 'metal'], [0.045, 0.12, 0.05, 0, -0.09, 0.12, 'grip'],
      [0.06, 0.12, 0.25, 0, -0.03, 0.38, 'dark'], [0.04, 0.12, 0.05, 0, -0.1, -0.12, 'dark']],
  },
  lmg: {
    name: 'K-90 경기관총', slot: 1, dmg: 23, head: 1.4, rpm: 720, auto: true,
    mag: 80, reserve: 160, reload: 4.0, spread: [0.05, 0.014], moveSpread: 0.04,
    recoil: [0.01, 0.009], range: [25, 55, 0.65], speed: 0.82, zoom: 1.3,
    sound: { freq: 900, body: 100, len: 0.12, vol: 0.75 }, desc: '탄창이 크지만 무겁고 장전이 깁니다.',
    model: [[0.09, 0.12, 0.55, 0, 0, 0, 'olive'], [0.05, 0.05, 0.32, 0, 0.01, -0.42, 'metal'],
      [0.12, 0.12, 0.14, 0.02, -0.11, -0.05, 'dark'], [0.045, 0.12, 0.05, 0, -0.1, 0.14, 'grip'],
      [0.07, 0.11, 0.22, 0, -0.02, 0.36, 'olive'], [0.02, 0.12, 0.02, 0, -0.1, -0.5, 'metal']],
  },
  pistol: {
    name: 'P9 권총', slot: 2, dmg: 25, head: 2.0, rpm: 420, auto: false,
    mag: 12, reserve: 72, reload: 1.3, spread: [0.014, 0.005], moveSpread: 0.012,
    recoil: [0.022, 0.006], range: [15, 40, 0.6], speed: 1.04, zoom: 1.15,
    sound: { freq: 1700, body: 170, len: 0.08, vol: 0.5 }, desc: '보조 무기. 빨리 꺼낼 수 있습니다.',
    model: [[0.05, 0.06, 0.2, 0, 0, 0, 'dark'], [0.045, 0.12, 0.06, 0, -0.08, 0.06, 'grip']],
  },
  knife: {
    name: '전투 칼', slot: 3, melee: true, dmg: 55, head: 1, rpm: 120, auto: true,
    mag: 0, reserve: 0, reload: 0, spread: [0, 0], moveSpread: 0, recoil: [0, 0],
    range: [2.3, 2.3, 1], speed: 1.1, zoom: 1,
    sound: { freq: 3000, body: 0, len: 0.08, vol: 0.3 }, desc: '근접 무기. 뒤에서 찌르면 두 배.',
    model: [[0.02, 0.04, 0.22, 0, 0, -0.08, 'metal'], [0.03, 0.05, 0.12, 0, -0.005, 0.08, 'grip']],
  },
};

export const PRIMARIES = ['rifle', 'smg', 'shotgun', 'sniper', 'lmg'];
export const GUN_COLORS = { dark: 0x2b2f36, metal: 0x6c737d, grip: 0x1b1d21, olive: 0x5a6142, wood: 0x8a5a33 };

// 거리에 따른 데미지
export function falloff(w, dist) {
  const [a, b, m] = w.range;
  if (dist <= a) return 1;
  if (dist >= b) return m;
  return 1 + (m - 1) * (dist - a) / (b - a);
}
