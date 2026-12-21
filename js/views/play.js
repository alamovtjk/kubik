import { h, icon, toast, fmtTime, confetti, vibrate } from '../ui.js';
import { t } from '../i18n.js';
import { Cube3D } from '../cube3d.js';
import { SOLVED, applyAlg, isSolved, randomScramble, mulberry32, todaySeed } from '../cube-model.js';
import { store } from '../store.js';

const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
const scrambleFor = seed => randomScramble(22, mulberry32(seed));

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
  const challenge = query.c ? { seed: Number(query.c) >>> 0, ms: Number(query.t) || null } : null;
  let mode = query.m === 't' ? 'timer' : (store.get('playMode') || 'virtual');
  let cleanup = () => {};

  const tabs = h('div', { class: 'tabs' },
    h('button', { 'data-m': 'virtual' }, t('play.virtual')),
    h('button', { 'data-m': 'timer' }, t('play.timer')));
  const body = h('div');
  root.append(h('section', { class: 'play' }, tabs, body));

  const select = m => {
    mode = m; store.set('playMode', m);
    [...tabs.children].forEach(b => b.classList.toggle('on', b.dataset.m === m));
    cleanup(); body.innerHTML = '';
    cleanup = (m === 'virtual' ? virtual : timer)(body, challenge) || (() => {});
  };
  [...tabs.children].forEach(b => b.onclick = () => select(b.dataset.m));
  select(mode);
  return () => cleanup();
}

function challengeBanner(challenge) {
  if (!challenge || !challenge.ms) return null;
  return h('div', { class: 'banner', html: icon('trophy') + `<span>${t('play.challenge', { time: fmtTime(challenge.ms) })}</span>` });
}

// ---------- Виртуальный кубик ----------
function virtual(root, challenge) {
  const stage = h('div', { class: 'play-cube' });
  const clock = h('div', { class: 'clock' }, '0.00');
  const movesEl = h('span', {}, '0');
  const bestEl = h('span', {}, fmtTime(store.get('bestVirtual')));
  const result = h('div', { class: 'result', hidden: true });
  let seed = challenge ? challenge.seed : null;
  let running = false, t0 = 0, raf = 0, count = 0, armed = false;

  const pad = h('div', { class: 'pad' }, ['U', 'D', 'R', 'L', 'F', 'B'].flatMap(f => [f, f + "'"]).map(m =>
    h('button', { class: 'pad-btn', onclick: () => turn(m) }, m)));

  root.append(...[
    challengeBanner(challenge),
    h('div', { class: 'stats-row' },
      h('div', {}, h('small', {}, t('play.moves')), movesEl),
      clock,
      h('div', {}, h('small', {}, t('play.best')), bestEl)),
    stage, result, pad,
    h('div', { class: 'row' },
      h('button', { class: 'btn primary grow', onclick: () => scramble(newSeed()), html: icon('refresh') + `<span>${t('play.scramble')}</span>` }),
      h('button', { class: 'btn ghost', onclick: () => scramble(todaySeed()), html: icon('calendar') + `<span>${t('play.daily')}</span>` })),
    h('p', { class: 'hint center desktop-only' }, t('play.keys')),
  ].filter(Boolean));

  const cube = new Cube3D(stage, { autoView: false });

  function tick() { clock.textContent = fmtTime(performance.now() - t0); raf = requestAnimationFrame(tick); }

  function scramble(s) {
    seed = s;
    cube.stop();
    cube.setState(applyAlg(SOLVED, scrambleFor(s)));
    running = false; armed = true; count = 0;
    cancelAnimationFrame(raf);
    clock.textContent = '0.00'; movesEl.textContent = '0';
    result.hidden = true;
  }

  function turn(m) {
    if (armed && !running) { running = true; t0 = performance.now(); tick(); }
    vibrate(6);
    cube.move(m, 170);
  }

  cube.onMove = (m, state) => {
    if (!running) return;
    count++; movesEl.textContent = String(count);
    if (isSolved(state)) {
      running = false; armed = false;
      cancelAnimationFrame(raf);
      const ms = performance.now() - t0;
      clock.textContent = fmtTime(ms);
      const best = store.get('bestVirtual');
      if (!best || ms < best) { store.set('bestVirtual', ms); bestEl.textContent = fmtTime(ms); }
      confetti();
      let line = t('play.solvedIn', { time: fmtTime(ms) });
      if (challenge && challenge.ms && seed === challenge.seed) {
        line += ' ' + (ms < challenge.ms ? t('play.challengeWin') : t('play.challengeLose', { time: fmtTime(challenge.ms) }));
      }
      result.replaceChildren(h('p', {}, line),
        h('button', { class: 'btn ghost small', onclick: () => shareLink(seed, ms, 'v'), html: icon('share') + `<span>${t('play.share')}</span>` }));
      result.hidden = false;
    }
  };

  const keys = e => {
    if (e.target.closest('input,textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    const f = e.key.toUpperCase();
    if ('UDRLFB'.includes(f) && f.length === 1) { e.preventDefault(); turn(f + (e.shiftKey ? "'" : '')); }
  };
  window.addEventListener('keydown', keys);

  if (seed != null) scramble(seed);
  return () => { window.removeEventListener('keydown', keys); cancelAnimationFrame(raf); cube.dispose(); };
}

// ---------- Таймер для настоящего кубика ----------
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

  const cube = new Cube3D(preview, { autoView: false });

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
      phase = 'idle';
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
      const doneSeed = seed;
      after.replaceChildren(h('p', {}, line),
        h('button', { class: 'btn ghost small', onclick: () => shareLink(doneSeed, lastMs, 't'), html: icon('share') + `<span>${t('play.share')}</span>` }));
      after.hidden = false;
      setSeed(newSeed());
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
