const $ = id => document.getElementById(id);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O
const rnd = n => Math.random() * n | 0;
const pick = n => Array.from({ length: n }, () => ALPHABET[rnd(ALPHABET.length)]).join('');
const store = { get(k) { try { return sessionStorage.getItem(k); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch {} } };

// Role 'a' started the cracker, runs the tension meter and decides when it bangs. 'b' joined. 's' is solo.
const TAPS_NEEDED = 72, ACTIVE_MS = 900, LOST_MS = 5000;
const me = store.get('id') || pick(10); store.set('id', me);
let role = null, code = '', screen = 'home', g = {}, ticker = 0, sentAt = 0, openedAt = 0, stopToy = null;

const fresh = () => ({ round: 0, phase: 'lobby', tension: 0, seed: 0, mine: 0, theirs: 0, myTapAt: 0, theirTapAt: 0, want: false, theirWant: false, winner: '' });

function show(id) {
  screen = id; $('leave').hidden = true;
  if (id !== 'home') enterGame();
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id));
}

// ---- Joining up -----------------------------------------------------------
// Home is one history entry with a clean URL. Everything else shares a second entry on top of it,
// marked { away }, so the phone's own back button always lands on home.
let returning = false; // our own history.back() is on its way
const away = () => !!history.state?.away;
const homeUrl = () => location.pathname + location.search;
function enterGame() {
  const url = homeUrl() + (role === 'b' ? '#' + code : '');
  if (!away()) history.replaceState(null, '', homeUrl());
  history[away() ? 'replaceState' : 'pushState']({ away: true }, '', url);
}
function stepBack() { returning = true; history.back(); }
function leaveGame() {
  Link.close(); clearInterval(ticker); clearStage(); Sound.scratch(false);
  role = null; g = fresh(); code = '';
  $('code').value = '';
  show('home'); slideTo(chosen, 'instant');
}
function goHome() {
  leaveGame();
  history.replaceState(history.state, '', homeUrl());
  if (away()) stepBack();
}
addEventListener('popstate', () => {
  if (returning) { returning = false; if (screen !== 'home') enterGame(); return; }
  if (away()) { if (screen === 'home') stepBack(); return; } // forward button: that cracker is over
  if (!location.hash && screen !== 'home') leaveGame(); // with a hash it is a new link, see hashchange
});

function connect(r, c) {
  role = r; code = c; g = fresh();
  g.design = chosen; g.peer = ''; g.heardAt = 0; g.rtt = 0; g.visit = r === 'b' ? pick(6) : '';
  openedAt = performance.now();
  Link.open(code, role, r === 'a' ? hostHears : guestHears);
  clearInterval(ticker); ticker = setInterval(tick, 50);
  $('hostBits').hidden = r !== 'a';
  $('lobbyTitle').textContent = r === 'a' ? 'Get someone to grab the other end' : 'Grabbing the other end…';
  $('lobbyStatus').textContent = '';
  show('lobby');
}

function host() {
  const c = pick(4), url = location.href.split('#')[0] + '#' + c;
  const q = qrcode(0, 'M'); q.addData(url); q.make();
  $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  $('codeShow').textContent = c;
  connect('a', c);
}

function join(raw) {
  const c = String(raw).toUpperCase().replace(/[^A-Z]/g, '');
  if (c.length !== 4) { $('code').focus(); return; }
  connect('b', c);
}

function hostHears(m) {
  const now = performance.now();
  if (g.peer && g.peer !== m.i) {
    // Let someone new in only if the first person has really gone.
    if (now - g.heardAt < 12000) return;
  }
  // The same person counts as new when they went home and came back: their taps start from 0 again.
  const isNew = g.peer !== m.i || g.visit !== m.v;
  if (isNew) g.theirs = 0;
  g.peer = m.i; g.visit = m.v; g.heardAt = now;
  if (Number.isFinite(m.ec) && m.ec > 0) { const r = now - m.ec - (+m.eh || 0); if (r >= 0 && r < 3000) g.rtt = g.rtt ? g.rtt * .7 + r * .3 : r; }
  if (g.phase === 'lobby' || (isNew && g.phase === 'bang')) return newRound();
  if (g.phase === 'pull' && m.r === g.round) addTheirTaps(+m.n || 0);
  g.theirWant = m.w === g.round;
  maybeAgain();
}

