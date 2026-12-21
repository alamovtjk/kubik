import { h, icon, toast, fmtTime, confetti, vibrate } from '../ui.js';
import { t } from '../i18n.js';
import { Cube3D } from '../cube3d.js';
import { kidHint } from '../hints.js';
import {
  SOLVED, applyAlg, invertAlg, invertMove, isSolved, randomScramble, levelScramble,
  mulberry32, todaySeed, updatePath, parseAlg,
} from '../cube-model.js';
import { store } from '../store.js';

// Сколько ходов перемешано на каждом уровне.
export const LEVELS = [1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 10, 12, 15, 20];

const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
const scrambleFor = seed => randomScramble(22, mulberry32(seed));
const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);

function avgOf(times, n) {
  if (times.length < n) return null;
  const last = times.slice(-n).map(x => x.ms).sort((a, b) => a - b);
  const mid = last.slice(1, -1);
  return mid.reduce((a, b) => a + b, 0) / mid.length;
}

function shareLink(seed, ms, mode) {
  const url = `${location.origin}${location.pathname}#/play?c=${seed}&t=${Math.round(ms)}&m=${mode}`;
  const text = t('play.shareText', { time: fmtTime(ms) });
  if (navigator.share) navigator.share({ title: 'KUBIK', text, url }).catch(() => {});
  else navigator.clipboard?.writeText(`${text} ${url}`).then(() => toast(t('play.copied')), () => toast(url, 5000));
}

export function renderPlay(root, params, query) {
  if (params[0] === 'level' && LEVELS[+params[1] - 1]) return levelGame(root, +params[1]);

  const challenge = query.c ? { seed: Number(query.c) >>> 0, ms: Number(query.t) || null } : null;
  let mode = challenge ? (query.m === 't' ? 'timer' : 'free') : (store.get('playTab') || 'levels');
  let cleanup = () => {};

  const tabs = h('div', { class: 'tabs three' },
    h('button', { 'data-m': 'levels' }, t('lv.levels')),
    h('button', { 'data-m': 'free' }, t('lv.free')),
    h('button', { 'data-m': 'timer' }, t('lv.timer')));
  const body = h('div');
  root.append(h('section', { class: 'play' }, tabs, body));

  const select = m => {
    mode = m; store.set('playTab', m);
    [...tabs.children].forEach(b => b.classList.toggle('on', b.dataset.m === m));
    cleanup(); body.innerHTML = '';
    cleanup = ({ levels: levelMap, free, timer })[m](body, challenge) || (() => {});
  };
  [...tabs.children].forEach(b => b.onclick = () => select(b.dataset.m));
  select(mode);
  return () => cleanup();
}

// ---------- карта уровней ----------
function levelMap(root) {
  const done = store.get('levels', {});
  const grid = h('div', { class: 'level-grid' }, LEVELS.map((len, i) => {
    const n = i + 1;
    const open = n === 1 || done[n - 1] || done[n];
    const got = done[n] || 0;
    return h('a', {
      class: 'level' + (open ? '' : ' locked') + (got ? ' done' : ''),
      href: open ? `#/play/level/${n}` : null,
      onclick: open ? null : () => toast(t('lv.locked')),
    },
      h('b', {}, open ? String(n) : '🔒'),
      h('span', { class: 'stars' }, open ? stars(got) : ''));
  }));
  const all = LEVELS.every((_, i) => done[i + 1]);
  root.append(...[
    all ? h('div', { class: 'banner', html: icon('trophy') + `<span>${t('lv.allDone')}</span>` }) : null,
    grid,
  ].filter(Boolean));
}

// ---------- обучалка жесту ----------
function swipeCoach(stage, onClose) {
  const el = h('div', { class: 'coach' },
    h('div', { class: 'hand' }, '👆'),
    h('p', {}, t('lv.swipe')),
    h('p', { class: 'small' }, t('lv.swipe2')),
    h('button', { class: 'btn primary', onclick: () => { el.remove(); store.set('swipeSeen', true); onClose && onClose(); } }, t('lv.gotIt')));
  stage.append(el);
}

