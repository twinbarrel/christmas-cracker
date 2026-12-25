// Whole table: 3 to 8 phones in a circle, each pulling a cracker with both neighbours.
// Everyone faces the middle and seats go to the left, so the player on seat i's left is seat i + 1.
// Cracker k is shared by seat k (on the left of their screen) and seat k + 1 (on the right of theirs).
// The host is seat 0. It works out all the tensions and keeps sending the whole state to everyone on
// topic 'a'. The others send their own tap counts on topic 'b', told apart by sender id.
const Ring = (() => {
  const MIN = 3, MAX = 8, NEEDED = 58, SEND_MS = 100;
  const COLOURS = [...CROWNS, ['', '#ffa3c4', '#c0507f'], ['', '#2fd0bd', '#0b6e63']];
  let R = null, lock = null, locking = false;

  const active = () => !!R && (role === 'a' || role === 'b') && R.code === code;
  // Relays are public, so every number that arrives is forced into range.
  const num = (v, max) => Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0;
  const int = (v, max) => Math.floor(num(v, max));
  const beside = (i, side, n = R.ids.length) => (i + (side ? n - 1 : 1)) % n; // side 0 is left, 1 is right
  const cracker = (i, side, n = R.ids.length) => side ? (i + n - 1) % n : i;
  // An offset for place i in a ring of n, so that neighbours differ in any list of 4 or more, last and first included.
  const spread = (i, n, len) => i === n - 1 && i % len === 0 ? i + 1 : i;
  const seat = id => ({ id, heardAt: performance.now(), rtt: 0, visit: -1, n: [0, 0], at: [-1e9, -1e9] });
  const gone = p => p.id !== me && performance.now() - p.heardAt > LOST_MS;

  function begin(isHost) {
    R = { code, isHost, ids: [me], seats: [seat(me)], seat: 0, t: [], on: [], base: 0, n: [0, 0], kick: [0, 0], visit: 1 + rnd(1e9), bangAt: 0, hostId: '' };
    clearInterval(ticker); ticker = setInterval(tick, 50);
    $('lobby').classList.add('ring');
    $('lobbyTitle').textContent = isHost ? 'Join in seat order, going left' : 'You\'re in!';
    $('ringGo').hidden = !isHost;
    drawSeats(); awake();
  }
  function reset() { R = null; $('lobby').classList.remove('ring'); $('pull').classList.remove('ring'); $('ringGo').hidden = true; $('seats').innerHTML = ''; $('seats').dataset.now = ''; }

  // ---- Host ---------------------------------------------------------------
  function hostHears(m) {
    const now = performance.now();
    if (m.i === me || m.i.length > 20) return;
    let p = R.seats.find(s => s.id === m.i);
    if (!p) {
      if (g.phase !== 'lobby') return; // they see from our state that it has started without them
      if (R.seats.length >= MAX) R.seats = R.seats.filter(s => !gone(s));
      if (R.seats.length >= MAX) return;
      R.seats.push(p = seat(m.i)); sync(); drawSeats(); share();
    }
    p.heardAt = now;
    if (num(m.ec, 1e12) > 0) { const r = now - m.ec - num(m.eh, 1e6); if (r >= 0 && r < 3000) p.rtt = p.rtt ? p.rtt * .7 + r * .3 : r; }
    if (g.phase !== 'pull' || m.r !== g.round) return;
    if (p.visit !== m.z) { p.visit = m.z; p.n = [0, 0]; } // their page was reloaded, so their counts restarted
    [m.l, m.q].forEach((v, side) => {
      const taps = Math.min(int(v, 1e6) - p.n[side], 12);
      if (taps > 0) { p.n[side] = int(v, 1e6); addTaps(R.seats.indexOf(p), side, taps); }
    });
  }
  function sync() {
    const now = performance.now();
    R.ids = R.seats.map(p => p.id);
    R.on = R.seats.map(p => (now - p.at[0] < ACTIVE_MS ? 1 : 0) | (now - p.at[1] < ACTIVE_MS ? 2 : 0) | (gone(p) ? 4 : 0));
  }
  function addTaps(i, side, taps) {
    const now = performance.now(), k = cracker(i, side), other = R.seats[beside(i, side)], alone = gone(other);
    R.seats[i].at[side] = now;
    if (alone || now - other.at[1 - side] < ACTIVE_MS) R.t[k] = Math.min(1, R.t[k] + taps * (alone ? 2 : 1) / NEEDED);
    checkAll();
  }
  function settle() { // runs every 50 ms: slow decay, and crackers with nobody left on them fill by themselves
    R.t.forEach((t, k) => {
      if (t >= 1) return;
      const a = R.seats[k], b = R.seats[beside(k, 0)], now = performance.now();
      if (gone(a) && gone(b)) R.t[k] = Math.min(1, t + .02);
      else if (!((gone(a) || now - a.at[0] < ACTIVE_MS) && (gone(b) || now - b.at[1] < ACTIVE_MS))) R.t[k] = Math.max(0, t - .004);
    });
    checkAll();
  }
  function checkAll() {
    if (g.phase !== 'pull' || R.t.some(t => t < 1)) return;
    g.phase = 'bang';
    // Long enough for the slowest phone to hear, with room for one lost message.
    const wait = Math.min(400, Math.max(150, 90 + Math.max(...R.seats.map(p => gone(p) ? 0 : p.rtt / 2))));
    R.bangAt = performance.now() + wait;
    share(); bangIn(wait);
  }
  function go() {
    R.seats = R.seats.filter(p => !gone(p)); sync(); drawSeats();
    if (R.seats.length < MIN) return;
    newRing();
  }
  function newRing() {
    for (const p of R.seats) { p.n = [0, 0]; p.at = [-1e9, -1e9]; }
    R.base = rnd(DESIGNS.length); sync();
    start(1 + rnd(1e9), rnd(1e9), R.ids.map(() => 0)); share();
  }
  function share() {
    sentAt = performance.now(); sync();
    Link.send({ i: me, ring: 1, ids: R.ids, ph: g.phase, r: g.round, sd: g.seed, d: R.base, t: R.t.map(t => +t.toFixed(3)), on: R.on, ts: sentAt,
      b: g.phase === 'bang' ? R.seats.map(p => Math.max(0, Math.round(R.bangAt - sentAt - p.rtt / 2))) : 0 }); // "bang in this many ms", for each seat
  }

  // ---- Everyone else ------------------------------------------------------
  function guestHears(m) {
    const now = performance.now(), on = active();
    if (role !== 'b' || !m.ring || (!on && screen !== 'lobby') || (on && R.hostId !== m.i)) return;
    if (!Array.isArray(m.ids) || !m.ids.length || m.ids.length > MAX || !m.ids.every(i => typeof i === 'string' && i.length <= 20)) return;
    const at = m.ids.indexOf(me), n = m.ids.length;
    if (at < 1) {
      if (on) return screen === 'lobby' ? connect('b', code) : undefined; // left out when Go was pressed
      g.taken = m.ph !== 'lobby' || n >= MAX; return;
    }
    if (!on) { begin(false); R.hostId = m.i; }
    g.heardAt = now; g.hostTs = num(m.ts, 1e12); g.hostTsAt = now;
    R.ids = m.ids; R.seat = at;
    R.on = m.ids.map((_, i) => int(m.on?.[i], 7));
    if (m.ph !== 'pull' && m.ph !== 'bang' || n < MIN) return drawSeats();
    const r = int(m.r, 2e9), t = m.ids.map((_, i) => num(m.t?.[i], 1));
    if (r !== g.round) { R.base = int(m.d, DESIGNS.length - 1); start(r, int(m.sd, 2e9), t); post(); }
    R.t = t;
    if (m.ph === 'bang' && g.phase === 'pull') { g.phase = 'bang'; bangIn(num(m.b?.[at], 500)); }
  }
  function post() {
    sentAt = performance.now();
    Link.send({ i: me, z: R.visit, r: g.round, l: R.n[0], q: R.n[1], ec: g.hostTs || 0, eh: g.hostTsAt ? sentAt - g.hostTsAt : 0 });
  }

  // ---- Both ---------------------------------------------------------------
  function start(round, seed, t) {
    if (stopToy) { stopToy(); stopToy = null; }
    Object.assign(g, { round, seed, phase: 'pull', tension: 0, want: false, theirWant: false });
    R.t = t; R.n = [0, 0]; R.kick = [0, 0];
    const n = R.ids.length;
    $('rope').className = 'rope ringed';
    // half('R') has its torn edge on the left, so it is the one that reaches towards the player on the left.
    $('rope').innerHTML = [0, 1].map(side => `<div class="side"><div class="who">${crownPix(COLOURS[beside(R.seat, side)]).svg()}</div>`
      + `<div class="half" data-x="0" data-y="1">${half(side ? 'L' : 'R', (R.base + spread(cracker(R.seat, side), n, DESIGNS.length)) % DESIGNS.length)}</div>`
      + '<div class="meter"><i></i></div></div>').join('');
    // Keep the torn edges at the screen's outer edges when the phone is sideways and a half is narrower than its side.
    $('rope').querySelectorAll('.half svg').forEach((s, side) => s.setAttribute('preserveAspectRatio', side ? 'xMaxYMid meet' : 'xMinYMid meet'));
    $('pull').classList.add('ring');
    $('pullTitle').textContent = 'Tap both!'; $('pullStatus').textContent = '';
    show('pull'); draw();
  }
  function bangIn(ms) {
    const round = g.round; draw();
    setTimeout(() => { if (active() && g.round === round) bang(); }, ms);
  }
  function tap(e) {
    const side = e.clientX < innerWidth / 2 ? 0 : 1;
    R.n[side]++; R.kick[side] = 1;
    g.tension = R.t[cracker(R.seat, side)];
    Sound.tap(g.tension); navigator.vibrate?.(12); impact(e.clientX, e.clientY);
    if (R.isHost) addTaps(0, side, 1);
    if (R.n[0] && R.n[1]) $('pullTitle').textContent = ''; // they have got the idea
    if (g.phase === 'pull') draw();
  }
  function draw() {
    [...$('rope').querySelectorAll('.side')].forEach((el, side) => {
      const t = R.t[cracker(R.seat, side)] || 0, on = R.on[beside(R.seat, side)] || 0, kick = R.kick[side] * 16;
      R.kick[side] = kick > 4 ? R.kick[side] * .6 : 0;
      const jolt = () => Math.round((Math.random() - .5) * Math.min(1, t * 1.4) * 3) * 4;
      el.querySelector('i').style.transform = `scaleX(${t >= 1 ? 1 : Math.floor(t * 12) / 12})`;
      el.querySelector('.meter').classList.toggle('full', t >= 1);
      el.querySelector('.half').style.transform = `translate(${(side ? -1 : 1) * Math.round(kick / 4) * 4 + jolt()}px,${jolt()}px)`;
      el.querySelector('.who').className = 'who' + (on & 4 ? ' gone' : on & (side ? 1 : 2) ? ' tapping' : ''); // their other hand is on this cracker
    });
  }
  function drawSeats() {
    const now = R.ids.map((_, i) => (i === R.seat ? 'me' : '') + (R.on[i] & 4 ? ' gone' : '')).join();
    $('ringGo').disabled = R.on.filter(o => !(o & 4)).length < MIN;
    if ($('seats').dataset.now === now) return;
    $('seats').dataset.now = now;
    $('seats').innerHTML = now.split(',').map((c, i) => `<span class="${c}">${crownPix(COLOURS[i]).svg()}</span>`).join('');
  }
  function tick() {
    if (!active()) return;
    const now = performance.now(), lost = !R.isHost && now - g.heardAt > LOST_MS, busy = g.phase === 'pull' || now - R.bangAt < 1500;
    if (R.isHost && g.phase === 'pull') settle();
    if (now - sentAt > (R.isHost && g.phase === 'bang' && now < R.bangAt ? 45 : busy ? SEND_MS : 700)) R.isHost ? share() : post();
    const say = (id, s) => { if ($(id).textContent !== s) $(id).textContent = s; };
    if (screen === 'lobby') {
      if (R.isHost) sync();
      drawSeats();
      say('lobbyStatus', !Link.up() ? (R.isHost && now - openedAt > 9000 ? 'Can\'t get online. Check your signal' : 'Connecting…')
        : lost ? 'Lost the other end. Waiting for them to come back…' : R.isHost ? '' : 'Waiting for Go…');
    }
    if (screen === 'pull' && g.phase === 'pull') {
      const done = [0, 1].every(s => R.t[cracker(R.seat, s)] >= 1);
      say('pullStatus', lost ? 'Lost the other end. Waiting for them to come back…' : done ? 'Waiting for the others…' : '');
      draw();
    }
    if (screen === 'prize' && g.want) say('prizeStatus', lost ? 'They\'ve wandered off. Try a new partner' : 'Waiting for the host…');
  }
  function again() {
    if (R.isHost) return newRing();
    g.want = true; $('again').disabled = true;
  }

  // Phones must not fall asleep while people are still joining.
  async function awake() {
    if (locking) return;
    const want = active() && document.visibilityState === 'visible';
    if (want === !!(lock && !lock.released)) return;
    locking = true;
    try { if (want) lock = await navigator.wakeLock?.request('screen'); else { await lock?.release(); lock = null; } } catch {}
    locking = false;
  }
  setInterval(awake, 2000);
  // Turning the phone can leave Safari's page scrolled under its bar.
  addEventListener('resize', () => { if (active()) scrollTo(0, 0); });

  document.getElementById('table').onclick = () => { host(); begin(true); };
  document.getElementById('ringGo').onclick = () => { if (active() && R.isHost && g.phase === 'lobby') go(); };
  return { active, reset, hostHears, guestHears, tap, again, shift: len => spread(R.seat, R.ids.length, len), state: () => R };
})();