function guestHears(m) {
  const now = performance.now();
  if (m.p && m.p !== me) { if (screen === 'lobby') g.taken = true; return; }
  g.heardAt = now; g.taken = false; g.hostTs = +m.ts || 0; g.hostTsAt = now;
  if (m.p !== me || (m.v && m.v !== g.visit)) return; // not for us, or meant for our last visit
  g.theirWant = m.w === g.round;
  if (DESIGNS[m.d]) g.design = m.d; // the host's cracker is the one being pulled
  if (m.ph !== 'lobby' && m.r !== g.round && (screen === 'lobby' || screen === 'pull' || g.want)) startPull(+m.r, +m.sd || 0);
  if (m.r !== g.round) return;
  if (+m.n > g.theirs) { g.theirs = +m.n; g.theirTapAt = now; }
  if (g.phase === 'pull') {
    g.tension = Math.max(0, Math.min(1, +m.t || 0));
    if (m.ph === 'bang') { g.winner = m.wn === 'b' ? 'me' : m.wn === 'a' ? 'them' : 'tie'; bang(); }
  }
}

function send() {
  sentAt = performance.now();
  if (role === 'a') Link.send({ i: me, p: g.peer, v: g.visit, r: g.round, ph: g.phase, t: +g.tension.toFixed(3), n: g.mine, ts: sentAt, sd: g.seed, d: g.design, w: g.want ? g.round : 0, wn: g.wn });
  if (role === 'b') Link.send({ i: me, v: g.visit, r: g.round, n: g.mine, ec: g.hostTs || 0, eh: g.hostTsAt ? sentAt - g.hostTsAt : 0, w: g.want ? g.round : 0 });
}

// ---- Pulling --------------------------------------------------------------
const newRound = () => { startPull(1 + rnd(1e9), freshSeed()); send(); };

// Of a handful of random seeds, takes the one that repeats the least of what this phone has dealt before.
const dealt = {};
function freshSeed() {
  const prizesOf = seed => [[TOYS, 1], [CROWNS, 7], [JOKES, 53], [FACTS, 1009]].flatMap(([list, salt]) => [0, 1].map(k => [salt, k, (Math.floor(seed / salt) + k) % list.length].join()));
  let best = 0, least = Infinity;
  for (let i = 0; i < 60; i++) {
    const seed = Odd.seed(), cost = prizesOf(seed).reduce((sum, p) => sum + (dealt[p] || 0), 0);
    if (cost < least) { least = cost; best = seed; }
  }
  for (const p of prizesOf(best)) dealt[p] = (dealt[p] || 0) + 1;
  return best;
}

function startPull(round, seed) {
  Object.assign(g, { round, seed, phase: 'pull', tension: 0, pulls: [0, 0], mine: 0, theirs: 0, myTapAt: 0, theirTapAt: 0, want: false, theirWant: false, wn: '', winner: '' });
  if (stopToy) { stopToy(); stopToy = null; }
  const rope = $('rope'), look = g.design | 0;
  $('pull').classList.toggle('one', role === 's');
  rope.className = 'rope ' + (role === 's' ? 'soloR' : 'duo');
rope.innerHTML = role === 's' ? `<div class="half" data-x="-1" data-y="0">${half('L', look)}</div><div class="half" data-x="1" data-y="0">${half('R', look)}</div>`
    : `<div class="half" data-x="0" data-y="1">${half('up', look)}</div>`;
  $('pullTitle').textContent = role === 's' ? '' : 'TAP';
  $('pullStatus').textContent = '';
  show('pull'); draw();
}

// Only taps made while the other end is pulling tighten the cracker, and only those decide who gets the big half.
function addTension(taps, otherAt, side) {
  if (performance.now() - otherAt >= ACTIVE_MS) return;
  g.tension = Math.min(1, g.tension + taps / TAPS_NEEDED);
  g.pulls[side] += taps;
}
function addTheirTaps(n) {
  if (n <= g.theirs) return;
  const taps = Math.min(n - g.theirs, 12);
  g.theirs = n; g.theirTapAt = performance.now();
  addTension(taps, g.myTapAt, 1); checkBang();
}

