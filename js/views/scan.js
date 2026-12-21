import { h, icon, toast, vibrate } from '../ui.js';
import { t } from '../i18n.js';
import { Camera, GRID_FRACTION, guessColor, classify, centersTooClose } from '../scanner.js';
import { FACES, FACE_COLORS, validateState } from '../cube-model.js';
import { Cube3D, faceView } from '../cube3d.js';
import { session } from '../session.js';
import { warmUp } from '../solver.js';

// Порядок съёмки: какая грань к камере и какая сверху.
const STEPS = [
  { face: 'F', top: 'U' }, { face: 'R', top: 'U' }, { face: 'B', top: 'U' },
  { face: 'L', top: 'U' }, { face: 'U', top: 'B' }, { face: 'D', top: 'F' },
];

export function renderScan(root, params) {
  warmUp();
  let cleanup = () => {};
  const go = fn => { cleanup(); root.innerHTML = ''; cleanup = fn() || (() => {}); };

  if (params[0] === 'manual') {
    const manual = FACES.map(f => '????' + f + '????').join('');
    go(() => review(root, manual, true, go));
  } else if (params[0] === 'review' && session.state) {
    go(() => review(root, session.state, false, go));
  } else {
    go(() => intro(root, go));
  }
  return () => cleanup();
}

function intro(root, go) {
  root.append(h('section', { class: 'panel center scan-intro' },
    h('div', { class: 'big-ic', html: icon('camera') }),
    h('h2', {}, t('scan.title')),
    h('p', { class: 'muted' }, t('scan.permission')),
    h('button', { class: 'btn primary wide', onclick: () => go(() => camera(root, go)) }, t('scan.start')),
    h('a', { class: 'btn ghost wide', href: '#/scan/manual', html: icon('grid') + `<span>${t('home.manual')}</span>` }),
  ));
}

function camera(root, go) {
  const video = h('video', { autoplay: true, playsinline: true, muted: true });
  const cells = Array.from({ length: 9 }, () => h('div', { class: 'cell' }));
  const grid = h('div', { class: 'scan-grid', style: { width: GRID_FRACTION * 100 + '%', height: GRID_FRACTION * 100 + '%' } }, cells);
  const frame = h('div', { class: 'scan-frame' }, video, grid);
  const stepLabel = h('div', { class: 'step-label' });
  const orient = h('div', { class: 'orient-cube' });
  const instr = h('p', { class: 'instr' });
  const how = h('p', { class: 'muted small' });
  const minis = STEPS.map(() => h('div', { class: 'mini' }, Array.from({ length: 9 }, () => h('i'))));
  const captureBtn = h('button', { class: 'btn primary wide', html: icon('camera') + `<span>${t('scan.capture')}</span>` });
  const retakeBtn = h('button', { class: 'btn ghost', html: icon('back') + `<span>${t('scan.retake')}</span>` });

  root.append(h('section', { class: 'scan' },
    h('div', { class: 'scan-top' }, stepLabel, h('div', { class: 'minis' }, minis)),
    frame,
    h('div', { class: 'scan-guide' }, orient,
      h('div', { class: 'scan-text' }, h('p', { class: 'muted small' }, t('scan.like')), instr)),
    h('p', { class: 'hint' }, t('scan.tip')),
    h('div', { class: 'row' }, retakeBtn, captureBtn),
  ));

  const cam = new Camera(video);
  const orientCube = new Cube3D(orient, { interactive: false });
  const samples = {};
  let step = 0, timer = null, busy = false;

  const paintMini = (i, rgbs) => {
    minis[i].querySelectorAll('i').forEach((el, k) => {
      el.style.background = rgbs ? `rgb(${rgbs[k].map(Math.round).join(',')})` : '';
    });
  };

  const updateText = () => {
    const s = STEPS[step];
    stepLabel.textContent = t('scan.step', { n: step + 1 });
    orientCube.setView(faceView(s.face, s.top));
    orientCube.glowFace(s.face);
    instr.innerHTML = t('scan.toCamera', {
      color: `<b class="chip-color" style="--c:${FACE_COLORS[s.face]}">${t('colors.' + s.face)}</b>`,
      top: `<b class="chip-color" style="--c:${FACE_COLORS[s.top]}">${t('colors.' + s.top)}</b>`,
    });
    how.textContent = t('scan.how' + (step + 1));
    minis.forEach((m, i) => m.classList.toggle('active', i === step));
    retakeBtn.disabled = step === 0;
  };

  const live = () => {
    const rgbs = cam.sample();
    if (!rgbs) return;
    rgbs.forEach((rgb, i) => {
      cells[i].style.setProperty('--seen', `rgb(${rgb.map(Math.round).join(',')})`);
      cells[i].dataset.g = guessColor(rgb);
    });
  };

  captureBtn.onclick = async () => {
    if (busy) return;
    busy = true;
    // усредняем 3 кадра для стабильности
    const shots = [];
    for (let k = 0; k < 3; k++) { const s = cam.sample(); if (s) shots.push(s); await new Promise(r => setTimeout(r, 90)); }
    busy = false;
    if (!shots.length) return;
    const avg = shots[0].map((_, i) => [0, 1, 2].map(c => shots.reduce((a, s) => a + s[i][c], 0) / shots.length));
    const face = STEPS[step].face;
    const dup = STEPS.slice(0, step).find(s => centersTooClose(samples[s.face][4], avg[4]));
    if (dup) { toast(t('scan.sameFace')); vibrate([20, 60, 20]); return; }
    samples[face] = avg;
    paintMini(step, avg);
    vibrate(15);
    frame.classList.remove('flash'); void frame.offsetWidth; frame.classList.add('flash');
    step++;
    if (step === 6) {
      const state = classify(samples);
      session.state = state;
      go(() => review(root, state, false, go));
      return;
    }
    updateText();
  };

  retakeBtn.onclick = () => {
    if (step === 0) return;
    step--;
    delete samples[STEPS[step].face];
    paintMini(step, null);
    updateText();
  };

  updateText();
  cam.start().then(() => { timer = setInterval(live, 180); }).catch(() => {
    root.innerHTML = '';
    root.append(h('section', { class: 'panel center' },
      h('p', {}, t('scan.cameraError')),
      h('a', { class: 'btn primary wide', href: '#/scan/manual' }, t('home.manual'))));
  });

  return () => { clearInterval(timer); cam.stop(); orientCube.dispose(); };
}

