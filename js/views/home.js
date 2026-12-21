import { h, icon } from '../ui.js';
import { t } from '../i18n.js';
import { Cube3D } from '../cube3d.js';
import { FACES, invertAlg } from '../cube-model.js';

export function renderHome(root) {
  const stage = h('div', { class: 'hero-cube' });
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  const installBtn = h('button', {
    class: 'btn ghost small',
    hidden: !window.__installPrompt,
    onclick: async () => {
      const p = window.__installPrompt;
      if (!p) return;
      p.prompt();
      await p.userChoice.catch(() => {});
      window.__installPrompt = null;
      installBtn.hidden = true;
    },
    html: icon('download') + `<span>${t('home.install')}</span>`,
  });
  window.addEventListener('kubik:installable', () => { installBtn.hidden = false; }, { once: true });

  const big = (href, ic, title, text, cls) => h('a', { class: `big-btn ${cls}`, href },
    h('span', { class: 'big-ic', html: icon(ic) }),
    h('span', { class: 'big-txt' }, h('b', {}, title), h('small', {}, text)),
    h('span', { class: 'big-go', html: icon('next') }));

  root.append(...[
    h('section', { class: 'hero' },
      stage,
      h('h1', { class: 'hero-title' }, t('home.hello')),
    ),
    h('section', { class: 'big-list' },
      big('#/play', 'play', t('home.play'), t('home.playSub'), 'c-play'),
      big('#/scan', 'camera', t('home.myCube'), t('home.myCubeSub'), 'c-scan'),
      big('#/learn', 'learn', t('home.learn'), t('home.learnSub'), 'c-learn'),
    ),
    h('div', { class: 'home-links' }, installBtn),
    isIOS && !standalone ? h('p', { class: 'hint center' }, t('home.iosInstall')) : null,
  ].filter(Boolean));

  const cube = new Cube3D(stage, { interactive: true });
  let alive = true;
  const loop = async () => {
    await new Promise(r => setTimeout(r, 900));
    while (alive) {
      const seq = [];
      let last = '';
      for (let i = 0; i < 6; i++) {
        let f;
        do { f = FACES[Math.floor(Math.random() * 6)]; } while (f === last);
        last = f;
        seq.push(f + (Math.random() < 0.5 ? '' : "'"));
      }
      await cube.moves(seq, 260, 40);
      if (!alive) break;
      await new Promise(r => setTimeout(r, 700));
      await cube.moves(invertAlg(seq), 200, 20);
      if (!alive) break;
      await new Promise(r => setTimeout(r, 1800));
    }
  };
  loop();
  return () => { alive = false; cube.dispose(); };
}