// Общая «игровая» часть: кубик, который крутят пальцем, подсказка, отмена.
function playableCube(stage, start, solvePath, { onWin, onFirstMove, onCount } = {}) {
  const cube = new Cube3D(stage, { state: start, turnable: true });
  let path = solvePath.slice(), history = [], won = false, started = false;
  const api = {
    cube,
    hints: 0,
    moves: 0,
    get path() { return path; },
    hintText: null,
    doMove(m, { undo = false } = {}) {
      if (won) return;
      if (!started) { started = true; onFirstMove && onFirstMove(); }
      cube.showArrow(null);
      cube.highlightLayer(null);
      api.hintText && (api.hintText.hidden = true);
      cube.move(m, 220);
      path = updatePath(path, m);
      if (undo) api.moves = Math.max(0, api.moves - 1); else { history.push(m); api.moves++; }
      onCount && onCount(api.moves);
      vibrate(8);
    },
    undo() { if (history.length) api.doMove(invertMove(history.pop()), { undo: true }); },
    hint() {
      if (won || !path.length) return null;
      api.hints++;
      cube.showArrow(path[0]);
      cube.highlightLayer(path[0]);
      cube.resetView();
      return kidHint(path[0]);
    },
    reset(state, p) {
      cube.stop(); cube.setState(state); cube.showArrow(null); cube.highlightLayer(null);
      path = p.slice(); history = []; won = false; started = false; api.moves = 0; api.hints = 0;
      onCount && onCount(0);
    },
  };
  cube.onSwipe = m => api.doMove(m);
  cube.onMove = (m, state) => {
    if (!won && started && isSolved(state)) { won = true; cube.showArrow(null); onWin && onWin(); }
  };
  return api;
}

function controls(game, hintBox) {
  const hintBtn = h('button', { class: 'btn hint-btn', html: '<span class="bulb">💡</span>' + `<span>${t('lv.hint')}</span>` });
  hintBtn.onclick = () => {
    const r = game.hint();
    if (!r) return;
    hintBox.replaceChildren(h('span', { class: 'hint-sym' }, r.symbol), h('span', {}, r.text));
    hintBox.hidden = false;
  };
  const undoBtn = h('button', { class: 'btn ghost', onclick: () => game.undo(), html: icon('back') + `<span>${t('lv.undo')}</span>` });
  return { hintBtn, undoBtn };
}

// ---------- игра на уровне ----------
function levelGame(root, n) {
  const len = LEVELS[n - 1];
  let scramble = levelScramble(len);
  let start = applyAlg(SOLVED, scramble);
  // для 1–2 ходов перемешивание иногда может совпасть с собранным — перебираем
  while (isSolved(start)) { scramble = levelScramble(len); start = applyAlg(SOLVED, scramble); }

  const stage = h('div', { class: 'play-cube big' });
  const counter = h('span', { class: 'pill' }, t('lv.moves', { n: 0 }));
  const hintBox = h('div', { class: 'hint-box', hidden: true });
  const win = h('div', { class: 'win', hidden: true });

  let game;
  const onWin = () => {
    const s = game.hints === 0 && game.moves <= len ? 3 : (game.hints <= 1 && game.moves <= len * 2 + 2 ? 2 : 1);
    const done = store.get('levels', {});
    done[n] = Math.max(done[n] || 0, s);
    store.set('levels', done);
    confetti(); vibrate([30, 60, 30]);
    hintBox.hidden = true;
    win.replaceChildren(
      h('div', { class: 'win-stars' }, stars(s)),
      h('h2', {}, t('lv.win')),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost', onclick: restart, html: icon('refresh') + `<span>${t('lv.again')}</span>` }),
        LEVELS[n] ? h('a', { class: 'btn primary grow', href: `#/play/level/${n + 1}`, html: `<span>${t('lv.next')}</span>` + icon('next') })
          : h('a', { class: 'btn primary grow', href: '#/play' }, t('lv.all'))));
    win.hidden = false;
  };
  game = playableCube(stage, start, invertAlg(scramble), { onWin, onCount: k => { counter.textContent = t('lv.moves', { n: k }); } });
  game.hintText = hintBox;
  const { hintBtn, undoBtn } = controls(game, hintBox);

  function restart() {
    win.hidden = true; hintBox.hidden = true;
    game.reset(start, invertAlg(scramble));
  }

  root.append(h('section', { class: 'level-page' },
    h('div', { class: 'level-head' },
      h('a', { class: 'btn ghost round', href: '#/play', 'aria-label': t('lv.all'), html: icon('back') }),
      h('div', {}, h('h2', {}, t('lv.level', { n })), h('small', { class: 'muted' }, t('lv.goal', { n: len }))),
      counter),
    stage, hintBox, win,
    h('div', { class: 'row' }, undoBtn, hintBtn,
      h('button', { class: 'btn ghost round', 'aria-label': t('lv.restart'), onclick: restart, html: icon('refresh') })),
  ));
  if (!store.get('swipeSeen')) swipeCoach(stage);

  const keys = keyControl(m => game.doMove(m));
  return () => { window.removeEventListener('keydown', keys); game.cube.dispose(); };
}

