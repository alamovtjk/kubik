// 3D-кубик на Three.js: отрисовка состояния, анимация ходов,
// стрелки-подсказки на видимых сторонах, повороты рядов пальцем.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three';
import { FACELETS, FACE_COLORS, MOVE_DEF, SOLVED, applyMove, parseMove, moveFromRotation } from './cube-model.js';

const UNKNOWN = '#5b6270';
const ARROW = 0xff2bd6;  // яркий цвет, которого нет на кубике
// Для уроков, где белый снизу: кубик «перевёрнут» (z2), жёлтый сверху.
export const YELLOW_TOP = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'F', B: 'B' };
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const NORMALS = { U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1] };

function roundedSquare(size, r) {
  const s = new THREE.Shape();
  const h = size / 2;
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h); s.quadraticCurveTo(h, -h, h, -h + r);
  s.lineTo(h, h - r); s.quadraticCurveTo(h, h, h - r, h);
  s.lineTo(-h + r, h); s.quadraticCurveTo(-h, h, -h, h - r);
  s.lineTo(-h, -h + r); s.quadraticCurveTo(-h, -h, -h + r, -h);
  return new THREE.ShapeGeometry(s, 6);
}

function viewQuat(x, y) {
  const qx = new THREE.Quaternion().setFromAxisAngle(AXES[0], x);
  const qy = new THREE.Quaternion().setFromAxisAngle(AXES[1], y);
  return qx.multiply(qy);
}

export const DEFAULT_VIEW = viewQuat(0.55, -0.65);

// Поворот, при котором грань `front` смотрит на зрителя, а `top` — вверх
// (с лёгким наклоном, чтобы был виден верх).
export function faceView(front, top) {
  const z = new THREE.Vector3(...NORMALS[front]);
  const y = new THREE.Vector3(...NORMALS[top]);
  const x = new THREE.Vector3().crossVectors(y, z);
  const m = new THREE.Matrix4().set(
    x.x, x.y, x.z, 0,
    y.x, y.y, y.z, 0,
    z.x, z.y, z.z, 0,
    0, 0, 0, 1);
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  return viewQuat(0.4, -0.45).multiply(q);
}

