// Plays a looping video only while it is on screen, and gives it a pause button.
// Clicking the picture does the same. A video off screen neither plays nor downloads.
// Usage: <div class="video-frame" data-play><video muted loop preload="none" …></video></div>
// Load this before scrub.js and sound.js: they read and clear the `held` class set here.
(function () {
  'use strict';

  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="pause" d="M9 6v12M15 6v12"/><path class="go" d="M8 5.5v13l10.5-6.5z"/></svg>';
  const NEAR = '50% 0px'; // start reading a video's first bytes half a screen before it arrives
  const VISIBLE_SHARE = 0.2;

  const attach = (box) => {
    const video = box.querySelector('video');
    if (!video) return;
    const button = document.createElement('button');
    Object.assign(button, { type: 'button', className: 'play', innerHTML: ICON });

    const play = () => video.play().catch((error) => {
      if (error.name !== 'AbortError') console.warn('Video did not start', error); // paused again before it began
    });
    // `held` means the visitor paused it, so nothing else may start it again.
    const label = () => button.setAttribute('aria-label', box.classList.contains('held') ? 'Play video' : 'Pause video');
    const toggle = () => {
      if (box.classList.toggle('held')) video.pause(); else play();
    };

    button.addEventListener('click', toggle);
    video.addEventListener('click', toggle);
    new MutationObserver(label).observe(box, { attributeFilter: ['class'] });
    label();
    box.append(button);

    new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting) return;
      if (video.preload === 'none') video.preload = 'metadata';
      observer.disconnect();
    }, { rootMargin: NEAR }).observe(box);
    new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < VISIBLE_SHARE) video.pause();
      else if (!box.classList.contains('held')) play();
    }, { threshold: [0, VISIBLE_SHARE] }).observe(box);
  };

  document.querySelectorAll('[data-play]').forEach(attach);
})();
