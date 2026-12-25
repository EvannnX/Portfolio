/* The robot in a dark studio: meshes, light, and the place of every mesh at a moment. */
import { groups, merged } from "./model.js";
import { Cable, between, clipsOf, flipped, moment, turned } from "./motion.js";

const T = window.THREE;
const METAL = { alu: [0.85, 0.32], plate_alu: [0.85, 0.38], steel: [0.9, 0.28], brass: [0.9, 0.3], plate_black: [0.35, 0.42], motor: [0.1, 0.5], screen: [0.2, 0.12] }, PLAIN = [0, 0.55], THING = [0, 0.38];
export const VIEW = 24;                                       // degrees
const FLIPS = 2;                                              // how a thing moves: 0 and 1 belong to the claw, 2 is the Toggle, 3 the wall that carries it
const FLOOR = 9000, SMALL_SCREEN = 760;
const ease = (p) => { const q = Math.min(1, Math.max(0, p)); return q < 0.5 ? 4 * q ** 3 : 1 - (2 - 2 * q) ** 3 / 2; };

/** Light panels around the robot, as in the studio of the films. */
function surroundings(renderer) {
  const room = new T.Scene(), make = new T.PMREMGenerator(renderer);
  room.background = new T.Color(0x040507);
  const panel = (x, y, z, w, h, power) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(power, power, power * 1.03), side: T.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(0, 0, 8, 7, 7, 2.2);
  panel(-7, 7, 3, 2, 10, 7);
  panel(-7, -7, 3, 2, 10, 7);
  panel(8, 5, 3, 4, 4, 1.6);
  panel(8, -6, 1, 3, 3, 0.9);
  return make.fromScene(room, 0.03).texture;
}

function studio(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  Object.assign(renderer, { outputEncoding: T.sRGBEncoding, toneMapping: T.ACESFilmicToneMapping, toneMappingExposure: 0.95 });
  Object.assign(renderer.shadowMap, { enabled: true, type: T.PCFSoftShadowMap, autoUpdate: false });
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(VIEW, 1, 100, 20000), light = new T.DirectionalLight(0xffffff, 1.7), size = innerWidth < SMALL_SCREEN ? 2048 : 4096;
  scene.environment = surroundings(renderer);
  camera.up.set(0, 0, 1);
  light.position.set(1100, 700, 2600);
  light.target.position.set(0, 0, 500);
  light.castShadow = true;
  light.shadow.mapSize.set(size, size);
  Object.assign(light.shadow.camera, { left: -1100, right: 1100, top: 1100, bottom: -1100, near: 500, far: 4500 });
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 1.2;
  const floor = new T.Mesh(new T.PlaneGeometry(FLOOR, FLOOR), new T.ShadowMaterial({ opacity: 0.42 }));
  floor.receiveShadow = true;
  scene.add(light, light.target, floor);
  return { renderer, scene, camera, floor };
}

function paints(robot) {
  return robot.colours.map((rgb, i) => {
    const shade = robot.shades[i], thing = shade.startsWith("thing_"), [metalness, roughness] = METAL[shade] || (thing ? THING : PLAIN);
    const clear = shade === "thing_cup_clear" ? { transparent: true, opacity: 0.34, depthWrite: false } : {};
    return new T.MeshStandardMaterial({ color: new T.Color(...rgb), metalness, roughness, ...clear });
  });
}

export class Stage {
  constructor(canvas, robot) {
    Object.assign(this, studio(canvas), { robot, clips: clipsOf(robot) });
    this.paints = paints(robot);
    this.ghost = new T.MeshStandardMaterial({ color: 0x8d95ab, roughness: 0.7, transparent: true, opacity: 0.11, depthWrite: false });
    this.front = new T.MeshBasicMaterial({ colorWrite: false });          // keeps only the nearest surface of the ghosts
    this.parts = groups(robot).map((g) => this.part(merged(g.list), g));
    this.cables = robot.lines.map((line, i) => {
      const cable = new Cable(line, robot.cables[i], robot.cable), [colour, sub, when, bends] = line.part;
      cable.move(0, 0, 0);
      const mesh = this.part(cable.geometry, { colour, sub: robot.subs[sub], when: robot.when[robot.subs[when]], bends, far: line.far, track: 0, spin: -1 });
      mesh.frustumCulled = false;
      return { cable, mesh };
    });
    this.things = robot.things.map(([shape, colour, moves, ...m]) => {
      const mesh = this.part(merged([{ shape: robot.shapes[shape], m }]), { colour, moves, thing: true });
      if (this.paints[colour].transparent) Object.assign(mesh, { castShadow: false, renderOrder: 1 });
      return mesh;
    });
    this.turn = new T.Matrix4();
    this.shown = "";
    [this.fine, this.shades] = [2, true];                     // most pixels per point; shadows that follow every move
  }

