// Each toy: name, picture for the scratch panel, and start(stage, say), which returns a stop function.
const TOYS = [
  { name: 'Fortune fish', hint: 'Rest a finger on the fish and hold still', art: fishArt, start: fishToy },
  { name: 'Spinning top', hint: 'Swipe sideways to spin it', art: topArt, start: topToy },
  { name: 'Flicky frog', hint: 'Drag the frog back, then let go. Aim for the mug', art: frogArt, start: frogToy },
  { name: 'Slide whistle', hint: 'Hold and slide up and down. Sorry, everyone', art: whistleArt, start: whistleToy },
];

function loop(fn) {
  let id, last = performance.now();
  const f = t => { fn(Math.min((t - last) / 1000, .05), t / 1000); last = t; id = requestAnimationFrame(f); };
  id = requestAnimationFrame(f);
  return () => cancelAnimationFrame(id);
}
// Drag handling for one finger. Listeners go when the stage is replaced.
function drag(el, down, move, up) {
  let on = null;
  el.onpointerdown = e => { if (on !== null) return; on = e.pointerId; el.setPointerCapture(on); down(e); };
  el.onpointermove = e => { if (e.pointerId === on) move(e); };
  el.onpointerup = el.onpointercancel = e => { if (e.pointerId === on) { on = null; up(e); } };
}

function fishToy(stage, say) {
  const FORTUNES = ['Curling head: you will have thirds', 'Curling tail: a nap is coming for you', 'Both ends curl: you know who ate the last chocolate',
    'Barely moves: you are 80% roast potato', 'Wild flapping: you will win a board game and be insufferable', 'Rolls over: you are doing the washing up',
    'Stays flat: check your pulse', 'Slow wiggle: someone is about to ask about your love life'];
  let drawn = 0;
  let held = false, heat = 0, told = false, k = [1, 1];
  drag(stage, () => { held = true; told = false; heat = 0; k = [Math.random(), Math.random()]; say('Reading you…'); }, () => {}, () => { held = false; if (!told) say('Too quick. The fish needs longer'); });
  return loop((dt, t) => {
    heat = Math.max(0, Math.min(1, heat + (held ? dt / 2 : -dt)));
    if (t - drawn > .09) { // about 11 frames a second, like an old handheld
      drawn = t;
      const w = Math.sin(t * 9) * heat * .3, a = k[0] * heat + w, b = k[1] * heat - w, bob = Math.sin(t * 2) * 1.4;
      stage.innerHTML = fishPix.warp((x, y) => [x + 2, y + 14 + Math.round(bob - (x > 24 ? a * ((x - 24) / 6) ** 2 : b * ((24 - x) / 6.5) ** 2))], 50, 46).svg();
    }
    if (held && heat === 1 && !told) { told = true; say(FORTUNES[Math.random() * FORTUNES.length | 0]); Sound.win(); }
  });
}

function topToy(stage, say) {
  let drawn = 0;
  let v = 0, a = 0, lean = 24, up = 0, best = 0, x = 0, at = 0, flick = 0;
  drag(stage, e => { x = e.clientX; at = e.timeStamp; flick = 0; }, e => {
    const dt = Math.max(e.timeStamp - at, 1); flick = flick * .5 + (e.clientX - x) / dt * .5; x = e.clientX; at = e.timeStamp;
  }, () => { if (Math.abs(flick) > .15) { if (Math.abs(v) < 2) up = 0; v = Math.max(-40, Math.min(40, v + flick * 14)); Sound.boing(); } });
  return loop((dt, t) => {
    a += v * dt; v *= Math.exp(-dt * .22);
    const speed = Math.abs(v), spinning = speed > 2;
    if (spinning) { up += dt; best = Math.max(best, up); say(`${up.toFixed(1)} seconds`); }
    else if (up) { say(`Fell over after ${up.toFixed(1)}s. Best ${best.toFixed(1)}s`); up = 0; v = 0; }
    const target = spinning ? Math.sin(t * 7) * Math.max(0, 14 - speed) * 1.3 : 34;
    lean += ((up || best ? target : 0) - lean) * Math.min(1, dt * 6);
    if (t - drawn > .06) { drawn = t; stage.innerHTML = topPix(a, lean * Math.PI / 180).svg(); }
  });
}

function frogToy(stage, say) {
  stage.innerHTML = `<svg viewBox="0 0 320 420" shape-rendering="crispEdges"><rect x="-60" y="372" width="440" height="8" fill="#fff8f3"/><rect x="-60" y="380" width="440" height="8" fill="#d9bfae"/><g id="aim" fill="#ffc93c"></g>
    <g id="frog"><g transform="translate(-32 -28) scale(4)">${frogPix.cells()}</g></g><g id="mug"><g transform="translate(-40 -80) scale(4)">${mugPix.cells()}</g></g></svg>`;
  const snap = n => Math.round(n / 4) * 4;
  const frog = stage.querySelector('#frog'), mug = stage.querySelector('#mug'), aim = stage.querySelector('#aim');
  let x = 60, y = 348, vx = 0, vy = 0, fly = false, sx, sy, pull = null, score = 0, tries = 0, mx = 240, wait = 0;
  const place = () => { x = 60; y = 348; vx = vy = 0; fly = false; mug.setAttribute('transform', `translate(${snap(mx)} 372)`); };
  place();
  drag(stage, e => { if (!fly && !wait) { sx = e.clientX; sy = e.clientY; pull = [0, 0]; } }, e => {
    if (pull) { const m = Math.hypot(e.clientX - sx, e.clientY - sy), k = Math.min(1, 130 / (m || 1)); pull = [(e.clientX - sx) * k, (e.clientY - sy) * k]; }
  }, () => {
    if (!pull) return;
    if (Math.hypot(...pull) > 15) { vx = -pull[0] * 5.2; vy = -pull[1] * 7; fly = true; tries++; Sound.boing(); }
    pull = null;
  });
  return loop(dt => {
    if (wait) { wait = Math.max(0, wait - dt); if (!wait) place(); }
    else if (fly) {
      const py = y; vy += 1100 * dt; x += vx * dt; y += vy * dt;
      if (vy > 0 && py <= 300 && y > 300 && Math.abs(x - mx) < 36) { score++; Sound.plop(); say(`In the mug! ${score} from ${tries}`); fly = false; x = mx; y = 312; wait = .9; mx = 150 + Math.random() * 120; }
      else if (y > 348) { y = 348; fly = false; wait = .7; say(`${score} from ${tries}`); }
    }
    let px = 0, py = 0, dots = '';
    if (pull) {
      px = pull[0] * .25; py = Math.max(0, pull[1] * .1);
      for (let i = 1; i <= 6; i++) dots += `<rect x="${snap(x - pull[0] * i / 6)}" y="${snap(y - 20 - pull[1] * i / 6)}" width="8" height="8"/>`;
    }
    aim.innerHTML = dots;
    frog.setAttribute('transform', `translate(${snap(x + px)} ${snap(y + py)})`);
  });
}

function whistleToy(stage, say) {
  stage.innerHTML = whistleSvg(0);
  const play = e => {
    const r = stage.getBoundingClientRect(), k = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    stage.innerHTML = whistleSvg(Math.round((k - 1) * 9) + 8);
    Sound.slide(1500 * Math.pow(.25, k)); say(k < .2 ? 'Dogs can hear this' : k > .8 ? 'Sad trombone territory' : 'Wheeeeeoooo');
  };
  drag(stage, play, play, () => { Sound.slide(0); say(''); });
  return () => Sound.slide(0);
}
