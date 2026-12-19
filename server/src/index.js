// UT Knoxville Simulator multiplayer relay.
// One Durable Object ("campus") holds every player's WebSocket and passes
// position updates to everyone else. Uses the WebSocket Hibernation API, so it
// costs nothing while nobody is playing.

const MAX_PLAYERS = 60;
const MAX_MSGS_PER_SEC = 20;

const cleanName = (n) => {
  n = String(n || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
  return n || 'Vol';
};
const cleanLook = (l) => (Array.isArray(l) ? l.slice(0, 9).map((v) => Math.max(0, Math.min(15, v | 0))) : []);
const num = (v, lim) => {
  v = Number(v);
  return Number.isFinite(v) ? Math.max(-lim, Math.min(lim, Math.round(v * 100) / 100)) : 0;
};

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
  }

  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('UTK multiplayer server', { status: 200 });
    if (this.ctx.getWebSockets().length >= MAX_PLAYERS) return new Response('Server full', { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id: crypto.randomUUID().slice(0, 8), n: '', l: [], p: null, ready: false, t: 0, k: 0 });
    return new Response(null, { status: 101, webSocket: client });
  }

  send(ws, obj) {
    try { ws.send(JSON.stringify(obj)); } catch (e) {}
  }

  broadcast(from, obj) {
    const s = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === from) continue;
      const a = ws.deserializeAttachment();
      if (!a || !a.ready) continue;
      try { ws.send(s); } catch (e) {}
    }
  }

  webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > 600) return;
    const a = ws.deserializeAttachment();
    const now = Date.now();
    if (now - a.t < 1000) { if (++a.k > MAX_MSGS_PER_SEC) return; } else { a.t = now; a.k = 0; }
    let m;
    try { m = JSON.parse(msg); } catch (e) { return; }
    if (m.t === 'hi') {
      const first = !a.ready;
      a.n = cleanName(m.n); a.l = cleanLook(m.l); a.ready = true;
      ws.serializeAttachment(a);
      if (first) {
        const all = [];
        for (const o of this.ctx.getWebSockets()) {
          if (o === ws) continue;
          const b = o.deserializeAttachment();
          if (b && b.ready) all.push({ id: b.id, n: b.n, l: b.l, p: b.p });
        }
        this.send(ws, { t: 'welcome', id: a.id, all });
      }
      this.broadcast(ws, { t: 'j', id: a.id, n: a.n, l: a.l, p: a.p });
    } else if (m.t === 'p' && a.ready && Array.isArray(m.p)) {
      const q = m.p;
      a.p = [num(q[0], 5000), num(q[1], 5000), num(q[2], 1000), num(q[3], 10), q[4] ? 1 : 0, num(q[5], 30)];
      ws.serializeAttachment(a);
      this.broadcast(ws, { t: 'p', id: a.id, p: a.p });
    }
    else ws.serializeAttachment(a);
  }

  webSocketClose(ws) { this.leave(ws); }
  webSocketError(ws) { this.leave(ws); }
  leave(ws) {
    const a = ws.deserializeAttachment();
    if (a && a.ready) this.broadcast(ws, { t: 'q', id: a.id });
    try { ws.close(1000, 'bye'); } catch (e) {}
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') return env.ROOM.get(env.ROOM.idFromName('campus')).fetch(req);
    return new Response('UTK multiplayer server is running. Connect to /ws', { status: 200 });
  },
};
