import { h, icon } from './ui.js';
import { t, LANGS, lang, setLang } from './i18n.js';
import { renderHome } from './views/home.js';
import { renderScan } from './views/scan.js';
import { renderSolve } from './views/solve.js';
import { renderLearn } from './views/learn.js';
import { renderPlay } from './views/play.js';

const ROUTES = { home: renderHome, scan: renderScan, solve: renderSolve, learn: renderLearn, play: renderPlay };
const NAV = [['home', 'home'], ['scan', 'scan'], ['learn', 'learn'], ['play', 'play']];

const app = document.getElementById('app');
let cleanup = () => {};

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  const query = Object.fromEntries(new URLSearchParams(qs));
  return { name: ROUTES[parts[0]] ? parts[0] : 'home', params: parts.slice(1), query };
}

function shell() {
  const langSel = h('div', { class: 'lang' }, LANGS.map(l => h('button', {
    class: l.code === lang ? 'on' : '',
    onclick: () => { setLang(l.code); shell(); route(); },
  }, l.label)));
  const header = h('header', { class: 'top' },
    h('a', { class: 'logo', href: '#/home' },
      h('span', { class: 'logo-mark', 'aria-hidden': 'true' }, Array.from({ length: 9 }, () => h('i'))),
      h('span', {}, 'KUBIK')),
    langSel);
  const main = h('main', { id: 'view' });
  const nav = h('nav', { class: 'tabbar' }, NAV.map(([name, ic]) =>
    h('a', { href: '#/' + name, 'data-route': name, html: icon(ic) + `<span>${t('nav.' + name)}</span>` })));
  app.replaceChildren(header, main, nav);
}

function route() {
  const { name, params, query } = parseHash();
  cleanup();
  const view = document.getElementById('view');
  view.replaceChildren();
  view.className = 'view view-' + name;
  document.querySelectorAll('.tabbar a').forEach(a => {
    const r = a.dataset.route;
    a.classList.toggle('on', r === name || (r === 'scan' && name === 'solve'));
  });
  window.scrollTo(0, 0);
  try {
    cleanup = ROUTES[name](view, params, query) || (() => {});
  } catch (e) {
    console.error(e);
    view.append(h('p', { class: 'msg err' }, String(e.message || e)));
    cleanup = () => {};
  }
}

window.addEventListener('hashchange', route);
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  window.__installPrompt = e;
  window.dispatchEvent(new Event('kubik:installable'));
});

shell();
route();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
