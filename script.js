(() => {
  const root = document.documentElement;
  const control = document.getElementById('effects');
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const cards = document.querySelectorAll('[data-exposure]');
  const seen = new WeakSet();
  const scene = createWaterScene();
  let observer;
  let paused = false;
  try { paused = sessionStorage.getItem('portfolio-effects') === 'paused'; } catch {}

  function update() {
    const enabled = !paused && !preference.matches;
    root.classList.toggle('effects-on', enabled);
    root.classList.toggle('effects-off', !enabled);
    scene.setEnabled(enabled);
    control.hidden = preference.matches;
    control.textContent = paused ? 'Resume effects' : 'Pause effects';
    control.setAttribute('aria-pressed', String(paused));
    observer?.disconnect();
    for (const card of cards) card.classList.remove('shot');
    if (!('IntersectionObserver' in window)) return;
    observer = new IntersectionObserver(entries => {
      for (const {target, isIntersecting} of entries) {
        if (!isIntersecting || seen.has(target)) continue;
        seen.add(target);
        observer.unobserve(target);
        if (enabled) target.classList.add('shot');
      }
    }, {threshold: .12});
    for (const card of cards) if (!seen.has(card)) observer.observe(card);
  }
  document.addEventListener('animationend', event => {
    if (event.animationName === 'develop') event.target.classList.remove('shot');
  });
  control.addEventListener('click', () => {
    paused = !paused;
    try { sessionStorage.setItem('portfolio-effects', paused ? 'paused' : 'on'); } catch {}
    update();
  });
  preference.addEventListener('change', update);
  update();

  function createWaterScene() {
    const canvas = document.getElementById('water-canvas');
    const context = canvas?.getContext('2d');
    const dot = document.querySelector('.cursor-dot');
    const ring = document.querySelector('.cursor-ring');
    const mouse = window.matchMedia('(hover: hover) and (pointer: fine)');
    const interactive = 'a, button, summary, [role="button"], input, select, textarea';
    const editable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
    const pointer = { x: 0, y: 0, ringX: 0, ringY: 0, active: false };
    const ripples = [];
    let width = 0;
    let height = 0;
    let enabled = false;
    let frame = 0;
    let elapsed = 0;
    let lastTime = 0;
    let lastPaint = 0;
    let lastRipple = 0;
    let rippleX = 0;
    let rippleY = 0;

    function draw() {
      if (!context) return;
      context.clearRect(0, 0, width, height);
      const scale = Math.max(width, height) / 1100;
      const centerX = width * .7 + Math.sin(elapsed * .09) * 45 * scale;
      const centerY = height * .45 + Math.cos(elapsed * .11) * 35 * scale;

      // Uneven, slowly drifting contours suggest reflections on a pond.
      for (let line = 0; line < 24; line++) {
        const radius = (38 + line * 23) * scale;
        context.beginPath();
        for (let step = 0; step <= 100; step++) {
          const angle = step / 100 * Math.PI * 2;
          const swell = Math.sin(angle * 3 + elapsed * .22 + line * .17) * 19
            + Math.cos(angle * 5 - elapsed * .16 + line * .12) * 11;
          const distance = radius + swell * scale;
          let x = centerX + Math.cos(angle) * distance * 1.65;
          let y = centerY + Math.sin(angle) * distance * .82;
          if (pointer.active && enabled) {
            const dx = x - pointer.x;
            const dy = y - pointer.y;
            const proximity = Math.hypot(dx, dy);
            const push = Math.max(0, 1 - proximity / 200) ** 2 * 30;
            x += dx / (proximity || 1) * push;
            y += dy / (proximity || 1) * push;
          }
          if (step === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.closePath();
        context.strokeStyle = line % 3 === 0 ? 'rgba(225,181,123,.15)' : 'rgba(140,180,157,.105)';
        context.lineWidth = line % 3 === 0 ? 1 : .65;
        context.stroke();
      }

      // A few warm flecks catch the light without competing with the content.
      for (let fleck = 0; fleck < 18; fleck++) {
        const x = ((fleck * .618033 + .1) % 1) * width + Math.sin(elapsed * .12 + fleck) * 22;
        const y = ((fleck * .381966 + .17) % 1) * height + Math.cos(elapsed * .1 + fleck * 2) * 26;
        context.beginPath();
        context.arc(x, y, fleck % 3 === 0 ? 1.7 : .8, 0, Math.PI * 2);
        context.fillStyle = `rgba(240,213,162,${.18 + (Math.sin(elapsed * .6 + fleck) + 1) * .12})`;
        context.fill();
      }

      for (let index = ripples.length - 1; index >= 0; index--) {
        const ripple = ripples[index];
        const age = elapsed - ripple.born;
        if (age > 2.6) {
          ripples.splice(index, 1);
          continue;
        }
        for (let echo = 0; echo < 2; echo++) {
          context.beginPath();
          context.ellipse(ripple.x, ripple.y, 18 + age * 75 + echo * 14, 9 + age * 38 + echo * 7, -.15, 0, Math.PI * 2);
          context.strokeStyle = `rgba(235,204,151,${(1 - age / 2.6) * ripple.strength * (echo ? .45 : 1)})`;
          context.lineWidth = 1;
          context.stroke();
        }
      }
    }

    function positionCursor(snap = false, delta = 1 / 60) {
      const ease = snap ? 1 : 1 - Math.exp(-18 * delta);
      pointer.ringX += (pointer.x - pointer.ringX) * ease;
      pointer.ringY += (pointer.y - pointer.ringY) * ease;
      dot.style.transform = `translate3d(${pointer.x}px,${pointer.y}px,0)`;
      ring.style.transform = `translate3d(${pointer.ringX}px,${pointer.ringY}px,0)`;
    }

    function tick(now) {
      frame = 0;
      if (document.hidden || !enabled) return;
      const delta = lastTime ? Math.min((now - lastTime) / 1000, .05) : 1 / 60;
      lastTime = now;
      elapsed += delta;
      if (pointer.active) positionCursor(false, delta);
      // Paint the background at 30fps; keep the cursor at the display's rate.
      if (now - lastPaint >= 1000 / 30) {
        draw();
        lastPaint = now;
      }
      frame = requestAnimationFrame(tick);
    }

    function start() {
      if (!frame && enabled && !document.hidden) {
        lastTime = 0;
        frame = requestAnimationFrame(tick);
      }
    }

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      if (context) {
        // Cap resolution to keep the full-screen layer light on mobile GPUs.
        const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        draw();
      }
    }

    function hideCursor() {
      pointer.active = false;
      root.classList.remove('cursor-active', 'cursor-hover', 'cursor-pressed');
    }

    function addRipple(x, y, strength) {
      if (!enabled || document.hidden) return;
      if (ripples.length >= 6) ripples.shift();
      ripples.push({ x, y, born: elapsed, strength });
    }

    window.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || !mouse.matches || event.target.closest(editable)) {
        hideCursor();
        return;
      }
      const firstMove = !pointer.active;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
      positionCursor(firstMove || !enabled, 0);
      root.classList.add('cursor-active');
      root.classList.toggle('cursor-hover', Boolean(event.target.closest(interactive)));
      if (elapsed - lastRipple > .55 && Math.hypot(pointer.x - rippleX, pointer.y - rippleY) > 100) {
        addRipple(pointer.x, pointer.y, .17);
        lastRipple = elapsed;
        rippleX = pointer.x;
        rippleY = pointer.y;
      }
    }, { passive: true });
    window.addEventListener('pointerdown', event => {
      if (pointer.active) root.classList.add('cursor-pressed');
      addRipple(event.clientX, event.clientY, .38);
    }, { passive: true });
    window.addEventListener('pointerup', () => root.classList.remove('cursor-pressed'), { passive: true });
    document.documentElement.addEventListener('pointerleave', hideCursor);
    window.addEventListener('pointercancel', hideCursor);
    window.addEventListener('blur', hideCursor);
    window.addEventListener('keydown', event => {
      if (event.key === 'Tab') hideCursor();
    });
    mouse.addEventListener('change', hideCursor);
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', () => {
      root.classList.toggle('page-hidden', document.hidden);
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
        hideCursor();
      } else start();
    });
    resize();

    return {
      setEnabled(value) {
        enabled = value;
        cancelAnimationFrame(frame);
        frame = 0;
        if (!enabled) {
          ripples.length = 0;
          if (pointer.active) positionCursor(true);
        }
        draw();
        start();
      }
    };
  }
})();
