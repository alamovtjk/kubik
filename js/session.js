// Данные, которые передаются между экранами в рамках одного запуска.
import { store } from './store.js';

export const session = {
  get state() { return store.get('lastState', null); },
  set state(v) { store.set('lastState', v); },
};