function tap(e) {
  if (g.phase !== 'pull') return;
  e.preventDefault();
  const now = performance.now();
  if (role === 's') {
    if (e.clientX < innerWidth / 2) { g.mine++; g.myTapAt = now; addTension(1, g.theirTapAt, 0); }
    else { g.theirs++; g.theirTapAt = now; addTension(1, g.myTapAt, 1); }
  } else {
    g.mine++; g.myTapAt = now;
    if (role === 'a') addTension(1, g.theirTapAt, 0);
  }
  Sound.tap(g.tension); navigator.vibrate?.(12);
  impact(e.clientX, e.clientY); g.kick = 1;
  checkBang();
  if (g.phase === 'pull') draw(); // a redraw now would cancel the halves flying apart
}

// Plays the impact frames under the finger, bigger as the cracker gets tighter.
function impact(px, py) {
  const cv = document.createElement('canvas'), x = cv.getContext('2d'), frames = IMPACT[rnd(IMPACT.length)], size = 33 * (5 + Math.round(g.tension * 4));
  cv.className = 'impact'; cv.width = cv.height = 33;
  cv.style.cssText = `width:${size}px;height:${size}px;left:${px - size / 2}px;top:${py - size / 2}px`;
  let f = 0;
  const next = () => { if (f === frames.length) return cv.remove(); x.clearRect(0, 0, 33, 33); x.drawImage(frames[f++], 0, 0); setTimeout(next, 45); };
  $('pull').append(cv); next();
}

function checkBang() {
  if (role === 'b' || g.phase !== 'pull' || g.tension < 1) return;
  g.phase = 'bang';
  g.wn = g.pulls[0] > g.pulls[1] ? 'a' : g.pulls[0] < g.pulls[1] ? 'b' : 't';
  if (role === 's' && g.wn === 't') g.wn = g.myTapAt > g.theirTapAt ? 'a' : 'b'; // even on one phone: the tap that snapped it wins
  g.winner = { a: 'me', b: 'them', t: 'tie' }[g.wn];
  if (role === 's') return bang();
  send();
  setTimeout(bang, Math.min(g.rtt / 2, 350)); // wait for the news to reach the other phone
}

function draw() {
  const t = g.tension, wob = Math.min(1, t * 1.4), kick = (g.kick || 0) * 16;
  g.kick = kick > 4 ? g.kick * .6 : 0; // each tap yanks the cracker, then it springs back
  $('fill').style.transform = `scaleX(${Math.round(t * 16) / 16})`;
  $('pull').style.setProperty('--heat', role === 's' ? (t ** 1.4 * .95).toFixed(3) : 0); // on one phone the screen glows white-hot instead of a meter
  document.querySelectorAll('#rope .half').forEach(h => {
    const jolt = () => Math.round((Math.random() - .5) * wob * 3) * 4, d = Math.round(t * h.offsetWidth * (role === 's' ? .2 : .16) / 4) * 4 + Math.round(kick / 4) * 4;
    h.style.transform = `translate(${h.dataset.x * d + jolt()}px,${h.dataset.y * d + jolt()}px)`;
  });
}

function tick() {
  const now = performance.now(), quiet = now - g.heardAt;
  if (role === 'a' || role === 'b') {
    if (now - sentAt > (g.phase === 'pull' ? 120 : 700)) send();
  }
  if (screen === 'lobby') {
    const waited = now - openedAt;
    $('lobbyStatus').textContent = g.taken ? 'That cracker is already being pulled'
      : !Link.up() ? (waited > 9000 ? 'Can\'t get online. Check your signal, or go back and pull one solo' : 'Connecting…')
      : role === 'a' ? 'Waiting for them…'
      : waited > 9000 ? 'Can\'t find that cracker. Check the code' : 'Finding the cracker…';
  }
  if (screen === 'pull' && g.phase === 'pull') {
    const mineOn = now - g.myTapAt < ACTIVE_MS, theirsOn = now - g.theirTapAt < ACTIVE_MS;
    if (role !== 'b' && !(mineOn && theirsOn)) g.tension = Math.max(0, g.tension - .004);
    const lost = role !== 's' && quiet > LOST_MS;
    $('pullStatus').textContent = lost ? 'Lost the other end. Waiting for them to come back…' : '';
    $('pull').classList.toggle('lost', lost); // brings the home button back, as there is nobody to pull with
    draw();
  }
  if (screen === 'prize' && g.want) {
    $('prizeStatus').textContent = quiet > LOST_MS ? 'They\'ve wandered off. Try a new partner' : 'Waiting for them to finish scratching…';
  }
  $('nudge').hidden = !((screen === 'prize' || screen === 'play') && g.phase === 'bang' && g.theirWant && !g.want);
}

