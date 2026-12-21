// Фоновый поток: алгоритм Коцембы (cube.js). Не блокирует интерфейс.
importScripts('../vendor/cube.js', '../vendor/solve.js');

let ready = false;
function init() {
  if (!ready) { Cube.initSolver(); ready = true; }
}

self.onmessage = e => {
  const { id, type, state } = e.data;
  try {
    if (type === 'init') { init(); self.postMessage({ id, type: 'ready' }); return; }
    if (type === 'solve') {
      init();
      const t0 = Date.now();
      const solution = Cube.fromString(state).solve();
      self.postMessage({ id, type: 'solution', solution, ms: Date.now() - t0 });
    }
  } catch (err) {
    self.postMessage({ id, type: 'error', error: String(err && err.message || err) });
  }
};