  part(geometry, row) {
    const mesh = new T.Mesh(geometry, this.paints[row.colour]), twin = new T.Mesh(geometry, this.front);
    Object.assign(mesh, { userData: { ...row, list: null }, castShadow: true, receiveShadow: true, matrixAutoUpdate: false });
    Object.assign(twin, { visible: false, matrixAutoUpdate: false, frustumCulled: false, raycast: () => {} });
    mesh.add(twin);
    this.scene.add(mesh);
    return mesh;
  }

  get meshes() { return [...this.parts, ...this.cables.map((c) => c.mesh)]; }

  /** Only what `keeps` names stays solid; null: everything. */
  focus(keeps) {
    for (const m of this.meshes) {
      const away = keeps !== null && !keeps(m.userData, this.robot.axles[m.userData.spin]);
      m.material = away ? this.ghost : this.paints[m.userData.colour];
      m.renderOrder = away ? 3 : 0;
      m.castShadow = !away;
      m.children[0].visible = away;
      m.children[0].renderOrder = 2;
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** clip and second, turns of the drive wheels, share of being apart. */
  pose({ clip, t, drive, apart }) {
    const key = [clip, t.toFixed(4), drive.toFixed(4), apart.toFixed(4)].join();
    if (key === this.shown) return false;
    this.shown = key;
    const now = moment(this.clips[clip], t), { data, count } = this.robot.tracks, drivers = { drive, lift: now.lift, swing: now.swing };
    const place = (m) => {
      const { track, spin, far, when, bends } = m.userData, share = ease((apart - when[0]) / (when[1] - when[0]));
      if (track) between(data, (now.a * count + track) * 12, (now.b * count + track) * 12, now.f, m.matrix);
      else m.matrix.identity();
      if (spin >= 0) m.matrix.multiply(turned(this.robot.axles[spin], drivers, this.turn));
      for (let i = 0; i < 3; i++) m.matrix.elements[12 + i] += far[i] * share;
      m.visible = !(bends && apart > this.robot.gone);
      m.matrixWorldNeedsUpdate = true;
    };
    for (const m of this.parts) place(m);
    for (const { cable, mesh } of this.cables) { cable.move(now.a, now.b, now.f); place(mesh); }
    for (const m of this.things) {
      const { moves } = m.userData;
      m.visible = clip === (moves < FLIPS ? "claw" : "toggle");
      if (moves === FLIPS && m.visible) flipped(this.clips.toggle.flip, now, m.matrix);
      if (moves === 1 && m.visible) between(this.robot.unit, Math.floor(now.frame) * 12, Math.min(this.clips.claw.t.length - 1, Math.floor(now.frame) + 1) * 12, now.frame % 1, m.matrix);
      m.matrixWorldNeedsUpdate = true;
    }
    this.floor.visible = apart < 0.01;
    if (this.shades) this.renderer.shadowMap.needsUpdate = true;
    return true;
  }

  /** One step less work for a device that cannot follow. False: nothing left to save. */
  easier() {
    if (this.fine > 1.25) this.fine = 1.25;
    else if (this.shades) {
      this.shades = this.renderer.shadowMap.enabled = false;
      for (const m of this.scene.children) if (m.material) m.material.needsUpdate = true;
      this.paints.forEach((p) => { p.needsUpdate = true; });
    } else return false;
    return true;
  }

  /** The canvas fills the window; the robot stands in the middle of the part above `below` pixels. */
  resize(w, h, below) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.fine));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, 0, below / 2, w, h);
    this.camera.updateProjectionMatrix();
  }

  /** Subsystem under the finger, or null. */
  hit(x, y) {
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera);
    const found = ray.intersectObjects(this.meshes.filter((m) => m.visible && m.material !== this.ghost), false)[0];
    return found ? found.object.userData.sub : null;
  }

  draw() { this.renderer.render(this.scene, this.camera); }
}
