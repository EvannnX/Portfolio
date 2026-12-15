// A progress line for silent looping videos. It stays out of sight, appears while the
// visitor moves over (or touches) the video, and leaves again once they stop.
// Usage: <div data-scrub><video …></video></div>
(function () {
  'use strict';

  const IDLE_MS = 1800;
  const STEPS = 1000;

  // The host answers range requests with the whole file, so a streamed video cannot be
  // moved to another time. Playing from a local copy makes every moment reachable.
  const makeSeekable = async (video) => {
    const response = await fetch(video.currentSrc);
    if (!response.ok) throw new Error('Video could not be read: ' + response.status);
    const copy = URL.createObjectURL(await response.blob());
    const time = video.currentTime;
    const ready = new Promise((resolve, reject) => {
      video.addEventListener('loadeddata', resolve, { once: true });
      video.addEventListener('error', () => reject(new Error('Video copy could not be played')), { once: true });
    });
    video.src = copy;
    await ready;
    video.currentTime = time;
  };

  const attach = (box) => {
    const video = box.querySelector('video');
    if (!video) return;
    const bar = document.createElement('input');
    Object.assign(bar, { type: 'range', min: 0, max: STEPS, value: 0, className: 'scrub' });
    bar.setAttribute('aria-label', 'Video position');
    box.append(bar);

    let isDragging = false;
    let idleTimer = null;
    let copying = null;
    let isSeekable = false;

    const paint = () => bar.style.setProperty('--at', (bar.value / STEPS) * 100 + '%');
    const seek = () => { if (isSeekable && video.duration) video.currentTime = (bar.value / STEPS) * video.duration; };
    const play = () => video.play().catch((error) => console.warn('Video did not resume', error));
    const prepare = () => {
      if (copying) return;
      copying = makeSeekable(video)
        .then(() => { isSeekable = true; if (isDragging) seek(); else play(); })
        .catch((error) => { console.warn('Scrubbing is unavailable', error); bar.remove(); play(); });
    };
    const hide = () => { if (!isDragging) box.classList.remove('scrubbing'); };
    const show = () => {
      prepare();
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
