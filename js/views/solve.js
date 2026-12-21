import { h, icon, confetti, vibrate } from '../ui.js';
import { t } from '../i18n.js';
import { Cube3D } from '../cube3d.js';
import { applyAlg, invertMove, parseAlg, parseMove, validateState, FACE_COLORS } from '../cube-model.js';
import { session } from '../session.js';
import { solve } from '../solver.js';

export function describeMove(m) {
  const { face, turns } = parseMove(m);
  const dir = turns === 2 ? t('solve.half') : turns === 1 ? t('solve.cw') : t('solve.ccw');
  return t('solve.instruction', { face: t('face.' + face), dir });
}

export function renderSolve(root) {
  const start = session.state;
  if (!start) { location.hash = '#/scan'; return () => {}; }
  const v = validateState(start);
  if (!v.ok) {
    root.append(h('section', { class: 'panel center' },
      h('p', { class: 'msg err' }, t('err.' + v.error)),
      h('a', { class: 'btn primary wide', href: '#/scan/review' }, t('scan.review'))));
    return () => {};
  }

  const stage = h('div', { class: 'solve-cube' });
  const loading = h('div', { class: 'loading' }, h('div', { class: 'spinner' }), h('p', {}, t('solve.loading')));
  root.append(h('section', { class: 'solve' }, stage, loading));
  const cube = new Cube3D(stage, { state: start });
  let disposed = false, auto = false;

  solve(start).then(solution => {
    if (disposed) return;
    loading.remove();
    build(parseAlg(solution));
  }).catch(err => {
    loading.replaceChildren(h('p', { class: 'msg err' }, String(err.message || err)));
  });

  function build(moves) {
    const total = moves.length;
    let i = 0; // сколько ходов уже сделано
    let busy = false;

    if (!total) {
      root.querySelector('.solve').append(h('div', { class: 'panel center' },
        h('h2', {}, t('solve.solved')),
        h('a', { class: 'btn primary wide', href: '#/scan' }, t('solve.again'))));
      return;
    }

    const counter = h('div', { class: 'counter' });
    const bar = h('div', { class: 'bar' }, h('i'));
    const notation = h('div', { class: 'notation' });
    const text = h('p', { class: 'move-text' });
    const chips = moves.map((m, k) => h('button', { class: 'chip', onclick: () => jump(k) }, m));
    const chipRow = h('div', { class: 'chips' }, chips);
    const prev = h('button', { class: 'btn ghost round', 'aria-label': t('solve.prev'), html: icon('back') });
    const next = h('button', { class: 'btn primary grow', html: `<span>${t('solve.next')}</span>` + icon('next') });
    const autoBtn = h('button', { class: 'btn ghost round', 'aria-label': t('solve.play'), html: icon('auto') });
    const done = h('div', { class: 'done-box', hidden: true },
      h('h2', {}, t('solve.done')),
      h('a', { class: 'btn primary wide', href: '#/scan' }, t('solve.again')));

    root.querySelector('.solve').append(
      h('div', { class: 'solve-head' }, h('h2', {}, t('solve.title')), h('span', { class: 'pill' }, t('solve.moves', { n: total }))),
      h('p', { class: 'hold' }, t('solve.hold')),
      h('div', { class: 'move-card' }, notation, h('div', {}, text, h('p', { class: 'hint' }, t('solve.view')))),
      bar, counter, chipRow,
      h('div', { class: 'row controls' }, prev, next, autoBtn),
      done,
    );

    function show() {
      const m = moves[i];
      counter.textContent = t('solve.step', { n: Math.min(i + 1, total), total });
      bar.firstChild.style.width = (i / total * 100) + '%';
      chips.forEach((c, k) => { c.classList.toggle('done', k < i); c.classList.toggle('now', k === i); });
      chips[Math.min(i, total - 1)].scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
      prev.disabled = i === 0;
      if (m) {
        const { face } = parseMove(m);
        notation.textContent = m;
        notation.style.setProperty('--c', FACE_COLORS[face]);
        text.textContent = describeMove(m);
        cube.showArrow(m);
        cube.highlightLayer(m);
        next.disabled = false;
        done.hidden = true;
      } else {
        notation.textContent = '✓';
        notation.style.setProperty('--c', '#18b04b');
        text.textContent = t('solve.done');
        cube.showArrow(null);
        cube.highlightLayer(null);
        cube.resetView();
        next.disabled = true;
        done.hidden = false;
        stopAuto();
        confetti();
        vibrate([30, 50, 30]);
      }
    }

    async function forward() {
      if (busy || i >= total) return;
      busy = true;
      cube.showArrow(null);
      await cube.move(moves[i], 420);
      i++;
      busy = false;
      show();
    }

    async function back() {
      if (busy || i === 0) return;
      busy = true;
      cube.showArrow(null);
      await cube.move(invertMove(moves[i - 1]), 380);
      i--;
      busy = false;
      show();
    }

    function jump(k) {
      if (busy) return;
      stopAuto();
      i = k;
      cube.setState(applyAlg(start, moves.slice(0, k)));
      show();
    }

    let autoTimer = null;
    function stopAuto() {
      auto = false; clearTimeout(autoTimer);
      autoBtn.innerHTML = icon('auto');
    }
    async function runAuto() {
      while (auto && i < total && !disposed) {
        await new Promise(r => { autoTimer = setTimeout(r, 900); });
        if (!auto) break;
        await forward();
      }
      if (i >= total) stopAuto();
    }

    next.onclick = () => { stopAuto(); forward(); };
    prev.onclick = () => { stopAuto(); back(); };
    autoBtn.onclick = () => {
      if (auto) return stopAuto();
      auto = true; autoBtn.innerHTML = icon('pause'); runAuto();
    };
    keyHandler = e => {
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); stopAuto(); forward(); }
      if (e.key === 'ArrowLeft') { stopAuto(); back(); }
    };
    window.addEventListener('keydown', keyHandler);
    show();
  }

  let keyHandler = null;
  return () => {
    disposed = true; auto = false;
    if (keyHandler) window.removeEventListener('keydown', keyHandler);
    cube.dispose();
  };
}
