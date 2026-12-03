/* FeLT page: the software pipeline, played as a loop while it is on screen.
   Input lights up, the request and the returned JSON are written out line by line,
   the 12 x 20 grid fills in, and the render beside it forms the same shape.
   Only the stage the data has reached is lit, and each arrow lights as the data passes. */
(function () {
  'use strict';

  const ROWS = 12;
  const COLS = 20;
  const MODULE_SIZE = 4;
  // The reply drawn on the grid: the letters HI, the same shape as the render beside it.
  const SHAPE = [
    '....................',
    '....................',
    '...##..##...######..',
    '...##..##.....##....',
    '...##..##.....##....',
    '...######.....##....',
    '...##..##.....##....',
    '...##..##.....##....',
    '...##..##...######..',
    '....................',
    '....................',
    '....................',
  ];

  // Seconds from the start of one loop.
  const INPUT_AT = 0.3;
  const INPUT_GAP = 0.45;
  const REQUEST_AT = 2.0;
  const JSON_AT = 4.2;
  const LINE_GAP = 0.16;
  const GRID_AT = 6.4;
  const COLUMN_GAP = 0.07;
  const FLUID_AT = 8.8;
  const ARROW_LEAD = 0.5;      // an arrow lights this long before the stage it points to
  const RELEASE_AFTER = 5.6;   // the render lets go of the shape this long after it starts
  const LOOP_AFTER = 8.6;      // one pass of the render, then everything starts over

  const root = document.querySelector('[data-felt-pipeline]');
  if (!root) return;

  const grid = root.querySelector('[data-grid]');
  const video = root.querySelector('video');
  const stages = Array.from(root.querySelectorAll('[data-stage]'));
  const inputs = Array.from(root.querySelectorAll('[data-input]'));
  const arrows = Array.from(root.querySelectorAll('[data-arrow]'));
  const lines = (name) => Array.from(root.querySelectorAll('[data-lines="' + name + '"] > *'));
  const prefersStill = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function buildGrid() {
    const cells = [];
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const dot = document.createElement('i');
        if (SHAPE[row][col] === '#') dot.dataset.on = String(col);
        if (col % MODULE_SIZE === 0 && col > 0) dot.classList.add('edge-left');
        if (row % MODULE_SIZE === 0 && row > 0) dot.classList.add('edge-top');
        cells.push(dot);
      }
    }
    grid.replaceChildren(...cells);
    return cells.filter((dot) => dot.dataset.on !== undefined);
  }

  const litDots = buildGrid();
  const requestLines = lines('request');
  const jsonLines = lines('json');
  const everything = [...stages, ...inputs, ...arrows, ...requestLines, ...jsonLines, ...litDots, grid];

  function showAll() {
    everything.forEach((el) => el.classList.add('is-on'));
  }

  function clearAll() {
    everything.forEach((el) => el.classList.remove('is-on'));
  }

  function playVideo() {
    if (!video) return;
    try {
      video.currentTime = 0;
      const started = video.play();
      if (started && started.catch) started.catch(() => { /* autoplay refused: the poster frame stays */ });
    } catch (err) {
      console.warn('FeLT pipeline: the render could not be restarted', err);
    }
  }

  /** The list of [time in seconds, action] for one loop. */
  function schedule() {
    const on = (el) => () => el.classList.add('is-on');
    // Only the stage the data has reached is lit; the arrow into it lights just before.
    const reach = (k) => () => stages.forEach((el, n) => el.classList.toggle('is-on', n === k));
    const steps = [[0, clearAll], [INPUT_AT, reach(0)]];
    inputs.forEach((el, k) => steps.push([INPUT_AT + k * INPUT_GAP, on(el)]));
    steps.push([REQUEST_AT - ARROW_LEAD, on(arrows[0])], [REQUEST_AT, reach(1)]);
    requestLines.forEach((el, k) => steps.push([REQUEST_AT + k * LINE_GAP, on(el)]));
    steps.push([JSON_AT - ARROW_LEAD, on(arrows[1])], [JSON_AT, reach(2)]);
    jsonLines.forEach((el, k) => steps.push([JSON_AT + k * LINE_GAP, on(el)]));
    steps.push([GRID_AT - ARROW_LEAD, on(arrows[2])], [GRID_AT, reach(3)], [GRID_AT, on(grid)]);
    litDots.forEach((dot) => steps.push([GRID_AT + 0.5 + Number(dot.dataset.on) * COLUMN_GAP, on(dot)]));
    steps.push([FLUID_AT - ARROW_LEAD, on(arrows[3])], [FLUID_AT, reach(4)], [FLUID_AT, playVideo]);
    steps.push([FLUID_AT + RELEASE_AFTER, () => litDots.forEach((dot) => dot.classList.remove('is-on'))]);
    return { steps, length: FLUID_AT + LOOP_AFTER };
  }

  if (prefersStill) {
    showAll();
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