function review(root, initial, manual, go) {
  const state = initial.split('');
  let brush = 'U';
  const preview = h('div', { class: 'review-cube' });
  const msg = h('p', { class: 'msg' });
  const solveBtn = h('button', { class: 'btn primary wide', html: `<span>${t('scan.solve')}</span>` + icon('next') });

  const NET = { U: [0, 3], L: [3, 0], F: [3, 3], R: [3, 6], B: [3, 9], D: [6, 3] };
  const cellEls = [];
  const net = h('div', { class: 'net' });
  FACES.forEach((f, fi) => {
    for (let i = 0; i < 9; i++) {
      const idx = fi * 9 + i;
      const [r0, c0] = NET[f];
      const el = h('button', {
        class: 'net-cell' + (i === 4 ? ' center' : ''),
        style: { gridRow: r0 + Math.floor(i / 3) + 1, gridColumn: c0 + (i % 3) + 1 },
        'aria-label': f + (i + 1),
        onclick: () => {
          if (i === 4) return;
          state[idx] = brush;
          vibrate(8);
          refresh();
        },
      });
      cellEls[idx] = el;
      net.append(el);
    }
  });

  const brushes = FACES.map(f => h('button', {
    class: 'brush', style: { '--c': FACE_COLORS[f] }, 'aria-label': t('colors.' + f),
    onclick: () => { brush = f; refresh(); },
  }));

  root.append(h('section', { class: 'review' },
    h('h2', {}, manual ? t('scan.manualTitle') : t('scan.review')),
    h('p', { class: 'muted small' }, t('scan.reviewHint')),
    preview,
    h('ol', { class: 'steps-mini' }, h('li', {}, t('scan.pick')), h('li', {}, t('scan.tap'))),
    h('div', { class: 'net-wrap' }, net),
    h('div', { class: 'brushes' }, brushes),
    msg,
    solveBtn,
    h('a', { class: 'btn ghost wide', href: '#/scan', onclick: e => { e.preventDefault(); go(() => camera(root, go)); }, html: icon('camera') + `<span>${t('scan.rescan')}</span>` }),
  ));

  const cube = new Cube3D(preview, { state: state.join(''), autoView: false });

  function refresh() {
    state.forEach((ch, i) => {
      cellEls[i].style.setProperty('--c', FACE_COLORS[ch] || '#3a404c');
      cellEls[i].classList.toggle('unknown', !FACE_COLORS[ch]);
    });
    brushes.forEach((b, i) => b.classList.toggle('on', FACES[i] === brush));
    const s = state.join('');
    cube.setState(s);
    const left = state.filter(c => c === '?').length;
    if (left) {
      msg.textContent = t('scan.unknownLeft', { n: left });
      msg.className = 'msg';
      solveBtn.disabled = true;
      return;
    }
    const v = validateState(s);
    msg.textContent = v.ok ? '' : t('err.' + v.error);
    msg.className = 'msg' + (v.ok ? '' : ' err');
    solveBtn.disabled = !v.ok;
  }

  solveBtn.onclick = () => {
    session.state = state.join('');
    location.hash = '#/solve';
  };

  refresh();
  return () => cube.dispose();
}
