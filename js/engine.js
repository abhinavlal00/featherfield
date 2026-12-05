/* Featherfield rules engine. Pure state machine: no DOM, no network.
   The host runs it; everyone else only receives redacted copies of the state. */
(function (root) {
  'use strict';
  const C = root.FFCards || (typeof require !== 'undefined' ? require('./cards.js') : null);
  const { FOODS, BIRD, BONUS_BY, GOAL_BY, HAB_NAME, FOOD_ICON } = C;

  const DIE_FACES = ['worm', 'seed', 'fish', 'berry', 'mouse', 'worm/seed'];
  const HABS = ['F', 'G', 'W'];
  const STRENGTH = { F: [1, 1, 2, 2, 3, 3], G: [2, 2, 3, 3, 4, 4], W: [1, 1, 2, 2, 3, 3] };
  const ACTION_NAME = { F: 'Gain food', G: 'Lay eggs', W: 'Draw cards' };
  const TRADE_TEXT = { F: 'Discard 1 card for +1 food', G: 'Pay 1 food for +1 egg', W: 'Discard 1 egg for +1 card' };
  const TRIG = { F: 'food', G: 'lay', W: 'cards' };
  const EGG_COST = [0, 1, 1, 2, 2];
  const ROUND_TURNS = [8, 7, 6, 5];
  const GOAL_PTS = [[4, 1, 0], [5, 2, 1], [6, 3, 2], [7, 4, 3]];
  const MAX_PLAYERS = 5;

  // ---------- helpers ----------
  function rand(s) { // mulberry32, state kept in s.rng so games are reproducible
    let t = (s.rng = (s.rng + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand(s) * (i + 1));
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }
  const rollDie = s => DIE_FACES[Math.floor(rand(s) * 6)];
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const getPlayer = (s, pid) => s.players.find(p => p.id === pid);
  const slotsOf = p => HABS.reduce((a, h) => a.concat(p.board[h]), []);
  const totalEggs = p => slotsOf(p).reduce((a, sl) => a + sl.eggs, 0);
  const eggRoom = p => slotsOf(p).reduce((a, sl) => a + Math.max(0, BIRD[sl.card].eggs - sl.eggs), 0);
  const foodTotal = p => FOODS.reduce((a, f) => a + p.food[f], 0);
  const cardsAvailable = s => s.deck.length + s.discard.length + s.tray.filter(Boolean).length;
  const canReroll = s => s.feeder.length > 0 && s.feeder.every(f => f === s.feeder[0]);
  const faceIcon = f => f === 'worm/seed' ? FOOD_ICON.worm + '/' + FOOD_ICON.seed : FOOD_ICON[f];

  function log(s, msg) {
    s.logN = (s.logN || 0) + 1;
    s.log.push({ n: s.logN, r: s.round, m: msg });
    if (s.log.length > 200) s.log.splice(0, s.log.length - 200);
  }
  function drawDeck(s) {
    if (!s.deck.length) {
      if (!s.discard.length) return null;
      s.deck = shuffle(s, s.discard);
      s.discard = [];
      log(s, 'The discard pile was shuffled into a new deck.');
    }
    return s.deck.pop();
  }
  function drawBonus(s) {
    if (!s.bonusDeck.length) {
      if (!s.bonusDiscard.length) return null;
      s.bonusDeck = shuffle(s, s.bonusDiscard);
      s.bonusDiscard = [];
    }
    return s.bonusDeck.pop();
  }
  function refillTray(s) {
    for (let i = 0; i < 3; i++) if (!s.tray[i]) s.tray[i] = drawDeck(s);
  }
  function rollFeeder(s) {
    s.feeder = [];
    for (let i = 0; i < 5; i++) s.feeder.push(rollDie(s));
  }
  function habitatInfo(p, hab) {
    const count = p.board[hab].length;
    return { count, n: STRENGTH[hab][count], trade: count % 2 === 1, eggCost: count < 5 ? EGG_COST[count] : null };
  }

  // ---------- game creation ----------
  function createGame(list, opts) {
    opts = opts || {};
    if (!list.length || list.length > MAX_PLAYERS) throw new Error('Featherfield needs 1 to 5 players');
    const seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 2147483647);
    const s = {
      v: 1, rng: seed | 0, phase: 'setup', round: 0, first: 0, cur: 0,
      players: list.map(p => ({
        id: p.id, name: p.name, bot: !!p.bot, hand: [],
        food: { worm: 1, seed: 1, fish: 1, berry: 1, mouse: 1 },
        board: { F: [], G: [], W: [] }, bonus: [], setup: null, actionsLeft: 0, pinkUsed: []
      })),
      deck: [], discard: [], tray: [null, null, null], feeder: [],
      bonusDeck: [], bonusDiscard: [], goals: [], goalScores: [],
      pending: null, queue: [], ctx: null, log: [], logN: 0, final: null
    };
    s.deck = shuffle(s, C.BIRDS.map(b => b.id));
    s.bonusDeck = shuffle(s, C.BONUS.map(b => b.id));
    s.goals = shuffle(s, C.GOALS.map(g => g.id)).slice(0, 4);
    s.players.forEach(p => {
      const birds = [];
      for (let i = 0; i < 5; i++) birds.push(drawDeck(s));
      p.setup = { birds, bonus: [drawBonus(s), drawBonus(s)], done: false };
    });
    refillTray(s);
    rollFeeder(s);
    log(s, 'New game for ' + s.players.map(p => p.name).join(', ') + '. Everyone picks their starting birds.');
    return s;
  }

  // ---------- validation ----------
  function canPlay(s, p, cardId, hab, wild) {
    const b = BIRD[cardId];
    if (!b || p.hand.indexOf(cardId) < 0) return { ok: false, reason: 'That bird is not in your hand.' };
    if (HABS.indexOf(hab) < 0 || b.hab.indexOf(hab) < 0) return { ok: false, reason: b.name + ' cannot live in that habitat.' };
    const row = p.board[hab];
    if (row.length >= 5) return { ok: false, reason: 'Your ' + HAB_NAME[hab].toLowerCase() + ' is full.' };
    const left = Object.assign({}, p.food);
    for (const f in b.cost) {
      if (left[f] < b.cost[f]) return { ok: false, reason: 'You need more ' + FOOD_ICON[f] + ' ' + f + '.' };
      left[f] -= b.cost[f];
    }
    const wildPay = [];
    if (b.wild) {
      if (Array.isArray(wild) && wild.length === b.wild) {
        for (const f of wild) {
          if (FOODS.indexOf(f) < 0 || left[f] < 1) return { ok: false, reason: 'You do not have that food to pay with.' };
          left[f]--; wildPay.push(f);
        }
      } else {
        for (let k = 0; k < b.wild; k++) {
          const f = FOODS.slice().sort((x, y) => left[y] - left[x])[0];
          if (left[f] < 1) return { ok: false, reason: 'You need more food.' };
          left[f]--; wildPay.push(f);
        }
      }
    }
    const eggCost = EGG_COST[row.length];
    if (totalEggs(p) < eggCost) return { ok: false, reason: 'You need ' + plural(eggCost, 'egg') + ' on your birds to play there.' };
    return { ok: true, wildPay, eggCost };
  }

  function removeEggs(p, n, except) {
    for (let k = 0; k < n; k++) {
      let best = null;
      slotsOf(p).forEach(sl => { if (sl !== except && sl.eggs > 0 && (!best || sl.eggs > best.eggs)) best = sl; });
      if (!best) return false;
      best.eggs--;
    }
    return true;
  }

  // ---------- public apply ----------
  function apply(s, pid, a) {
    let err;
    try {
      err = handle(s, pid, a);
      if (!err) run(s);
    } catch (e) {
      return { ok: false, error: 'Rules error: ' + e.message };
    }
    return err ? { ok: false, error: err } : { ok: true };
  }

  function handle(s, pid, a) {
    if (!a || typeof a !== 'object') return 'That move was not understood.';
    const p = getPlayer(s, pid);
    if (!p) return 'You are not seated in this game.';
    if (s.phase === 'over') return 'The game is over.';
    if (s.phase === 'setup') return a.t === 'setup' ? doSetup(s, p, a) : 'Finish choosing your starting hand first.';
    const pend = s.pending;
    if (!pend || pend.pid !== pid) return 'It is not your move.';
    switch (pend.kind) {
      case 'action': return doAction(s, p, a);
      case 'trade': return doTrade(s, p, a, pend);
      case 'food': return doFood(s, p, a, pend);
      case 'eggs': return doEggs(s, p, a, pend);
      case 'cards': return doCards(s, p, a, pend);
      case 'yesno': return doYesNo(s, p, a, pend);
      case 'bonus': return doBonus(s, p, a, pend);
    }
    return 'Unexpected move.';
  }

  // ---------- setup ----------
  function doSetup(s, p, a) {
    if (p.setup.done) return 'You have already chosen your starting hand.';
    const keep = Array.isArray(a.keep) ? a.keep : [];
    const disc = Array.isArray(a.discard) ? a.discard : [];
    if (new Set(keep).size !== keep.length || keep.some(id => p.setup.birds.indexOf(id) < 0)) return 'Keep birds from your starting five.';
    if (disc.length !== keep.length) return 'Discard 1 food for each bird you keep.';
    const need = {};
    for (const f of disc) need[f] = (need[f] || 0) + 1;
    for (const f in need) if (FOODS.indexOf(f) < 0 || p.food[f] < need[f]) return 'You do not have that food to discard.';
    if (p.setup.bonus.indexOf(a.bonus) < 0) return 'Choose one of your two bonus cards.';
    p.hand = keep.slice();
    p.setup.birds.forEach(id => { if (keep.indexOf(id) < 0) s.discard.push(id); });
    disc.forEach(f => { p.food[f]--; });
    p.bonus = [a.bonus];
    p.setup.bonus.forEach(id => { if (id !== a.bonus) s.bonusDiscard.push(id); });
    p.setup = { birds: [], bonus: [], done: true };
    log(s, p.name + ' kept ' + plural(keep.length, 'bird') + ' and ' + plural(5 - keep.length, 'food') + '.');
    if (s.players.every(q => q.setup.done)) startPlay(s);
    return null;
  }

  function startPlay(s) {
    s.phase = 'play';
    s.round = 0; s.first = 0; s.cur = 0;
    s.players.forEach(p => { p.actionsLeft = ROUND_TURNS[0]; });
    log(s, 'Round 1 begins. Goal: ' + GOAL_BY[s.goals[0]].name + '.');
    startTurn(s);
  }

  function startTurn(s) {
    const p = s.players[s.cur];
    p.pinkUsed = [];
    s.pending = { pid: p.id, kind: 'action' };
  }

  // ---------- main actions ----------
  function doAction(s, p, a) {
    if (a.t === 'play') {
      const chk = canPlay(s, p, a.card, a.hab, a.wild);
      if (!chk.ok) return chk.reason;
      const b = BIRD[a.card];
      for (const f in b.cost) p.food[f] -= b.cost[f];
      chk.wildPay.forEach(f => { p.food[f]--; });
      removeEggs(p, chk.eggCost);
      p.hand.splice(p.hand.indexOf(a.card), 1);
      p.board[a.hab].push({ card: a.card, eggs: 0, cache: 0, tuck: 0 });
      const idx = p.board[a.hab].length - 1;
      log(s, p.name + ' played ' + b.name + ' in their ' + HAB_NAME[a.hab].toLowerCase() +
        (chk.eggCost ? ', paying ' + plural(chk.eggCost, 'egg') : '') + '.');
      s.pending = null;
      s.ctx = { kind: 'play', hab: a.hab };
      if (b.power && b.power.when === 'white') s.queue.push({ k: 'power', pid: p.id, hab: a.hab, idx });
      s.queue.push({ k: 'pink', trig: 'play', actor: p.id });
      s.queue.push({ k: 'end' });
      return null;
    }
    if (a.t === 'habitat') {
      if (HABS.indexOf(a.hab) < 0) return 'Pick a habitat.';
      const info = habitatInfo(p, a.hab);
      s.pending = null;
      s.ctx = { kind: 'habitat', hab: a.hab, n: info.n, extra: 0 };
      log(s, p.name + ' activated their ' + HAB_NAME[a.hab].toLowerCase() + ': ' + ACTION_NAME[a.hab].toLowerCase() + '.');
      if (info.trade) s.queue.push({ k: 'trade', pid: p.id, hab: a.hab });
      s.queue.push({ k: 'main', pid: p.id, hab: a.hab });
      for (let i = p.board[a.hab].length - 1; i >= 0; i--) {
        const pw = BIRD[p.board[a.hab][i].card].power;
        if (pw && pw.when === 'brown') s.queue.push({ k: 'power', pid: p.id, hab: a.hab, idx: i });
      }
      s.queue.push({ k: 'pink', trig: TRIG[a.hab], actor: p.id });
      s.queue.push({ k: 'end' });
      return null;
    }
    return 'Play a bird or choose a habitat action.';
  }

  function run(s) {
    let guard = 0;
    while (!s.pending && s.queue.length && s.phase === 'play') {
      if (++guard > 1000) throw new Error('task loop');
      execTask(s, s.queue.shift());
    }
  }

  function execTask(s, t) {
    if (t.k === 'end') return endTurn(s);
    if (t.k === 'pink') return runPink(s, t);
    const p = getPlayer(s, t.pid);
    if (t.k === 'trade') {
      let ok = false;
      if (t.hab === 'F') ok = p.hand.length > 0;
      if (t.hab === 'G') ok = foodTotal(p) > 0 && eggRoom(p) > s.ctx.n;
      if (t.hab === 'W') ok = totalEggs(p) > 0 && cardsAvailable(s) > s.ctx.n;
      if (ok) s.pending = { pid: p.id, kind: 'trade', hab: t.hab };
      return;
    }
    if (t.k === 'main') {
      const n = s.ctx.n + s.ctx.extra;
      if (t.hab === 'F') {
        if (!s.feeder.length) rollFeeder(s);
        s.pending = { pid: p.id, kind: 'food', left: n, total: n };
      } else if (t.hab === 'G') {
        const room = eggRoom(p);
        if (!room) log(s, p.name + ' has no room for eggs.');
        else s.pending = { pid: p.id, kind: 'eggs', left: Math.min(n, room), total: Math.min(n, room) };
      } else {
        if (!cardsAvailable(s)) log(s, 'There are no cards left to draw.');
        else s.pending = { pid: p.id, kind: 'cards', left: n, total: n };
      }
      return;
    }
    if (t.k === 'power') {
      const slot = p.board[t.hab][t.idx];
      if (slot) doPower(s, p, t.hab, t.idx, BIRD[slot.card].power);
    }
  }

  function runPink(s, t) {
    const n = s.players.length;
    const start = s.players.findIndex(p => p.id === t.actor);
    for (let k = 1; k < n; k++) {
      const q = s.players[(start + k) % n];
      HABS.forEach(h => q.board[h].forEach((sl, i) => {
        const pw = BIRD[sl.card].power;
        if (!pw || pw.when !== 'pink' || pw.trig !== t.trig) return;
        const key = h + i;
        if (q.pinkUsed.indexOf(key) >= 0) return;
        q.pinkUsed.push(key);
        doEffect(s, q, sl, pw.effect, q.name + '’s ' + BIRD[sl.card].name);
      }));
    }
  }

  function doEffect(s, p, slot, e, who) {
    const n = e.n || 1;
    if (e.type === 'gain') {
      p.food[e.food] += n;
      log(s, who + ' gained ' + n + ' ' + FOOD_ICON[e.food] + '.');
    } else if (e.type === 'cache') {
      slot.cache += n;
      log(s, who + ' cached ' + n + ' ' + FOOD_ICON[e.food] + '.');
    } else if (e.type === 'layThis') {
      const add = Math.min(n, BIRD[slot.card].eggs - slot.eggs);
      slot.eggs += add;
      log(s, who + (add ? ' laid ' + plural(add, 'egg') + '.' : ' had no room for an egg.'));
    } else if (e.type === 'tuck') {
      let k = 0;
      for (let i = 0; i < n; i++) { if (drawDeck(s)) { slot.tuck++; k++; } }
      log(s, who + ' tucked ' + plural(k, 'card') + ' from the deck.');
    }
  }

  function doPower(s, p, hab, idx, pw) {
    if (!pw) return;
    const slot = p.board[hab][idx];
    const b = BIRD[slot.card];
    const who = p.name + '’s ' + b.name;
    switch (pw.type) {
      case 'gain': case 'cache': case 'layThis': case 'tuck':
        doEffect(s, p, slot, pw, who); break;
      case 'layNest': {
        let n = 0;
        slotsOf(p).forEach(sl => {
          const bb = BIRD[sl.card];
          if ((bb.nest === pw.nest || bb.nest === 'star') && sl.eggs < bb.eggs) { sl.eggs++; n++; }
        });
        log(s, who + ' laid ' + plural(n, 'egg') + ' on ' + pw.nest + '-nest birds.');
        break;
      }
      case 'draw': {
        let n = 0;
        for (let i = 0; i < pw.n; i++) { const id = drawDeck(s); if (id) { p.hand.push(id); n++; } }
        log(s, who + ' drew ' + plural(n, 'card') + '.');
        break;
      }
      case 'hunt': {
        const id = drawDeck(s);
        if (!id) { log(s, who + ' found no card to reveal.'); break; }
        const t = BIRD[id];
        if (t.wing < pw.max) { slot.tuck++; log(s, who + ' revealed ' + t.name + ' (' + t.wing + ' cm) and tucked it.'); }
        else { s.discard.push(id); log(s, who + ' revealed ' + t.name + ' (' + t.wing + ' cm). Too big, so it was discarded.'); }
        break;
      }
      case 'roll': {
        const k = 5 - s.feeder.length;
        if (k <= 0) { log(s, who + ' had no dice to roll: all 5 are in the birdfeeder.'); break; }
        const faces = [];
        for (let i = 0; i < k; i++) faces.push(rollDie(s));
        const hit = faces.some(f => f === pw.food || (f === 'worm/seed' && (pw.food === 'worm' || pw.food === 'seed')));
        if (hit) slot.cache++;
        log(s, who + ' rolled ' + faces.map(faceIcon).join(' ') + (hit ? ' and cached 1 ' + FOOD_ICON[pw.food] + '.' : ' and missed.'));
        break;
      }
      case 'feeder': {
        let i = s.feeder.indexOf(pw.food);
        if (i < 0 && (pw.food === 'worm' || pw.food === 'seed')) i = s.feeder.indexOf('worm/seed');
        if (i < 0) { log(s, who + ' found no ' + FOOD_ICON[pw.food] + ' in the birdfeeder.'); break; }
        s.feeder.splice(i, 1);
        p.food[pw.food]++;
        log(s, who + ' took 1 ' + FOOD_ICON[pw.food] + ' from the birdfeeder.');
        if (!s.feeder.length) { rollFeeder(s); log(s, 'The birdfeeder was empty, so all 5 dice were rolled.'); }
        break;
      }
      case 'allGain':
        s.players.forEach(q => { q.food[pw.food]++; });
        log(s, who + ': every player gained 1 ' + FOOD_ICON[pw.food] + '.');
        break;
      case 'allDraw': {
        const n = s.players.length, start = s.players.indexOf(p);
        for (let k = 0; k < n; k++) { const q = s.players[(start + k) % n]; const id = drawDeck(s); if (id) q.hand.push(id); }
        log(s, who + ': every player drew 1 card.');
        break;
      }
      case 'tuckHandDraw': case 'tuckHandLay': case 'tuckHandGain':
        if (p.hand.length) s.pending = { pid: p.id, kind: 'yesno', hab, idx, card: slot.card, needCard: true };
        break;
      case 'eggToCards':
        if (slotsOf(p).some(sl => sl !== slot && sl.eggs > 0) && cardsAvailable(s)) {
          s.pending = { pid: p.id, kind: 'yesno', hab, idx, card: slot.card, needCard: false };
        }
        break;
      case 'bonusDraw': {
        const opts = [];
        for (let i = 0; i < 2; i++) { const id = drawBonus(s); if (id) opts.push(id); }
        if (opts.length === 1) { p.bonus.push(opts[0]); log(s, who + ' gave ' + p.name + ' a bonus card.'); }
        else if (opts.length === 2) s.pending = { pid: p.id, kind: 'bonus', options: opts, card: slot.card };
        break;
      }
    }
  }

  // ---------- decisions ----------
  function doTrade(s, p, a, pend) {
    if (a.t !== 'trade') return 'Choose whether to use the bonus.';
    if (!a.accept) { s.pending = null; return null; }
    if (pend.hab === 'F') {
      const i = p.hand.indexOf(a.card);
      if (i < 0) return 'Pick a card from your hand to discard.';
      p.hand.splice(i, 1); s.discard.push(a.card);
      log(s, p.name + ' discarded ' + BIRD[a.card].name + ' for 1 extra food.');
    } else if (pend.hab === 'G') {
      if (FOODS.indexOf(a.food) < 0 || p.food[a.food] < 1) return 'Pick a food you have.';
      p.food[a.food]--;
      log(s, p.name + ' paid 1 ' + FOOD_ICON[a.food] + ' for 1 extra egg.');
    } else {
      if (!removeEggs(p, 1)) return 'You have no eggs to discard.';
      log(s, p.name + ' discarded 1 egg for 1 extra card.');
    }
    s.ctx.extra = 1;
    s.pending = null;
    return null;
  }

  function doFood(s, p, a, pend) {
    if (a.t === 'reroll') {
      if (!canReroll(s)) return 'You can reroll only when every die in the birdfeeder shows the same face.';
      rollFeeder(s);
      log(s, p.name + ' rerolled the birdfeeder.');
      return null;
    }
    if (a.t !== 'die') return 'Take food from the birdfeeder.';
    const face = s.feeder[a.i];
    if (face == null) return 'Pick a die in the birdfeeder.';
    let food = face;
    if (face === 'worm/seed') {
      if (a.pick !== 'worm' && a.pick !== 'seed') return 'Choose worm or seed.';
      food = a.pick;
    }
    s.feeder.splice(a.i, 1);
    p.food[food]++;
    pend.left--;
    log(s, p.name + ' took ' + FOOD_ICON[food] + ' from the birdfeeder.');
    if (!s.feeder.length) { rollFeeder(s); log(s, 'The birdfeeder was empty, so all 5 dice were rolled.'); }
    if (pend.left <= 0) s.pending = null;
    return null;
  }

  function doEggs(s, p, a, pend) {
    if (a.t !== 'eggs' || !Array.isArray(a.place)) return 'Place your eggs on your birds.';
    const adds = {};
    let total = 0;
    for (const pl of a.place) {
      const row = p.board[pl && pl.h];
      const n = pl ? (pl.n | 0) : 0;
      if (!row || !row[pl.i] || n < 0) return 'Pick one of your birds.';
      const key = pl.h + ':' + pl.i;
      adds[key] = (adds[key] || 0) + n;
      total += n;
    }
    if (total < 1) return 'Place at least 1 egg.';
    if (total > pend.left) return 'You can lay ' + plural(pend.left, 'egg') + '.';
    for (const key in adds) {
      const [h, i] = key.split(':');
      const sl = p.board[h][+i];
      if (sl.eggs + adds[key] > BIRD[sl.card].eggs) return BIRD[sl.card].name + ' does not have room for that many eggs.';
    }
    for (const key in adds) { const [h, i] = key.split(':'); p.board[h][+i].eggs += adds[key]; }
    log(s, p.name + ' laid ' + plural(total, 'egg') + '.');
    s.pending = null;
    return null;
  }

  function doCards(s, p, a, pend) {
    if (a.t !== 'draw') return 'Draw from the tray or the deck.';
    if (a.from === 'tray') {
      const id = s.tray[a.i];
      if (!id) return 'That tray spot is empty.';
      s.tray[a.i] = null;
      p.hand.push(id);
      log(s, p.name + ' took ' + BIRD[id].name + ' from the tray.');
    } else if (a.from === 'deck') {
      const id = drawDeck(s);
      if (!id) return 'The deck is empty.';
      p.hand.push(id);
      log(s, p.name + ' drew a card from the deck.');
    } else return 'Draw from the tray or the deck.';
    pend.left--;
    if (pend.left <= 0 || !cardsAvailable(s)) s.pending = null;
    return null;
  }

  function doYesNo(s, p, a, pend) {
    if (a.t !== 'power') return 'Choose whether to use this power.';
    const slot = p.board[pend.hab][pend.idx];
    const b = BIRD[slot.card], pw = b.power;
    if (!a.accept) { log(s, p.name + ' skipped ' + b.name + '’s power.'); s.pending = null; return null; }
    if (pend.needCard) {
      const i = p.hand.indexOf(a.card);
      if (i < 0) return 'Pick a card from your hand to tuck.';
      p.hand.splice(i, 1);
      slot.tuck++;
      let extra = '';
      if (pw.type === 'tuckHandDraw') { const id = drawDeck(s); if (id) { p.hand.push(id); extra = ' and drew 1 card'; } }
      else if (pw.type === 'tuckHandLay') { if (slot.eggs < b.eggs) { slot.eggs++; extra = ' and laid 1 egg'; } }
      else if (pw.type === 'tuckHandGain') { p.food[pw.food]++; extra = ' and gained 1 ' + FOOD_ICON[pw.food]; }
      log(s, p.name + ' tucked a card behind ' + b.name + extra + '.');
    } else if (pw.type === 'eggToCards') {
      if (!removeEggs(p, 1, slot)) return 'You have no eggs on your other birds.';
      let n = 0;
      for (let k = 0; k < pw.n; k++) { const id = drawDeck(s); if (id) { p.hand.push(id); n++; } }
      log(s, p.name + ' discarded 1 egg to draw ' + plural(n, 'card') + ' with ' + b.name + '.');
    }
    s.pending = null;
    return null;
  }

  function doBonus(s, p, a, pend) {
    if (a.t !== 'bonus' || pend.options.indexOf(a.pick) < 0) return 'Pick one of the two bonus cards.';
    p.bonus.push(a.pick);
    pend.options.forEach(id => { if (id !== a.pick) s.bonusDiscard.push(id); });
    log(s, p.name + ' kept a new bonus card.');
    s.pending = null;
    return null;
  }

  // ---------- turn and round flow ----------
  function endTurn(s) {
    refillTray(s);
    s.players[s.cur].actionsLeft--;
    s.ctx = null;
    if (s.players.every(q => q.actionsLeft <= 0)) return endRound(s);
    let i = s.cur;
    do { i = (i + 1) % s.players.length; } while (s.players[i].actionsLeft <= 0);
    s.cur = i;
    startTurn(s);
  }

  function rankPoints(counts, table) {
    const pts = counts.map(() => 0);
    const values = Array.from(new Set(counts.filter(c => c > 0))).sort((a, b) => b - a);
    let pos = 0;
    values.forEach(v => {
      const tied = counts.map((c, i) => c === v ? i : -1).filter(i => i >= 0);
      let sum = 0;
      for (let k = 0; k < tied.length; k++) sum += table[pos + k] || 0;
      tied.forEach(i => { pts[i] = Math.floor(sum / tied.length); });
      pos += tied.length;
    });
    return pts;
  }

  function endRound(s) {
    const g = GOAL_BY[s.goals[s.round]];
    const counts = s.players.map(p => g.f(p));
    const pts = rankPoints(counts, GOAL_PTS[s.round]);
    s.goalScores[s.round] = { counts, pts };
    log(s, 'Round ' + (s.round + 1) + ' ends. ' + g.name + ': ' +
      s.players.map((p, i) => p.name + ' ' + counts[i] + ' (+' + pts[i] + ')').join(', ') + '.');
    s.tray.forEach(id => { if (id) s.discard.push(id); });
    s.tray = [null, null, null];
    refillTray(s);
    s.round++;
    if (s.round >= 4) return finish(s);
    s.first = (s.first + 1) % s.players.length;
    s.cur = s.first;
    s.players.forEach(p => { p.actionsLeft = ROUND_TURNS[s.round]; });
    log(s, 'Round ' + (s.round + 1) + ' begins. ' + s.players[s.first].name + ' goes first. Goal: ' + GOAL_BY[s.goals[s.round]].name + '.');
    startTurn(s);
  }

  function scores(s) {
    const list = s.players.map((p, i) => {
      const slots = slotsOf(p);
      const birds = slots.reduce((a, sl) => a + BIRD[sl.card].pts, 0);
      const eggs = slots.reduce((a, sl) => a + sl.eggs, 0);
      const cache = slots.reduce((a, sl) => a + sl.cache, 0);
      const tuck = slots.reduce((a, sl) => a + sl.tuck, 0);
      const bonusList = p.bonus.map(id => {
        const k = BONUS_BY[id];
        const count = slots.filter(sl => k.test(BIRD[sl.card], sl)).length;
        return { id, name: k.name, count, pts: count * k.per };
      });
      const bonus = bonusList.reduce((a, b) => a + b.pts, 0);
      const goals = s.goalScores.reduce((a, g) => a + (g ? g.pts[i] : 0), 0);
      const total = birds + bonus + goals + eggs + cache + tuck;
      return { id: p.id, name: p.name, birds, bonus, bonusList, goals, eggs, cache, tuck, total, foodLeft: foodTotal(p) };
    });
    const sorted = list.slice().sort((a, b) => b.total - a.total || b.foodLeft - a.foodLeft);
    list.forEach(x => {
      x.rank = 1 + sorted.findIndex(y => y.total === x.total && y.foodLeft === x.foodLeft);
    });
    return list;
  }

  function finish(s) {
    s.phase = 'over';
    s.pending = null;
    s.queue = [];
    s.final = scores(s);
    const winners = s.final.filter(x => x.rank === 1).map(x => x.name);
    log(s, 'Game over. ' + winners.join(' and ') + (winners.length > 1 ? ' tie' : ' wins') + ' with ' + s.final.find(x => x.rank === 1).total + ' points.');
  }

  // ---------- views ----------
  function redact(s, viewer, logLimit) {
    const r = JSON.parse(JSON.stringify(s));
    if (logLimit && r.log.length > logLimit) r.log = r.log.slice(-logLimit);
    r.deckCount = s.deck.length;
    r.discardCount = s.discard.length;
    r.deck = []; r.discard = []; r.bonusDeck = []; r.bonusDiscard = []; r.rng = 0; r.queue = [];
    r.players.forEach(p => {
      p.handCount = p.hand.length;
      p.bonusCount = p.bonus.length;
      if (p.id !== viewer && s.phase !== 'over') {
        p.hand = []; p.bonus = [];
        p.setup = { birds: [], bonus: [], done: p.setup.done };
      }
    });
    if (r.pending && r.pending.kind === 'bonus' && r.pending.pid !== viewer) r.pending.options = [];
    return r;
  }

  // ---------- simple computer player ----------
  function botMove(s, pid) {
    const p = getPlayer(s, pid);
    if (!p || s.phase === 'over') return null;
    if (s.phase === 'setup') {
      if (p.setup.done) return null;
      const birds = p.setup.birds.slice().sort((a, b) => C.costCount(BIRD[a]) - C.costCount(BIRD[b]));
      const keep = birds.slice(0, 3);
      const needed = {};
      keep.forEach(id => { for (const f in BIRD[id].cost) needed[f] = true; });
      const order = FOODS.slice().sort((a, b) => (needed[a] ? 1 : 0) - (needed[b] ? 1 : 0));
      return { t: 'setup', keep, discard: order.slice(0, keep.length), bonus: p.setup.bonus[0] };
    }
    const pend = s.pending;
    if (!pend || pend.pid !== pid) return null;
    const handValue = id => BIRD[id].pts + (BIRD[id].power ? 1 : 0);
    switch (pend.kind) {
      case 'action': {
        let best = null;
        p.hand.forEach(id => BIRD[id].hab.forEach(h => {
          const chk = canPlay(s, p, id, h);
          if (!chk.ok) return;
          const v = handValue(id) - chk.eggCost * 0.8 + (5 - p.board[h].length) * 0.2;
          if (!best || v > best.v) best = { v, card: id, hab: h };
        }));
        const late = s.round === 3 && p.actionsLeft <= 2;
        if (best && !(late && best.v < 3)) return { t: 'play', card: best.card, hab: best.hab };
        if (late && eggRoom(p) > 0) return { t: 'habitat', hab: 'G' };
        if (p.hand.length < 2) return { t: 'habitat', hab: 'W' };
        const anyEggCostBlocked = p.hand.some(id => BIRD[id].hab.some(h => {
          const c = canPlay(s, p, id, h);
          return !c.ok && /egg/.test(c.reason);
        }));
        if (anyEggCostBlocked && eggRoom(p) > 0) return { t: 'habitat', hab: 'G' };
        if (foodTotal(p) < 4) return { t: 'habitat', hab: 'F' };
        if (eggRoom(p) > 1) return { t: 'habitat', hab: 'G' };
        return { t: 'habitat', hab: p.hand.length > 4 ? 'F' : 'W' };
      }
      case 'trade':
        if (pend.hab === 'F' && p.hand.length > 3) {
          const worst = p.hand.slice().sort((a, b) => handValue(a) - handValue(b))[0];
          return { t: 'trade', accept: true, card: worst };
        }
        if (pend.hab === 'G' && foodTotal(p) >= 4) {
          const most = FOODS.slice().sort((a, b) => p.food[b] - p.food[a])[0];
          return { t: 'trade', accept: true, food: most };
        }
        return { t: 'trade', accept: false };
      case 'food': {
        const want = {};
        p.hand.forEach(id => { for (const f in BIRD[id].cost) want[f] = (want[f] || 0) + BIRD[id].cost[f] - p.food[f]; });
        let bi = 0, bv = -99;
        s.feeder.forEach((f, i) => {
          const v = f === 'worm/seed' ? Math.max(want.worm || 0, want.seed || 0) : (want[f] || 0);
          if (v > bv) { bv = v; bi = i; }
        });
        const face = s.feeder[bi];
        return { t: 'die', i: bi, pick: face === 'worm/seed' ? ((want.seed || 0) > (want.worm || 0) ? 'seed' : 'worm') : undefined };
      }
      case 'eggs': {
        const place = [];
        let left = pend.left;
        HABS.forEach(h => p.board[h].forEach((sl, i) => {
          const room = BIRD[sl.card].eggs - sl.eggs;
          const n = Math.min(room, left);
          if (n > 0) { place.push({ h, i, n }); left -= n; }
        }));
        return { t: 'eggs', place };
      }
      case 'cards': {
        let bi = -1, bv = -1;
        s.tray.forEach((id, i) => { if (id && handValue(id) > bv) { bv = handValue(id); bi = i; } });
        if (bi >= 0 && (bv >= 5 || !s.deck.length && !s.discard.length)) return { t: 'draw', from: 'tray', i: bi };
        if (s.deck.length || s.discard.length) return { t: 'draw', from: 'deck' };
        return { t: 'draw', from: 'tray', i: bi };
      }
      case 'yesno': {
        if (pend.needCard) {
          if (p.hand.length < 2) return { t: 'power', accept: false };
          const worst = p.hand.slice().sort((a, b) => handValue(a) - handValue(b))[0];
          return { t: 'power', accept: true, card: worst };
        }
        return { t: 'power', accept: p.hand.length < 4 };
      }
      case 'bonus':
        return { t: 'bonus', pick: pend.options[0] };
    }
    return null;
  }

  const Engine = {
    DIE_FACES, HABS, STRENGTH, ACTION_NAME, TRADE_TEXT, EGG_COST, ROUND_TURNS, GOAL_PTS, MAX_PLAYERS,
    createGame, apply, redact, canPlay, habitatInfo, scores, botMove,
    totalEggs, eggRoom, foodTotal, canReroll, slotsOf, getPlayer
  };
  root.FFEngine = Engine;
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
})(typeof globalThis !== 'undefined' ? globalThis : this);
