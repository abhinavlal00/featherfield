/* Featherfield interface: home, lobby, game table, host and client logic. */
(function () {
  'use strict';
  const C = window.FFCards, E = window.FFEngine, Net = window.FFNet;
  const FI = C.FOOD_ICON, BIRD = C.BIRD, HABS = E.HABS;
  const app = document.getElementById('app');

  // ---------- storage (best effort) ----------
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  const tabStore = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  };
  const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const newCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
  const newToken = () => Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const params = new URLSearchParams(location.search);
  const dbg = (...a) => { if (params.get('debug')) console.log('[ff]', ...a); };
  // Keep extra URL settings (transport, self-hosted PeerServer) when we rewrite the address bar.
  const suffix = (() => {
    const q = new URLSearchParams(location.search);
    q.delete('room');
    const str = q.toString();
    return str ? '&' + str : '';
  })();

  // ---------- session ----------
  // mode: home | host | client | local
  const S = {
    mode: 'home', name: store.get('ff-name') || '', me: null, view: null, seats: [], code: null,
    status: '', error: '', toast: '', modal: null, handoff: null, lastViewer: null,
    localSeats: store.get('ff-local-seats') || null
  };
  const ui = { viewing: null, sel: null, wild: [], eggPlace: {}, pickCard: null, dieChoice: null, pendKey: '', setup: null, finalSeen: false };
  const H = { code: null, seats: [], state: null, net: null, nextId: 1, botTimer: null, retries: 0 };
  const K = { net: null, token: null, retry: 0, retryTimer: null };

  function resetUi() { ui.sel = null; ui.wild = []; ui.eggPlace = {}; ui.pickCard = null; ui.dieChoice = null; }
  let toastTimer = null;
  function toast(msg) {
    S.toast = msg; render();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { S.toast = ''; render(); }, 4000);
  }

  // ---------- bird art ----------
  const SHAPES = {
    perch: '<path class="ln" d="M6 58 Q50 51 94 56"/><path class="ln thin" d="M44 49 L42 56 M50 48 L50 55"/><path class="b" d="M22 46 C20 34 30 26 44 27 C47 18 56 13 65 16 C69 17 71 19 78 21 L70 24 C71 33 66 43 54 47 L42 49 L27 61 L31 49 C26 49 23 48 22 46 Z"/><path class="w" d="M30 40 C37 31 51 31 57 38 C49 45 39 46 30 40 Z"/><circle class="e" cx="64" cy="20" r="1.9"/>',
    wader: '<path class="ln thin leg" d="M40 40 L37 67 M47 40 L50 67"/><path class="b" d="M22 33 C24 25 36 21 48 23 C55 24 59 28 58 33 C57 40 47 43 38 42 L22 40 L12 44 Z"/><path class="neck" d="M54 27 C63 22 58 13 66 9"/><circle class="b" cx="68" cy="9" r="4.5"/><path class="b" d="M71 7.5 L90 11 L71 11.5 Z"/><path class="w" d="M28 31 C36 26 48 27 52 33 C44 38 34 38 28 31 Z"/><circle class="e" cx="68.5" cy="8" r="1.3"/>',
    raptor: '<path class="ln" d="M18 64 L86 64"/><path class="b" d="M42 22 C42 14 48 9 55 9 C61 9 65 13 65 18 L70 21 L65 23 C69 31 69 44 63 54 L59 64 L47 64 L44 54 C38 44 38 32 42 22 Z"/><path class="w" d="M44 28 C39 40 42 52 50 61 C55 48 54 36 50 28 Z"/><circle class="e" cx="58" cy="15" r="1.9"/>',
    duck: '<path class="ln water" d="M4 57 Q14 53 24 57 T44 57 T64 57 T84 57 T98 57"/><path class="b" d="M14 42 C14 33 26 29 46 31 C52 21 62 17 69 22 C73 25 72 29 69 31 L84 33 L69 37 C71 45 62 51 48 51 L26 51 C19 51 14 47 14 42 Z"/><path class="w" d="M26 40 C34 34 48 34 54 40 C46 46 34 46 26 40 Z"/><circle class="e" cx="64" cy="25" r="1.9"/>',
    ground: '<path class="ln" d="M8 64 L92 64"/><path class="ln thin" d="M48 51 L46 63 M57 51 L59 63"/><path class="b" d="M10 28 C20 31 28 35 34 38 C38 30 50 27 60 30 C62 20 68 15 74 18 C77 20 78 22 85 24 L77 27 C78 37 72 48 58 51 L36 51 C26 49 16 40 10 28 Z"/><path class="w" d="M38 42 C44 34 56 34 62 40 C54 47 44 48 38 42 Z"/><circle class="e" cx="72" cy="21" r="1.9"/>',
    swift: '<path class="b" d="M44 34 C32 25 18 21 3 22 C15 28 29 37 44 41 Z M56 34 C68 25 82 21 97 22 C85 28 71 37 56 41 Z"/><path class="b" d="M50 24 C55 24 58 29 58 35 C58 41 55 46 50 51 C45 46 42 41 42 35 C42 29 45 24 50 24 Z"/><path class="b" d="M46 49 L42 62 L50 55 L58 62 L54 49 Z"/><path class="w" d="M47 30 C49 28 51 28 53 30 L53 40 C51 42 49 42 47 40 Z"/>'
  };

  // ---------- small renderers ----------
  function costHTML(b) {
    let h = '';
    C.FOODS.forEach(f => { for (let i = 0; i < (b.cost[f] || 0); i++) h += '<i title="' + f + '">' + FI[f] + '</i>'; });
    for (let i = 0; i < b.wild; i++) h += '<i title="any food">' + FI.wild + '</i>';
    return h;
  }
  function cardHTML(id, o) {
    o = o || {};
    const b = BIRD[id];
    if (!b) return '';
    const pw = b.power;
    const size = o.size || 'md';
    return '<div class="card ' + size + ' ' + (o.cls || '') + '" style="--c:' + b.color + '" data-card="' + id + '" ' + (o.attrs || '') + '>' +
      '<div class="c-top"><span class="c-habs">' + b.hab.map(h => '<i class="hb hb-' + h + '" title="' + C.HAB_NAME[h] + '">' + C.HAB_ICON[h] + '</i>').join('') + '</span>' +
      '<span class="c-cost" title="Food cost">' + costHTML(b) + '</span></div>' +
      '<div class="c-name">' + esc(b.name) + '</div>' +
      '<div class="c-art art-' + b.hab[0] + '"><svg viewBox="0 0 100 70" aria-hidden="true">' + SHAPES[b.shape] + '</svg></div>' +
      '<div class="c-stats"><span class="c-pts" title="Points">' + b.pts + '</span>' +
      '<span class="c-nest nest-' + b.nest + '" title="Nest">' + C.NEST_NAME[b.nest] + '</span>' +
      '<span class="c-egg" title="Egg limit">🥚' + b.eggs + '</span>' +
      '<span class="c-wing" title="Wingspan">' + b.wing + ' cm</span></div>' +
      '<div class="c-power pw-' + (pw ? pw.when : 'none') + '">' +
      (pw ? '<b>' + C.POWER_LABEL[pw.when] + ':</b> ' + esc(C.powerText(pw)) : '<span>No power</span>') + '</div>' +
      (o.extra || '') + '</div>';
  }
  function bonusHTML(id, o) {
    o = o || {};
    const k = C.BONUS_BY[id];
    if (!k) return '';
    return '<div class="bonus ' + (o.cls || '') + '" ' + (o.attrs || '') + '><div class="bn-name">' + esc(k.name) + '</div>' +
      '<div class="bn-text">' + esc(k.text) + '</div><div class="bn-pts">' + plural(k.per, 'point') + ' per bird</div></div>';
  }
  const foodChips = (food, attrs) => C.FOODS.map(f =>
    '<span class="chip ' + (food[f] ? '' : 'zero') + '" title="' + f + '" ' + (attrs ? attrs(f) : '') + '>' + FI[f] + '<b>' + food[f] + '</b></span>').join('');

  // ---------- views ----------
  const SCROLLERS = ['.modal', '.handcards', '.traycards', '.mat', '.log', '.modal .scroll'];
  function render() {
    let html;
    if (S.mode === 'home') html = renderHome();
    else if (!S.view) html = renderLobby();
    else html = renderGame();
    html += S.toast ? '<div class="toast" role="status">' + esc(S.toast) + '</div>' : '';
    html += renderModal();
    const focused = document.activeElement && document.activeElement.id;
    const caret = focused && document.activeElement.selectionStart;
    const scrolls = SCROLLERS.map(sel => { const el = app.querySelector(sel); return el ? [el.scrollLeft, el.scrollTop] : null; });
    app.innerHTML = html;
    SCROLLERS.forEach((sel, i) => { const el = app.querySelector(sel); if (el && scrolls[i]) { el.scrollLeft = scrolls[i][0]; el.scrollTop = scrolls[i][1]; } });
    if (focused) {
      const el = document.getElementById(focused);
      if (el) { el.focus(); try { if (caret != null) el.setSelectionRange(caret, caret); } catch (e) { /* ignore */ } }
    }
  }

  function heroCards() {
    return ['b6', 'b45', 'b81'].map((id, i) => cardHTML(id, { cls: 'fan fan-' + i })).join('');
  }

  function renderHome() {
    const savedHost = store.get('ff-host');
    const savedLocal = store.get('ff-local');
    const resumeHost = savedHost && (!savedHost.state || savedHost.state.phase !== 'over');
    const resumeLocal = savedLocal && savedLocal.state && savedLocal.state.phase !== 'over';
    const seats = S.localSeats || [{ name: S.name || 'Player 1', bot: false }, { name: 'Player 2', bot: false }];
    S.localSeats = seats;
    const roomFromUrl = (params.get('room') || '').toUpperCase();
    return '<main class="home">' +
      '<section class="hero"><div class="hero-text"><h1 class="title">Featherfield</h1>' +
      '<p class="lede">Attract birds of the Indian subcontinent to your forest, grassland and wetland. Each bird you play makes your next turn stronger. Most points after four rounds wins.</p>' +
      '<p class="sub">1 to 5 players. About 45 minutes. Free to play online with friends.</p></div>' +
      '<div class="hero-cards" aria-hidden="true">' + heroCards() + '</div></section>' +
      (S.error ? '<p class="error" role="alert">' + esc(S.error) + '</p>' : '') +
      '<section class="start">' +
      '<label class="namefield">Your name <input id="name" maxlength="16" autocomplete="nickname" value="' + esc(S.name) + '" placeholder="Enter your name"></label>' +
      '<div class="ways">' +
      '<div class="way"><h2>Play online</h2><p>Open a room and send the link to friends. Each player uses their own device.</p>' +
      '<button class="btn primary" data-act="host">Open a room</button>' +
      '<div class="joinrow"><label for="code" class="sr">Room code</label><input id="code" maxlength="5" placeholder="Room code" value="' + esc(roomFromUrl) + '" autocapitalize="characters">' +
      '<button class="btn" data-act="join">Join room</button></div></div>' +
      '<div class="way"><h2>Play on this device</h2><p>Pass one screen around the table. Add computer players to fill seats.</p>' +
      '<ol class="seatlist">' + seats.map((s, i) => '<li>' +
        (s.bot ? '<span class="seatname">' + esc(s.name) + ' <small>computer</small></span>'
          : '<input class="seatinput" id="seat-' + i + '" data-i="' + i + '" maxlength="16" value="' + esc(s.name) + '" aria-label="Player ' + (i + 1) + ' name">') +
        (seats.length > 1 ? '<button class="btn small ghost" data-act="local-remove" data-i="' + i + '" aria-label="Remove">Remove</button>' : '') + '</li>').join('') + '</ol>' +
      '<div class="row-btns">' + (seats.length < 5 ? '<button class="btn small" data-act="local-add">Add player</button><button class="btn small" data-act="local-bot">Add computer</button>' : '') + '</div>' +
      '<button class="btn primary" data-act="local-start">Start game</button></div>' +
      '</div>' +
      (resumeHost || resumeLocal ? '<div class="resume">' +
        (resumeHost ? '<p>You were hosting room <b>' + esc(savedHost.code) + '</b>. <button class="btn small" data-act="resume-host">Reopen room</button> <button class="btn small ghost" data-act="forget" data-k="ff-host">Forget it</button></p>' : '') +
        (resumeLocal ? '<p>You have a game in progress on this device. <button class="btn small" data-act="resume-local">Continue it</button> <button class="btn small ghost" data-act="forget" data-k="ff-local">Forget it</button></p>' : '') +
        '</div>' : '') +
      '</section>' +
      '<p class="foot"><button class="linkbtn" data-act="rules">How to play</button></p>' +
      '</main>';
  }

  function inviteLink() { return location.origin + location.pathname + '?room=' + S.code + suffix; }

  function renderLobby() {
    const isHost = S.mode === 'host';
    const statusLine = S.mode === 'client'
      ? (S.status === 'connecting' ? 'Connecting to room ' + esc(S.code) + '…' : S.status === 'lost' ? 'Connection lost. Reconnecting…' : 'Waiting for the host to start the game.')
      : (S.status === 'open' ? 'Room is open. Share the link below.' : S.status === 'opening' ? 'Opening the room…' : esc(S.status));
    const seats = S.seats || [];
    return '<main class="lobby">' +
      '<h1 class="title small">Featherfield</h1>' +
      '<section class="lobbybox"><h2>Room ' + esc(S.code || '') + '</h2><p class="status">' + statusLine + '</p>' +
      (S.error ? '<p class="error" role="alert">' + esc(S.error) + '</p>' : '') +
      '<div class="linkrow"><input id="invite" readonly value="' + esc(inviteLink()) + '" aria-label="Invite link"><button class="btn" data-act="copy-link">Copy link</button></div>' +
      '<h3>Players (' + seats.length + ' of 5)</h3><ul class="lobbyseats">' +
      seats.map(s => '<li><span class="dot ' + (s.bot || s.connected ? 'on' : '') + '"></span>' + esc(s.name) +
        (s.pid === S.me ? ' <small>you</small>' : '') + (s.host ? ' <small>host</small>' : '') + (s.bot ? ' <small>computer</small>' : '') +
        (isHost && !s.host ? ' <button class="btn small ghost" data-act="remove-seat" data-pid="' + s.pid + '">Remove</button>' : '') + '</li>').join('') + '</ul>' +
      (isHost ? '<div class="row-btns">' + (seats.length < 5 ? '<button class="btn" data-act="add-bot">Add computer player</button>' : '') +
        '<button class="btn primary" data-act="start" ' + (S.status === 'open' ? '' : 'disabled') + '>Start game</button></div>' +
        '<p class="hint">Players can join until you start. If someone loses connection, they rejoin with the same link on the same device.</p>' : '') +
      '<p><button class="linkbtn" data-act="leave">Leave room</button></p>' +
      '</section></main>';
  }

  const myPend = (v, kind) => v.pending && v.pending.pid === S.me && (!kind || v.pending.kind === kind);
  const nameOf = (v, pid) => { const p = E.getPlayer(v, pid); return p ? p.name : '?'; };

  function renderGame() {
    const v = S.view;
    if (S.handoff) return renderHandoff();
    const me = E.getPlayer(v, S.me);
    if (!me) return '<main class="lobby"><p>You are watching this game.</p></main>';
    const key = v.pending ? [v.pending.kind, v.pending.pid, v.pending.hab, v.pending.idx, v.logN].join('|') : 'none|' + v.logN;
    if (key !== ui.pendKey) {
      ui.pendKey = key; resetUi();
      if (myPend(v)) ui.viewing = S.me;
    }
    if (!ui.viewing || !E.getPlayer(v, ui.viewing)) ui.viewing = S.me;
    return '<div class="game">' + topbar(v) +
      '<aside class="side">' + feederHTML(v) + goalsHTML(v) + playersHTML(v) + logHTML(v) + '</aside>' +
      '<section class="table">' + handHTML(v, me) + matHTML(v) + trayHTML(v) + '</section>' +
      promptHTML(v) + '</div>';
  }

  function topbar(v) {
    let state;
    if (v.phase === 'setup') state = 'Choosing starting hands';
    else if (v.phase === 'over') state = 'Game over';
    else {
      const cur = v.players[v.cur];
      state = 'Round ' + (v.round + 1) + ' of 4 <span class="sep"></span> ' + (cur.id === S.me ? 'Your turn' : esc(cur.name) + '’s turn') +
        ' <small>' + plural(cur.actionsLeft, 'turn') + ' left this round</small>';
    }
    return '<header class="topbar"><span class="brand">Featherfield</span><span class="turnline">' + state + '</span><span class="tools">' +
      (S.mode !== 'local' ? '<button class="btn small ghost" data-act="copy-link" title="Copy invite link">Room ' + esc(S.code) + '</button>' : '') +
      (v.phase === 'over' ? '<button class="btn small" data-act="show-final">Final scores</button>' : '') +
      '<button class="btn small ghost" data-act="rules">Rules</button><button class="btn small ghost" data-act="leave">Leave</button></span></header>';
  }

  function feederHTML(v) {
    const active = myPend(v, 'food');
    const dice = v.feeder.map((f, i) =>
      '<button class="die ' + (active ? 'pickable' : '') + (ui.dieChoice === i ? ' sel' : '') + '" data-act="die" data-i="' + i + '" ' + (active ? '' : 'disabled') +
      ' title="' + (f === 'worm/seed' ? 'worm or seed' : f) + '">' + (f === 'worm/seed' ? '<span class="split">' + FI.worm + FI.seed + '</span>' : FI[f]) + '</button>').join('');
    let out = '';
    for (let i = v.feeder.length; i < 5; i++) out += '<span class="die out" title="Outside the birdfeeder"></span>';
    return '<section class="panel feeder"><h2>Birdfeeder</h2><div class="dice">' + dice + out + '</div>' +
      (active && E.canReroll(v) ? '<button class="btn small" data-act="reroll">Reroll all dice</button>' : '') + '</section>';
  }

  function goalsHTML(v) {
    const live = v.phase === 'play';
    return '<section class="panel goals"><h2>Round goals</h2><ol>' + v.goals.map((gid, r) => {
      const g = C.GOAL_BY[gid];
      const res = v.goalScores[r];
      const now = live && r === v.round;
      let detail = '';
      if (res) detail = v.players.map((p, i) => esc(p.name) + ' ' + res.counts[i] + ' <b>+' + res.pts[i] + '</b>').join(', ');
      else if (now) detail = v.players.map(p => esc(p.name) + ' ' + g.f(p)).join(', ');
      return '<li class="' + (now ? 'now' : '') + (res ? ' done' : '') + '"><div class="g-head"><span class="g-r">Round ' + (r + 1) + '</span>' +
        '<span class="g-pts" title="Points for 1st, 2nd and 3rd">' + E.GOAL_PTS[r].join(' / ') + '</span></div>' +
        '<div class="g-name">' + esc(g.name) + '</div>' + (detail ? '<div class="g-detail">' + detail + '</div>' : '') + '</li>';
    }).join('') + '</ol></section>';
  }

  function playersHTML(v) {
    const sc = E.scores(v);
    return '<section class="panel players"><h2>Players</h2><ul>' + v.players.map((p, i) => {
      const seat = (S.seats || []).find(x => x.pid === p.id);
      const offline = S.mode !== 'local' && seat && !seat.bot && !seat.connected;
      const isTurn = v.phase === 'play' && v.players[v.cur].id === p.id;
      const birds = E.slotsOf(p).length;
      return '<li class="pl ' + (isTurn ? 'turn ' : '') + (ui.viewing === p.id ? 'viewing' : '') + '" data-act="view" data-pid="' + p.id + '" role="button" tabindex="0" title="Show ' + esc(p.name) + '’s board">' +
        '<div class="pl-top"><span class="pl-name">' + esc(p.name) + (p.id === S.me ? ' <small>you</small>' : '') + (p.bot ? ' <small>computer</small>' : '') +
        (offline ? ' <small class="off">offline</small>' : '') + '</span>' +
        '<span class="pl-score" title="' + (p.id === S.me ? 'Points so far, including your bonus cards' : 'Points so far, not counting hidden bonus cards') + '">' + sc[i].total + '</span></div>' +
        '<div class="pl-food">' + foodChips(p.food) + '</div>' +
        '<div class="pl-meta"><span>' + plural(p.handCount, 'card') + '</span><span>' + plural(birds, 'bird') + '</span>' +
        (v.phase === 'play' ? '<span class="cubes" title="Turns left this round">' + '<i></i>'.repeat(p.actionsLeft) + '</span>' : '') + '</div></li>';
    }).join('') + '</ul></section>';
  }

  function logHTML(v) {
    return '<section class="panel logp"><h2>What happened</h2><ol class="log">' +
      v.log.slice(-60).reverse().map(e => '<li>' + esc(e.m) + '</li>').join('') + '</ol></section>';
  }

  function trayHTML(v) {
    const active = myPend(v, 'cards');
    const cards = v.tray.map((id, i) => id
      ? cardHTML(id, { cls: active ? 'pickable' : '', attrs: active ? 'data-act="tray" data-i="' + i + '" role="button" tabindex="0"' : 'data-act="zoom" data-id="' + id + '"' })
      : '<div class="card md emptycard">Empty</div>').join('');
    return '<section class="strip trayrow"><h2>Bird tray</h2><div class="traycards">' + cards +
      '<div class="deck ' + (active && v.deckCount + v.discardCount > 0 ? 'pickable' : '') + '" ' +
      (active ? 'data-act="deck" role="button" tabindex="0"' : '') + '><span class="deck-n">' + v.deckCount + '</span><span>cards in the deck</span>' +
      (active ? '<span class="deck-cta">Draw from deck</span>' : '') + '</div></div></section>';
  }

  function matHTML(v) {
    const pid = ui.viewing;
    const p = E.getPlayer(v, pid);
    const isMe = pid === S.me;
    const tabs = v.players.map(q => '<button class="tab ' + (q.id === pid ? 'on' : '') + '" data-act="view" data-pid="' + q.id + '">' +
      (q.id === S.me ? 'Your board' : esc(q.name)) + '</button>').join('');
    return '<section class="strip matwrap"><div class="tabs" role="tablist">' + tabs + '</div><div class="mat">' +
      HABS.map(h => rowHTML(v, p, h, isMe)).join('') + '</div></section>';
  }

  function rowHTML(v, p, h, isMe) {
    const info = E.habitatInfo(p, h);
    const canAct = isMe && myPend(v, 'action') && !ui.sel;
    const ladder = E.STRENGTH[h].map((n, i) => '<span class="rung' + (i === info.count ? ' on' : '') + (i % 2 === 1 ? ' plus' : '') + '">' + n + '</span>').join('');
    const unit = { F: 'food', G: 'egg', W: 'card' }[h];
    const verb = { F: 'Gain', G: 'Lay', W: 'Draw' }[h];
    const now = verb + ' ' + plural(info.n, unit) + (info.trade ? ', plus a bonus trade' : '');
    let playable = null;
    if (isMe && ui.sel && myPend(v, 'action')) playable = E.canPlay(v, p, ui.sel, h, ui.wild.length ? ui.wild : undefined);
    let slots = '';
    for (let i = 0; i < 5; i++) {
      const sl = p.board[h][i];
      if (sl) slots += slotHTML(v, p, h, i, sl, isMe);
      else if (i === p.board[h].length && playable) {
        slots += playable.ok
          ? '<button class="slot playhere" data-act="play-here" data-hab="' + h + '"><b>Play here</b><span>' + (playable.eggCost ? 'Costs ' + plural(playable.eggCost, 'egg') : 'No egg cost') + '</span></button>'
          : '<div class="slot empty blocked" title="' + esc(playable.reason) + '"><span>' + esc(playable.reason) + '</span></div>';
      } else {
        const ec = E.EGG_COST[i];
        slots += '<div class="slot empty"><span>' + (ec ? ec + ' 🥚' : 'Free') + '</span></div>';
      }
    }
    return '<div class="row hab-' + h + (playable ? (playable.ok ? ' canplay' : ' noplay') : '') + '">' +
      '<button class="act" data-act="habitat" data-hab="' + h + '" ' + (canAct ? '' : 'disabled') + '>' +
      '<span class="act-hab">' + C.HAB_ICON[h] + ' ' + C.HAB_NAME[h] + '</span><span class="act-name">' + E.ACTION_NAME[h] + '</span>' +
      '<span class="ladder" title="Strength grows as you add birds. Marked steps offer a bonus trade: ' + E.TRADE_TEXT[h] + '">' + ladder + '</span>' +
      '<span class="act-now">' + now + '</span></button><div class="slots">' + slots + '</div></div>';
  }

  function slotHTML(v, p, h, i, sl, isMe) {
    const b = BIRD[sl.card];
    const key = h + ':' + i;
    const placed = ui.eggPlace[key] || 0;
    const placedTotal = Object.values(ui.eggPlace).reduce((a, n) => a + n, 0);
    const eggMode = isMe && myPend(v, 'eggs');
    const canEgg = eggMode && sl.eggs + placed < b.eggs && placedTotal < v.pending.left;
    const powerHere = v.pending && v.pending.pid === p.id && v.pending.hab === h && v.pending.idx === i && (v.pending.kind === 'yesno' || v.pending.kind === 'bonus');
    let eggs = '';
    for (let k = 0; k < b.eggs; k++) eggs += '<i class="egg' + (k < sl.eggs ? ' on' : k < sl.eggs + placed ? ' add' : '') + '"></i>';
    const cacheFood = b.power && (b.power.food || (b.power.effect && b.power.effect.food));
    const toks = '<div class="toks">' + (b.eggs ? '<span class="eggs" title="' + sl.eggs + ' of ' + b.eggs + ' eggs">' + eggs + '</span>' : '<span class="noeggs">no eggs</span>') +
      (sl.cache ? '<span class="tok" title="Cached food">' + (FI[cacheFood] || '🍽️') + sl.cache + '</span>' : '') +
      (sl.tuck ? '<span class="tok" title="Tucked cards"><i class="stack"></i>' + sl.tuck + '</span>' : '') + '</div>';
    const attrs = eggMode ? (canEgg ? 'data-act="slot" data-hab="' + h + '" data-i="' + i + '" role="button" tabindex="0"' : '') : 'data-act="zoom" data-id="' + sl.card + '"';
    return '<div class="slot filled ' + (canEgg ? 'pickable' : '') + (placed ? ' sel' : '') + (powerHere ? ' glow' : '') + '" ' + attrs + '>' +
      cardHTML(sl.card, { size: 'sm' }) + toks + '</div>';
  }

  function handHTML(v, me) {
    const pend = v.pending;
    const actionMode = myPend(v, 'action');
    const pickMode = myPend(v) && ((pend.kind === 'trade' && pend.hab === 'F') || (pend.kind === 'yesno' && pend.needCard));
    const cards = me.hand.map(id => {
      let cls = '', attrs = 'data-act="hand" data-id="' + id + '" role="button" tabindex="0"';
      if (actionMode) {
        const ok = BIRD[id].hab.some(h => E.canPlay(v, me, id, h).ok);
        cls = ok ? 'playable' : 'unplayable';
        if (ui.sel === id) cls += ' sel';
      } else if (pickMode) {
        cls = 'pickable' + (ui.pickCard === id ? ' sel' : '');
      }
      return cardHTML(id, { cls, attrs });
    }).join('');
    return '<section class="strip handrow"><div class="mystuff"><div class="supply"><h2>Your food</h2><div class="foods">' + foodChips(me.food) + '</div></div>' +
      '<div class="bonuses"><h2>Your bonus cards</h2>' + (me.bonus.length ? me.bonus.map(id => bonusHTML(id)).join('') : '<p class="muted">None yet</p>') + '</div></div>' +
      '<div class="hand"><h2>Your hand <small>' + plural(me.hand.length, 'card') + '</small></h2><div class="handcards">' +
      (cards || '<p class="muted">No cards. Use your wetland to draw some.</p>') + '</div></div></section>';
  }

  function promptHTML(v) {
    let msg = '', btns = '';
    const pend = v.pending;
    const mine = myPend(v);
    if (v.phase === 'setup') {
      const me = E.getPlayer(v, S.me);
      msg = me.setup.done ? 'Waiting for ' + v.players.filter(p => !p.setup.done).map(p => esc(p.name)).join(', ') + ' to choose their starting hand.' : 'Choose your starting hand.';
      if (!me.setup.done) btns = '<button class="btn primary" data-act="open-setup">Choose starting hand</button>';
    } else if (v.phase === 'over') {
      msg = 'The game is over.';
      btns = '<button class="btn primary" data-act="show-final">See final scores</button>';
    } else if (!mine) {
      const verbs = { action: 'is choosing what to do', trade: 'is deciding on a bonus trade', food: 'is taking food', eggs: 'is laying eggs', cards: 'is drawing cards', yesno: 'is deciding whether to use a bird power', bonus: 'is choosing a bonus card' };
      msg = esc(nameOf(v, pend.pid)) + ' ' + verbs[pend.kind] + '.';
    } else {
      const me = E.getPlayer(v, S.me);
      switch (pend.kind) {
        case 'action':
          if (ui.sel) {
            const b = BIRD[ui.sel];
            msg = 'Play <b>' + esc(b.name) + '</b>: choose a highlighted spot on your board.';
            if (b.wild) {
              msg += '<span class="wildpick">Pay ' + FI.wild + ' with: ' + C.FOODS.map(f =>
                '<button class="chip btnchip ' + (ui.wild[0] === f ? 'on' : '') + '" data-act="wild" data-food="' + f + '" ' + (me.food[f] ? '' : 'disabled') + '>' + FI[f] + '<b>' + me.food[f] + '</b></button>').join('') + '</span>';
            }
            btns = b.hab.map(h => {
              const chk = E.canPlay(v, me, ui.sel, h, ui.wild.length ? ui.wild : undefined);
              return '<button class="btn ' + (chk.ok ? 'primary' : '') + '" data-act="play-here" data-hab="' + h + '" ' + (chk.ok ? '' : 'disabled title="' + esc(chk.reason) + '"') + '>' +
                C.HAB_ICON[h] + ' ' + C.HAB_NAME[h] + (chk.ok && chk.eggCost ? ' (' + plural(chk.eggCost, 'egg') + ')' : '') + '</button>';
            }).join('') + '<button class="btn ghost" data-act="cancel-sel">Cancel</button>';
          } else {
            msg = 'Your turn. Pick a bird in your hand to play it, or use a habitat.';
            btns = HABS.map(h => {
              const info = E.habitatInfo(me, h);
              const unit = { F: 'food', G: 'egg', W: 'card' }[h];
              const verb = { F: 'Gain', G: 'Lay', W: 'Draw' }[h];
              return '<button class="btn" data-act="habitat" data-hab="' + h + '">' + C.HAB_ICON[h] + ' ' + verb + ' ' + plural(info.n, unit) + '</button>';
            }).join('');
          }
          break;
        case 'trade':
          if (pend.hab === 'F') {
            msg = ui.pickCard ? 'Discard <b>' + esc(BIRD[ui.pickCard].name) + '</b> to take 1 extra food?' : 'Bonus trade: discard a card from your hand to take 1 extra food. Pick a card, or skip.';
            btns = (ui.pickCard ? '<button class="btn primary" data-act="trade-yes">Discard it</button>' : '') + '<button class="btn ghost" data-act="trade-no">Skip</button>';
          } else if (pend.hab === 'G') {
            msg = 'Bonus trade: pay 1 food to lay 1 extra egg.';
            btns = C.FOODS.filter(f => me.food[f] > 0).map(f => '<button class="btn" data-act="trade-food" data-food="' + f + '">Pay ' + FI[f] + '</button>').join('') +
              '<button class="btn ghost" data-act="trade-no">Skip</button>';
          } else {
            msg = 'Bonus trade: discard 1 egg from your birds to draw 1 extra card.';
            btns = '<button class="btn primary" data-act="trade-yes">Discard an egg</button><button class="btn ghost" data-act="trade-no">Skip</button>';
          }
          break;
        case 'food':
          if (ui.dieChoice != null) {
            msg = 'This die shows worm or seed. Which do you want?';
            btns = '<button class="btn" data-act="die-pick" data-food="worm">' + FI.worm + ' Worm</button><button class="btn" data-act="die-pick" data-food="seed">' + FI.seed + ' Seed</button><button class="btn ghost" data-act="die-cancel">Back</button>';
          } else {
            msg = 'Take ' + plural(pend.left, 'food') + ' from the birdfeeder: click a die.' + (E.canReroll(v) ? ' All dice match, so you may reroll first.' : '');
            if (E.canReroll(v)) btns = '<button class="btn" data-act="reroll">Reroll all dice</button>';
          }
          break;
        case 'eggs': {
          const placed = Object.values(ui.eggPlace).reduce((a, n) => a + n, 0);
          msg = 'Lay ' + plural(pend.left, 'egg') + ': click birds with room on your board. ' + placed + ' of ' + pend.left + ' placed.';
          btns = '<button class="btn ghost" data-act="egg-reset" ' + (placed ? '' : 'disabled') + '>Reset</button>' +
            '<button class="btn primary" data-act="egg-confirm" ' + (placed === pend.left ? '' : 'disabled') + '>Lay eggs</button>';
          break;
        }
        case 'cards':
          msg = 'Draw ' + plural(pend.left, 'card') + ': pick a bird from the tray or draw from the deck.';
          if (v.deckCount + v.discardCount > 0) btns = '<button class="btn" data-act="deck">Draw from deck</button>';
          break;
        case 'yesno': {
          const b = BIRD[pend.card];
          msg = '<b>' + esc(b.name) + '</b>: ' + esc(C.powerText(b.power));
          if (pend.needCard) {
            msg += ui.pickCard ? ' Tuck <b>' + esc(BIRD[ui.pickCard].name) + '</b>?' : ' Pick a card from your hand to tuck.';
            btns = (ui.pickCard ? '<button class="btn primary" data-act="power-yes">Tuck it</button>' : '') + '<button class="btn ghost" data-act="power-no">Skip</button>';
          } else {
            btns = '<button class="btn primary" data-act="power-yes">Discard an egg and draw</button><button class="btn ghost" data-act="power-no">Skip</button>';
          }
          break;
        }
        case 'bonus':
          msg = 'Choose a bonus card to keep.';
          btns = '<button class="btn primary" data-act="open-bonus">Choose bonus card</button>';
          break;
      }
    }
    return '<div class="prompt ' + (mine || (v.phase === 'setup' && !E.getPlayer(v, S.me).setup.done) ? 'mine' : '') + '" role="status" aria-live="polite"><p>' + msg + '</p><div class="pbtns">' + btns + '</div></div>';
  }

  function renderHandoff() {
    const p = E.getPlayer(S.view, S.handoff);
    return '<main class="handoff"><div class="handoffbox"><p>Pass the device to</p><h1 class="title">' + esc(p ? p.name : '') + '</h1>' +
      '<button class="btn primary" data-act="handoff-ok">I am ' + esc(p ? p.name : '') + ', show my hand</button></div></main>';
  }

  // ---------- modals ----------
  function renderModal() {
    const v = S.view;
    let m = S.modal;
    // forced modals
    if (v && v.phase !== 'over') ui.finalSeen = false;
    if (S.mode !== 'home' && v && !S.handoff) {
      const me = E.getPlayer(v, S.me);
      if (v.phase === 'setup' && me && !me.setup.done && m !== 'rules' && m !== 'leave') m = 'setup';
      if (myPend(v, 'bonus') && m !== 'rules' && m !== 'leave') m = 'bonus';
      if (v.phase === 'over' && !ui.finalSeen && !m) { m = 'final'; ui.finalSeen = true; S.modal = 'final'; }
    }
    if (!m) return '';
    let body = '';
    if (m === 'setup') body = setupModal(v);
    else if (m === 'bonus') body = '<h2>Choose a bonus card</h2><p>Keep one. It scores at the end of the game.</p><div class="bonuspick">' +
      v.pending.options.map(id => bonusHTML(id, { cls: 'pickable', attrs: 'data-act="bonus-pick" data-id="' + id + '" role="button" tabindex="0"' })).join('') + '</div>';
    else if (m === 'final') body = finalModal(v);
    else if (m === 'rules') body = rulesModal();
    else if (m === 'leave') body = '<h2>Leave this game?</h2><p>' + (S.mode === 'host' ? 'You are the host. Other players are disconnected until you reopen the room from the home screen.' :
      S.mode === 'client' ? 'You can rejoin later with the same link on this device.' : 'You can continue this game later from the home screen.') + '</p>' +
      '<div class="row-btns"><button class="btn primary" data-act="leave-yes">Leave</button><button class="btn ghost" data-act="close-modal">Stay</button></div>';
    else if (m.zoom) body = '<div class="zoomwrap">' + cardHTML(m.zoom, { cls: 'lg' }) + '</div><div class="row-btns center"><button class="btn" data-act="close-modal">Close</button></div>';
    const closable = m !== 'setup' && m !== 'bonus';
    return '<div class="modal-back" ' + (closable ? 'data-act="close-modal"' : '') + '><div class="modal ' + (typeof m === 'string' ? 'm-' + m : 'm-zoom') + '" role="dialog" aria-modal="true" data-stop="1">' + body + '</div></div>';
  }

  function setupModal(v) {
    const me = E.getPlayer(v, S.me);
    const sig = S.me + ':' + me.setup.birds.join(',');
    if (!ui.setup || ui.setup.sig !== sig) ui.setup = { sig, keep: [], disc: [], bonus: null };
    const st = ui.setup;
    const ok = st.keep.length === st.disc.length && st.bonus;
    return '<h2>Choose your starting hand</h2><p>Keep any of these birds. For each bird you keep, give up 1 of your 5 food. Then pick 1 bonus card.</p>' +
      '<div class="setupbirds">' + me.setup.birds.map(id => cardHTML(id, { cls: 'pickable' + (st.keep.indexOf(id) >= 0 ? ' sel kept' : ''), attrs: 'data-act="setup-bird" data-id="' + id + '" role="button" tabindex="0" aria-pressed="' + (st.keep.indexOf(id) >= 0) + '"' })).join('') + '</div>' +
      '<h3>Give up food <small>' + st.disc.length + ' of ' + st.keep.length + '</small></h3><div class="setupfood">' +
      C.FOODS.map(f => '<button class="chip btnchip big ' + (st.disc.indexOf(f) >= 0 ? 'gone' : '') + '" data-act="setup-food" data-food="' + f + '" aria-pressed="' + (st.disc.indexOf(f) >= 0) + '">' + FI[f] + '<b>' + f + '</b></button>').join('') + '</div>' +
      '<h3>Bonus card</h3><div class="bonuspick">' + me.setup.bonus.map(id => bonusHTML(id, { cls: 'pickable' + (st.bonus === id ? ' sel' : ''), attrs: 'data-act="setup-bonus" data-id="' + id + '" role="button" tabindex="0"' })).join('') + '</div>' +
      '<div class="row-btns end"><span class="muted">' + plural(st.keep.length, 'bird') + ' and ' + plural(5 - st.disc.length, 'food') + '</span>' +
      '<button class="btn primary" data-act="setup-confirm" ' + (ok ? '' : 'disabled') + '>Start with this hand</button></div>';
  }

  function finalModal(v) {
    const f = v.final || E.scores(v);
    const rows = [['Birds', 'birds'], ['Bonus cards', 'bonus'], ['Round goals', 'goals'], ['Eggs', 'eggs'], ['Cached food', 'cache'], ['Tucked cards', 'tuck']];
    const top = f.filter(x => x.rank === 1).map(x => esc(x.name));
    const best = Math.max.apply(null, f.map(x => x.total));
    const tiedOnPoints = f.filter(x => x.total === best).length > 1;
    return '<h2>' + top.join(' and ') + (top.length > 1 ? ' tie!' : ' wins!') + '</h2>' +
      (tiedOnPoints && top.length === 1 ? '<p>Tied on points, so leftover food breaks the tie.</p>' : '') +
      '<div class="scroll"><table class="final"><thead><tr><th></th>' +
      f.map(x => '<th class="' + (x.rank === 1 ? 'win' : '') + '">' + esc(x.name) + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(r => '<tr><th>' + r[0] + '</th>' + f.map(x => '<td>' + x[r[1]] + '</td>').join('') + '</tr>').join('') +
      '<tr class="total"><th>Total</th>' + f.map(x => '<td>' + x.total + '</td>').join('') + '</tr></tbody></table></div>' +
      '<div class="bonuslist">' + f.map(x => '<p><b>' + esc(x.name) + '</b>: ' + (x.bonusList || []).map(k => esc(k.name) + ' (' + plural(k.count, 'bird') + ', ' + plural(k.pts, 'point') + ')').join(', ') + '</p>').join('') + '</div>' +
      '<div class="row-btns">' + (S.mode !== 'client' ? '<button class="btn primary" data-act="again">Play again</button>' : '<span class="muted">The host can start a new game.</span>') +
      '<button class="btn ghost" data-act="close-modal">Look at the boards</button><button class="btn ghost" data-act="leave-yes">Back to home</button></div>';
  }

  function rulesModal() {
    return '<h2>How to play</h2><div class="rules">' +
      '<p>Score the most points over 4 rounds. Rounds have 8, 7, 6 and 5 turns per player.</p>' +
      '<h3>On your turn, do one thing</h3><ul>' +
      '<li><b>Play a bird.</b> Pay the food shown at the top of the card. The first bird in a row is free of eggs; later spots cost the eggs shown on the empty slot. “When played” powers happen now.</li>' +
      '<li><b>Forest: gain food.</b> Take dice from the birdfeeder. A worm/seed die gives either.</li>' +
      '<li><b>Grassland: lay eggs</b> on your birds, up to each bird’s egg limit.</li>' +
      '<li><b>Wetland: draw cards</b> from the tray or the deck.</li></ul>' +
      '<p>Each habitat gets stronger as you fill it (the number ladder). Steps marked with a dot offer a bonus trade. After the habitat action, that row’s brown “when activated” powers fire from right to left.</p>' +
      '<p>Pink powers fire on other players’ turns, at most once between your turns.</p>' +
      '<h3>Scoring</h3><ul><li>Points on your birds</li><li>Bonus cards</li><li>Round goals: 1st, 2nd and 3rd place each round</li><li>1 point per egg, cached food and tucked card</li></ul>' +
      '<p>If the birdfeeder is empty it refills. If every die in it shows the same face, you may reroll before taking food.</p></div>' +
      '<div class="row-btns center"><button class="btn" data-act="close-modal">Close</button></div>';
  }

  // ---------- acting ----------
  function act(action) {
    if (S.mode === 'client') {
      if (!K.net) return;
      K.net.send({ type: 'act', action });
      return;
    }
    const err = hostApply(S.me, action);
    if (err) toast(err);
  }

  // ---------- host (also used for pass-and-play) ----------
  const publicSeats = () => H.seats.map(s => ({ pid: s.pid, name: s.name, connected: !!s.connected, bot: !!s.bot, host: !!s.host }));

  function hostApply(pid, action) {
    if (!H.state) return 'The game has not started.';
    const res = E.apply(H.state, pid, action);
    if (!res.ok) return res.error;
    hostSync();
    return null;
  }

  function saveHost() {
    const data = { code: H.code, seats: H.seats.map(s => Object.assign({}, s, { cid: null, lastSeen: 0, connected: !!s.host || !!s.bot })), state: H.state, nextId: H.nextId };
    store.set(S.mode === 'local' ? 'ff-local' : 'ff-host', data);
  }

  function localViewer() {
    const st = H.state;
    const humans = H.seats.filter(x => !x.bot);
    if (st.phase === 'setup') {
      const p = st.players.find(q => !q.bot && !q.setup.done);
      if (p) return p.id;
    } else if (st.phase === 'play' && st.pending) {
      const pp = E.getPlayer(st, st.pending.pid);
      if (!pp.bot) return pp.id;
    }
    return S.me || humans[0].pid;
  }

  function hostSync() {
    if (S.mode !== 'host' && S.mode !== 'local') return;
    saveHost();
    S.seats = publicSeats();
    if (S.mode === 'host' && H.net) {
      H.seats.forEach(seat => {
        if (seat.cid) H.net.send(seat.cid, { type: 'sync', code: H.code, seats: S.seats, state: H.state ? E.redact(H.state, seat.pid, 60) : null });
      });
    }
    if (S.mode === 'local' && H.state) {
      const viewer = localViewer();
      const humans = H.seats.filter(x => !x.bot).length;
      if (viewer !== S.me && humans > 1 && S.me) S.handoff = viewer;
      S.me = viewer;
    }
    S.view = H.state ? E.redact(H.state, S.me) : null;
    render();
    scheduleBots();
  }

  function scheduleBots() {
    if (H.botTimer || !H.state || H.state.phase === 'over') return;
    let pid = null, delay = 650;
    if (H.state.phase === 'setup') {
      const b = H.state.players.find(p => p.bot && !p.setup.done);
      if (b) { pid = b.id; delay = 200; }
    } else if (H.state.pending) {
      const p = E.getPlayer(H.state, H.state.pending.pid);
      if (p.bot) pid = p.id;
    }
    if (!pid) return;
    H.botTimer = setTimeout(() => {
      H.botTimer = null;
      if (!H.state) return;
      const a = E.botMove(H.state, pid);
      if (a) {
        const res = E.apply(H.state, pid, a);
        if (!res.ok) console.warn('Computer player move rejected', res.error, a);
      }
      hostSync();
    }, delay);
  }

  function openHost(resume) {
    S.mode = 'host'; S.me = 'p0'; S.error = ''; S.status = 'opening'; S.modal = null;
    if (resume) {
      const d = store.get('ff-host');
      H.code = d.code; H.seats = d.seats.map(s => Object.assign({}, s, { cid: null, connected: !!s.host || !!s.bot })); H.state = d.state; H.nextId = d.nextId || H.seats.length;
      const meSeat = H.seats.find(s => s.host);
      if (meSeat) meSeat.name = S.name || meSeat.name;
    } else {
      H.code = newCode();
      H.seats = [{ pid: 'p0', name: S.name || 'Host', token: newToken(), cid: null, connected: true, bot: false, host: true }];
      H.state = null; H.nextId = 1;
    }
    S.code = H.code;
    H.retries = 0;
    connectHost(resume);
    history.replaceState(null, '', location.pathname + '?room=' + H.code + suffix);
    hostSync();
  }

  function connectHost(resume) {
    if (H.net) H.net.close();
    H.net = Net.host(H.code, {
      onReady() { S.status = 'open'; S.error = ''; H.retries = 0; render(); },
      onConnect() { /* wait for hello */ },
      onData(cid, msg) { hostMessage(cid, msg); },
      onClose(cid) {
        const seat = H.seats.find(s => s.cid === cid);
        dbg('host: connection closed', cid, seat && seat.pid);
        if (!seat) return;
        seat.cid = null; seat.connected = false;
        if (!H.state) H.seats = H.seats.filter(s => s !== seat);
        hostSync();
      },
      onError(err) {
        if (err && err.type === 'unavailable-id') {
          if (!resume && !H.state && H.seats.length === 1) { H.code = newCode(); S.code = H.code; history.replaceState(null, '', location.pathname + '?room=' + H.code + suffix); connectHost(false); render(); return; }
          if (H.retries++ < 6) { S.status = 'Reopening the room. Waiting for the old connection to time out…'; render(); setTimeout(() => { if (S.mode === 'host') connectHost(resume); }, 5000); return; }
        }
        if (err && (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'socket-closed')) {
          S.status = 'Lost the matchmaking server. Retrying…';
          render();
          if (H.retries++ < 20) setTimeout(() => { if (S.mode === 'host') connectHost(true); }, 4000);
          return;
        }
        S.error = Net.friendlyError(err);
        render();
      }
    });
  }

  // Heartbeat: notice players (or the host) who vanish without a clean disconnect.
  setInterval(() => {
    const now = Date.now();
    if (S.mode === 'host' && H.net) {
      let changed = false;
      H.seats.forEach(seat => {
        if (!seat.cid) return;
        H.net.send(seat.cid, { type: 'ping' });
        if (seat.lastSeen && now - seat.lastSeen > 20000) {
          dbg('host: heartbeat timeout', seat.pid, seat.cid);
          if (H.net.drop) H.net.drop(seat.cid);
          seat.cid = null; seat.connected = false; changed = true;
        }
      });
      if (changed) hostSync();
    }
    if (S.mode === 'client' && K.net && S.status === 'in') {
      K.net.send({ type: 'ping' });
      if (K.lastSeen && now - K.lastSeen > 20000) {
        dbg('client: heartbeat timeout'); S.status = 'lost'; render(); K.lastSeen = 0; scheduleReconnect();
      }
    }
  }, 5000);

  function hostMessage(cid, msg) {
    if (!msg || typeof msg !== 'object') return;
    const from = H.seats.find(s => s.cid === cid);
    if (from) from.lastSeen = Date.now();
    if (msg.type === 'ping') return;
    if (msg.type === 'hello') {
      const name = String(msg.name || 'Player').slice(0, 16);
      let seat = H.seats.find(s => s.token && s.token === msg.token && !s.host);
      // Same token already seated in the lobby: a second tab in the same browser, so give it its own seat.
      if (seat && !H.state && seat.connected && seat.cid) seat = null;
      if (seat) {
        if (seat.cid && seat.cid !== cid && H.net.drop) H.net.drop(seat.cid);
        seat.cid = cid; seat.connected = true; seat.lastSeen = Date.now();
        if (!H.state) seat.name = name;
      } else {
        if (H.state) { H.net.send(cid, { type: 'reject', reason: 'This game has already started. Ask the host to start a new one.' }); return; }
        if (H.seats.length >= 5) { H.net.send(cid, { type: 'reject', reason: 'This room is full.' }); return; }
        const taken = H.seats.some(s => s.token === msg.token);
        seat = { pid: 'p' + (H.nextId++), name, token: (msg.token && !taken) ? String(msg.token).slice(0, 64) : newToken(), cid, connected: true, bot: false, lastSeen: Date.now() };
        H.seats.push(seat);
      }
      dbg('host: welcome', seat.pid, cid);
      H.net.send(cid, { type: 'welcome', pid: seat.pid, token: seat.token });
      hostSync();
    } else if (msg.type === 'act') {
      const seat = H.seats.find(s => s.cid === cid);
      if (!seat) return;
      const err = hostApply(seat.pid, msg.action);
      if (err) H.net.send(cid, { type: 'error', msg: err });
    } else if (msg.type === 'leave') {
      const seat = H.seats.find(s => s.cid === cid);
      if (seat && !H.state) { H.seats = H.seats.filter(s => s !== seat); hostSync(); }
    }
  }

  function startGame() {
    const list = H.seats.map(s => ({ id: s.pid, name: s.name, bot: s.bot }));
    H.state = E.createGame(list);
    ui.finalSeen = false; ui.setup = null; S.modal = null;
    hostSync();
  }

  function startLocal(resume) {
    S.mode = 'local'; S.error = ''; S.modal = null; S.code = null;
    if (resume) {
      const d = store.get('ff-local');
      H.seats = d.seats; H.state = d.state;
    } else {
      const seats = S.localSeats;
      let botN = 0;
      H.seats = seats.map((s, i) => ({ pid: 'p' + i, name: (s.name || '').trim() || (s.bot ? 'Computer' : 'Player ' + (i + 1)), bot: s.bot, connected: true }));
      H.seats.forEach(s => { if (s.bot) s.name = BOT_NAMES[botN++ % BOT_NAMES.length]; });
      H.state = E.createGame(H.seats.map(s => ({ id: s.pid, name: s.name, bot: s.bot })));
    }
    S.me = null; S.handoff = null; ui.finalSeen = false; ui.setup = null;
    S.me = localViewer();
    hostSync();
  }

  const BOT_NAMES = ['Salim (computer)', 'Zafar (computer)', 'Meena (computer)', 'Pushpa (computer)'];

  // ---------- client ----------
  function joinRoom(code) {
    S.mode = 'client'; S.code = code; S.error = ''; S.status = 'connecting'; S.view = null; S.seats = []; S.modal = null;
    K.token = tabStore.get('ff-token-' + code) || store.get('ff-token-' + code) || newToken();
    tabStore.set('ff-token-' + code, K.token);
    store.set('ff-token-' + code, K.token);
    history.replaceState(null, '', location.pathname + '?room=' + code + suffix);
    connectClient();
    render();
  }

  function connectClient() {
    if (K.net) K.net.close();
    clearTimeout(K.retryTimer);
    K.net = Net.join(S.code, {
      onOpen() { K.retry = 0; K.lastSeen = Date.now(); K.net.send({ type: 'hello', name: S.name || 'Player', token: K.token }); },
      onData(msg) {
        if (!msg || typeof msg !== 'object') return;
        K.lastSeen = Date.now();
        if (msg.type === 'ping') return;
        if (msg.type === 'welcome') {
          S.me = msg.pid; S.status = 'in'; S.error = '';
          if (msg.token) { K.token = msg.token; tabStore.set('ff-token-' + S.code, K.token); store.set('ff-token-' + S.code, K.token); }
          render();
        }
        else if (msg.type === 'sync') { S.seats = msg.seats; S.view = msg.state; S.status = 'in'; if (!msg.state) { ui.finalSeen = false; } render(); }
        else if (msg.type === 'error') toast(msg.msg);
        else if (msg.type === 'reject') { leave(); S.error = msg.reason; render(); }
      },
      onClose() {
        dbg('client: connection closed');
        if (S.mode !== 'client') return;
        S.status = 'lost';
        if (S.view) toast('Connection to the host was lost. Reconnecting…');
        render();
        scheduleReconnect();
      },
      onError(err) {
        dbg('client: error', err && err.type);
        if (S.mode !== 'client') return;
        if (S.status === 'in' || S.status === 'lost' || K.retry > 0) { S.status = 'lost'; render(); scheduleReconnect(); return; }
        const msg = Net.friendlyError(err);
        leave();
        S.error = msg;
        render();
      }
    });
  }

  function scheduleReconnect() {
    clearTimeout(K.retryTimer);
    if (K.retry++ > 30) { S.error = 'Could not reconnect to the host.'; render(); return; }
    K.retryTimer = setTimeout(() => { if (S.mode === 'client') connectClient(); }, 3000);
  }

  function leave() {
    if (S.mode === 'client' && K.net) { try { K.net.send({ type: 'leave' }); } catch (e) { /* ignore */ } K.net.close(); K.net = null; clearTimeout(K.retryTimer); }
    if (S.mode === 'host' && H.net) { H.net.close(); H.net = null; }
    clearTimeout(H.botTimer); H.botTimer = null;
    S.mode = 'home'; S.view = null; S.me = null; S.seats = []; S.modal = null; S.handoff = null; S.status = ''; S.code = null;
    history.replaceState(null, '', location.pathname + (suffix ? '?' + suffix.slice(1) : ''));
  }

  // ---------- events ----------
  const handlers = {
    host() { if (!readName()) return; openHost(false); },
    join() {
      if (!readName()) return;
      const code = (document.getElementById('code').value || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{5}$/.test(code)) { S.error = 'Enter the 5-character room code.'; render(); return; }
      joinRoom(code);
    },
    'local-add'() { saveSeatNames(); S.localSeats.push({ name: 'Player ' + (S.localSeats.length + 1), bot: false }); store.set('ff-local-seats', S.localSeats); render(); },
    'local-bot'() { saveSeatNames(); S.localSeats.push({ name: BOT_NAMES[S.localSeats.filter(s => s.bot).length % BOT_NAMES.length], bot: true }); store.set('ff-local-seats', S.localSeats); render(); },
    'local-remove'(d) { saveSeatNames(); S.localSeats.splice(+d.i, 1); store.set('ff-local-seats', S.localSeats); render(); },
    'local-start'() {
      saveSeatNames();
      if (!S.localSeats.some(s => !s.bot)) { S.error = 'Add at least one human player.'; render(); return; }
      startLocal(false);
    },
    'resume-host'() { readName(); openHost(true); },
    'resume-local'() { startLocal(true); },
    forget(d) { store.del(d.k); render(); },
    rules() { S.modal = 'rules'; render(); },
    'copy-link'() {
      const link = inviteLink();
      const done = () => toast('Invite link copied. Send it to your friends.');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, () => toast('Copy this link: ' + link));
      else toast('Copy this link: ' + link);
    },
    'add-bot'() { if (H.seats.length >= 5 || H.state) return; const n = H.seats.filter(s => s.bot).length; H.seats.push({ pid: 'p' + (H.nextId++), name: BOT_NAMES[n % BOT_NAMES.length], bot: true, connected: true }); hostSync(); },
    'remove-seat'(d) {
      if (H.state) return;
      const seat = H.seats.find(s => s.pid === d.pid);
      if (!seat || seat.host) return;
      if (seat.cid) { H.net.send(seat.cid, { type: 'reject', reason: 'The host removed you from the room.' }); if (H.net.drop) H.net.drop(seat.cid); }
      H.seats = H.seats.filter(s => s !== seat); hostSync();
    },
    start() { if (S.mode === 'host' && !H.state) startGame(); },
    again() { if (S.mode === 'host' || S.mode === 'local') { H.seats.forEach(s => { if (s.host || s.bot || S.mode === 'local') s.connected = true; }); startGame(); } },
    leave() { S.modal = 'leave'; render(); },
    'leave-yes'() { if (S.mode === 'local' && H.state && H.state.phase === 'over') store.del('ff-local'); if (S.mode === 'host' && H.state && H.state.phase === 'over') store.del('ff-host'); leave(); render(); },
    'close-modal'() { S.modal = null; render(); },
    'show-final'() { S.modal = 'final'; render(); },
    'open-setup'() { render(); },
    'open-bonus'() { render(); },
    'handoff-ok'() { S.handoff = null; ui.viewing = S.me; render(); },
    view(d) { ui.viewing = d.pid; render(); },
    zoom(d) { if (d.id) { S.modal = { zoom: d.id }; render(); } },
    // setup
    'setup-bird'(d) { const st = ui.setup; const i = st.keep.indexOf(d.id); if (i >= 0) st.keep.splice(i, 1); else st.keep.push(d.id); while (st.disc.length > st.keep.length) st.disc.pop(); render(); },
    'setup-food'(d) { const st = ui.setup; const i = st.disc.indexOf(d.food); if (i >= 0) st.disc.splice(i, 1); else if (st.disc.length < st.keep.length) st.disc.push(d.food); else toast('Keep another bird first: you give up 1 food per bird kept.'); render(); },
    'setup-bonus'(d) { ui.setup.bonus = d.id; render(); },
    'setup-confirm'() { const st = ui.setup; act({ t: 'setup', keep: st.keep.slice(), discard: st.disc.slice(), bonus: st.bonus }); },
    // turn
    hand(d) {
      const v = S.view;
      if (myPend(v, 'action')) {
        if (ui.sel === d.id) { ui.sel = null; ui.wild = []; }
        else {
          ui.sel = d.id; ui.wild = [];
          const b = BIRD[d.id];
          if (b.wild) {
            const me = E.getPlayer(v, S.me);
            const h = b.hab.find(x => E.canPlay(v, me, d.id, x).ok) || b.hab[0];
            const chk = E.canPlay(v, me, d.id, h);
            if (chk.ok) ui.wild = chk.wildPay.slice();
          }
        }
        ui.viewing = S.me;
        render();
      } else if (myPend(v) && ((v.pending.kind === 'trade' && v.pending.hab === 'F') || (v.pending.kind === 'yesno' && v.pending.needCard))) {
        ui.pickCard = ui.pickCard === d.id ? null : d.id; render();
      } else { S.modal = { zoom: d.id }; render(); }
    },
    wild(d) { ui.wild = [d.food]; render(); },
    'cancel-sel'() { ui.sel = null; ui.wild = []; render(); },
    'play-here'(d) { if (ui.sel) act({ t: 'play', card: ui.sel, hab: d.hab, wild: ui.wild.length ? ui.wild : undefined }); },
    habitat(d) { act({ t: 'habitat', hab: d.hab }); },
    die(d) {
      const face = S.view.feeder[+d.i];
      if (face === 'worm/seed') { ui.dieChoice = +d.i; render(); }
      else act({ t: 'die', i: +d.i });
    },
    'die-pick'(d) { const i = ui.dieChoice; ui.dieChoice = null; act({ t: 'die', i, pick: d.food }); },
    'die-cancel'() { ui.dieChoice = null; render(); },
    reroll() { act({ t: 'reroll' }); },
    slot(d) {
      const v = S.view, me = E.getPlayer(v, S.me);
      const sl = me.board[d.hab][+d.i];
      const key = d.hab + ':' + d.i;
      const placed = Object.values(ui.eggPlace).reduce((a, n) => a + n, 0);
      if (sl.eggs + (ui.eggPlace[key] || 0) < BIRD[sl.card].eggs && placed < v.pending.left) { ui.eggPlace[key] = (ui.eggPlace[key] || 0) + 1; render(); }
    },
    'egg-reset'() { ui.eggPlace = {}; render(); },
    'egg-confirm'() {
      const place = Object.keys(ui.eggPlace).map(k => { const [h, i] = k.split(':'); return { h, i: +i, n: ui.eggPlace[k] }; });
      act({ t: 'eggs', place });
    },
    tray(d) { act({ t: 'draw', from: 'tray', i: +d.i }); },
    deck() { act({ t: 'draw', from: 'deck' }); },
    'trade-yes'() { act({ t: 'trade', accept: true, card: ui.pickCard || undefined }); },
    'trade-food'(d) { act({ t: 'trade', accept: true, food: d.food }); },
    'trade-no'() { act({ t: 'trade', accept: false }); },
    'power-yes'() { act({ t: 'power', accept: true, card: ui.pickCard || undefined }); },
    'power-no'() { act({ t: 'power', accept: false }); },
    'bonus-pick'(d) { act({ t: 'bonus', pick: d.id }); }
  };

  function readName() {
    const el = document.getElementById('name');
    const name = ((el && el.value) || S.name || '').trim().slice(0, 16);
    if (!name) { S.error = 'Enter your name first.'; render(); const n = document.getElementById('name'); if (n) n.focus(); return false; }
    S.name = name; store.set('ff-name', name);
    return true;
  }
  function saveSeatNames() {
    document.querySelectorAll('.seatinput').forEach(el => { const s = S.localSeats[+el.dataset.i]; if (s) s.name = el.value; });
    store.set('ff-local-seats', S.localSeats);
  }

  app.addEventListener('click', e => {
    const t = e.target.closest('[data-act]');
    if (!t || t.disabled) return;
    // clicks inside a modal box should not hit the backdrop's close handler
    if (t.classList.contains('modal-back') && e.target.closest('[data-stop]')) return;
    const fn = handlers[t.dataset.act];
    if (fn) { e.preventDefault(); fn(t.dataset, e); }
  });
  app.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); }
    if (e.key === 'Enter' && e.target.id === 'code') handlers.join();
    if (e.key === 'Escape' && S.modal && S.modal !== 'setup') { S.modal = null; render(); }
  });
  app.addEventListener('input', e => {
    if (e.target.id === 'name') { S.name = e.target.value; store.set('ff-name', S.name.trim()); }
    if (e.target.classList.contains('seatinput')) { const s = S.localSeats[+e.target.dataset.i]; if (s) { s.name = e.target.value; store.set('ff-local-seats', S.localSeats); } }
  });

  // Hover preview for small board cards
  const preview = document.createElement('div');
  preview.className = 'preview';
  document.body.appendChild(preview);
  const canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;
  if (canHover) {
    app.addEventListener('mousemove', e => {
      const c = e.target.closest('.card.sm');
      if (!c) { preview.style.display = 'none'; return; }
      if (preview.dataset.id !== c.dataset.card) { preview.innerHTML = cardHTML(c.dataset.card); preview.dataset.id = c.dataset.card; }
      preview.style.display = 'block';
      const w = 170, h = 250;
      let x = e.clientX + 18, y = e.clientY - h / 2;
      if (x + w > window.innerWidth) x = e.clientX - w - 18;
      y = Math.max(8, Math.min(window.innerHeight - h - 8, y));
      preview.style.left = x + 'px'; preview.style.top = y + 'px';
    });
    app.addEventListener('mouseleave', () => { preview.style.display = 'none'; });
  }

  // Warn the host before closing the tab mid-game
  window.addEventListener('beforeunload', e => {
    if (S.mode === 'host' && H.state && H.state.phase !== 'over') { e.preventDefault(); e.returnValue = ''; }
  });

  // Debug hook for automated tests
  window.__ff = { S, H, ui, E, C };

  render();
})();