// ---- Bang and prizes ------------------------------------------------------
function bang() {
  if (screen !== 'pull') return;
  $('leave').hidden = true; $('pull').style.setProperty('--heat', 0);
  g.phase = 'bang'; g.want = false; g.theirWant = false; $('pullStatus').textContent = '';
  const cx = innerWidth / 2, cy = role === 's' ? innerHeight * .4 : 0;
  if (Odd.fizzle(bang, cx, cy)) return;
  Sound.bang(); navigator.vibrate?.([90, 40, 200]);
  document.body.classList.remove('shake'); $('flash').classList.remove('go'); void document.body.offsetWidth;
  document.body.classList.add('shake'); $('flash').classList.add('go');
  setTimeout(() => document.body.classList.remove('shake'), 500);
  Odd.burst(cx, cy);
  document.querySelectorAll('#rope .half').forEach(h => {
    h.style.transition = 'transform .6s steps(9)';
    const won = role === 's' && (h.dataset.x < 0) === (g.winner === 'me'); // on one phone the winning half stays, in the middle
    h.style.transform = won ? `translate(${-h.dataset.x * h.offsetWidth / 2}px,0) scale(var(--win, 1.25))` : `translate(${h.dataset.x * innerWidth}px,${h.dataset.y * innerHeight}px)`;
  });
  const word = document.createElement('div'); word.className = 'bang'; word.textContent = 'BANG!'; $('rope').append(word);
  const round = g.round;
  setTimeout(() => { if (g.round === round && screen === 'pull') prizes(); }, 1100);
}

// Both phones share the seed. Taking neighbouring places means the pair never match.
const deal = (list, seed, salt) => list[(Math.floor(seed / salt) + (role === 'b' ? 1 : 0)) % list.length];

function prizes() {
  const toy = deal(TOYS, g.seed, 1), crown = deal(CROWNS, g.seed, 7), joke = deal(JOKES, g.seed, 53), fact = deal(FACTS, g.seed, 1009);
  $('prizeTitle').textContent = role === 's' ? (g.winner === 'me' ? 'Left wins!' : 'Right wins!') : g.winner === 'me' ? 'You got the big half!' : g.winner === 'tie' ? 'A perfect tie!' : 'You got the small half!';
  $('prizeStatus').textContent = '';
  Selfie.load();
  $('after').hidden = true; $('again').disabled = false;
  show('prize');

  const T = $('pToy').firstElementChild, C = $('pCrown').firstElementChild, J = $('pJoke').firstElementChild;
  T.innerHTML = `${toy.art()}<span>${toy.name}</span><button class="big">Play</button>`;
  C.innerHTML = `${crownArt(crown)}<span>${crown[0]}</span><button class="alt">Wear it</button>`;
  J.innerHTML = '<span class="setup"></span><button class="alt">Read it out, then tap here</button>';
  J.querySelector('.setup').textContent = joke[0];
  T.querySelector('button').onclick = () => openToy(toy);
  C.querySelector('button').onclick = () => wear(crown);
  J.querySelector('button').onclick = e => { const p = document.createElement('span'); p.className = 'punch'; p.textContent = joke[1]; e.target.replaceWith(p); Sound.win(); };

  const F = $('pFact').firstElementChild; F.innerHTML = '<b>Did you know?</b><span></span>'; F.lastElementChild.textContent = fact;

  let left = 4;
  const done = () => { Sound.win(); navigator.vibrate?.(30); if (!--left) { $('after').hidden = false; $('prizeStatus').textContent = 'Merry Christmas!'; } };
  foil($('pToy'), 'Toy', '#d9a62e', done); foil($('pCrown'), 'Crown', '#b9bcc9', done); foil($('pJoke'), 'Joke', '#f56a97', done); foil($('pFact'), 'Trivia', '#19a88f', done);
}

