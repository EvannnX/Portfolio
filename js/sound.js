// A sound button for a video that has music but must start silent, as browsers require.
// Turning it on plays the film from the beginning; leaving the video behind turns it off again.
// Usage: <div data-sound><video muted …></video></div>
(function () {
  'use strict';

  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="on" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/><path class="off" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';

  const attach = (box) => {
    const video = box.querySelector('video');
    if (!video) return;
    const button = document.createElement('button');
    Object.assign(button, { type: 'button', className: 'sound', innerHTML: ICON });

    const setSound = (isOn) => {
      video.muted = !isOn;
      button.classList.toggle('playing', isOn);
      button.setAttribute('aria-label', isOn ? 'Turn sound off' : 'Play with sound');
    };

    button.addEventListener('click', () => {
      const isOn = video.muted;
      setSound(isOn);
      if (!isOn) return;
      box.classList.remove('held'); // asking for sound also ends a pause
      video.currentTime = 0;
      video.play().catch((error) => { console.warn('Sound could not start', error); setSound(false); });
    });
    setSound(false);
    box.append(button);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) setSound(false); }).observe(box);
    }
  };

  document.querySelectorAll('[data-sound]').forEach(attach);
})();
