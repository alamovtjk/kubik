// Камера и распознавание цветов. Всё считается на устройстве.
import { FACES } from './cube-model.js';

export const GRID_FRACTION = 0.72; // доля короткой стороны кадра под сетку 3×3

export class Camera {
  constructor(video) {
    this.video = video;
    this.stream = null;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no-camera');
    const tries = [
      { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false },
      { video: true, audio: false },
    ];
    let err;
    for (const c of tries) {
      try { this.stream = await navigator.mediaDevices.getUserMedia(c); break; } catch (e) { err = e; }
    }
    if (!this.stream) throw err || new Error('no-camera');
    this.video.srcObject = this.stream;
    this.video.setAttribute('playsinline', '');
    this.video.muted = true;
    await this.video.play();
    const track = this.stream.getVideoTracks()[0];
    const settings = track.getSettings ? track.getSettings() : {};
    this.isFront = settings.facingMode === 'user' || (!settings.facingMode && !/Mobi|Android|iPhone/.test(navigator.userAgent));
    this.video.classList.toggle('mirror', !!this.isFront);
  }

  stop() {
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null;
  }

  // Средний цвет центральной части каждой из 9 клеток.
  // Сетка всегда симметрична, поэтому зеркальный показ превью её не меняет,
  // а берём мы «честный» кадр, каким его видит камера.
  sample() {
    const v = this.video;
    const vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) return null;
    const side = Math.min(vw, vh) * GRID_FRACTION;
    const x0 = (vw - side) / 2, y0 = (vh - side) / 2;
    const S = 150; // уменьшаем для скорости
    this.canvas.width = S; this.canvas.height = S;
    this.ctx.drawImage(v, x0, y0, side, side, 0, 0, S, S);
    const data = this.ctx.getImageData(0, 0, S, S).data;
    const cell = S / 3;
    const out = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      let col = c;
      // фронтальная камера: картинка на экране зеркальная, кадр — нет.
      // Пользователь видит сетку зеркально, а грань смотрит на камеру —
      // реальная раскладка совпадает с кадром, ничего не переворачиваем.
      const px = [];
      const pad = cell * 0.3;
      for (let y = Math.floor(r * cell + pad); y < (r + 1) * cell - pad; y += 2) {
        for (let x = Math.floor(col * cell + pad); x < (col + 1) * cell - pad; x += 2) {
          const i = (y * S + x) * 4;
          px.push([data[i], data[i + 1], data[i + 2]]);
        }
      }
      out.push(robustMean(px));
    }
    return out;
  }
}

// Среднее без 20% самых ярких и самых тёмных (блики и тени).
function robustMean(px) {
  px.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
  const cut = Math.floor(px.length * 0.2);
  const mid = px.slice(cut, px.length - cut);
  const s = [0, 0, 0];
  for (const p of mid) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; }
  return s.map(v => v / Math.max(1, mid.length));
}

// ---------- Цветовая математика ----------
function srgbToLinear(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
export function rgbToLab([r, g, b]) {
  const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b);
  let X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  let Y = (R * 0.2126 + G * 0.7152 + B * 0.0722);
  let Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  X = f(X); Y = f(Y); Z = f(Z);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}

function rgbToHsv([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, max ? d / max : 0, max];
}

// Быстрая догадка без калибровки — для живой подсветки сетки.
export function guessColor(rgb) {
  const [h, s, v] = rgbToHsv(rgb);
  if (s < 0.22 && v > 0.45) return 'U';
  if (h < 12 || h >= 335) return 'R';
  if (h < 38) return 'L';
  if (h < 72) return 'D';
  if (h < 170) return 'F';
  if (h < 265) return 'B';
  return 'R';
}

function dist(a, b) {
  const dl = (a[0] - b[0]) * 0.5; // яркость менее важна — тени
  return Math.hypot(dl, a[1] - b[1], a[2] - b[2]);
}

// samples: { U: [9 rgb], R: [...], ... } в порядке Коцембы для каждой грани.
// Центр каждой грани — первый эталон её цвета. Распределяем 54 наклейки
// жадно по возрастанию расстояния (ровно 9 на цвет), затем уточняем эталоны
// по среднему каждой группы и распределяем снова (k-средних с ограничением).
function assign(labs, refs) {
  const cand = [];
  labs.forEach((lab, idx) => {
    if (idx % 9 === 4) return;
    for (const g of FACES) cand.push([dist(lab, refs[g]), idx, g]);
  });
  cand.sort((a, b) => a[0] - b[0]);
  const result = new Array(54).fill(null);
  const count = Object.fromEntries(FACES.map(f => [f, 1]));
  FACES.forEach((f, fi) => { result[fi * 9 + 4] = f; });
  for (const [, idx, g] of cand) {
    if (result[idx] || count[g] >= 9) continue;
    result[idx] = g; count[g]++;
  }
  return result;
}

export function classify(samples) {
  const labs = [];
  FACES.forEach(f => samples[f].forEach(rgb => labs.push(rgbToLab(rgb))));
  let refs = {};
  FACES.forEach((f, fi) => { refs[f] = labs[fi * 9 + 4]; });
  let result = assign(labs, refs);
  for (let it = 0; it < 4; it++) {
    const sum = Object.fromEntries(FACES.map(f => [f, [0, 0, 0, 0]]));
    result.forEach((g, i) => { const a = sum[g]; a[0] += labs[i][0]; a[1] += labs[i][1]; a[2] += labs[i][2]; a[3]++; });
    refs = Object.fromEntries(FACES.map(f => [f, sum[f].slice(0, 3).map(v => v / sum[f][3])]));
    const next = assign(labs, refs);
    if (next.join('') === result.join('')) break;
    result = next;
  }
  return result.join('');
}

// Насколько два центра похожи — чтобы поймать «одну грань сняли дважды».
export function centersTooClose(rgbA, rgbB) {
  return dist(rgbToLab(rgbA), rgbToLab(rgbB)) < 12;
}
