// 소리는 모두 브라우저 안에서 합성합니다 (소리 파일 없음)
let ctx = null, master = null, noiseBuf = null;
export const audio = { volume: 0.7 };

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = audio.volume;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
}

export function setVolume(v) {
  audio.volume = v;
  if (master) master.gain.value = v;
}

function out(vol, pan) {
  const g = ctx.createGain();
  g.gain.value = vol;
  if (ctx.createStereoPanner && pan) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p); p.connect(master);
  } else g.connect(master);
  return g;
}

function noise(dest, t, len, freq, type = 'lowpass', q = 0.8) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(1, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, Math.random() * 0.2); s.stop(t + len + 0.02);
}

function tone(dest, t, f0, f1, len, type = 'sine', vol = 1) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + len + 0.02);
}

// 총소리. far: 0(가까움)~1(멀다)
export function playShot(s, vol = 1, pan = 0, far = 0) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const d = out(s.vol * vol, pan);
  if (s.body === 0) { noise(d, t, 0.09, 2500, 'bandpass', 2); return; }
  noise(d, t, s.len * (1 + far), s.freq * (1 - far * 0.6));
  tone(d, t, s.body * 2, s.body * 0.5, s.len * 0.8, 'triangle', 0.9);
  if (far < 0.5) noise(d, t, 0.03, 6000, 'highpass');
}

export function playSfx(kind, vol = 1, pan = 0) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const d = out(vol, pan);
  switch (kind) {
    case 'hit': tone(d, t, 1800, 1700, 0.05, 'square', 0.18); break;
    case 'head': tone(d, t, 2400, 2300, 0.07, 'square', 0.2); tone(d, t + 0.03, 3200, 3100, 0.05, 'square', 0.12); break;
    case 'kill': tone(d, t, 880, 880, 0.12, 'triangle', 0.5); tone(d, t + 0.09, 1320, 1320, 0.2, 'triangle', 0.5); break;
    case 'hurt': noise(d, t, 0.15, 400); tone(d, t, 160, 80, 0.15, 'sine', 0.6); break;
    case 'reload': noise(d, t, 0.04, 3000, 'bandpass', 3); noise(d, t + 0.18, 0.05, 2000, 'bandpass', 3); break;
    case 'reloadEnd': noise(d, t, 0.05, 1500, 'bandpass', 4); tone(d, t, 600, 400, 0.05, 'square', 0.15); break;
    case 'empty': tone(d, t, 1200, 1100, 0.03, 'square', 0.15); break;
    case 'switch': noise(d, t, 0.05, 2500, 'bandpass', 2); break;
    case 'step': noise(d, t, 0.06, 500, 'lowpass', 1); break;
    case 'jump': noise(d, t, 0.08, 700); break;
    case 'land': noise(d, t, 0.1, 350); break;
    case 'impact': noise(d, t, 0.04, 2000, 'bandpass', 1.5); break;
    case 'swing': noise(d, t, 0.12, 1500, 'bandpass', 1.2); break;
    case 'spawn': tone(d, t, 440, 660, 0.18, 'sine', 0.3); break;
    case 'death': tone(d, t, 300, 60, 0.6, 'sawtooth', 0.25); break;
    case 'end': tone(d, t, 523, 523, 0.2, 'triangle', 0.4); tone(d, t + 0.2, 659, 659, 0.2, 'triangle', 0.4); tone(d, t + 0.4, 784, 784, 0.4, 'triangle', 0.4); break;
  }
}
