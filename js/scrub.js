// A progress line for silent looping videos. It stays out of sight, appears while the
// visitor moves over (or touches) the video, and leaves again once they stop.
// A video the visitor has paused (see playback.js) stays paused after a drag.
// Usage: <div data-scrub><video …></video></div>
(function () {
  'use strict';

  const IDLE_MS = 1800;
  const STEPS = 1000;

  const attach = (box) => {
    const video = box.querySelector('video');
    if (!video) return;
    const bar = document.createElement('input');
    Object.assign(bar, { type: 'range', min: 0, max: STEPS, value: 0, className: 'scrub' });
    bar.setAttribute('aria-label', 'Video position');
    box.append(bar);

    let isDragging = false;
    let idleTimer = null;

    const paint = () => bar.style.setProperty('--at', (bar.value / STEPS) * 100 + '%');
    const seek = () => { if (video.duration) video.currentTime = (bar.value / STEPS) * video.duration; };
    const play = () => box.classList.contains('held') || video.play().catch((error) => console.warn('Video did not resume', error));
    const hide = () => { if (!isDragging) box.classList.remove('scrubbing'); };
    const show = () => {
      box.classList.add('scrubbing');
      clearTimeout(idleTimer);
      idleTimer = setTimeout(hide, IDLE_MS);
    };
    const release = () => {
      if (!isDragging) return;
      isDragging = false;
      seek();
      play();
      show();
    };
    const follow = () => {
      if (!isDragging && video.duration && box.classList.contains('scrubbing')) {
        bar.value = (video.currentTime / video.duration) * STEPS;
        paint();
      }
      requestAnimationFrame(follow);
    };

    ['pointermove', 'pointerdown'].forEach((type) => box.addEventListener(type, show, { passive: true }));
    box.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') hide(); });
    bar.addEventListener('focus', show);
    bar.addEventListener('pointerdown', () => { isDragging = true; video.pause(); });
    bar.addEventListener('input', () => { paint(); seek(); show(); });
    ['pointerup', 'pointercancel', 'change'].forEach((type) => bar.addEventListener(type, release));
    follow();
  };

  document.querySelectorAll('[data-scrub]').forEach(attach);
})();
