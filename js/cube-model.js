// Модель кубика 3×3: развёртка в формате Коцембы (URFDLB, 54 наклейки),
// геометрия наклеек, ходы, проверка собираемости, скрамблы.

export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
export const SOLVED = FACES.map(f => f.repeat(9)).join('');

// Стандартная западная схема: белый верх, зелёный фронт.
export const FACE_COLORS = {
  U: '#f4f4f0', // белый
  R: '#d7263d', // красный
  F: '#18b04b', // зелёный
  D: '#ffd23f', // жёлтый
  L: '#ff7b1c', // оранжевый
  B: '#1f6feb', // синий
};

// Позиция (x,y,z ∈ {-1,0,1}) и нормаль для каждой из 54 наклеек.
// x — вправо, y — вверх, z — на зрителя (фронт).
function faceletGeometry(face, r, c) {
  switch (face) {
    case 'U': return { p: [c - 1, 1, r - 1], n: [0, 1, 0] };
    case 'R': return { p: [1, 1 - r, 1 - c], n: [1, 0, 0] };
    case 'F': return { p: [c - 1, 1 - r, 1], n: [0, 0, 1] };
    case 'D': return { p: [c - 1, -1, 1 - r], n: [0, -1, 0] };
    case 'L': return { p: [-1, 1 - r, c - 1], n: [-1, 0, 0] };
    case 'B': return { p: [1 - c, 1 - r, -1], n: [0, 0, -1] };
  }
}

export const FACELETS = [];
FACES.forEach((f, fi) => {
  for (let i = 0; i < 9; i++) {
    const g = faceletGeometry(f, Math.floor(i / 3), i % 3);
    FACELETS.push({ index: fi * 9 + i, face: f, ...g });
  }
});

const key = (p, n) => p.join(',') + '|' + n.join(',');
const FACELET_BY_KEY = new Map(FACELETS.map(f => [key(f.p, f.n), f.index]));

// Ось и знак угла (в четвертях оборота) для поворота грани по часовой,
// если смотреть на эту грань. Угол — вокруг оси по правилу правой руки.
export const MOVE_DEF = {
  U: { axis: 1, layer: 1, sign: -1 },
  D: { axis: 1, layer: -1, sign: 1 },
  R: { axis: 0, layer: 1, sign: -1 },
  L: { axis: 0, layer: -1, sign: 1 },
  F: { axis: 2, layer: 1, sign: -1 },
  B: { axis: 2, layer: -1, sign: 1 },
  // средние слои (для поворотов пальцем): M как L, E как D, S как F
  M: { axis: 0, layer: 0, sign: 1 },
  E: { axis: 1, layer: 0, sign: 1 },
  S: { axis: 2, layer: 0, sign: -1 },
};

// Ход по оси, слою и направлению поворота (+1 — против часовой вокруг оси, правило правой руки).
export function moveFromRotation(axis, layer, rot) {
  const face = Object.keys(MOVE_DEF).find(f => MOVE_DEF[f].axis === axis && MOVE_DEF[f].layer === layer);
  const turns = rot * MOVE_DEF[face].sign;
  return turns === 1 ? face : face + "'";
}

const qturns = m => { const { turns } = parseMove(m); return ((turns % 4) + 4) % 4; };
const fromTurns = (f, q) => (q === 1 ? f : q === 2 ? f + '2' : f + "'");

// Путь к сборке после хода игрока: если ход совпал с подсказкой — убираем её,
// иначе добавляем обратный ход в начало (с объединением ходов одной грани).
export function updatePath(path, move) {
  const out = path.slice();
  const inv = invertMove(move);
  if (out.length && out[0][0] === inv[0]) {
    const q = (qturns(out[0]) + qturns(inv)) % 4;
    if (q === 0) out.shift(); else out[0] = fromTurns(inv[0], q);
  } else {
    out.unshift(inv);
  }
  return out;
}

// Поворот целочисленного вектора на k четвертей вокруг оси (правило правой руки).
export function rotateVec(v, axis, k) {
  k = ((k % 4) + 4) % 4;
  let [x, y, z] = v;
  for (let i = 0; i < k; i++) {
    if (axis === 0) [y, z] = [-z, y];
    else if (axis === 1) [z, x] = [-x, z];
    else [x, y] = [-y, x];
  }
  return [x + 0, y + 0, z + 0]; // убираем -0
}

export function parseMove(m) {
  const face = m[0];
  const mod = m.slice(1);
  const turns = mod === "'" ? -1 : mod === '2' ? 2 : 1;
  return { face, turns };
}

export function parseAlg(alg) {
  return alg.trim().split(/\s+/).filter(Boolean);
}

// Применить один ход к строке состояния.
export function applyMove(state, move) {
  const { face, turns } = parseMove(move);
  const d = MOVE_DEF[face];
  const k = d.sign * turns;
  const out = state.split('');
  for (const f of FACELETS) {
    if (f.p[d.axis] !== d.layer) continue;
    const p2 = rotateVec(f.p, d.axis, k);
    const n2 = rotateVec(f.n, d.axis, k);
    out[FACELET_BY_KEY.get(key(p2, n2))] = state[f.index];
  }
  return out.join('');
}

