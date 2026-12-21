// 3D-кубик на Three.js: отрисовка состояния, анимация ходов,
// стрелка-подсказка, вращение пальцем/мышью.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three';
import { FACELETS, FACE_COLORS, MOVE_DEF, SOLVED, applyMove, parseMove } from './cube-model.js';

const UNKNOWN = '#5b6270';
// Для уроков, где белый снизу: кубик «перевёрнут» (z2), жёлтый сверху.
export const YELLOW_TOP = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'F', B: 'B' };
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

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

// Ракурсы, с которых видна нужная грань.
const VIEWS = {
  default: viewQuat(0.55, -0.65),
  U: viewQuat(0.55, -0.65), F: viewQuat(0.55, -0.65), R: viewQuat(0.55, -0.65),
  L: viewQuat(0.55, 0.65),
  D: viewQuat(-0.6, -0.65),
  B: viewQuat(0.5, Math.PI - 0.65),
};

export class Cube3D {
  constructor(container, { state = SOLVED, interactive = true, autoView = true, colorMap = null } = {}) {
    this.container = container;
    this.colorMap = colorMap;
    this.state = state;
    this.autoView = autoView;
    this.queue = Promise.resolve();
    this.animating = false;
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
    this.camera.position.set(0, 0, 13);
    this.fit();

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x334055, 1.6));
    const dl = new THREE.DirectionalLight(0xffffff, 2.2);
    dl.position.set(4, 8, 10);
    this.scene.add(dl);
    const dl2 = new THREE.DirectionalLight(0xbfd4ff, 0.8);
    dl2.position.set(-6, -4, 4);
    this.scene.add(dl2);

    this.root = new THREE.Group();
    this.root.quaternion.copy(VIEWS.default);
    this.targetQuat = VIEWS.default.clone();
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
      cubie.add(s);
      this.stickers[f.index] = s;
    }
    this.arrow = this.makeArrow();
    this.arrow.visible = false;
    this.root.add(this.arrow);
  }

  makeArrow() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x111522, transparent: true, opacity: 0.95, depthTest: false });
    const outline = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false });
    const radius = 1.05, arc = Math.PI * 1.35;
    const tube = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.075, 10, 48, arc), mat);
    const tubeO = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.12, 10, 48, arc), outline);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 20), mat);
    const coneO = new THREE.Mesh(new THREE.ConeGeometry(0.29, 0.54, 20), outline);
    // Дуга идёт от 0 до arc (против часовой). Наконечник в начале (угол 0),
    // направлен по убыванию угла → стрелка «по часовой» при взгляде с +z.
    for (const c of [cone, coneO]) {
      c.position.set(radius, 0, 0);
      c.rotation.z = Math.PI; // остриё вниз = направление убывания угла в точке (r,0)
    }
    const inner = new THREE.Group();
    inner.add(tubeO, coneO, tube, cone);
    inner.rotation.z = Math.PI * 0.32;
    tube.renderOrder = cone.renderOrder = 11;
    tubeO.renderOrder = coneO.renderOrder = 10;
    g.add(inner);
    g.userData.inner = inner;
    return g;
  }

  showArrow(move) {
    if (!move) { this.arrow.visible = false; this.dirty = true; return; }
    const { face, turns } = parseMove(move);
    const d = MOVE_DEF[face];
    const n = new THREE.Vector3();
    n.setComponent(d.axis, d.layer);
    this.arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    this.arrow.position.copy(n.clone().multiplyScalar(1.56));
    // против часовой — зеркалим дугу
    this.arrow.userData.inner.scale.set(turns === -1 ? -1 : 1, 1, 1);
    this.arrow.visible = true;
    if (this.autoView) this.lookAtFace(face);
    this.dirty = true;
  }

  lookAtFace(face) {
    this.targetQuat = (VIEWS[face] || VIEWS.default).clone();
  }

  resetView() { this.targetQuat = VIEWS.default.clone(); }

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
        if (f.p[d.axis] === d.layer) this.stickers[f.index].material.emissive.setHex(0x222222);
      }
    }
    this.dirty = true;
  }

  // Анимировать ход. Возвращает промис; ходы ставятся в очередь.
  move(move, duration = 320) {
    const gen = this.gen;
    this.queue = this.queue.then(() => (gen === this.gen ? this._animate(move, duration / this.speed) : null));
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
    this.animating = true;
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
        this.animating = false;
        if (applied && this.onMove) this.onMove(move, this.state);
        resolve();
      };
      requestAnimationFrame(step);
    });
  }

  // Мгновенно сбросить очередь анимаций.
  stop() { this.gen++; }

  bindPointer() {
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';
    let last = null;
    el.addEventListener('pointerdown', e => { last = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); this.userDrag = true; });
    el.addEventListener('pointermove', e => {
      if (!last) return;
      const dx = e.clientX - last[0], dy = e.clientY - last[1];
      last = [e.clientX, e.clientY];
      const qy = new THREE.Quaternion().setFromAxisAngle(AXES[1], dx * 0.01);
      const qx = new THREE.Quaternion().setFromAxisAngle(AXES[0], dy * 0.01);
      this.root.quaternion.premultiply(qy).premultiply(qx);
      this.targetQuat = this.root.quaternion.clone();
      this.dirty = true;
    });
    const up = () => { last = null; this.userDrag = false; };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('dblclick', () => this.resetView());
  }

  fit() {
    // чтобы кубик целиком помещался и в узком, и в широком окне
    const aspect = this.camera.aspect;
    const needed = 6.2;
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    let dist = (needed / 2) / Math.tan(vFov / 2);
    if (aspect < 1) dist /= aspect;
    this.camera.position.set(0, 0, dist);
    this.camera.lookAt(0, 0, 0);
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
    if (this.arrow.visible) {
      const t = performance.now() / 1000;
      this.arrow.userData.inner.children.forEach(c => c.material.opacity = 0.8 + 0.2 * Math.sin(t * 5));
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
