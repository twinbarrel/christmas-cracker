// Odd crackers: about one in three does something silly when it bangs.
const Odd = (() => {
  const KINDS = ['sprouts', 'turkey', 'snow', 'pfft'], S = 4; // S: screen pixels per art pixel, as in the confetti
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  let last = '';

  // Worked out from the shared seed alone, so every phone on the cracker agrees. Scrambled first, so it has nothing to do with the prizes.
  function kind(seed) {
    let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return KINDS[(h >>> 0) % 12] || '';
  }
  // A random seed for whoever starts the round. If it would repeat this phone's last odd kind, it is swapped for another odd one.
  function seed() {
    let s = rnd(1e9);
    if (last && kind(s) === last) do s = rnd(1e9); while (!kind(s) || kind(s) === last);
    return s;
  }
  // True for as long as the same round of the same game is on.
  const sameRound = () => { const game = g, round = g.round; return () => g === game && g.round === round; };

  // ---- Art ----------------------------------------------------------------
  // Turned before it is outlined, so the outline stays clean at every angle.
  const turned = (p, size, a) => { const c = Math.cos(a), s = Math.sin(a), m = (size - 1) / 2; return Pix(size, size).paint((x, y) => p.get(Math.round((x - m) * c + (y - m) * s + (p.w - 1) / 2), Math.round((y - m) * c - (x - m) * s + (p.h - 1) / 2))).outline().canvas(); };
  const turns = (p, size, n) => Array.from({ length: n }, (_, i) => turned(p, size, i / n * Math.PI * 2));
  const within = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;

  const sproutPix = r => Pix(r * 2 + 1, r * 2 + 2).paint((x, y) => {
    const u = (x - r) / r, v = (y - r) / r, d = u * u + v * v;
    if (y > r * 2 - 1 && Math.abs(x - r) <= r * .3) return y > r * 2 ? '#fff3c4' : '#dfe8a0'; // the cut stalk
    if (d > 1.04) return null;
    // Two outer leaves wrap round a middle one, with pale veins fanning up from the stalk.
    const side = Math.abs(u), edge = .62 - (v + .15) ** 2 * .55 - (v > .2 ? (v - .2) * .5 : 0);
    if (Math.abs(side - edge) < .5 / r + .02) return '#1f6b2c';
    if (side > edge) return Math.abs(v - .55 + (side - .45) * 1.7) < .1 && side < .92 ? '#c9ec8f' : u > 0 || v > .6 ? '#3d9a3a' : '#63bd49';
    if (Math.abs(x - r) < .6 && v > -.72) return '#e3f7ae';
    if (v > -.35 && Math.abs(v - .15 + side * 1.3) < .09 || Math.abs(v + .3 + side * 1.3) < .08) return '#c9ec8f';
    return v < -.45 && u < 0 ? '#a5e070' : '#7fce55';
  });

  // Seen from the front: a plump breast, wings tucked in, and two drumsticks in paper frills.
  const turkeyPix = Pix(54, 38).paint((x, y) => {
    const B = '#d07a2c', L = '#eda24a', H = '#ffd590', D = '#8a3f17', M = '#ad5a20', u = Math.abs(x - 26.5), left = x < 26.5;
    // Drumstick: from a fat thigh at (13, 25) out to a bone at (24, 6), measured from the middle.
    const k = ((u - 13) * 11 + (25 - y) * 19) / 482, off = ((u - 13) * 19 - (25 - y) * 11) / 21.95; // along it, and to its outer side
    if (within(u, y, 22, 4.6, 2.3, 2.3) < 1 || within(u, y, 25.3, 6.2, 2.1, 2.3) < 1) return '#fff8f3';
    if (k > .7 && k < .94 && Math.abs(off) < 4) return k > .78 && k < .86 ? '#e8344a' : '#fff8f3';
    if (k > .1 && k <= .7 && Math.abs(off) < 6.8 - k * 6) return (left ? off > 1 : off < -1) ? L : B;
    const thigh = within(u, y, 13, 26, 8.6, 7.6);
    if (thigh < 1) return within(x, y, left ? 9.5 : 35.5, 23, 2.6, 2) < 1 ? H : thigh > .76 && (u < 14 || y > 27) ? D : left || y < 26 ? L : B;
    const breast = within(x, y, 26.5, 19, 19, 16.5);
    if (breast >= 1 || y > 33) return null;
    if (y > 27) return u < 5 && y > 28 ? '#5a2410' : D;
    if (u < 1 && y > 11) return M;
    if (within(x, y, 19, 8.5, 4.5, 2) < 1 || within(x, y, 31.5, 8, 2.5, 1.4) < 1) return H;
    return breast > .84 ? M : left && breast < .75 && y < 20 || !left && y < 13 && u < 9 ? L : B;
  });

  let sprouts, turkey; // drawn the first time they are needed
  const flakes = [sprite(['#'], { '#': '#ffffff' }), Pix(2, 2).rect(0, 0, 2, 2, '#ffffff'), sprite(['.#.', '###', '.#.'], { '#': '#ffffff' }), sprite(FLAKE, { '#': '#ffffff' })].map(p => p.canvas());

  // ---- Stage --------------------------------------------------------------
  // A small canvas blown up by S, so everything drawn on it lands on the pixel grid. Runs until draw() says it is finished.
  let stop = null;
  function play(begin) {
    stop?.();
    const cv = document.createElement('canvas'), x = cv.getContext('2d'), wide = innerWidth, W = Math.ceil(wide / S), H = Math.ceil(innerHeight / S), on = sameRound();
    cv.className = 'odd'; cv.width = W; cv.height = H;
    cv.style.cssText = `position:fixed;left:0;bottom:0;width:${W * S}px;height:${H * S}px;pointer-events:none;z-index:5;image-rendering:pixelated`;
    document.body.append(cv);
    const draw = begin(W, H), t0 = performance.now(); let was = t0, raf = 0;
    const end = stop = () => { cancelAnimationFrame(raf); cv.remove(); if (stop === end) stop = null; };
    const put = (art, px, py) => x.drawImage(art, Math.round(px - art.width / 2), Math.round(py - art.height / 2));
    const frame = now => {
      const dt = Math.max(0, Math.min((now - was) / 1000, .04)), t = Math.max(0, now - t0) / 1000; was = now;
      if (!on() || innerWidth !== wide) return end();
      x.clearRect(0, 0, W, H);
      if (draw(x, put, t, dt)) return end();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  const SHOW = {
    sprouts(cx, cy) {
      sprouts ||= [5, 6, 8].map(r => turns(sproutPix(r), r * 2 + 6, 8));
      if (calm()) return play((W, H) => (x, put, t) => { for (let i = 0; i < 5; i++) put(sprouts[i % 3][0], W * (i + .5) / 5, H - 9); return t > 2; });
      play((W, H) => {
        const n = Math.round(Math.min(46, 22 + W * H / 1100)), all = [];
        for (let i = 0; i < n; i++) {
          const shot = i < n * .35, size = rnd(3); // some fly out of the cracker, the rest rain down after
          all.push({ size, r: [5, 6, 8][size], at: shot ? 0 : .1 + Math.random() * 1.1, x: shot ? cx / S : Math.random() * W, y: shot ? cy / S : -12, vx: (Math.random() - .5) * (shot ? W * 1.5 : 40), vy: shot ? (Math.random() - .7) * H * 1.3 : 40, a: rnd(8), va: (Math.random() - .5) * 22, hops: 0 });
        }
        let quiet = 0;
        return (x, put, t, dt) => {
          for (const s of all) {
            if (t < s.at) continue;
            s.vy += 420 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.a += s.va * dt;
            if (s.x < s.r && s.vx < 0 || s.x > W - s.r && s.vx > 0) s.vx *= -.7;
            if (s.y > H - s.r - 1 && s.vy > 0) {
              s.y = H - s.r - 1;
              if (s.vy > 45) { if (t > quiet) { Sound.sprout(s.r, Math.min(1, s.vy / 260)); quiet = t + .07; } s.vy *= -(.48 + Math.random() * .14); s.vx += (Math.random() - .5) * 40; s.va = s.vx * .22; s.hops++; }
              else { s.vy = 0; s.vx *= 1 - 3 * dt; s.va = s.vx / s.r; }
            }
            if (t > 2.6 && (t * 12 | 0) % 2) continue; // blink out, like the confetti
            put(sprouts[s.size][mod(Math.round(s.a / Math.PI * 4), 8)], s.x, s.y);
          }
          return t > 3.1;
        };
      });
    },

    turkey(cx, cy) {
      turkey ||= turns(turkeyPix, 64, 16);
      if (calm()) return play((W, H) => (x, put, t) => { put(turkey[0], W / 2, H / 2); return t > 1.1; });
      Confetti.burst(cx, cy); Sound.gobble();
      const way = Math.random() < .5 ? -1 : 1;
      play((W, H) => {
        const low = H - 18, G = H * 3.4, puffs = [];
        let px = cx / S, py = cy / S, vy = cy > 20 ? -H * 1.25 : H * .15, vx = way * (W * 1.5 - 12) / 2.3, home = 0, a = 0, squash = 0, next = 0;
        return (x, put, t, dt) => {
          vy += G * dt; px += vx * dt; py += vy * dt; a += Math.sign(vx) * 8 * dt;
          if (!home && (way > 0 ? px > W - 24 : px < 24)) { home = 1; vx = -vx; Sound.bonk(); } // off one side, then away past the other
          if (py > low && vy > 0) {
            py = low; vy = -Math.min(vy, H * 2.4) * .66; squash = .09; Sound.bonk(); navigator.vibrate?.(40);
            for (let i = 0; i < 12; i++) puffs.push({ x: px, y: H - 3, vx: (i - 5.5) * 13, vy: -20 - Math.random() * 45, t: .35, c: i % 3 ? '#ffd590' : '#8a3f17' });
          }
          if (t > next) { next = t + .05; puffs.push({ x: px - vx * .08 + (Math.random() - .5) * 14, y: py + (Math.random() - .5) * 14, vx: 0, vy: -12, t: .4, c: '#fff8f3' }); }
          for (const p of puffs) if ((p.t -= dt) > 0) { p.x += p.vx * dt; p.y += p.vy * dt; const n = p.t > .2 ? 3 : 2; x.fillStyle = p.c; x.fillRect(Math.round(p.x), Math.round(p.y), n, n); }
          const art = turkey[mod(Math.round(a / Math.PI * 8), 16)];
          if ((squash -= dt) > 0) x.drawImage(art, Math.round(px - 36), Math.round(py - 22), 72, 52); else put(art, px, py);
          return Math.abs(px - W / 2) > W / 2 + 32 || t > 3.1;
        };
      });
    },

    snow(cx, cy) {
      const soft = calm(); if (!soft) Sound.snow();
      play((W, H) => {
        const all = [], pile = new Float32Array(W), way = Math.random() < .5 ? -1 : 1, most = Math.min(13, H * .12);
        const n = soft ? 24 : Math.round(Math.min(420, 170 + W * H / 90));
        for (let i = 0; i < n; i++) {
          const shot = !soft && i < n * .45, a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 230, k = i % 14 === 0 ? 3 : i % 5 === 0 ? 2 : i % 5 < 3 ? 1 : 0;
          all.push({ k, at: shot || soft ? 0 : Math.random() * 1.3, x: shot ? cx / S : Math.random() * W * 1.4 - W * .2, y: shot ? cy / S : soft ? Math.random() * H * .7 : -5, vx: shot ? Math.cos(a) * v : 0, vy: shot ? Math.sin(a) * v : 0, fall: soft ? 12 : H * (.45 + Math.random() * .5), p: Math.random() * 6, down: false });
        }
        const grow = W ? W * most * 2 / n : 0;
        return (x, put, t, dt) => {
          const wind = soft ? 0 : way * 55 * Math.max(0, 1 - t / 2.2);
          for (const f of all) {
            if (f.down || t < f.at) continue;
            const drag = Math.min(1, 3.2 * dt);
            f.vx += (wind + Math.sin(t * 5 + f.p) * 12 - f.vx) * drag; f.vy += (f.fall - f.vy) * drag;
            f.x += f.vx * dt; f.y += f.vy * dt;
            const i = Math.round(mod(f.x, W)) % W; f.x = mod(f.x, W);
            if (!soft && f.y > H - pile[i]) { f.down = true; for (let j = -4; j <= 4; j++) { const q = i + j; if (q >= 0 && q < W && pile[q] < most) pile[q] += grow * (5 - Math.abs(j)) / 25; } continue; }
            put(flakes[f.k], f.x, f.y);
          }
          // The drift slumps as it grows, then melts away.
          for (let i = 1; i < W; i++) { const d = pile[i] - pile[i - 1]; if (Math.abs(d) > 1) { pile[i] -= d * .2; pile[i - 1] += d * .2; } }
          if (t > 2.4) for (let i = 0; i < W; i++) pile[i] = Math.max(0, pile[i] - most * 1.7 * dt);
          for (let i = 0; i < W; i++) { const h = Math.round(pile[i]); if (h) { x.fillStyle = '#ffffff'; x.fillRect(i, H - h, 1, h); if (h > 3) { x.fillStyle = '#cfe6f7'; x.fillRect(i, H - (h * .45 | 0), 1, h); } } }
          return t > (soft ? 1.8 : 3.1);
        };
      });
    },

    pfft(cx, cy) {
      Confetti.burst(cx, cy);
      if (calm()) return;
      Sound.boom(); Confetti.burst(innerWidth * .2, cy); Confetti.burst(innerWidth * .8, cy);
    },
  };

  // ---- Pfft ---------------------------------------------------------------
  // The false start: a puff, the cracker going limp, a beat of nothing, then the real bang.
  function puff(cx, cy) {
    const soft = calm();
    play((W, H) => {
      const x0 = cx / S, y0 = Math.max(cy / S, 9), blobs = [[-7, 1, 5], [6, 0, 6], [0, -3, 7], [-1, 5, 5], [10, 5, 3], [-12, -3, 3]].map(([dx, dy, r], i) => ({ dx, dy, r, at: soft ? 0 : i * .035 }));
      const down = cy > 20 ? -1 : 1; // off the top edge the smoke has to come down to be seen
      const smoke = (x, extra, col) => t => { for (const b of blobs) {
        const k = soft ? .5 : (t - b.at) / .5; if (k <= 0 || k >= 1) continue;
        const r = b.r * (k < .35 ? .5 + k * 1.6 : 1.06 - (k - .35) * 1.3) + extra, px = Math.round(x0 + b.dx * (.5 + k)), py = Math.round(y0 + b.dy + down * k * 12);
        x.fillStyle = col; for (let j = -Math.ceil(r); j <= r; j++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - j * j))); if (w) x.fillRect(px - w, py + j, w * 2, 1); }
      } };
      return (x, put, t) => { smoke(x, 1, INK)(t); smoke(x, 0, '#b9a9b4')(t); smoke(x, -1.6, '#e8dde2')(t); return t > .55; };
    });
  }
  let fizz = null, spent = null; // the round waiting for its real bang, and the one that has had its puff
  // Where the cracker splits. Sideways it may not be in the middle of the screen.
  function mouth(cx, cy) {
    const r = $('rope').getBoundingClientRect(), h = document.querySelector('.soloR .half')?.getBoundingClientRect();
    return [r.width ? r.left + r.width / 2 : cx, h?.height ? h.top + h.height / 2 : cy];
  }
  // Called at the top of bang(). True means "not yet": bang is called again when it is time.
  function fizzle(bang, cx, cy) {
    if (fizz?.()) return true;
    if (kind(g.seed) !== 'pfft' || spent?.()) return false;
    const on = fizz = sameRound(), was = screen;
    Sound.pfft(); puff(...mouth(cx, cy));
    g.tension = g.kick = 0; $('fill').style.transform = 'scaleX(0)';
    document.querySelectorAll('#rope .half').forEach(h => { if (!calm()) h.style.transition = 'transform .5s steps(5)'; h.style.transform = 'none'; });
    setTimeout(() => {
      if (fizz !== on) return;
      fizz = null;
      if (!on() || screen !== was) return;
      spent = on; bang();
    }, 1250);
    return true;
  }

  // Called by bang() in place of the plain confetti.
  function burst(cx, cy) {
    const k = kind(g.seed); if (k) last = k;
    if (k) SHOW[k](...mouth(cx, cy)); else Confetti.burst(cx, cy);
  }
  return { kind, seed, fizzle, burst };
})();
