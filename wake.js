
  const canvas = document.querySelector('#flow');
  const screen = canvas.getContext('2d');
  const trailLayer = document.createElement('canvas');
  const ink = trailLayer.getContext('2d');
  const gridButton = document.querySelector('#grid');
  const playback = document.querySelector('#playback');
  const resetButton = document.querySelector('#reset');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const obstacle = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const vortices = [];
  const particles = [];
  const palette = getComputedStyle(document.documentElement);
  const flowColor = palette.getPropertyValue('--flow').trim();
  const wakeColor = palette.getPropertyValue('--wake').trim();
  const cylinderColor = palette.getPropertyValue('--cylinder').trim();
  let width = 0, height = 0, radius = 0, speed = 0;
  let showGrid = true;
  let paused = reducedMotion.matches;
  let animation = 0, previousTime = 0, shedTime = 0, shedSide = 1;

  function placeParticle(particle, fillDomain = false) {
    particle.x = fillDomain ? Math.random() * width : -6 - Math.random() * 35;
    particle.y = Math.random() * height;
    particle.opacity = 0.21 + Math.random() * 0.35;
  }

  function resetField() {
    obstacle.x = obstacle.targetX = width * 0.32;
    obstacle.y = obstacle.targetY = height * 0.5;
    vortices.length = 0;
    shedTime = 0;
    shedSide = 1;
    ink.clearRect(0, 0, width, height);
    particles.forEach(particle => placeParticle(particle, true));
    draw();
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    width = bounds.width;
    height = bounds.height;
    radius = Math.max(18, Math.min(36, width * 0.043));
    speed = Math.max(70, Math.min(142, width * 0.12));
    canvas.width = trailLayer.width = Math.round(width * scale);
    canvas.height = trailLayer.height = Math.round(height * scale);
    screen.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ink.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    const count = Math.min(2100, Math.max(410, Math.round(width * height / 330)));
    particles.length = 0;
    for (let index = 0; index < count; index++) particles.push({});
    resetField();
  }

  function aim(x, y) {
    const margin = radius + 8;
    obstacle.targetX = Math.max(margin, Math.min(width - margin, x));
    obstacle.targetY = Math.max(margin, Math.min(height - margin, y));
    if (paused) {
      obstacle.x = obstacle.targetX;
      obstacle.y = obstacle.targetY;
      ink.clearRect(0, 0, width, height);
      draw();
    }
  }

  function aimAtPointer(event) {
    const bounds = canvas.getBoundingClientRect();
    aim(event.clientX - bounds.left, event.clientY - bounds.top);
  }

  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    aimAtPointer(event);
  });

  canvas.addEventListener('pointermove', event => {
    if (event.isPrimary && (event.pointerType === 'mouse' || canvas.hasPointerCapture(event.pointerId))) {
      aimAtPointer(event);
    }
  });

  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  canvas.addEventListener('keydown', event => {
    if (!Object.hasOwn(directions, event.key)) return;
    event.preventDefault();
    const [dx, dy] = directions[event.key];
    aim(obstacle.targetX + dx * 24, obstacle.targetY + dy * 24);
  });

  function evolve(dt) {
    const oldX = obstacle.x, oldY = obstacle.y;
    const follow = 1 - Math.exp(-dt * 12);
    obstacle.x += (obstacle.targetX - oldX) * follow;
    obstacle.y += (obstacle.targetY - oldY) * follow;
    const bodyU = (obstacle.x - oldX) / dt;
    const bodyV = (obstacle.y - oldY) / dt;
    const bodySpeed = Math.hypot(bodyU, bodyV);
    const coupling = 0.8 / (1 + bodySpeed / (speed * 3));
    const relativeX = speed - bodyU * coupling;
    const relativeY = -bodyV * coupling;
    const angle = Math.atan2(relativeY, relativeX);
    const cos = Math.cos(angle), sin = Math.sin(angle);

    for (let index = vortices.length - 1; index >= 0; index--) {
      const vortex = vortices[index];
      vortex.age += dt;
      vortex.x += speed * 0.68 * dt;
      if (vortex.age > 3.6 || vortex.x > width + radius * 3) vortices.splice(index, 1);
    }

    shedTime += dt;
    const motion = Math.min(1.4, bodySpeed / 250);
    if (shedTime > 0.32 / (1 + motion)) {
      vortices.push({
        x: obstacle.x + radius * (1.55 * cos - 0.66 * shedSide * sin),
        y: obstacle.y + radius * (1.55 * sin + 0.66 * shedSide * cos),
        strength: shedSide * speed * radius * (0.85 + motion),
        age: 0
      });
      shedSide *= -1;
      shedTime = 0;
    }

    ink.globalCompositeOperation = 'destination-out';
    ink.globalAlpha = 1 - Math.exp(-dt * 3.2);
    ink.fillRect(0, 0, width, height);
    ink.globalCompositeOperation = 'source-over';
    ink.lineWidth = 1;
    ink.lineCap = 'round';

    for (const particle of particles) {
      const x = particle.x, y = particle.y;
      const dx = x - obstacle.x, dy = y - obstacle.y;
      const distanceSquared = Math.max(dx * dx + dy * dy, radius * radius);
      // Uniform flow plus a cylinder doublet. The moving wake is modeled separately.
      const doublet = radius * radius / (distanceSquared * distanceSquared);
      const difference = (dx * dx - dy * dy) * doublet;
      const cross = 2 * dx * dy * doublet;
      let u = speed - relativeX * difference - relativeY * cross;
      let v = -relativeX * cross + relativeY * difference;
      let wake = 0;
      for (const vortex of vortices) {
        const vx = x - vortex.x, vy = y - vortex.y;
        const core = radius * (0.66 + vortex.age * 0.19);
        const distance = vx * vx + vy * vy;
        const envelope = Math.max(0, 1 - distance / (28 * core * core));
        const rotation = vortex.strength * (1 - vortex.age / 3.6) * envelope / (distance + core * core);
        u -= vy * rotation;
        v += vx * rotation;
        wake += Math.abs(rotation) * core;
      }
      particle.x += u * dt;
      particle.y += v * dt;
      const nextX = particle.x - obstacle.x, nextY = particle.y - obstacle.y;
      const inside = nextX * nextX + nextY * nextY < radius * radius;
      if (inside || particle.x > width + 12 || particle.x < -70 || particle.y < -5 || particle.y > height + 5) {
        placeParticle(particle);
        continue;
      }
      ink.strokeStyle = wake > speed * 0.075 ? wakeColor : flowColor;
      ink.globalAlpha = particle.opacity;
      ink.beginPath();
      ink.moveTo(x, y);
      ink.lineTo(particle.x, particle.y);
      ink.stroke();
    }
    ink.globalAlpha = 1;
  }

  function gridLine(vertical, position, length) {
    screen.beginPath();
    for (let along = 0; along <= length + 8; along += 8) {
      const x = vertical ? position : along;
      const y = vertical ? along : position;
      const dx = x - obstacle.x, dy = y - obstacle.y;
      const distance = Math.hypot(dx, dy);
      const push = radius * 0.7 * Math.exp(-distance * distance / (radius * radius * 5));
      const unit = Math.max(1, distance);
      if (along === 0) screen.moveTo(x + dx / unit * push, y + dy / unit * push);
      else screen.lineTo(x + dx / unit * push, y + dy / unit * push);
    }
    screen.stroke();
  }

  function draw() {
    const background = screen.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, '#fcf9f3');
    background.addColorStop(1, '#f0ebe2');
    screen.fillStyle = background;
    screen.fillRect(0, 0, width, height);

    if (showGrid) {
      const spacing = width < 650 ? 24 : 32;
      screen.lineWidth = 1;
      screen.strokeStyle = 'rgba(101, 107, 103, 0.14)';
      for (let x = spacing / 2; x < width; x += spacing) gridLine(true, x, height);
      for (let y = spacing / 2; y < height; y += spacing) gridLine(false, y, width);
    }

    screen.drawImage(trailLayer, 0, 0, width, height);
    const halo = screen.createRadialGradient(obstacle.x, obstacle.y, radius * 0.8, obstacle.x, obstacle.y, radius * 2.5);
    halo.addColorStop(0, 'rgba(193, 108, 80, 0.25)');
    halo.addColorStop(1, 'rgba(193, 108, 80, 0)');
    screen.fillStyle = halo;
    screen.fillRect(obstacle.x - radius * 2.5, obstacle.y - radius * 2.5, radius * 5, radius * 5);

    screen.beginPath();
    screen.arc(obstacle.x, obstacle.y, radius, 0, 2 * Math.PI);
    const body = screen.createLinearGradient(obstacle.x - radius, obstacle.y - radius, obstacle.x + radius, obstacle.y + radius);
    body.addColorStop(0, '#d48769');
    body.addColorStop(1, cylinderColor);
    screen.fillStyle = body;
    screen.fill();
    screen.strokeStyle = '#9c4d36';
    screen.stroke();
  }

  function frame(now) {
    const dt = previousTime ? Math.min(1 / 30, (now - previousTime) / 1000) : 1 / 60;
    previousTime = now;
    evolve(dt);
    draw();
    animation = requestAnimationFrame(frame);
  }

  function setPlayback(shouldPause) {
    paused = shouldPause;
    playback.textContent = paused ? 'Play' : 'Pause';
    cancelAnimationFrame(animation);
    if (!paused) {
      previousTime = 0;
      animation = requestAnimationFrame(frame);
    }
  }

  gridButton.addEventListener('click', () => {
    showGrid = !showGrid;
    gridButton.setAttribute('aria-pressed', String(showGrid));
    draw();
  });
  playback.addEventListener('click', () => setPlayback(!paused));
  resetButton.addEventListener('click', resetField);
  reducedMotion.addEventListener('change', event => setPlayback(event.matches));
  new ResizeObserver(resize).observe(canvas);
  resize();
  setPlayback(paused);
