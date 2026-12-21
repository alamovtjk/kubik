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

  const card = (href, ic, title, text, accent) => h('a', { class: `card feature ${accent}`, href },
    h('div', { class: 'card-ic', html: icon(ic) }),
    h('div', {}, h('h3', {}, title), h('p', {}, text)),
    h('div', { class: 'card-go', html: icon('next') }));

  root.append(...[
    h('section', { class: 'hero' },
      stage,
      h('h1', { class: 'hero-title' }, t('home.hello')),
      h('p', { class: 'hero-sub' }, t('app.tagline')),
    ),
    h('section', { class: 'cards' },
      card('#/scan', 'scan', t('home.scanTitle'), t('home.scanText'), 'a-green'),
      card('#/learn', 'learn', t('home.learnTitle'), t('home.learnText'), 'a-blue'),
      card('#/play', 'play', t('home.playTitle'), t('home.playText'), 'a-orange'),
    ),
    h('div', { class: 'home-links' },
      h('a', { class: 'btn ghost small', href: '#/scan/manual', html: icon('grid') + `<span>${t('home.manual')}</span>` }),
      installBtn,
    ),
    isIOS && !standalone ? h('p', { class: 'hint center' }, t('home.iosInstall')) : null,
  ].filter(Boolean));

  const cube = new Cube3D(stage, { interactive: true, autoView: false });
  // «живой» кубик: перемешивается и собирается обратно
  let alive = true;
  const loop = async () => {
    await new Promise(r => setTimeout(r, 900));
    while (alive) {
      const seq = [];
      let last = '';
      for (let i = 0; i < 7; i++) {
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