function keyControl(fn) {
  const keys = e => {
    if (e.target.closest('input,textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    const f = e.key.toUpperCase();
    if (f.length === 1 && 'UDRLFB'.includes(f)) { e.preventDefault(); fn(f + (e.shiftKey ? "'" : '')); }
  };
  window.addEventListener('keydown', keys);
  return keys;
}

function challengeBanner(challenge) {
  if (!challenge || !challenge.ms) return null;
  return h('div', { class: 'banner', html: icon('trophy') + `<span>${t('play.challenge', { time: fmtTime(challenge.ms) })}</span>` });
}

// ---------- свободная игра ----------
function free(root, challenge) {
  const stage = h('div', { class: 'play-cube big' });
  const clock = h('div', { class: 'clock' }, '0.00');
  const movesEl = h('span', {}, '0');
  const bestEl = h('span', {}, fmtTime(store.get('bestVirtual')));
  const hintBox = h('div', { class: 'hint-box', hidden: true });
  const result = h('div', { class: 'result', hidden: true });
  let seed = null, running = false, t0 = 0, raf = 0;

  function tick() { clock.textContent = fmtTime(performance.now() - t0); raf = requestAnimationFrame(tick); }

  const game = playableCube(stage, SOLVED, [], {
    onFirstMove: () => { if (seed != null) { running = true; t0 = performance.now(); tick(); } },
    onCount: k => { movesEl.textContent = String(k); },
    onWin: () => {
      if (!running) return;
      running = false; cancelAnimationFrame(raf);
      const ms = performance.now() - t0;
      clock.textContent = fmtTime(ms);
      const best = store.get('bestVirtual');
      if (!best || ms < best) { store.set('bestVirtual', ms); bestEl.textContent = fmtTime(ms); }
      confetti();
      let line = t('play.solvedIn', { time: fmtTime(ms) });
      if (challenge && challenge.ms && seed === challenge.seed) {
        line += ' ' + (ms < challenge.ms ? t('play.challengeWin') : t('play.challengeLose', { time: fmtTime(challenge.ms) }));
      }
      const doneSeed = seed;
      result.replaceChildren(h('p', {}, line),
        h('button', { class: 'btn ghost small', onclick: () => shareLink(doneSeed, ms, 'v'), html: icon('share') + `<span>${t('play.share')}</span>` }));
      result.hidden = false;
    },
  });
  game.hintText = hintBox;
  const { hintBtn, undoBtn } = controls(game, hintBox);

  function scramble(s) {
    seed = s;
    const alg = scrambleFor(s);
    running = false; cancelAnimationFrame(raf);
    clock.textContent = '0.00';
    result.hidden = true; hintBox.hidden = true;
    game.reset(applyAlg(SOLVED, alg), invertAlg(parseAlg(alg)));
  }

  root.append(...[
    challengeBanner(challenge),
    h('p', { class: 'muted small center' }, t('lv.freeHint')),
    h('div', { class: 'stats-row' },
      h('div', {}, h('small', {}, t('play.moves')), movesEl),
      clock,
      h('div', {}, h('small', {}, t('play.best')), bestEl)),
    stage, hintBox, result,
    h('div', { class: 'row' }, undoBtn, hintBtn),
    h('div', { class: 'row' },
      h('button', { class: 'btn primary grow', onclick: () => scramble(newSeed()), html: icon('refresh') + `<span>${t('lv.newCube')}</span>` }),
      h('button', { class: 'btn ghost', onclick: () => scramble(todaySeed()), html: icon('calendar') + `<span>${t('play.daily')}</span>` })),
  ].filter(Boolean));
  if (!store.get('swipeSeen')) swipeCoach(stage);

  const keys = keyControl(m => game.doMove(m));
  if (challenge) scramble(challenge.seed); else scramble(newSeed());
  return () => { window.removeEventListener('keydown', keys); cancelAnimationFrame(raf); game.cube.dispose(); };
}

// ---------- таймер для настоящего кубика ----------
function timer(root, challenge) {
  let seed = challenge ? challenge.seed : newSeed();
  let phase = 'idle'; // idle → holding → ready → running
  let holdTimer = null, t0 = 0, raf = 0, lastMs = null;

  const scrText = h('p', { class: 'scramble' });
  const preview = h('div', { class: 'timer-preview' });
  const display = h('div', { class: 'big-time' }, '0.00');
  const label = h('p', { class: 'muted small' }, t('play.hold'));
  const pad = h('div', { class: 'timer-pad' }, display, label);
  const stats = h('div', { class: 'stats' });
  const after = h('div', { class: 'result', hidden: true });

  root.append(...[
    challengeBanner(challenge),
    h('div', { class: 'scramble-box' }, scrText,
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost small', onclick: () => setSeed(newSeed()), html: icon('refresh') + `<span>${t('play.newScramble')}</span>` }),
        h('button', { class: 'btn ghost small', onclick: () => setSeed(todaySeed()), html: icon('calendar') + `<span>${t('play.daily')}</span>` }))),
    h('details', { class: 'preview-box' }, h('summary', {}, t('play.preview')), preview),
    pad, after, stats,
  ].filter(Boolean));

  const cube = new Cube3D(preview);

  function setSeed(s) {
    seed = s;
    const alg = scrambleFor(s);
    scrText.textContent = alg;
    cube.setState(applyAlg(SOLVED, alg));
    after.hidden = true;
  }

  function renderStats() {
    const times = store.get('times', []);
    const best = times.length ? Math.min(...times.map(x => x.ms)) : null;
    stats.replaceChildren(...[
      h('div', { class: 'stat' }, h('small', {}, t('play.best')), h('b', {}, fmtTime(best))),
      h('div', { class: 'stat' }, h('small', {}, t('play.ao5')), h('b', {}, fmtTime(avgOf(times, 5)))),
      h('div', { class: 'stat' }, h('small', {}, t('play.ao12')), h('b', {}, fmtTime(avgOf(times, 12)))),
      h('div', { class: 'stat' }, h('small', {}, t('play.count')), h('b', {}, String(times.length))),
      h('div', { class: 'history' }, times.slice(-12).reverse().map(x => h('span', {}, fmtTime(x.ms)))),
      times.length ? h('button', { class: 'btn ghost small', onclick: () => { store.set('times', []); renderStats(); } }, t('play.reset')) : null,
    ].filter(Boolean));
  }

  function tick() { display.textContent = fmtTime(performance.now() - t0); raf = requestAnimationFrame(tick); }

  function press() {
    if (phase === 'running') {
      cancelAnimationFrame(raf);
      lastMs = performance.now() - t0;
      display.textContent = fmtTime(lastMs);
      pad.className = 'timer-pad';
      label.textContent = t('play.hold');
      const times = store.get('times', []);
      times.push({ ms: lastMs, s: seed, d: Date.now() });
      store.set('times', times.slice(-200));
      renderStats();
      vibrate(20);
      let line = t('play.solvedIn', { time: fmtTime(lastMs) });
      if (challenge && challenge.ms && seed === challenge.seed) {
        line += ' ' + (lastMs < challenge.ms ? t('play.challengeWin') : t('play.challengeLose', { time: fmtTime(challenge.ms) }));
        if (lastMs < challenge.ms) confetti();
      }
      const doneSeed = seed, doneMs = lastMs;
      setSeed(newSeed());
      after.replaceChildren(h('p', {}, line),
        h('button', { class: 'btn ghost small', onclick: () => shareLink(doneSeed, doneMs, 't'), html: icon('share') + `<span>${t('play.share')}</span>` }));
      after.hidden = false;
      phase = 'cooldown';
      setTimeout(() => { if (phase === 'cooldown') phase = 'idle'; }, 400);
      return;
    }
    if (phase !== 'idle') return;
    phase = 'holding';
    pad.className = 'timer-pad holding';
    holdTimer = setTimeout(() => {
      phase = 'ready';
      pad.className = 'timer-pad ready';
      label.textContent = t('play.ready');
      display.textContent = '0.00';
      vibrate(10);
    }, 450);
  }

  function release() {
    if (phase === 'holding') { clearTimeout(holdTimer); phase = 'idle'; pad.className = 'timer-pad'; return; }
    if (phase === 'ready') {
      phase = 'running';
      pad.className = 'timer-pad running';
      label.textContent = t('play.tapStop');
      t0 = performance.now();
      tick();
    }
  }

  pad.addEventListener('pointerdown', e => { e.preventDefault(); press(); });
  pad.addEventListener('pointerup', release);
  pad.addEventListener('pointercancel', release);
  const kd = e => { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) press(); } };
  const ku = e => { if (e.code === 'Space') { e.preventDefault(); release(); } };
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);

  setSeed(seed);
  renderStats();
  return () => {
    window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
    cancelAnimationFrame(raf); clearTimeout(holdTimer); cube.dispose();
  };
}
