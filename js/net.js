/* Featherfield networking. The host's browser runs the game; other players
   connect to it peer-to-peer through PeerJS, so no game server is needed.
   Add ?transport=local to the URL to use BroadcastChannel instead
   (same browser, several tabs) for offline testing. */
(function (root) {
  'use strict';
  const PREFIX = 'featherfield-v1-';
  const params = new URLSearchParams(root.location ? root.location.search : '');
  const LOCAL = params.get('transport') === 'local';

  function peerOptions() {
    const o = { debug: 1 };
    if (params.get('peerhost')) { // optional self-hosted PeerServer
      o.host = params.get('peerhost');
      o.port = +params.get('peerport') || 9000;
      o.path = params.get('peerpath') || '/';
      o.secure = params.get('peersecure') === '1';
    }
    return o;
  }

  function friendlyError(err) {
    const t = err && err.type;
    if (t === 'peer-unavailable') return 'No room with that code is open. Check the code, or ask the host to reopen the room.';
    if (t === 'unavailable-id') return 'That room code is already in use.';
    if (t === 'browser-incompatible') return 'This browser does not support online play. Try a recent Chrome, Edge, Firefox or Safari.';
    if (t === 'network' || t === 'socket-error' || t === 'server-error' || t === 'socket-closed') return 'Cannot reach the matchmaking server. Check your internet connection.';
    if (t === 'no-peerjs') return 'The networking library did not load. Check your internet connection and reload the page.';
    return (err && err.message) || 'Connection problem.';
  }

  // ---------- PeerJS ----------
  function hostPeer(code, h) {
    if (!root.Peer) { setTimeout(() => h.onError({ type: 'no-peerjs' }), 0); return { send() {}, close() {} }; }
    const peer = new root.Peer(PREFIX + code, peerOptions());
    const conns = new Map();
    let n = 0, closed = false;
    peer.on('open', () => h.onReady());
    peer.on('connection', conn => {
      const cid = 'c' + (++n);
      conn.on('open', () => { conns.set(cid, conn); h.onConnect(cid); });
      conn.on('data', d => { if (conns.has(cid)) h.onData(cid, d); });
      const drop = () => { if (conns.delete(cid)) h.onClose(cid); };
      conn.on('close', drop);
      conn.on('error', drop);
      conn.on('iceStateChanged', st => { if (params.get('debug')) console.log('[ff] host ice', cid, st); if (st === 'failed' || st === 'closed') drop(); });
    });
    peer.on('disconnected', () => { if (!closed) setTimeout(() => { try { if (!peer.destroyed) peer.reconnect(); } catch (e) { /* ignore */ } }, 1500); });
    peer.on('error', err => h.onError(err));
    return {
      send(cid, msg) { const c = conns.get(cid); if (c && c.open) c.send(msg); },
      drop(cid) { const c = conns.get(cid); if (c) { conns.delete(cid); try { c.close(); } catch (e) { /* ignore */ } } },
      close() { closed = true; try { peer.destroy(); } catch (e) { /* ignore */ } }
    };
  }

  function joinPeer(code, h) {
    if (!root.Peer) { setTimeout(() => h.onError({ type: 'no-peerjs' }), 0); return { send() {}, close() {} }; }
    const peer = new root.Peer(peerOptions());
    let conn = null, closed = false, opened = false;
    const timer = setTimeout(() => { if (!opened && !closed) h.onError({ type: 'timeout', message: 'Could not reach the host. They may be offline, or a firewall is blocking the connection.' }); }, 20000);
    peer.on('open', () => {
      // 'binary' serialization chunks large messages; 'json' fails above about 16 KB.
      conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'binary' });
      conn.on('open', () => { opened = true; clearTimeout(timer); h.onOpen(); });
      conn.on('data', d => h.onData(d));
      conn.on('close', () => { if (!closed) { closed = true; h.onClose(); } });
      conn.on('error', () => { if (!closed) { closed = true; h.onClose(); } });
      conn.on('iceStateChanged', st => { if (params.get('debug')) console.log('[ff] client ice', st); if (st === 'failed' && opened && !closed) { closed = true; h.onClose(); } });
    });
    peer.on('error', err => { clearTimeout(timer); if (!closed) h.onError(err); });
    return {
      send(msg) { if (conn && conn.open) conn.send(msg); },
      close() { closed = true; clearTimeout(timer); try { peer.destroy(); } catch (e) { /* ignore */ } }
    };
  }

  // ---------- BroadcastChannel (testing) ----------
  function hostLocal(code, h) {
    const bc = new BroadcastChannel('featherfield-' + code);
    const clients = new Set();
    bc.onmessage = e => {
      const m = e.data;
      if (!m || m.to !== 'host') return;
      if (m.kind === 'hello') { clients.add(m.from); bc.postMessage({ to: m.from, kind: 'open' }); h.onConnect(m.from); }
      else if (m.kind === 'data' && clients.has(m.from)) h.onData(m.from, m.data);
      else if (m.kind === 'bye' && clients.delete(m.from)) h.onClose(m.from);
    };
    setTimeout(() => h.onReady(), 0);
    root.addEventListener('beforeunload', () => clients.forEach(c => bc.postMessage({ to: c, kind: 'close' })));
    return {
      send(cid, msg) { bc.postMessage({ to: cid, kind: 'data', data: msg }); },
      drop(cid) { clients.delete(cid); bc.postMessage({ to: cid, kind: 'close' }); },
      close() { clients.forEach(c => bc.postMessage({ to: c, kind: 'close' })); bc.close(); }
    };
  }

  function joinLocal(code, h) {
    const id = 'l' + Math.random().toString(36).slice(2);
    const bc = new BroadcastChannel('featherfield-' + code);
    let opened = false, closed = false;
    bc.onmessage = e => {
      const m = e.data;
      if (!m || m.to !== id) return;
      if (m.kind === 'open') { opened = true; h.onOpen(); }
      else if (m.kind === 'data') h.onData(m.data);
      else if (m.kind === 'close' && !closed) { closed = true; h.onClose(); }
    };
    bc.postMessage({ to: 'host', from: id, kind: 'hello' });
    setTimeout(() => { if (!opened && !closed) h.onError({ type: 'peer-unavailable' }); }, 1500);
    const bye = () => bc.postMessage({ to: 'host', from: id, kind: 'bye' });
    root.addEventListener('beforeunload', bye);
    return {
      send(msg) { bc.postMessage({ to: 'host', from: id, kind: 'data', data: msg }); },
      close() { closed = true; bye(); bc.close(); }
    };
  }

  root.FFNet = {
    local: LOCAL,
    host: (code, h) => (LOCAL ? hostLocal : hostPeer)(code, h),
    join: (code, h) => (LOCAL ? joinLocal : joinPeer)(code, h),
    friendlyError
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
