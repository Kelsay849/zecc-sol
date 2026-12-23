import { mine } from '/core.js';
let tpl = null;
onmessage = e => { tpl = e.data; };
const tick = () => {
  if (!tpl) return setTimeout(tick, 100);
  const { sols, found } = mine(tpl, 250);
  if (found) tpl = null;
  postMessage({ sols, found });
  setTimeout(tick, 0);
};
tick();