function foil(panel, label, colour, done) {
  const old = panel.querySelector('canvas'), cv = old.cloneNode(); old.replaceWith(cv); cv.className = '';
  const under = panel.querySelector('.under'); under.inert = true;
  const x = cv.getContext('2d'), S = 8;
  let w = 0, h = 0, N = 0, M = 0, hit = new Set(), last = null, over = false, prev = null, speed = 0;
  // Dithered foil, rubbed off one chunky pixel at a time. Painted afresh when the phone turns, so the label
  // never stretches, with the same parts of the panel still scratched off.
  function paint() {
    const W = panel.clientWidth, H = panel.clientHeight;
    if (!W || !H || over || (W === w && H === h)) return;
    const was = { N, M, hit }, dpr = Math.min(devicePixelRatio || 1, 2);
    w = W; h = H; N = Math.ceil(w / S); M = Math.ceil(h / S); hit = new Set(); last = null;
    cv.width = w * dpr; cv.height = h * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const band = (i + j) % 14;
      x.fillStyle = band < 2 || (band < 4 && (i + j * 3) % 2) ? '#fff8f3' : colour;
      x.fillRect(i * S, j * S, S, S);
      if ((i * 7 + j * 13) % 29 === 0) { x.fillStyle = '#ffffff'; x.fillRect(i * S + 2, j * S + 2, 4, 4); }
    }
    x.font = '16px "Press Start 2P", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const tw = Math.ceil(x.measureText(label).width / 2) + 10;
    x.fillStyle = INK; x.fillRect(w / 2 - tw, h / 2 - 16, tw * 2, 32); x.fillStyle = '#fff8f3'; x.fillText(label, w / 2, h / 2 + 1);
    if (was.hit.size) for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      if (was.hit.has(Math.floor((i + .5) / N * was.N) * was.M + Math.floor((j + .5) / M * was.M))) { hit.add(i * M + j); x.clearRect(i * S, j * S, S, S); }
    }
  }
  paint();
  const turned = new ResizeObserver(() => cv.isConnected && !over ? paint() : turned.disconnect());
  turned.observe(panel);

  const rub = e => {
    const r = cv.getBoundingClientRect(), p = [(e.clientX - r.left) * w / r.width, (e.clientY - r.top) * h / r.height], a = last || p;
    const steps = Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 8) || 1;
    for (let s = 0; s <= steps; s++) {
      const ci = (a[0] + (p[0] - a[0]) * s / steps) / S - .5, cj = (a[1] + (p[1] - a[1]) * s / steps) / S - .5;
      for (let i = Math.max(0, Math.ceil(ci - 3)); i <= Math.min(N - 1, ci + 3); i++) for (let j = Math.max(0, Math.ceil(cj - 3)); j <= Math.min(M - 1, cj + 3); j++) {
        if (Math.hypot(i - ci, j - cj) < 2.9 && !hit.has(i * M + j)) { hit.add(i * M + j); x.clearRect(i * S, j * S, S, S); }
      }
    }
    last = p;
    if (!over && hit.size > N * M * .55) { over = true; cv.classList.add('gone'); under.inert = false; Sound.scratch(false); done(); }
  };
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); last = null; prev = e; speed = 0; Sound.scratch(0); rub(e); };
  cv.onpointermove = e => {
    if (!last || over) return;
    const from = prev; let far = 0;
    for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { far += Math.hypot(c.clientX - prev.clientX, c.clientY - prev.clientY); prev = c; rub(c); }
    speed += (far / Math.max(4, e.timeStamp - from.timeStamp) - speed) * .5; // screen pixels, not the scaled ones
    prev = e;
    if (!over) Sound.scratch(speed);
  };
  cv.onpointerup = cv.onpointercancel = () => { last = null; Sound.scratch(false); };
}

