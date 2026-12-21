import { h, icon } from '../ui.js';
import { t, lang } from '../i18n.js';
import { Cube3D, YELLOW_TOP } from '../cube3d.js';
import { LESSONS } from '../lessons.js';
import { SOLVED, applyAlg, invertAlg, parseAlg } from '../cube-model.js';
import { store } from '../store.js';
import { kidHint } from '../hints.js';

const L = obj => obj[lang] || obj.ru;

export function renderLearn(root, params) {
  const n = params[0] != null ? parseInt(params[0], 10) : NaN;
  if (isNaN(n) || !LESSONS[n]) return list(root);
  return lesson(root, n);
}

function list(root) {
  const done = store.get('lessonsDone', {});
  root.append(h('section', { class: 'learn-list' },
    h('h2', {}, t('learn.title')),
    LESSONS.map((ls, i) => h('a', { class: 'card lesson' + (done[ls.id] ? ' is-done' : ''), href: `#/learn/${i}` },
      h('div', { class: 'num' }, done[ls.id] ? '✓' : String(i + 1)),
      h('div', {}, h('small', { class: 'muted' }, t('learn.lesson', { n: i + 1 })), h('h3', {}, L(ls.title))),
      h('div', { class: 'card-go', html: icon('next') }))),
  ));
  return () => {};
}

function lesson(root, n) {
  const ls = LESSONS[n];
  const done = store.get('lessonsDone', {});
  done[ls.id] = true;
  store.set('lessonsDone', done);

  const stage = h('div', { class: 'lesson-cube' });
  const algView = h('div', { class: 'chips alg' });
  const caption = h('p', { class: 'kid-caption' });
  let cube, playing = false, token = 0;

  async function demo(alg) {
    const moves = parseAlg(alg);
    const my = ++token;
    cube.stop();
    cube.showArrow(null);
    cube.setState(applyAlg(SOLVED, invertAlg(moves)));
    algView.replaceChildren(...moves.map(m => h('span', { class: 'chip' }, m)));
    playing = true;
    await new Promise(r => setTimeout(r, 900));
    for (let k = 0; k < moves.length; k++) {
      if (my !== token) return;
      const chips = algView.children;
      [...chips].forEach((c, j) => { c.classList.toggle('now', j === k); c.classList.toggle('done', j < k); });
      cube.showArrow(moves[k]);
      caption.textContent = kidHint(moves[k]).text;
      await new Promise(r => setTimeout(r, 380));
      if (my !== token) return;
      cube.showArrow(null);
      await cube.move(moves[k], 380);
    }
    [...algView.children].forEach(c => { c.classList.remove('now'); c.classList.add('done'); });
    cube.resetView();
    caption.textContent = '';
    playing = false;
  }

  const body = h('div', { class: 'lesson-text' }, L(ls.text).map(p => h('p', {}, p)));
  let controls;
  if (ls.moves) {
    controls = h('div', {},
      h('p', { class: 'muted small' }, t('learn.tryMoves')),
      h('div', { class: 'chips wrap' }, ls.moves.map(m => h('button', {
        class: 'chip big', onclick: async () => {
          token++;
          cube.showArrow(m);
          caption.textContent = kidHint(m).text;
          await new Promise(r => setTimeout(r, 450));
          cube.showArrow(null);
          await cube.move(m, 420);
        },
      }, m))),
    );
  } else {
    controls = h('div', { class: 'demos' }, ls.demos.map(d => h('button', {
      class: 'btn ghost demo', onclick: () => demo(d.alg), html: icon('auto') + `<span>${L(d.name)}</span>`,
    })));
  }

  root.append(h('section', { class: 'lesson-page' },
    h('a', { class: 'back-link', href: '#/learn', html: icon('back') + `<span>${t('learn.title')}</span>` }),
    h('small', { class: 'muted' }, t('learn.lesson', { n: n + 1 })),
    h('h2', {}, L(ls.title)),
    stage,
    caption,
    algView,
    controls,
    body,
    h('div', { class: 'row' },
      n > 0 ? h('a', { class: 'btn ghost round', href: `#/learn/${n - 1}`, html: icon('back') }) : null,
      n < LESSONS.length - 1
        ? h('a', { class: 'btn primary grow', href: `#/learn/${n + 1}`, html: `<span>${t('learn.next')}</span>` + icon('next') })
        : h('a', { class: 'btn primary grow', href: '#/play', html: `<span>${t('learn.practice')}</span>` + icon('next') }),
    ),
  ));

  cube = new Cube3D(stage, { colorMap: ls.view === 'yellowTop' ? YELLOW_TOP : null });
  if (ls.demos) setTimeout(() => { if (!playing) demo(ls.demos[0].alg); }, 500);
  return () => { token++; cube.dispose(); };
}