export function applyAlg(state, alg) {
  const moves = Array.isArray(alg) ? alg : parseAlg(alg);
  return moves.reduce(applyMove, state);
}

export function invertMove(m) {
  const { face, turns } = parseMove(m);
  return turns === 2 ? face + '2' : turns === 1 ? face + "'" : face;
}

export function invertAlg(alg) {
  const moves = Array.isArray(alg) ? alg : parseAlg(alg);
  return moves.slice().reverse().map(invertMove);
}

export const isSolved = s => FACES.every((f, i) => {
  const face = s.slice(i * 9, i * 9 + 9);
  return face.split('').every(ch => ch === face[4]);
});

// ---------- Проверка, что состояние собираемо ----------
const CORNER_FACELETS = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const CORNER_COLORS = [
  'URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB',
];
const EDGE_FACELETS = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
const EDGE_COLORS = [
  'UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR',
];

function parity(perm) {
  let p = 0;
  for (let i = 0; i < perm.length; i++)
    for (let j = i + 1; j < perm.length; j++) if (perm[i] > perm[j]) p ^= 1;
  return p;
}

// Возвращает { ok: true } или { ok: false, error: 'код ошибки' }.
export function validateState(s) {
  if (!/^[URFDLB]{54}$/.test(s)) return { ok: false, error: 'format' };
  for (const f of FACES) {
    if (s.split('').filter(c => c === f).length !== 9) return { ok: false, error: 'count' };
  }
  for (let i = 0; i < 6; i++) if (s[i * 9 + 4] !== FACES[i]) return { ok: false, error: 'centers' };

  const cp = [], co = [];
  for (let i = 0; i < 8; i++) {
    const c = CORNER_FACELETS[i].map(x => s[x]);
    const ori = c.findIndex(ch => ch === 'U' || ch === 'D');
    if (ori < 0) return { ok: false, error: 'corner' };
    const c1 = c[(ori + 1) % 3], c2 = c[(ori + 2) % 3];
    const j = CORNER_COLORS.findIndex(cc => cc[0] === c[ori] && cc[1] === c1 && cc[2] === c2);
    if (j < 0) return { ok: false, error: 'corner' };
    cp.push(j); co.push(ori);
  }
  const ep = [], eo = [];
  for (let i = 0; i < 12; i++) {
    const [a, b] = EDGE_FACELETS[i].map(x => s[x]);
    let j = EDGE_COLORS.findIndex(e => e[0] === a && e[1] === b);
    let flip = 0;
    if (j < 0) { j = EDGE_COLORS.findIndex(e => e[0] === b && e[1] === a); flip = 1; }
    if (j < 0) return { ok: false, error: 'edge' };
    ep.push(j); eo.push(flip);
  }
  if (new Set(cp).size !== 8) return { ok: false, error: 'corner' };
  if (new Set(ep).size !== 12) return { ok: false, error: 'edge' };
  if (co.reduce((a, b) => a + b, 0) % 3 !== 0) return { ok: false, error: 'twist' };
  if (eo.reduce((a, b) => a + b, 0) % 2 !== 0) return { ok: false, error: 'flip' };
  if (parity(cp) !== parity(ep)) return { ok: false, error: 'parity' };
  return { ok: true };
}

// ---------- Скрамблы ----------
export function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const AXIS_OF = { U: 1, D: 1, R: 0, L: 0, F: 2, B: 2, M: 0, E: 1, S: 2 };
export function randomScramble(length = 22, rng = Math.random) {
  const out = [];
  let last = null, prevAxisFaces = [];
  while (out.length < length) {
    const f = FACES[Math.floor(rng() * 6)];
    if (f === last) continue;
    // запрет «U D U»: на одной оси подряд не больше двух разных граней
    if (last && AXIS_OF[f] === AXIS_OF[last] && prevAxisFaces.includes(f)) continue;
    if (last && AXIS_OF[f] === AXIS_OF[last]) prevAxisFaces.push(f); else prevAxisFaces = [f];
    const mod = ['', "'", '2'][Math.floor(rng() * 3)];
    out.push(f + mod);
    last = f;
  }
  return out.join(' ');
}

export function todaySeed(date = new Date()) {
  const d = date.toISOString().slice(0, 10);
  return hashString('kubik-' + d);
}

// Короткое перемешивание для детских уровней: без отмены предыдущего хода
// и без двух ходов одной гранью подряд. Только внешние грани.
export function levelScramble(n, rng = Math.random) {
  const out = [];
  let last = null;
  while (out.length < n) {
    const f = FACES[Math.floor(rng() * 6)];
    if (f === last) continue;
    if (last && AXIS_OF[f] === AXIS_OF[last] && out.length >= 2 && AXIS_OF[out[out.length - 2][0]] === AXIS_OF[f]) continue;
    out.push(f + (rng() < 0.5 ? '' : "'"));
    last = f;
  }
  return out;
}
