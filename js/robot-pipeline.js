/* Robot page: the voice-to-motion pipeline, played as a loop while it is on screen.
   Each stage lights in turn, code lines are written out one by one, the arrow into a
   stage lights just before it, and the walking clip plays at the last stage. */
(function () {
  'use strict';

  const FIRST_STAGE_AT = 0.3;  // seconds from the start of one loop
  const STAGE_GAP = 2.2;       // time between stages
  const LINE_GAP = 0.14;       // time between code lines
  const ARROW_LEAD = 0.5;      // an arrow lights this long before the stage it points to
  const HOLD_LAST = 7;         // the last stage stays lit this long before the loop restarts

  const root = document.querySelector('[data-bot-pipeline]');
  if (!root) return;

  const stages = Array.from(root.querySelectorAll('[data-stage]'));
  const arrows = Array.from(root.querySelectorAll('[data-arrow]'));
  const linesOf = (stage) => Array.from(stage.querySelectorAll('.bot-code > div'));
  const video = root.querySelector('video');
  const everything = [...stages, ...arrows, ...stages.flatMap(linesOf)];

  function playVideo() {
    if (!video) return;
    try {
      video.currentTime = 0;
      const started = video.play();
      if (started && started.catch) started.catch(() => { /* autoplay refused: the poster frame stays */ });
    } catch (err) {
      console.warn('Robot pipeline: the clip could not be restarted', err);
    }
  }

  /** The list of [time in seconds, action] for one loop. */
  function schedule() {
    const on = (el) => () => el.classList.add('is-on');
    const reach = (k) => () => stages.forEach((el, n) => el.classList.toggle('is-on', n === k));
    const clearAll = () => everything.forEach((el) => el.classList.remove('is-on'));
    const steps = [[0, clearAll]];
    stages.forEach((stage, k) => {
      const at = FIRST_STAGE_AT + k * STAGE_GAP;
      if (k > 0 && arrows[k - 1]) steps.push([at - ARROW_LEAD, on(arrows[k - 1])]);
      steps.push([at, reach(k)]);
      linesOf(stage).forEach((line, n) => steps.push([at + n * LINE_GAP, on(line)]));
    });
    const lastAt = FIRST_STAGE_AT + (stages.length - 1) * STAGE_GAP;
    steps.push([lastAt, playVideo]);
    return { steps, length: lastAt + HOLD_LAST };
  }

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    everything.forEach((el) => el.classList.add('is-on'));
    return;
  }

  const plan = schedule();
  let timers = [];

  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
    if (video) video.pause();
  }

  function start() {
    stop();
    timers = plan.steps.map(([at, action]) => setTimeout(action, at * 1000));
    timers.push(setTimeout(start, plan.length * 1000));
  }

  if (!('IntersectionObserver' in window)) {
    start();
    return;
  }
  new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting) start();
    else stop();
  }, { threshold: 0.25 }).observe(root);
})();