function openToy(toy) {
  $('playTitle').textContent = toy.name; $('playHint').textContent = toy.hint; $('playStatus').textContent = '';
  clearStage(); show('play');
  stopToy = toy.start($('stage'), s => { if ($('playStatus').textContent !== s) $('playStatus').textContent = s; });
}
let myCrown = null, camera = null, photo = null;
function wear(crown) {
  myCrown = crown;
  clearStage(); $('play').classList.add('wear');
  for (const t of ['playTitle', 'playHint', 'playStatus']) $(t).textContent = '';
  show('play');
  camera = Selfie.start($('stage'), crown, () => {
    $('stage').innerHTML = crownArt(crown);
    $('playStatus').textContent = 'No camera. Allow it for this site in your browser settings, then tap Retake';
    $('snap').hidden = true; $('retake').hidden = false;
  });
  $('snap').hidden = false;
  stopToy = camera.stop;
}
async function snap() {
  const cam = camera;
  if (!cam?.ready()) return;
  $('snap').hidden = true;
  $('flash').classList.remove('go'); void document.body.offsetWidth; $('flash').classList.add('go'); Sound.win();
  const blob = await cam.snap();
  if (camera !== cam || screen !== 'play' || !blob) return;
  photo = new File([blob], 'christmas-crown.jpg', { type: 'image/jpeg' });
  $('save').hidden = $('retake').hidden = false;
}
// The share sheet is how a phone saves to Photos. Anything else gets a download.
async function save() {
  if (!photo) return;
  if (navigator.canShare?.({ files: [photo] })) {
    try { await navigator.share({ files: [photo] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(photo); a.download = photo.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function clearStage() {
  if (stopToy) { stopToy(); stopToy = null; }
  photo = null; $('play').classList.remove('wear'); for (const b of ['snap', 'save', 'retake']) $(b).hidden = true;
  const s = $('stage'); s.innerHTML = ''; s.onpointerdown = s.onpointermove = s.onpointerup = s.onpointercancel = null;
}

function maybeAgain() { if (role === 'a' && g.phase === 'bang' && g.want && g.theirWant) newRound(); }

const Confetti = (() => {
  const cv = $('confetti'), x = cv.getContext('2d'), COL = ['#ffc93c', '#ff6f91', '#fff8f3', '#19b5ad', '#5f82e0', '#7ed46f'];
  let bits = [], running = false, last = 0;
  function frame(t) {
    const dt = Math.min((t - last) / 1000, .04); last = t;
    x.clearRect(0, 0, innerWidth, innerHeight);
    bits = bits.filter(b => (b.life -= dt) > 0);
    for (const b of bits) {
      if (b.y < innerHeight - 5) {
        b.vy += 900 * dt; b.vx *= 1 - 1.6 * dt; b.vy *= 1 - 2.2 * dt; b.r += b.vr * dt;
        b.x += (b.vx + Math.sin(t / 200 + b.p) * 40) * dt; b.y = Math.min(b.y + b.vy * dt, innerHeight - 4);
        if (b.x < 0 || b.x > innerWidth) { b.vx *= -.6; b.x = Math.max(0, Math.min(innerWidth, b.x)); }
      }
      if (b.life < .8 && (t / 80 | 0) % 2) continue; // blink out, no fading
      const flat = Math.cos(b.r * 1.7) > 0;
      x.fillStyle = b.c; x.fillRect(Math.round(b.x / 4) * 4, Math.round(b.y / 4) * 4, b.w, flat ? b.w : 4);
    }
    if (bits.length) requestAnimationFrame(frame); else running = false;
  }
  return { burst(cx, cy) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = matchMedia('(prefers-reduced-motion:reduce)').matches ? 40 : 190;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 250 + Math.random() * 1100;
      bits.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 420, r: Math.random() * 6, vr: (Math.random() - .5) * 14, p: Math.random() * 6, w: rnd(3) ? 8 : 12, c: COL[rnd(COL.length)], life: 3 + Math.random() * 2.5 });
    }
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
  } };
})();

document.fonts?.load('16px "Press Start 2P"'); // ready before the foil labels are drawn
// ---- Buttons --------------------------------------------------------------
// The cracker shelf is a plain sideways scroller, so swiping feels native.
const shelf = $('heroArt');
let chosen = 0;
shelf.innerHTML = DESIGNS.map((d, i) => `<div class="slide" role="img" aria-label="${d.name}">${half('L', i)}${half('R', i)}</div>`).join('');
$('dots').innerHTML = DESIGNS.map(() => '<i></i>').join('');
const arrow = flip => sprite(['..#', '.##', '###', '.##', '..#'].map(r => flip ? [...r].reverse().join('') : r), { '#': '#ffd3dc' }).svg();
$('prev').innerHTML = arrow(false); $('next').innerHTML = arrow(true);
function mark(i) {
  chosen = i; store.set('cracker', i);
  [...$('dots').children].forEach((d, k) => d.classList.toggle('on', k === i));
  $('prev').style.visibility = i ? '' : 'hidden'; $('next').style.visibility = i < DESIGNS.length - 1 ? '' : 'hidden';
}
const slideTo = (i, behavior = 'smooth') => shelf.scrollTo({ left: Math.max(0, Math.min(DESIGNS.length - 1, i)) * shelf.firstElementChild.offsetWidth, behavior });
shelf.onscroll = () => { if (!shelf.offsetWidth) return; const i = Math.round(shelf.scrollLeft / shelf.firstElementChild.offsetWidth); if (i !== chosen && DESIGNS[i]) mark(i); };
$('prev').onclick = () => slideTo(chosen - 1); $('next').onclick = () => slideTo(chosen + 1);
shelf.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); slideTo(chosen + d); } };
{ const was = Math.min(DESIGNS.length - 1, Math.max(0, store.get('cracker') | 0)); mark(was); slideTo(was, 'instant'); }
new ResizeObserver(() => { if (shelf.offsetWidth) slideTo(chosen, 'instant'); }).observe(shelf); // keep the same cracker when the phone turns
$('make').onclick = host;
$('joinForm').onsubmit = e => { e.preventDefault(); $('code').blur(); join($('code').value); };
$('solo').onclick = () => { role = 's'; g = fresh(); g.design = chosen; clearInterval(ticker); ticker = setInterval(tick, 50); startPull(1 + rnd(1e9), Odd.seed()); };
$('pull').addEventListener('pointerdown', tap);
$('again').onclick = () => {
  if (role === 's') return startPull(1 + rnd(1e9), Odd.seed());
  g.want = true; $('again').disabled = true; send(); maybeAgain();
};
$('snap').onclick = snap;
$('retake').onclick = () => wear(myCrown);
$('save').onclick = save;
// Bounces when the partner wants another go. In a toy it leads back, then starts once everything is scratched.
$('nudge').innerHTML = half('L', 0) + half('R', 0);
$('nudge').onclick = () => { if (screen === 'play') { clearStage(); show('prize'); } if (!$('after').hidden) $('again').click(); };
$('playBack').onclick = () => { clearStage(); show('prize'); };
$('homeBtn').innerHTML = homeArt();
// While pulling, a stray tap must not end the game, so ask first.
let askedAt = 0;
$('homeBtn').onclick = () => {
  if (screen !== 'pull') return goHome();
  if (g.phase === 'pull' && $('leave').hidden) { $('leave').hidden = false; askedAt = performance.now(); }
};
$('stay').onclick = () => { $('leave').hidden = true; };
$('go').onclick = () => { if (performance.now() - askedAt > 400) goHome(); };
document.querySelectorAll('[data-home]').forEach(b => b.onclick = goHome);
for (const e of ['resize', 'orientationchange']) addEventListener(e, () => setTimeout(() => { if (document.activeElement !== $('code')) scrollTo(0, 0); }, 100)); // Safari can leave a turned page scrolled under its bar
document.addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
document.addEventListener('gesturestart', e => e.preventDefault());

g = fresh();
const fromLink = location.hash.slice(1);
if (/^[a-z]{4}$/i.test(fromLink)) join(fromLink);
else if (away()) stepBack(); // reloaded part way through
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (/^[a-z]{4}$/i.test(h) && h.toUpperCase() !== code && !away()) join(h); });
