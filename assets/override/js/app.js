import { load } from "./model.js";
import { MODES, REST } from "./modes.js";
import { Stage, VIEW } from "./stage.js";

const T = window.THREE, $ = (id) => document.getElementById(id);
const canvas = $("view"), bar = $("load"), desk = document.querySelector(".desk"), play = $("play"), run = $("run"), slide = $("slide"), through = $("through"), modes = $("modes");
const FOLLOW = 7, IDLE = 0.12, BACK = 0.55, TAP = 6, NEAR = 350, FAR = 9000, SLOW = 0.036, WATCHED = 50;  // 1/s; radians per second; s until a move is taken back; pixels; mm; s per picture, pictures
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function start(stage) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const now = { az: 0.72, el: 0.17, dist: 2200, at: new T.Vector3(0, 0, 175) }, goal = { ...now, at: now.at.clone() };
  const state = { clip: "lift", t: 0, drive: 0, apart: 0 };
  let mode = "whole", next = null, runs = false, way = 1, rests = 0, touched = false, focus = null, last = 0, dirty = true;

  const lengthOf = (m) => (m.moves === "clip" ? stage.clips[m.clip].length : m.length);
  const loopOf = (m) => m.loop ?? (m.moves === "clip" ? stage.clips[m.clip].loop : 0);
  const field = () => ({ clip: "t", drive: "drive", apart: "apart" })[MODES[mode].moves];

  /** Distance from which the box fits into the free part of the window. */
  function distance([w, h]) {
    const free = innerHeight - desk.offsetHeight, tall = Math.max(h, (w * free) / innerWidth) * (innerHeight / free);
    return tall / (2 * Math.tan((VIEW * Math.PI) / 360)) + 180;
  }

  function aim() {
    const m = MODES[mode], share = m.far ? state.apart : 0, box = m.far ? m.box.map((v, i) => v + (m.far.box[i] - v) * share) : m.box;
    goal.dist = distance(box);
    goal.at.set(...m.at);
    if (m.far) goal.at.lerp(new T.Vector3(...m.far.at), share);
    dirty = true;
  }

  function look(keeps) {
    focus = keeps;
    stage.focus(keeps);
    through.setAttribute("aria-pressed", String(keeps !== null));
    dirty = true;
  }

  function choose(name) {
    const m = MODES[name], before = MODES[mode];
    modes.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === name)));
    const same = before.moves === m.moves && before.clip === m.clip;
    mode = name;
    next = same ? null : m.clip || state.clip;
    play.hidden = !m.moves;
    through.hidden = !m.keeps;
    look(m.through ? m.keeps : null);
    goal.az += Math.atan2(Math.sin(m.az - goal.az), Math.cos(m.az - goal.az));   // the shorter way round
    goal.el = m.el;
    [touched, way, rests] = [false, 1, 0];
    go(Boolean(m.moves) && !still);
    aim();
  }

  function go(on) {
    runs = on;
    run.classList.toggle("on", on);
    run.setAttribute("aria-label", on ? "Pause" : "Play");
  }

  /** Before another move begins the last one is taken back. */
  function takeBack(dt) {
    const m = MODES[mode];
    if (m.moves !== "apart" && state.apart > 0) state.apart = Math.max(0, state.apart - dt / BACK);
    if (next === null) return;
    state.t = Math.max(0, state.t - (dt / BACK) * stage.clips[state.clip].length);
    if (state.t === 0) { state.clip = next; next = null; }
  }

  function advance(dt) {
    const m = MODES[mode], key = field();
    if (!runs || !key || next !== null) return;
    if (rests > 0) { rests -= dt; return; }
    const long = lengthOf(m), loop = loopOf(m), at = state[key] + dt * m.speed * (way > 0 ? 1 : -m.back);
    if (way > 0 && at >= long) {
      if (m.again === "wrap") state[key] = loop + (at - long);
      else { state[key] = long; rests = REST; way = -1; if (m.again === "stop") go(false); }
    } else if (way < 0 && at <= loop) { state[key] = loop; rests = REST; way = 1; } else state[key] = at;
  }

  function follow(dt) {
    const k = 1 - Math.exp(-dt * FOLLOW), spins = !touched && mode === "whole" && focus === null && !still;
    if (spins) goal.az += IDLE * dt;
    for (const key of ["az", "el", "dist"]) now[key] += (goal[key] - now[key]) * k;
    now.at.lerp(goal.at, k);
    stage.camera.position.set(Math.cos(now.az) * Math.cos(now.el), Math.sin(now.az) * Math.cos(now.el), Math.sin(now.el)).multiplyScalar(now.dist).add(now.at);
    stage.camera.lookAt(now.at);
    return spins || Math.abs(goal.az - now.az) + Math.abs(goal.el - now.el) + Math.abs(goal.dist - now.dist) / 1000 > 1e-4 || goal.at.distanceTo(now.at) > 0.05;
  }

  function show() {
    const key = field();
    if (!key || document.activeElement === slide && slide.matches(":active")) return;
    const share = next === null ? state[key] / lengthOf(MODES[mode]) : 0;
    slide.value = Math.round(share * 1000);
    slide.style.setProperty("--at", `${share * 100}%`);
  }

  /** Fewer pixels, then no shadows, when the pictures come too slowly. */
  let sum = 0, seen = 0;
  function watch(took) {
    if (took > 0.5 || !dirty) return;
    [sum, seen] = [sum + took, seen + 1];
    if (seen < WATCHED) return;
    if (sum / seen > SLOW && stage.easier()) resize();
    [sum, seen] = [0, 0];
  }

  function loop(ms) {
    requestAnimationFrame(loop);
    const took = (ms - last) / 1000, dt = Math.min(0.05, took);
    last = ms;
    watch(took);
    takeBack(dt);
    advance(dt);
    if (MODES[mode].far && !touched) aim();
    const moved = stage.pose(state), turns = follow(dt);
    if (moved) show();
    if (moved || turns || dirty) stage.draw();
    dirty = moved || turns;
  }

  const fingers = new Map();
  let spread = 0, middle = null, tap = null;
  function shift(dx, dy) {
    const mm = (2 * goal.dist * Math.tan((VIEW * Math.PI) / 360)) / innerHeight, e = stage.camera.matrixWorld.elements;
    goal.at.add(new T.Vector3(e[0], e[1], e[2]).multiplyScalar(-dx * mm)).add(new T.Vector3(e[4], e[5], e[6]).multiplyScalar(dy * mm));
  }
  function two(events) {
    const [a, b] = events, wide = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), at = [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2];
    if (spread) { goal.dist = clamp(goal.dist * (spread / wide), NEAR, FAR); shift(at[0] - middle[0], at[1] - middle[1]); }
    [spread, middle] = [wide, at];
  }
  canvas.addEventListener("pointerdown", (e) => {
    fingers.set(e.pointerId, e);
    canvas.setPointerCapture(e.pointerId);
    tap = fingers.size === 1 && e.button === 0 ? [e.clientX, e.clientY] : null;
    [touched, spread] = [true, 0];
  });
  canvas.addEventListener("pointermove", (e) => {
    const before = fingers.get(e.pointerId);
    if (!before) return;
    fingers.set(e.pointerId, e);
    if (tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > TAP) tap = null;
    if (fingers.size === 2) two([...fingers.values()]);
    else if (e.buttons & 2 || e.shiftKey) shift(e.clientX - before.clientX, e.clientY - before.clientY);
    else {
      goal.az -= (e.clientX - before.clientX) * 0.0075;
      goal.el = clamp(goal.el + (e.clientY - before.clientY) * 0.006, -1.2, 1.5);
    }
    dirty = true;
  });
  for (const end of ["pointerup", "pointercancel"]) canvas.addEventListener(end, (e) => {
    fingers.delete(e.pointerId);
    spread = 0;
    if (!tap || end === "pointercancel") return;
    const sub = focus === null ? stage.hit(...tap) : null;
    tap = null;
    look(sub === null ? null : (part) => part.sub === sub);
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("wheel", (e) => {
    if (!touched) return;                                      // the page around the frame scrolls until the model is used
    e.preventDefault();
    touched = true;
    goal.dist = clamp(goal.dist * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), NEAR, FAR);
    dirty = true;
  }, { passive: false });

  modes.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) choose(b.dataset.mode); });
  run.addEventListener("click", () => {
    const m = MODES[mode];
    if (!runs && m.again === "stop") way = state[field()] >= lengthOf(m) ? -1 : 1;
    rests = 0;
    go(!runs);
  });
  through.addEventListener("click", () => look(focus === null ? MODES[mode].keeps : null));
  slide.addEventListener("input", () => {
    if (next !== null) { state.clip = next; next = null; }
    go(false);
    way = 1;
    state[field()] = (Number(slide.value) / 1000) * lengthOf(MODES[mode]);
    slide.style.setProperty("--at", `${Number(slide.value) / 10}%`);
  });
  const resize = () => { stage.resize(innerWidth, innerHeight, desk.offsetHeight); aim(); };
  addEventListener("resize", resize);
  const asked = location.hash.slice(1);
  choose(asked in MODES ? asked : "whole");
  resize();
  Object.assign(now, { az: goal.az - 0.5, el: goal.el, dist: goal.dist * 1.15 });
  now.at.copy(goal.at);
  requestAnimationFrame((ms) => { last = ms; loop(ms); });
}

load("model.bin?v=6", (share) => { bar.firstElementChild.style.transform = `scaleX(${share})`; })
  .then((robot) => { start(new Stage(canvas, robot)); bar.classList.add("done"); })
  .catch((e) => { console.error(e); bar.classList.add("failed"); });
