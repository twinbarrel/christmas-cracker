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
    const hat = crownPix(crown).canvas();
    let stream = null, dead = false, raf = 0, face = null, at = null, seen = 0, lastFrame = -1, stamp = 0;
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

    function frame(now) {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      const vw = video.videoWidth, vh = video.videoHeight, sw = stage.clientWidth, sh = stage.clientHeight;
      if (!vw || !sw || !sh) return;
      const H = 1080, W = Math.round(H * sw / sh);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      if (face && video.currentTime !== lastFrame) {
        lastFrame = video.currentTime; stamp = Math.max(stamp + 1, Math.round(now));
        let best = null;
        try { for (const d of face.detectForVideo(video, stamp).detections) if (d.keypoints.length >= 6 && (!best || d.boundingBox.width > best.boundingBox.width)) best = d; } catch (e) { console.warn(e); }
        if (best) {
          const to = fit(best, vw, vh), k = !at || now - seen > 500 || Math.hypot(to.x - at.x, to.y - at.y) > to.w * .3 ? 1 : .45;
          at = at ? { x: at.x + (to.x - at.x) * k, y: at.y + (to.y - at.y) * k, w: at.w + (to.w - at.w) * k, a: at.a + (to.a - at.a) * k } : to;
          seen = now;
        }
      }
      // Fill the frame, mirrored like a mirror.
      const s = Math.max(W / vw, H / vh);
      x.setTransform(-s, 0, 0, s, W / 2 + vw * s / 2, H / 2 - vh * s / 2);
      x.imageSmoothingEnabled = true; x.drawImage(video, 0, 0, vw, vh);
      if (at && now - seen < 700) {
        x.translate(at.x, at.y); x.rotate(at.a); x.imageSmoothingEnabled = false;
        const h = at.w * hat.height / hat.width; x.drawImage(hat, -at.w / 2, -h, at.w, h);
      }
      x.setTransform(1, 0, 0, 1, 0, 0);
    }
    open();
    return {
      stop,
      ready: () => !!stream && !!cv.width && lastFrame !== -1,
      snap: () => new Promise(done => { stop(); cv.toBlob(done, 'image/jpeg', .92); }),
      tracking: () => !!at && performance.now() - seen < 700,
    };
  }
  return { load, start };
})();
