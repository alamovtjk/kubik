// Подсказки «для ребёнка»: какой ряд и куда двигать, без букв.
import { t } from './i18n.js';
import { Cube3D } from './cube3d.js';

const SYM = { left: '←', right: '→', up: '↑', down: '↓', cw: '↻', ccw: '↺' };

export function kidHint(move) {
  const g = Cube3D.hintGeometry(move);
  let part, dir;
  if (g.kind === 'ring') {
    dir = g.rot < 0 ? 'cw' : 'ccw';
    part = t('kid.front');
  } else if (g.n[2] === 1 && g.axis === 1) {
    part = t(['kid.row.bottom', 'kid.row.mid', 'kid.row.top'][g.layer + 1]);
    dir = g.dir[0] > 0 ? 'right' : 'left';
  } else if (g.n[2] === 1 && g.axis === 0) {
    part = t(['kid.col.left', 'kid.col.mid', 'kid.col.right'][g.layer + 1]);
    dir = g.dir[1] > 0 ? 'up' : 'down';
  } else {
    part = t(['kid.top.back', 'kid.top.mid', 'kid.top.front'][g.layer + 1]);
    dir = g.dir[0] > 0 ? 'right' : 'left';
  }
  const text = t('kid.do', { part, dir: t('kid.dir.' + dir) }) + (g.half ? ' ' + t('kid.twice') : '');
  return { text, symbol: g.half ? SYM[dir] + SYM[dir] : SYM[dir] };
}
