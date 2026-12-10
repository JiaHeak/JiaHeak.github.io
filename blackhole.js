(() => {
  'use strict';
  const canvas = document.querySelector('#blackhole');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const playback = document.querySelector('#playback');
  const lensing = document.querySelector('#lensing');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  let width = 0, height = 0, time = 0, previous = 0, frameId = 0;
  let paused = motion.matches, visible = true, lens = true;
  let tilt = .29, targetTilt = .29, angle = -.16, targetAngle = -.16;

  // Deterministic texture, so resizing and resetting keep the same composition.
  let seed = 71;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const particles = Array.from({ length: 1500 }, () => ({
    radius: 1.36 + Math.pow(random(), .85) * 2.6,
    phase: random() * tau,
    size: .35 + random() * .85,
    alpha: .18 + random() * .55,
    warm: random()
  }));
  const stars = Array.from({ length: 65 }, () => ({x: random(), y: random(), r: .3 + random() * .6}));

  function arc(rx, ry, start, end, color, lineWidth) {
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, start, end);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  function disk(radius, front) {
    const start = front ? 0 : Math.PI;
    const end = front ? Math.PI : tau;
    // Fine nested bands give the disk a soft, engraved texture.
    for (let i = 0; i < 82; i++) {
      const r = radius * (1.33 + i * .033);
      const fade = Math.pow(1 - i / 85, 1.6);
      arc(r, r * tilt, start, end, `rgba(173,86,62,${.045 + fade * .18})`, 1.5);
    }
    for (const p of particles) {
      const a = (p.phase + time * .24 / Math.pow(p.radius, 1.5)) % tau;
      if ((Math.sin(a) >= 0) !== front) continue;
      const r = radius * p.radius;
      const bright = .6 + .4 * Math.cos(a + .5);
      ctx.strokeStyle = p.warm > .35
        ? `rgba(164,69,45,${p.alpha * bright})`
        : `rgba(213,155,108,${p.alpha * bright})`;
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * tilt, 0, a, a + .018 + .075 / p.radius);
      ctx.stroke();
    }
  }

  function draw() {
    if (!width || !height) return;
    const radius = Math.min(width * .105, height * .145);
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#fcf9f3');
    bg.addColorStop(1, '#eee7dc');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(101, 107, 103, .24)';
    for (const s of stars) {
      ctx.beginPath(); ctx.arc(s.x * width, s.y * height, s.r, 0, tau); ctx.fill();
    }
    ctx.save();
    ctx.translate(width / 2, height * .5);
    ctx.rotate(angle);
    const glow = ctx.createRadialGradient(0, 0, radius * .75, 0, 0, radius * 3.8);
    glow.addColorStop(0, 'rgba(193,108,80,.28)');
    glow.addColorStop(.5, 'rgba(193,108,80,.10)');
    glow.addColorStop(1, 'rgba(193,108,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-radius * 4, -radius * 4, radius * 8, radius * 8);

    disk(radius, false);
    if (lens) {
      // A stylized image of the far disk bent around the central shadow.
      for (let i = 42; i >= 0; i--) {
        const f = i / 42;
        const r = radius * (1.10 + f * .6);
        arc(r, r * (.95 - f * .08), Math.PI, tau,
          `rgba(173,86,62,${.06 + (1 - f) * .25})`, 1.25);
        arc(r, r * (.87 - f * .12), 0, Math.PI,
          `rgba(193,108,80,${.025 + (1 - f) * .075})`, 1);
      }
    }

    // Central shadow and a warm, narrow light ring.
    ctx.beginPath(); ctx.arc(0, 0, radius * 1.025, 0, tau);
    ctx.fillStyle = '#242725'; ctx.fill();
    const shadow = ctx.createRadialGradient(-radius * .2, -radius * .3, 0, 0, 0, radius);
    shadow.addColorStop(0, '#111716'); shadow.addColorStop(1, '#242725');
    ctx.beginPath(); ctx.arc(0, 0, radius, 0, tau);
    ctx.fillStyle = shadow; ctx.fill();
    ctx.shadowColor = '#c16c50'; ctx.shadowBlur = radius * .17;
    arc(radius * 1.045, radius * 1.045, 0, tau, '#d2976f', 1.5);
    ctx.shadowBlur = 0;
    disk(radius, true);
    ctx.restore();
  }

  function frame(now) {
    frameId = 0;
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 0;
    previous = now;
    time += dt;
    const ease = 1 - Math.exp(-dt * 5);
    tilt += (targetTilt - tilt) * ease;
    angle += (targetAngle - angle) * ease;
    draw();
    if (!paused && visible && !document.hidden) frameId = requestAnimationFrame(frame);
  }

  function schedule() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    previous = 0;
    if (!paused && visible && !document.hidden) frameId = requestAnimationFrame(frame);
  }

  function aim(x, y) {
    targetAngle = -.16 + Math.max(-1, Math.min(1, x)) * .20;
    targetTilt = .29 + Math.max(-1, Math.min(1, y)) * .17;
    if (paused || motion.matches) { angle = targetAngle; tilt = targetTilt; draw(); }
  }

  function pointer(event) {
    const rect = canvas.getBoundingClientRect();
    aim((event.clientX - rect.left) / rect.width * 2 - 1,
      (event.clientY - rect.top) / rect.height * 2 - 1);
  }
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId); pointer(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (event.isPrimary && (event.pointerType === 'mouse' || canvas.hasPointerCapture(event.pointerId))) pointer(event);
  });
  canvas.addEventListener('pointerleave', () => aim(0, 0));
  canvas.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    let x = (targetAngle + .16) / .20, y = (targetTilt - .29) / .17;
    if (event.key === 'ArrowLeft') x -= .2;
    if (event.key === 'ArrowRight') x += .2;
    if (event.key === 'ArrowUp') y -= .2;
    if (event.key === 'ArrowDown') y += .2;
    aim(x, y);
  });
  function setPaused(value) {
    paused = value;
    playback.textContent = paused ? 'Play' : 'Pause';
    schedule();
  }
  playback.addEventListener('click', () => setPaused(!paused));
  lensing.addEventListener('click', () => {
    lens = !lens; lensing.setAttribute('aria-pressed', String(lens)); draw();
  });
  document.querySelector('#reset').addEventListener('click', () => {
    time = 0; tilt = targetTilt = .29; angle = targetAngle = -.16;
    lens = true; lensing.setAttribute('aria-pressed', 'true'); draw();
  });
  motion.addEventListener('change', event => setPaused(event.matches));
  document.addEventListener('visibilitychange', schedule);
  new IntersectionObserver(entries => { visible = entries[0].isIntersecting; schedule(); }).observe(canvas);
  new ResizeObserver(() => {
    // CSS dimensions are unaffected by the decorative rotation on the panel.
    width = canvas.clientWidth; height = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw();
  }).observe(canvas);
  setPaused(paused);
})();