export class Cube3D {
  constructor(container, { state = SOLVED, interactive = true, turnable = false, colorMap = null, view = null } = {}) {
    this.container = container;
    this.colorMap = colorMap;
    this.state = state;
    this.turnable = turnable;
    this.queue = Promise.resolve();
    this.pending = 0;
    this.disposed = false;
    this.speed = 1;
    this.gen = 0;      // поколение очереди — stop() отменяет запланированные ходы
    this.version = 0;  // меняется при setState — недоигранный ход не портит новое состояние

    const w = container.clientWidth || 300, h = container.clientHeight || 300;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.classList.add('cube-canvas');

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, w / h, 0.1, 100);
    this.fit();

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x334055, 1.6));
    const dl = new THREE.DirectionalLight(0xffffff, 2.2);
    dl.position.set(4, 8, 10);
    this.scene.add(dl);
    const dl2 = new THREE.DirectionalLight(0xbfd4ff, 0.8);
    dl2.position.set(-6, -4, 4);
    this.scene.add(dl2);

    this.home = (view || DEFAULT_VIEW).clone();
    this.root = new THREE.Group();
    this.root.quaternion.copy(this.home);
    this.targetQuat = this.home.clone();
    this.scene.add(this.root);

    this.pivot = new THREE.Group();
    this.root.add(this.pivot);

    this.build();
    this.paint();
    if (interactive) this.bindPointer();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.loop = this.loop.bind(this);
    this.dirty = true;
    this.raf = requestAnimationFrame(this.loop);
  }

  get animating() { return this.pending > 0; }

  build() {
    const body = new RoundedBoxGeometry(0.97, 0.97, 0.97, 3, 0.1);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0e1117, roughness: 0.55, metalness: 0.1 });
    const sticker = roundedSquare(0.84, 0.12);
    this.cubies = [];
    this.stickers = [];
    const byPos = new Map();
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      if (!x && !y && !z) continue;
      const m = new THREE.Mesh(body, bodyMat);
      m.position.set(x, y, z);
      m.userData.home = [x, y, z];
      this.root.add(m);
      this.cubies.push(m);
      byPos.set([x, y, z].join(), m);
    }
    const zAxis = new THREE.Vector3(0, 0, 1);
    for (const f of FACELETS) {
      const cubie = byPos.get(f.p.join());
      const mat = new THREE.MeshStandardMaterial({ color: UNKNOWN, roughness: 0.32, metalness: 0.0 });
      const s = new THREE.Mesh(sticker, mat);
      const n = new THREE.Vector3(...f.n);
      s.quaternion.setFromUnitVectors(zAxis, n);
      s.position.copy(n.clone().multiplyScalar(0.492));
      s.userData.index = f.index;
      cubie.add(s);
      this.stickers[f.index] = s;
    }
    this.arrowMats = [
      new THREE.MeshBasicMaterial({ color: ARROW, transparent: true, opacity: 1, depthTest: false }),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false }),
    ];
    this.ring = this.makeRing();
    this.straight = this.makeStraight();
    this.ring.visible = this.straight.visible = false;
    this.root.add(this.ring, this.straight);
  }

  // Круговая стрелка (для передней стороны — «как руль»).
  makeRing() {
    const [mat, outline] = this.arrowMats;
    const g = new THREE.Group();
    const radius = 1.0, arc = Math.PI * 1.35;
    const tube = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.1, 10, 48, arc), mat);
    const tubeO = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.15, 10, 48, arc), outline);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 20), mat);
    const coneO = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.64, 20), outline);
    // наконечник в точке угла 0 смотрит в сторону убывания угла → «по часовой» при взгляде с +z
    for (const c of [cone, coneO]) { c.position.set(radius, 0, 0); c.rotation.z = Math.PI; }
    const inner = new THREE.Group();
    inner.add(tubeO, coneO, tube, cone);
    inner.rotation.z = Math.PI * 0.32;
    tube.renderOrder = cone.renderOrder = 11;
    tubeO.renderOrder = coneO.renderOrder = 10;
    g.add(inner);
    g.userData.inner = inner;
    return g;
  }

  // Прямая стрелка вдоль ряда/столбика: в своих координатах лежит вдоль +x.
  makeStraight() {
    const [mat, outline] = this.arrowMats;
    const L = 2.5;
    const g = new THREE.Group();
    const parts = [
      [new THREE.CylinderGeometry(0.15, 0.15, L - 0.5, 16), outline, 10, -0.25],
      [new THREE.CylinderGeometry(0.1, 0.1, L - 0.5, 16), mat, 11, -0.25],
    ];
    for (const [geo, m, order, off] of parts) {
      const mesh = new THREE.Mesh(geo, m);
      mesh.rotation.z = Math.PI / 2;
      mesh.position.x = off;
      mesh.renderOrder = order;
      g.add(mesh);
    }
    for (const [r, h, m, order] of [[0.38, 0.72, outline, 10], [0.3, 0.6, mat, 11]]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 20), m);
      c.rotation.z = -Math.PI / 2;
      c.position.x = L / 2 - 0.3;
      c.renderOrder = order;
      g.add(c);
    }
    return g;
  }

  // Где и куда рисовать подсказку для хода. Возвращает описание, понятное ребёнку.
  static hintGeometry(move) {
    const { face, turns } = parseMove(move);
    const d = MOVE_DEF[face];
    const rot = Math.sign(d.sign * turns) || 1; // направление вращения вокруг оси
    if (d.axis === 2 && d.layer === 1) {
      return { kind: 'ring', rot, half: Math.abs(turns) === 2 };
    }
    const n = d.axis === 2 ? [0, 1, 0] : [0, 0, 1]; // рисуем на передней или верхней стороне
    const a = [0, 0, 0]; a[d.axis] = 1;
    // направление движения ряда: (ось × нормаль) · rot
    const dir = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]].map(v => v * rot);
    return { kind: 'line', axis: d.axis, layer: d.layer, n, dir, half: Math.abs(turns) === 2 };
  }

  showArrow(move) {
    this.ring.visible = this.straight.visible = false;
    this.dirty = true;
    if (!move) return;
    const g = Cube3D.hintGeometry(move);
    if (g.kind === 'ring') {
      this.ring.position.set(0, 0, 1.56);
      this.ring.quaternion.identity();
      // против часовой (если смотреть спереди) — зеркалим дугу
      this.ring.userData.inner.scale.set(g.rot > 0 ? -1 : 1, 1, 1);
      this.ring.visible = true;
      return;
    }
    const X = new THREE.Vector3(...g.dir).normalize();
    const Z = new THREE.Vector3(...g.n);
    const Y = new THREE.Vector3().crossVectors(Z, X);
    this.straight.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    const pos = Z.clone().multiplyScalar(1.58);
    pos.setComponent(g.axis, g.layer);
    this.straight.position.copy(pos);
    this.straight.visible = true;
  }

  lookAtFace() {}
  resetView() { this.targetQuat = this.home.clone(); }
  setView(q) { this.home = q.clone(); this.targetQuat = q.clone(); }

  paint() {
    for (const f of FACELETS) {
      const ch = this.state[f.index];
      const col = FACE_COLORS[this.colorMap ? (this.colorMap[ch] || ch) : ch] || UNKNOWN;
      this.stickers[f.index].material.color.set(col);
    }
    this.dirty = true;
  }

  setState(state) {
    this.version++;
    this.state = state;
    this.paint();
  }

  highlightLayer(move) {
    for (const s of this.stickers) s.material.emissive.setHex(0x000000);
    if (move) {
      const { face } = parseMove(move);
      const d = MOVE_DEF[face];
      for (const f of FACELETS) {
        if (f.p[d.axis] === d.layer) this.stickers[f.index].material.emissive.setHex(0x262626);
      }
    }
    this.dirty = true;
  }

  // Подсветить одну грань (для подсказки при скане).
  glowFace(face) {
    for (const f of FACELETS) this.stickers[f.index].material.emissive.setHex(f.face === face ? 0x303030 : 0x000000);
    this.dirty = true;
  }

  // Анимировать ход. Возвращает промис; ходы ставятся в очередь.
  move(move, duration = 320) {
    const gen = this.gen;
    this.pending++;
    this.queue = this.queue.then(() => (gen === this.gen ? this._animate(move, duration / this.speed) : null))
      .finally(() => { this.pending--; });
    return this.queue;
  }

  moves(list, duration = 320, gap = 60) {
    for (const m of list) {
      this.move(m, duration);
      const gen = this.gen;
      if (gap) this.queue = this.queue.then(() => (gen === this.gen ? new Promise(r => setTimeout(r, gap)) : null));
    }
    return this.queue;
  }

  _animate(move, duration) {
    if (this.disposed) return Promise.resolve();
    const { face, turns } = parseMove(move);
    const d = MOVE_DEF[face];
    const ver = this.version;
    const layer = this.cubies.filter(c => c.userData.home[d.axis] === d.layer);
    this.pivot.rotation.set(0, 0, 0);
    this.pivot.updateMatrixWorld();
    layer.forEach(c => this.pivot.attach(c));
    const target = d.sign * turns * Math.PI / 2;
    const axis = ['x', 'y', 'z'][d.axis];
    const dur = Math.abs(turns) === 2 ? duration * 1.4 : duration;
    return new Promise(resolve => {
      const t0 = performance.now();
      const step = now => {
        if (this.disposed) return resolve();
        const t = Math.min(1, (now - t0) / dur);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        this.pivot.rotation[axis] = target * e;
        this.dirty = true;
        if (t < 1) return requestAnimationFrame(step);
        // вернуть кубики на места и перекрасить по новому состоянию
        layer.forEach(c => {
          this.root.attach(c);
          c.position.set(...c.userData.home);
          c.quaternion.identity();
        });
        this.pivot.rotation.set(0, 0, 0);
        const applied = ver === this.version;
        if (applied) this.state = applyMove(this.state, move);
        this.paint();
        if (applied && this.onMove) this.onMove(move, this.state);
        resolve();
      };
      requestAnimationFrame(step);
    });
  }

  stop() { this.gen++; }

  // ---------- палец / мышь ----------
  // В пикселях экрана (y вниз), чтобы сравнивать с движением пальца.
  toScreen(local) {
    const v = this.root.localToWorld(local.clone()).project(this.camera);
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    return new THREE.Vector2(v.x * w / 2, -v.y * h / 2);
  }

  pickSticker(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObjects(this.stickers, false);
    if (!hits.length) return null;
    return FACELETS[hits[0].object.userData.index];
  }

  // Какой ход получится, если провести по наклейке f в сторону drag (пиксели).
  swipeMove(f, drag) {
    const x = new THREE.Vector3(...f.p).addScaledVector(new THREE.Vector3(...f.n), 0.5);
    const s0 = this.toScreen(x);
    let best = null;
    for (let ax = 0; ax < 3; ax++) {
      if (f.n[ax] !== 0) continue;
      const a = AXES[ax];
      const v = new THREE.Vector3().crossVectors(a, x).multiplyScalar(0.25);
      const sv = this.toScreen(x.clone().add(v)).sub(s0);
      const len = sv.length();
      if (len < 1e-6) continue;
      const cos = sv.dot(drag) / (len * drag.length());
      if (!best || Math.abs(cos) > Math.abs(best.cos)) best = { ax, cos };
    }
    if (!best) return null;
    return moveFromRotation(best.ax, f.p[best.ax], best.cos > 0 ? 1 : -1);
  }

  bindPointer() {
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';
    let last = null, start = null, picked = null, used = false;
    el.addEventListener('pointerdown', e => {
      last = [e.clientX, e.clientY];
      start = [e.clientX, e.clientY];
      picked = this.turnable && !this.locked ? this.pickSticker(e) : null;
      used = false;
      el.setPointerCapture(e.pointerId);
      this.userDrag = !picked;
    });
    el.addEventListener('pointermove', e => {
      if (!last) return;
      if (picked) {
        if (used) return;
        const drag = new THREE.Vector2(e.clientX - start[0], e.clientY - start[1]);
        if (drag.length() < 14) return;
        used = true;
        const m = this.swipeMove(picked, drag);
        if (m && this.pending < 2) {
          if (this.onSwipe) this.onSwipe(m); else this.move(m, 200);
        }
        return;
      }
      const dx = e.clientX - last[0], dy = e.clientY - last[1];
      last = [e.clientX, e.clientY];
      const qy = new THREE.Quaternion().setFromAxisAngle(AXES[1], dx * 0.01);
      const qx = new THREE.Quaternion().setFromAxisAngle(AXES[0], dy * 0.01);
      this.root.quaternion.premultiply(qy).premultiply(qx);
      this.targetQuat = this.root.quaternion.clone();
      this.dirty = true;
    });
    const up = () => { last = null; picked = null; this.userDrag = false; };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('dblclick', () => this.resetView());
  }

  fit() {
    const aspect = this.camera.aspect;
    const needed = 6.2;
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    let dist = (needed / 2) / Math.tan(vFov / 2);
    if (aspect < 1) dist /= aspect;
    this.camera.position.set(0, 0, dist);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fit();
    this.dirty = true;
  }

  loop() {
    if (this.disposed) return;
    if (!this.userDrag && this.root.quaternion.angleTo(this.targetQuat) > 0.001) {
      this.root.quaternion.slerp(this.targetQuat, 0.12);
      this.dirty = true;
    }
    if (this.ring.visible || this.straight.visible) {
      const t = performance.now() / 1000;
      // стрелка «дышит» и чуть двигается в сторону поворота
      const k = 0.75 + 0.25 * Math.sin(t * 5);
      this.arrowMats[0].opacity = k; this.arrowMats[1].opacity = k * 0.95;
      this.dirty = true;
    }
    if (this.dirty) { this.renderer.render(this.scene, this.camera); this.dirty = false; }
    this.raf = requestAnimationFrame(this.loop);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch (e) {}
    this.renderer.domElement.remove();
  }
}
