// All sounds are synthesised, so there is nothing to download.
const Sound = (() => {
  let ctx, noiseBuf, scr, slide;
  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      try { navigator.audioSession.type = 'playback'; } catch {} // lets newer iPhones play with the silent switch on
      ctx = new AC();
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  // iPhones only accept some of these as "the user touched the page", so listen to all.
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(e, unlock, true);
  const live = () => ctx && ctx.state === 'running';

  function env(vol, at, len) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    g.connect(ctx.destination);
    return g;
  }
  function noise(vol, len, freq, type = 'lowpass', delay = 0) {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq;
    s.connect(f).connect(env(vol, t, len)); s.start(t, Math.random()); s.stop(t + len);
  }
  function tone(type, from, to, vol, len, delay = 0) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    o.connect(env(vol, t, len)); o.start(t); o.stop(t + len);
  }
  return {
    tap(tension) { if (live()) { tone('square', 160 + tension * 420, 90 + tension * 260, .09, .07); noise(.12, .04, 2500, 'bandpass'); } },
    bang() {
      if (!live()) return;
      noise(1, .06, 9000); noise(.9, .4, 1400); tone('sine', 190, 38, .9, .35);
      noise(.35, .3, 3500, 'highpass', .08);
      // The underwhelming party horn.
      tone('square', 330, 420, .1, .25, .7); tone('square', 420, 210, .1, .6, .95);
    },
    win() { if (live()) [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, .08, .12, i * .08)); },
    boing() { if (live()) tone('square', 180, 620, .1, .2); },
    plop() { if (live()) tone('square', 700, 160, .1, .2); },
    // Takes the finger's speed in CSS pixels per millisecond, or false to stop. Foil: faster is louder and brighter.
    scratch(speed) {
      if (speed === false) {
        if (!scr) return;
        const t = ctx.currentTime;
        scr.g.gain.cancelScheduledValues(t); scr.g.gain.setTargetAtTime(0, t, .015); scr.s.stop(t + .12); scr = null;
        return;
      }
      if (!live()) return;
      const t = ctx.currentTime, k = Math.min(1, speed / 2), vary = n => 1 + (Math.random() * 2 - 1) * n;
      if (!scr) {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2400; g.gain.value = 0;
        s.connect(f).connect(g).connect(ctx.destination); s.start(t, Math.random()); scr = { s, f, g };
      }
      scr.f.frequency.setTargetAtTime((2400 + 2800 * k) * vary(.15), t, .03);
      scr.g.gain.cancelScheduledValues(t);
      scr.g.gain.setTargetAtTime(.055 * Math.sqrt(k) * vary(.25), t, .025);
      scr.g.gain.setTargetAtTime(0, t + .06, .05); // a finger held still sends nothing, so fade unless another move comes
    },
    slide(freq) {
      if (!live()) return;
      if (freq && !slide) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'square'; o.frequency.value = freq; g.gain.value = .07;
        o.connect(g).connect(ctx.destination); o.start(); slide = o;
      } else if (freq) slide.frequency.setTargetAtTime(freq, ctx.currentTime, .02);
      else if (slide) { slide.stop(); slide = null; }
    },
  };
})();
