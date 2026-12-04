(() => {
  const root = document.documentElement;
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const navigation = performance.getEntriesByType('navigation')[0];
  const hasSectionLink = () => Boolean(window.location.hash && window.location.hash !== '#home');

  // Run before the stylesheet paints so the fully open hero never flashes first.
  if (preference.matches || document.hidden || hasSectionLink() || navigation?.type === 'back_forward') return;
  try {
    if (sessionStorage.getItem('portfolio-effects') === 'paused') return;
  } catch {
    // The reveal still works when storage is unavailable.
  }

  root.classList.add('opening-pending');
  let finished = false;
  let skip;
  let paintFrame = 0;
  let imageTimeout = 0;
  let locked = [];
  const listeners = new AbortController();
  // Always restore the page, including a failed image or interrupted animation.
  const safetyTimeout = window.setTimeout(finish, 6000);

  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(safetyTimeout);
    clearTimeout(imageTimeout);
    cancelAnimationFrame(paintFrame);
    listeners.abort();
    const restoreFocus = skip && document.activeElement === skip;
    root.classList.remove('opening-pending', 'opening-running');
    for (const element of locked) element.inert = false;
    if (skip) skip.hidden = true;
    if (restoreFocus) document.querySelector('.jump')?.focus({ preventScroll: true });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    if (finished) return;
    try {
      const painting = document.querySelector('.painting');
      skip = document.querySelector('.opening-skip');
      if (!painting || !skip || preference.matches || document.hidden || hasSectionLink() || window.scrollY > 20) {
        finish();
        return;
      }
      locked = [...document.querySelectorAll('header, main, footer, .skip')].filter(element => !element.inert);
      for (const element of locked) element.inert = true;
      skip.hidden = false;
      const options = { signal: listeners.signal };
      skip.addEventListener('click', finish, options);
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape') finish();
      }, options);
      window.addEventListener('wheel', finish, { ...options, passive: true });
      window.addEventListener('touchmove', finish, { ...options, passive: true });
      window.addEventListener('hashchange', finish, options);
      window.addEventListener('pagehide', finish, options);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) finish();
      }, options);
      preference.addEventListener('change', () => {
        if (preference.matches) finish();
      }, options);
      painting.addEventListener('animationend', event => {
        if (event.animationName === 'opening-copy' && event.target.classList.contains('jump')) finish();
      }, options);

      // Decode the same preloaded image; a slow connection cannot hold up entry.
      const image = new Image();
      image.src = 'Images/monet-water-lilies.webp';
      await Promise.race([
        image.decode().catch(() => {}),
        new Promise(resolve => { imageTimeout = window.setTimeout(resolve, 1000); })
      ]);
      clearTimeout(imageTimeout);
      if (finished) return;
      // Give the closed frame a paint before starting the choreographed reveal.
      paintFrame = requestAnimationFrame(() => {
        paintFrame = requestAnimationFrame(() => {
          if (!finished) root.classList.add('opening-running');
        });
      });
    } catch {
      finish();
    }
  }, { once: true, signal: listeners.signal });
})();
