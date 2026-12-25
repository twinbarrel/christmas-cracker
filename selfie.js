// The crown selfie. The face tracker runs on the phone: no picture ever leaves it unless the person shares one.
const Selfie = (() => {
  let tracker = null;
  const dir = new URL('vendor/face/', document.baseURI).href;
  // About 4 MB over the air, so the prize screen starts this early.
  function load() {
    tracker ??= import(dir + 'vision_bundle.mjs').then(v => v.FaceDetector.createFromOptions(
      { wasmLoaderPath: dir + 'vision_wasm_internal.js', wasmBinaryPath: dir + 'vision_wasm_internal.wasm' },
      { baseOptions: { modelAssetPath: dir + 'face.tflite', delegate: 'CPU' }, runningMode: 'VIDEO', minDetectionConfidence: .5 }
    )).catch(e => { console.warn('Face tracker', e); tracker = null; return null; });
    return tracker;
  }

  // Where the crown goes, in video pixels: middle of its bottom edge, width and tilt.
  function fit(d, vw, vh) {
    const [r, l, , m, er, el] = d.keypoints.map(k => ({ x: k.x * vw, y: k.y * vh }));
    const eyes = { x: (r.x + l.x) / 2, y: (r.y + l.y) / 2 }, ears = { x: (er.x + el.x) / 2, y: (er.y + el.y) / 2 };
    const a = Math.atan2(l.y - r.y, l.x - r.x), up = { x: Math.sin(a), y: -Math.cos(a) };
    const long = Math.hypot(m.x - eyes.x, m.y - eyes.y), wide = Math.hypot(el.x - er.x, el.y - er.y);
    const w = Math.max(wide * 1.22, long * 2.35), mx = eyes.x * .5 + ears.x * .5;
    return { x: mx + up.x * w * .27, y: eyes.y + up.y * w * .27, w, a };
  }

  // Runs the camera in `stage`. Returns { stop, snap }.
  function start(stage, crown, onFail) {
    const video = document.createElement('video'), cv = document.createElement('canvas'), x = cv.getContext('2d');
    video.muted = true; video.playsInline = true; video.setAttribute('playsinline', '');
    stage.append(cv);
    // The person's own crown first, then the other colours for whoever else is in the picture.
    const own = CROWNS.indexOf(crown), hats = CROWNS.map((_, i) => crownPix(CROWNS[(own + i) % CROWNS.length]).canvas());
    let heads = []; // { x, y, w, a, seen, hat }, one per face, kept from frame to frame so that nobody swaps crowns
    let stream = null, dead = false, raf = 0, face = null, lastFrame = -1, stamp = 0;
    load().then(f => { face = f; });
    const stop = () => { dead = true; cancelAnimationFrame(raf); stream?.getTracks().forEach(t => t.stop()); video.srcObject = null; };

    async function open() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (dead) return s.getTracks().forEach(t => t.stop());
        stream = s; video.srcObject = s; await video.play(); raf = requestAnimationFrame(frame);
      } catch (e) { if (!dead) { stop(); cv.remove(); onFail(); } }
    }

    // The tracker sees a tiny copy of what it is given, so it misses people at the back. As well as the whole
    // picture, each frame looks closely at one part of it in turn, and at heads the whole picture missed.
    const lens = document.createElement('canvas'), lx = lens.getContext('2d', { willReadFrequently: true });
    lens.width = lens.height = 256;
    let turn = 0;
    function look(px, py, size) {
      lx.drawImage(video, px, py, size, size, 0, 0, 256, 256);
      return face.detectForVideo(lens, ++stamp).detections
        .filter(({ keypoints: k, boundingBox: b, categories: c }) => k.length >= 6 && c[0].score > .75 && b.originX > 3 && b.originY > 3 && b.originX + b.width < 253 && b.originY + b.height < 253) // not cut off by the edge
        .map(d => { const f = fit(d, size, size); return { ...f, x: f.x + px, y: f.y + py }; });
    }
    function find(vw, vh) {
      const found = face.detectForVideo(video, ++stamp).detections.filter(d => d.keypoints.length >= 6).map(d => fit(d, vw, vh));
      const add = list => { for (const f of list) if (!found.some(o => Math.hypot(o.x - f.x, o.y - f.y) < Math.max(o.w, f.w) * .5)) found.push(f); };
      const missed = heads.filter(p => !found.some(o => Math.hypot(o.x - p.x, o.y - p.y) < p.w * .5)).slice(0, 5);
      for (const p of missed) { const size = Math.min(p.w * 2.6, vw, vh); add(look(Math.max(0, Math.min(vw - size, p.x - size / 2)), Math.max(0, Math.min(vh - size, p.y + p.w * .3 - size / 2)), size)); }
      const size = Math.min(vw, vh) * .75, cols = Math.ceil((vw - size) / (size * .65)) + 1, rows = Math.ceil((vh - size) / (size * .65)) + 1, n = turn++ % (cols * rows);
      add(look((vw - size) * (n % cols) / (cols - 1), (vh - size) * Math.floor(n / cols) / (rows - 1), size));
      return found;
    }

    // Matches the faces just found to the heads already wearing crowns, nearest first.
    function follow(found, now) {
      heads = heads.filter(p => now - p.seen < 700);
      const pairs = found.flatMap(to => heads.map(p => ({ to, p, far: Math.hypot(to.x - p.x, to.y - p.y) / to.w }))).filter(q => q.far < .8).sort((a, b) => a.far - b.far);
      const used = new Set();
      for (const { to, p, far } of pairs) {
        if (used.has(to) || used.has(p)) continue;
        used.add(to).add(p);
        const k = far > .3 || now - p.seen > 500 ? 1 : .45;
        for (const v of ['x', 'y', 'w', 'a']) p[v] += (to[v] - p[v]) * k;
        p.seen = now;
      }
      for (const to of found.filter(f => !used.has(f)).sort((a, b) => b.w - a.w)) {
        const worn = new Set(heads.map(p => p.hat)), free = hats.findIndex((_, i) => !worn.has(i));
        heads.push({ ...to, seen: now, hat: free < 0 ? heads.length % hats.length : free });
      }
    }

    function frame(now) {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      const vw = video.videoWidth, vh = video.videoHeight, sw = stage.clientWidth, sh = stage.clientHeight;
      if (!vw || !sw || !sh) return;
      const H = 1080, W = Math.round(H * sw / sh);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      if (face && video.currentTime !== lastFrame) {
        lastFrame = video.currentTime; stamp = Math.max(stamp, Math.round(now));
        try { follow(find(vw, vh), now); } catch (e) { console.warn(e); }
      }
      // Fill the frame, mirrored like a mirror.
      const s = Math.max(W / vw, H / vh);
      x.setTransform(-s, 0, 0, s, W / 2 + vw * s / 2, H / 2 - vh * s / 2);
      x.imageSmoothingEnabled = true; x.drawImage(video, 0, 0, vw, vh);
      x.imageSmoothingEnabled = false;
      for (const p of heads) {
        const hat = hats[p.hat], tall = p.w * hat.height / hat.width;
        x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.drawImage(hat, -p.w / 2, -tall, p.w, tall); x.restore();
      }
      x.setTransform(1, 0, 0, 1, 0, 0);
    }
    open();
    return {
      stop,
      ready: () => !!stream && !!cv.width && lastFrame !== -1,
      snap: () => new Promise(done => { stop(); cv.toBlob(done, 'image/jpeg', .92); }),
      tracking: () => heads.length,
    };
  }
  return { load, start };
})();
