/* Where everything is at a moment of a clip. All clips stand one after the other in the same tables. */
const T = window.THREE;
const mix = (a, b, f) => a + (b - a) * f;

export function clipsOf(robot) {
  let first = 0;
  return Object.fromEntries(Object.entries(robot.clips).map(([name, c]) => {
    const row = { ...c, first, length: c.t[c.t.length - 1] };
    first += c.t.length;
    return [name, row];
  }));
}

/** Frames before and after the second t, share of the second one, and the numbers that turn the shafts. */
export function moment(clip, t) {
  let i = 0;
  while (i < clip.t.length - 2 && clip.t[i + 1] <= t) i++;
  const f = Math.min(1, Math.max(0, (t - clip.t[i]) / (clip.t[i + 1] - clip.t[i])));
  return { first: clip.first, a: clip.first + i, b: clip.first + i + 1, f, frame: i + f, lift: mix(clip.lift[i], clip.lift[i + 1], f), swing: mix(clip.swing[i], clip.swing[i + 1], f) - clip.swing[0] };
}

/** 3 x 4 matrix between two of a table into a matrix of three.js. */
export function between(data, a, b, f, out) {
  const v = (k) => mix(data[a + k], data[b + k], f);
  return out.set(v(0), v(1), v(2), v(3), v(4), v(5), v(6), v(7), v(8), v(9), v(10), v(11), 0, 0, 0, 1);
}

const there = new T.Matrix4(), back = new T.Matrix4(), axis = new T.Vector3();
export function turned([point, way, driver, rate, phase], drivers, out) {
  const angle = 2 * Math.PI * rate * drivers[driver] - (phase * Math.PI) / 180;
  out.makeRotationAxis(axis.set(...way), angle);
  return out.premultiply(there.makeTranslation(...point)).multiply(back.makeTranslation(-point[0], -point[1], -point[2]));
}

/** The Toggle on the field wall: turned about its long axis, lifted a little while it tips over an edge. */
const TOGGLE_AXIS = { at: [-219.2, 0, 335.3], way: [0, -1, 0] };
export function flipped(rows, { a, b, f, first }, out) {
  const [from, to] = [rows[a - first], rows[b - first]], { at, way } = TOGGLE_AXIS;
  out.makeRotationAxis(axis.set(...way), (mix(from[0], to[0], f) * Math.PI) / 180);
  return out.premultiply(there.makeTranslation(at[0], at[1], at[2] + Math.max(0, mix(from[1], to[1], f)))).multiply(back.makeTranslation(-at[0], -at[1], -at[2]));
}

/** A cable as rings along its middle line; the rings of every frame are stored as steps from the frame before. */
export class Cable {
  constructor(line, steps, [perMm, perOne]) {
    this.rings = line.rings;
    this.section = line.section;
    this.scale = [1 / perMm, 1 / perOne];
    const size = this.rings * 6;
    for (let i = size; i < steps.length; i++) steps[i] += steps[i - size];
    this.data = steps;
    this.size = size;
    const n = this.rings * this.section.length;
    this.geometry = new T.BufferGeometry();
    this.geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3));
    this.geometry.setAttribute("normal", new T.BufferAttribute(new Float32Array(n * 3), 3));
    this.geometry.setIndex(this.corners());
    this.line = new Float32Array(size);
  }

  corners() {
    const s = this.section, m = s.length, area = s.reduce((sum, [x, y], i) => sum + x * s[(i + 1) % m][1] - y * s[(i + 1) % m][0], 0), out = [];
    for (let i = 0; i < this.rings - 1; i++) for (let k = 0; k < m; k++) {
      const a = i * m + k, b = i * m + ((k + 1) % m), c = b + m, d = a + m;
      out.push(...(area > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
    }
    return out;
  }

  move(a, b, f) {
    const { line, data, size, scale, section, rings } = this, p = this.geometry.attributes.position.array, q = this.geometry.attributes.normal.array;
    for (let i = 0; i < size; i++) line[i] = mix(data[a * size + i], data[b * size + i], f) * scale[i % 6 < 3 ? 0 : 1];
    let o = 0;
    for (let i = 0; i < rings; i++) {
      const u = 6 * Math.max(0, i - 1), w = 6 * Math.min(rings - 1, i + 1), c = 6 * i;
      let tx = line[w] - line[u], ty = line[w + 1] - line[u + 1], tz = line[w + 2] - line[u + 2];
      const long = Math.hypot(tx, ty, tz) || 1, sx = line[c + 3], sy = line[c + 4], sz = line[c + 5];
      tx /= long; ty /= long; tz /= long;
      const ux = ty * sz - tz * sy, uy = tz * sx - tx * sz, uz = tx * sy - ty * sx;
      for (const [x, y] of section) {
        const r = Math.hypot(x, y) || 1, dx = x * sx + y * ux, dy = x * sy + y * uy, dz = x * sz + y * uz;
        p[o] = line[c] + dx; p[o + 1] = line[c + 1] + dy; p[o + 2] = line[c + 2] + dz;
        q[o] = dx / r; q[o + 1] = dy / r; q[o + 2] = dz / r;
        o += 3;
      }
    }
    this.geometry.attributes.position.needsUpdate = this.geometry.attributes.normal.needsUpdate = true;
  }
}
