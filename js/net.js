// 친구와 연결: Claude 아티팩트의 실시간 방(room) 기능을 씁니다.
// 그 기능이 없는 곳(로컬 시험)에서는 같은 브라우저의 탭끼리 BroadcastChannel로 연결합니다.
let roomApiPromise = null;

export function roomApi() {
  if (roomApiPromise) return roomApiPromise;
  roomApiPromise = (async () => {
    if (window.claude && typeof window.claude.use === 'function') {
      try {
        const r = await window.claude.use('room');
        return r ? { kind: 'claude', api: r } : null;
      } catch (e) { return null; }
    }
    if (typeof BroadcastChannel !== 'undefined' && /[?&]local=1/.test(location.search)) return { kind: 'local' };
    return null;
  })();
  return roomApiPromise;
}

// 공통 모양: { me, peers() -> [{peer, presence, isMe}], set(patch), leave() }
export async function joinRoom(name) {
  const r = await roomApi();
  if (!r) throw new Error('unavailable');
  if (r.kind === 'claude') return claudeRoom(await r.api.join(name));
  return localRoom(name);
}

export async function lobbyRoom() {
  const r = await roomApi();
  if (!r) return null;
  if (r.kind === 'claude') return claudeRoom(r.api);
  return localRoom('lobby');
}

function claudeRoom(room) {
  let me = null;
  const findMe = () => { for (const p of room.peers()) if (p.sameTab) me = p.peer; };
  const unsub = room.onPeers(() => findMe(), () => {});
  return {
    get me() { if (!me) findMe(); return me; },
    peers: () => room.peers(),
    set: (patch) => { room.presence(patch).catch(() => {}); },
    connected: () => room.connected(),
    leave: () => { unsub(); if (room.leave) room.leave().catch(() => {}); },
  };
}

function localRoom(name) {
  const ch = new BroadcastChannel('bf-' + name);
  const me = 'L' + Math.random().toString(36).slice(2, 10);
  let mine = {};
  const others = new Map();
  let snapshot = [], dirty = true, last = 0;
  ch.onmessage = (e) => {
    const m = e.data;
    if (m.bye) { others.delete(m.peer); dirty = true; return; }
    const o = others.get(m.peer);
    others.set(m.peer, { peer: m.peer, presence: o && JSON.stringify(o.presence) === m.json ? o.presence : JSON.parse(m.json), isMe: false, sameTab: false, seen: Date.now() });
    dirty = true;
  };
  let closed = false;
  const send = () => { if (!closed) ch.postMessage({ peer: me, json: JSON.stringify(mine) }); };
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of others) if (now - v.seen > 3000) { others.delete(k); dirty = true; }
    if (now - last > 500) { send(); last = now; }
  }, 100);
  let pending = false;
  return {
    me,
    peers: () => {
      if (dirty) {
        snapshot = [{ peer: me, presence: mine, isMe: true, sameTab: true }, ...[...others.values()].map(v => ({ peer: v.peer, presence: v.presence, isMe: false, sameTab: false }))];
        dirty = false;
      }
      return snapshot;
    },
    set: (patch) => {
      mine = { ...mine, ...patch };
      for (const k in patch) if (patch[k] === null) delete mine[k];
      dirty = true;
      if (!pending) { pending = true; setTimeout(() => { pending = false; send(); last = Date.now(); }, 33); }
    },
    connected: () => true,
    leave: () => { if (closed) return; clearInterval(timer); ch.postMessage({ peer: me, bye: 1 }); closed = true; ch.close(); },
  };
}
