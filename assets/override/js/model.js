/* Reads model.bin, made by src/page/live_model.py: header, then one array after the other. */
const T = window.THREE;
const KIND = { "<i2": Int16Array, i1: Int8Array, "<u2": Uint16Array, "<f4": Float32Array };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function counted(body, total, progress) {
  let have = 0;
  return body.pipeThrough(new TransformStream({ transform(piece, out) { have += piece.length; progress(clamp(have / total, 0, 1)); out.enqueue(piece); } }));
}

export async function load(url, progress) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  const total = Number(answer.headers.get("content-length")) || 4e6;
  const buffer = await new Response(counted(answer.body, total, progress).pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const length = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  let at = 4 + length;
  const arrays = head.blobs.map(([name, kind, n]) => {
    const data = new KIND[kind](buffer, at, n);
    at += Math.ceil(data.byteLength / 4) * 4;
    return { name, data };
  });
  const all = (name) => arrays.filter((a) => a.name === name).map((a) => a.data);
  const [points, normals, corners] = ["points", "normals", "corners"].map(all);
  return { ...head, shapes: head.shapes.map((s, i) => ({ ...s, points: points[i], normals: normals[i], corners: corners[i] })), tracks: { count: head.tracks, data: all("tracks")[0] }, unit: all("unit")[0], cables: all("cable") };
}

/** Parts of one colour that always move together become one mesh. */
export function groups(robot) {
  const found = new Map();
  for (const part of robot.parts) {
    const [shape, colour, sub, when, bends] = part, far = part.slice(17, 20), [track, spin] = part.slice(20), key = [colour, sub, when, bends, ...far.map(Math.round), track, spin].join();
    if (!found.has(key)) found.set(key, { colour, sub: robot.subs[sub], when: robot.when[robot.subs[when]], bends, far, track, spin, list: [] });
    found.get(key).list.push({ shape: robot.shapes[shape], m: part.slice(5, 17) });
  }
  return [...found.values()];
}

export function merged(list) {
  const n = list.reduce((s, p) => s + p.shape.n, 0), m = list.reduce((s, p) => s + p.shape.m, 0);
  const points = new Float32Array(n * 3), normals = new Int8Array(n * 3), corners = new Uint32Array(m);
  let v = 0, c = 0;
  for (const { shape: s, m: M } of list) {
    const size = Math.hypot(M[0], M[4], M[8]) || 1, flip = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[1] * (M[4] * M[10] - M[6] * M[8]) + M[2] * (M[4] * M[9] - M[5] * M[8]) < 0;
    for (let i = 0; i < s.n; i++) {
      const x = s.points[3 * i] * s.s + s.lo[0], y = s.points[3 * i + 1] * s.s + s.lo[1], z = s.points[3 * i + 2] * s.s + s.lo[2];
      const a = s.normals[3 * i], b = s.normals[3 * i + 1], d = s.normals[3 * i + 2], o = 3 * (v + i);
      for (let r = 0; r < 3; r++) {
        points[o + r] = M[4 * r] * x + M[4 * r + 1] * y + M[4 * r + 2] * z + M[4 * r + 3];
        normals[o + r] = clamp((M[4 * r] * a + M[4 * r + 1] * b + M[4 * r + 2] * d) / size, -127, 127);
      }
    }
    for (let i = 0; i < s.m; i += 3) {
      corners[c + i] = v + s.corners[i];
      corners[c + i + 1] = v + s.corners[i + (flip ? 2 : 1)];
      corners[c + i + 2] = v + s.corners[i + (flip ? 1 : 2)];
    }
    v += s.n;
    c += s.m;
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(points, 3));
  g.setAttribute("normal", new T.BufferAttribute(normals, 3, true));
  g.setIndex(new T.BufferAttribute(corners, 1));
  return g;
}
