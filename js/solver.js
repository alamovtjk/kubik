// Обёртка над фоновым потоком решателя.
let worker = null, seq = 0;
const pending = new Map();
let readyPromise = null;

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./solver-worker.js', import.meta.url));
  worker.onmessage = e => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    if (e.data.type === 'error') p.reject(new Error(e.data.error));
    else p.resolve(e.data);
  };
  return worker;
}

function call(msg) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, ...msg });
  });
}

// Таблицы считаются 2–8 секунд, поэтому запускаем заранее, в фоне.
export function warmUp() {
  if (!readyPromise) readyPromise = call({ type: 'init' });
  return readyPromise;
}

export async function solve(state) {
  await warmUp();
  const r = await call({ type: 'solve', state });
  return r.solution.trim();
}
