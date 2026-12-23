import * as C from '/core.js';

const $ = (s, r = document) => r.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const amt = z => (z / C.COIN).toLocaleString('en-US', { maximumFractionDigits: 8 });
const tok = z => (z / C.TOKEN).toLocaleString('en-US', { maximumFractionDigits: 6 }) + ' ' + cfg.ticker;
const tokens = l => l.reduce((s, o) => o.k ? s + o.v : s, 0), coins = l => l.reduce((s, o) => o.k ? s : s + o.v, 0);
const usd = v => v == null ? 'n/a' : v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? '$' + (v / 1e3).toFixed(1) + 'K' : '$' + Number(v).toPrecision(4);
const short = s => s.slice(0, 8) + '…' + s.slice(-6);
const ago = t => { const s = Math.max(0, Math.floor(Date.now() / 1000 - t)); return s < 60 ? s + 's ago' : s < 3600 ? Math.floor(s / 60) + 'm ago' : s < 86400 ? Math.floor(s / 3600) + 'h ago' : Math.floor(s / 86400) + 'd ago'; };
const secs = s => s == null ? 'n/a' : s < 90 ? Math.round(s) + 's' : (s / 60).toFixed(1) + ' min';
const ICON = {
  wallet: '<path d="M4 7.5V18a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1 0-4h12v4"/><path d="M16 14.5h.01"/>',
  mine: '<path d="M4 20 14 10"/><path d="M8 4c6 0 12 6 12 12-2-4-4-6-6-6s-6-4-6-6z"/>',
  stop: '<path d="M7 7h10v10H7z"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  copy: '<path d="M9 9h11v11H9z"/><path d="M15 9V4H4v11h5"/>',
  send: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9"/><path d="m16 7 3 3"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
  bin: '<path d="M5 7h14"/><path d="M9 7V4h6v3"/><path d="m7 7 1 13h8l1-13"/>',
  down: '<path d="M12 5v14"/><path d="m6 13 6 6 6-6"/>',
  swap: '<path d="M4 8h15"/><path d="m15 4 4 4-4 4"/><path d="M20 16H5"/><path d="m9 12-4 4 4 4"/>',
};
const lab = (i, t) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[i]}</svg><span>${t}</span>`;
let toastTimer;
const toast = m => { const t = $('#toast'); t.textContent = m; t.className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, 5000); };
async function api(p, data) {
  const r = await fetch('/api/' + p, data ? { method: 'POST', body: JSON.stringify(data) } : undefined);
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j;
}
const copy = async s => { try { await navigator.clipboard.writeText(s); toast('Copied'); } catch { toast('Copy failed. Select the text instead'); } };

// --- wallet key, kept in this browser only
let sk = localStorage.getItem('zecc.key'), me = null;
const useKey = k => { me = C.addressOf(C.pubOf(k)); sk = k; localStorage.setItem('zecc.key', k); };
if (sk) try { me = C.addressOf(C.pubOf(sk)); } catch { sk = null; }

let cfg = { ticker: 'ZECC', mint: '' };
const pump = () => 'https://pump.fun/coin/' + cfg.mint;
function bar() {
  $('#bar').innerHTML = `<div class="wrap"><b>${esc(cfg.ticker)}</b>` + (cfg.mint
    ? `<code>${esc(cfg.mint)}</code><button class="link" data-copy="${esc(cfg.mint)}">Copy mint</button><a href="${pump()}" target="_blank" rel="noopener noreferrer">pump.fun</a><a href="https://solscan.io/token/${esc(cfg.mint)}" target="_blank" rel="noopener noreferrer">Solscan</a><a href="https://dexscreener.com/solana/${esc(cfg.mint)}" target="_blank" rel="noopener noreferrer">Chart</a>`
    : `<span>CA: TBA</span>`) + '</div>';
}

// --- shared pieces
const blocksTable = l => `<div class="scroll"><table><thead><tr><th>Block</th><th>Hash</th><th>Miner</th><th class="right">Transactions</th><th class="right">Time</th></tr></thead><tbody>${l.map(b =>
  `<tr><td><a href="/block/${b.height}">${b.height.toLocaleString('en-US')}</a></td><td class="mono">${short(b.hash)}</td><td class="mono"><a href="/address/${b.miner}">${short(b.miner)}</a></td><td class="right">${b.txs}</td><td class="right">${ago(b.time)}</td></tr>`).join('') || '<tr><td colspan="5">Waiting for the first block</td></tr>'}</tbody></table></div>`;
const txTable = (l, who) => `<div class="scroll"><table><thead><tr><th>Transaction</th><th>Type</th><th>Memo</th><th class="right">Amount</th><th class="right">Status</th></tr></thead><tbody>${l.map(t => {
  const got = t.out.filter(o => o.a === who), paid = t.inputs.filter(i => i.a === who), k = [...t.out, ...t.inputs].some(o => o.k), sum = k ? tokens : coins;
  const v = who ? sum(got) - sum(paid) : t.burn ? t.burn.v : sum(t.out);
  return `<tr><td class="mono"><a href="/tx/${t.id}">${short(t.id)}</a></td><td>${t.coinbase ? 'Block reward' : t.mint ? 'Bridged in' : t.burn ? 'Bridged out' : who ? (v < 0 ? 'Sent' : 'Received') : 'Transfer'}</td><td>${esc(t.memo.slice(0, 32))}</td><td class="right">${who && v > 0 ? '+' : ''}${k ? tok(v) : amt(v)}</td><td class="right">${t.height === null ? 'Pending' : 'Block ' + t.height}</td></tr>`;
}).join('') || '<tr><td colspan="5">No transactions yet</td></tr>'}</tbody></table></div>`;
const stats = s => `<div class="stats"><div><b>${s.height.toLocaleString('en-US')}</b><span>Block height</span></div><div><b>${secs(s.avgBlock)}</b><span>Recent block time, 2.5 min target</span></div><div><b>${s.difficulty.toLocaleString('en-US', { maximumFractionDigits: 1 })}</b><span>Difficulty</span></div><div><b>${amt(s.supply)}</b><span>Coins mined of 21,000,000</span></div></div>`;
const live = (id, fn) => { const run = async () => { try { const h = await fn(); const el = $('#' + id); if (el) el.innerHTML = h; } catch { const el = $('#' + id); if (el && !el.innerHTML) el.textContent = 'Could not reach the node'; } }; run(); return run; };

const provider = () => window.phantom?.solana ?? window.solflare ?? window.backpack ?? window.solana;
function units(raw) {
  const m = /^(\d{1,9})(?:\.(\d{1,6}))?$/.exec(raw.replace(/,/g, ''));
  if (!m) throw new Error('Enter an amount like 250 or 250.5');
  return +m[1] * C.TOKEN + +(m[2] ?? '').padEnd(6, '0');
}

// --- miner, survives page changes
const miner = { w: [], sols: 0, from: 0, found: 0, busy: false };
async function feed() {
  if (!miner.w.length || miner.busy) return;
  miner.busy = true;
  try { const t = await api('template/' + me); miner.w.forEach(w => w.postMessage(t)); } catch (e) { toast('Mining paused: ' + e.message); }
  miner.busy = false;
}
function startMiner(n) {
  if (!sk) useKey(C.newKey());
  Object.assign(miner, { sols: 0, from: Date.now(), found: 0, busy: false });
  miner.w = Array.from({ length: n }, () => {
    const w = new Worker('/miner-worker.js', { type: 'module' });
    w.onmessage = async ({ data }) => {
      miner.sols += data.sols;
      if (!data.found) return;
      try { const b = await api('block', data.found); miner.found++; toast('You mined block ' + b.height); } catch (e) { if (e.message !== 'stale block') toast(e.message); }
      feed();
    };
    return w;
  });
  feed();
}
const stopMiner = () => { miner.w.forEach(w => w.terminate()); miner.w = []; };
setInterval(feed, 6000);

// --- pages. Each returns a list of functions to refresh.
const pages = {
  '': ['ZCash Classic', () => {
    app.innerHTML = `<div class="hero"><div class="wrap"><h1>ZCash<br><span>Classic</span></h1>
      <p>A small ledger that runs on proof of work alone. Mine it with Equihash from a browser tab.</p>
      <div class="row"><a class="btn" href="/mine">${lab('mine', 'Start mining')}</a><a class="btn alt" href="/wallet">${lab('wallet', 'Open wallet')}</a></div></div></div>
      <div class="wrap"><div id="st"></div>
      <section class="block"><div class="head"><h2>Market caps</h2><span class="soft" id="asof"></span></div><div id="mk"></div></section>
      <section class="block"><div class="head"><h2>Latest blocks</h2><a href="/explorer">View all</a></div><div id="bl"></div></section>
      <section class="block"><div class="head"><h2>Written on chain</h2><a href="/wallet">Add a memo</a></div><div id="me"></div></section>
      <section class="block two"><h2>Why Classic?</h2><div><p style="margin-top:0">Crosslink is a proposal to add a proof-of-stake finality layer to Zcash alongside its mining. ZCash Classic asks what it looks like to leave staking out.</p>
      <p>It keeps Equihash, a 21 million cap and 2.5 minute blocks on a separate new ledger with one node. There is no staking, premine or developer share.</p><a href="/docs">How it works and what it lacks</a></div></section></div>`;
    const mk = live('mk', async () => {
      const m = await api('markets'), t = m.token, base = t?.cap;
      $('#asof').textContent = m.asOf ? 'USD, ' + new Date(m.asOf).toISOString().slice(11, 16) + ' UTC' : '';
      const r = (n, s, p, c, cap) => `<tr><td>${esc(n)} <span class="soft">${esc(s)}</span></td><td class="right">${usd(p)}</td><td class="right">${c == null ? 'n/a' : (c > 0 ? '+' : '') + c.toFixed(1) + '%'}</td><td class="right">${usd(cap)}</td><td class="right">${base && cap ? (cap / base).toLocaleString('en-US', { maximumFractionDigits: cap / base < 10 ? 1 : 0 }) + '×' : 'n/a'}</td></tr>`;
      return `<div class="scroll"><table><thead><tr><th>Coin</th><th class="right">Price</th><th class="right">24h</th><th class="right">Market cap</th><th class="right">vs ${esc(cfg.ticker)}</th></tr></thead><tbody>${m.coins.map(c => r(c.name, c.symbol, c.price, c.change, c.cap)).join('')}${t ? r('ZCash Classic', cfg.ticker, t.price, t.change, t.cap) : `<tr><td>ZCash Classic <span class="soft">${esc(cfg.ticker)}</span></td><td colspan="4" class="right">${cfg.mint ? 'No market data yet' : 'TBA'}</td></tr>`}</tbody></table></div>`;
    });
    let n = 0;
    return [live('st', async () => stats(await api('status'))), live('bl', async () => blocksTable((await api('blocks')).slice(0, 6))),
      live('me', async () => { const l = (await api('memos')).slice(0, 8); return l.length ? `<ul class="memos">${l.map(m => `<li><span>${esc(m.memo)}</span><a href="/tx/${m.id}">Block ${m.height}</a></li>`).join('')}</ul>` : '<p>No memos yet. Send a transaction with a memo and it will appear here.</p>'; }),
      () => { if (++n % 12 === 0) mk(); }];
  }],
  explorer: ['Explorer', () => {
    app.innerHTML = `<div class="wrap page"><h1>Explorer</h1><form id="find" class="row" style="flex-wrap:nowrap"><input name="q" class="mono" aria-label="Search" placeholder="Block height, hash, transaction or address"><button class="btn">${lab('search', 'Search')}</button></form><div id="st"></div>
      <section class="block"><div class="head"><h2>Blocks</h2></div><div id="bl"></div><p><button class="btn alt" id="older">${lab('down', 'Older blocks')}</button></p></section>
      <section class="block"><div class="head"><h2>Waiting for a block</h2></div><div id="mp"></div></section></div>`;
    $('#find').onsubmit = async e => {
      e.preventDefault();
      const q = new FormData(e.target).get('q').trim().toLowerCase().replace(/,/g, '');
      if (/^\d{1,9}$/.test(q)) return go('/block/' + q);
      if (C.isAddress(q)) return go('/address/' + q);
      if (!/^[0-9a-f]{64}$/.test(q)) return toast('Enter a block height, hash, transaction id or address');
      try { await api('tx/' + q); go('/tx/' + q); } catch { go('/block/' + q); }
    };
    let list = [], paged = false;
    $('#older').onclick = async () => {
      if (!list.length || list.at(-1).height === 0) return toast('You are at the first block');
      paged = true; list = list.concat(await api('blocks?before=' + list.at(-1).height)); $('#bl').innerHTML = blocksTable(list);
    };
    return [live('st', async () => stats(await api('status'))), live('bl', async () => { if (!paged) list = await api('blocks'); return blocksTable(list); }), live('mp', async () => txTable(await api('mempool')))];
  }],
  block: ['Block', async id => {
    const b = await api('block/' + id);
    app.innerHTML = `<div class="wrap page"><h1>Block ${b.height.toLocaleString('en-US')}</h1><dl><dt>Hash</dt><dd class="mono">${b.hash}</dd><dt>Previous</dt><dd class="mono">${b.height ? `<a href="/block/${b.height - 1}">${b.prev}</a>` : 'None, first block'}</dd><dt>Time</dt><dd>${new Date(b.time * 1000).toUTCString()}</dd><dt>Miner</dt><dd class="mono"><a href="/address/${b.miner}">${b.miner}</a></dd><dt>Reward</dt><dd>${amt(b.reward)}</dd><dt>Difficulty</dt><dd>${b.difficulty.toLocaleString('en-US')}</dd><dt>Merkle root</dt><dd class="mono">${b.merkle}</dd><dt>Nonce</dt><dd class="mono">${b.nonce}</dd><dt>Equihash</dt><dd class="mono">${b.sol.join(' ')}</dd></dl>
      <section class="block"><div class="head"><h2>Transactions</h2></div>${txTable(b.list)}</section></div>`;
  }],
  tx: ['Transaction', async id => {
    const t = await api('tx/' + id), side = l => l.map(o => `<div><a class="mono" href="/address/${o.a}">${o.a}</a><br>${o.k ? tok(o.v) : amt(o.v)}</div>`).join('');
    app.innerHTML = `<div class="wrap page"><h1>Transaction</h1><dl><dt>ID</dt><dd class="mono">${t.id}</dd><dt>Status</dt><dd>${t.height === null ? 'Waiting for the next block' : `Confirmed in <a href="/block/${t.height}">block ${t.height}</a>`}</dd><dt>Time</dt><dd>${new Date(t.time * 1000).toUTCString()}</dd><dt>From</dt><dd>${t.coinbase ? 'New coins from mining' : t.mint ? `Solana deposit <a class="mono" href="https://solscan.io/tx/${esc(t.mint)}" target="_blank" rel="noopener noreferrer">${esc(t.mint)}</a>` : side(t.inputs)}</dd><dt>To</dt><dd>${t.burn ? `<div>Solana address <span class="mono">${esc(t.burn.to)}</span><br>${tok(t.burn.v)}</div>` : ''}${side(t.out)}</dd><dt>Fee</dt><dd>${amt(t.fee)}</dd>${t.memo ? `<dt>Memo</dt><dd>${esc(t.memo)}</dd>` : ''}</dl></div>`;
  }],
  address: ['Address', async a => {
    const d = await api('address/' + a);
    app.innerHTML = `<div class="wrap page"><h1>Address</h1><p class="mono wrapany">${d.address}</p><div class="big">${amt(d.balance)}</div>${d.tokens ? `<p>${tok(d.tokens)} bridged from Solana</p>` : ''}<p>${d.count} confirmed transactions</p>${txTable([...d.pending, ...d.history], d.address)}</div>`;
  }],
  wallet: ['Wallet', () => {
    if (!sk) {
      app.innerHTML = `<div class="wrap page"><div class="open"><div class="face"><img src="/seal.png" alt="" width="176" height="176"></div><div class="body"><h1>Your wallet</h1>
        <p class="lede">Hold, send and mine from this browser. No account or email needed.</p>
        <button class="btn wide" id="new">${lab('wallet', 'Create wallet')}</button>
        <details><summary>I already have a key</summary><form id="imp"><label for="k">ZCash Classic private key, 64 characters</label><input id="k" class="mono" type="password" autocomplete="off">
        <button class="btn alt wide">${lab('key', 'Restore wallet')}</button><p class="soft">Never paste a Zcash or Solana key here.</p></form></details>
        <p class="soft keep">Your key is created on this device and never sent to the node. Back it up after creating the wallet.</p></div></div></div>`;
      $('#new').onclick = () => { useKey(C.newKey()); route(); };
      $('#imp').onsubmit = e => { e.preventDefault(); try { const k = $('#k').value.trim().toLowerCase(); if (!/^[0-9a-f]{64}$/.test(k)) throw 0; useKey(k); route(); } catch { toast('That is not a valid ZCash Classic key'); } };
      return;
    }
    app.innerHTML = `<div class="wrap page"><h1>Wallet</h1><div class="two"><div class="card"><span class="soft">Test coins on the Classic ledger</span><div class="big" id="bal">…</div><p id="tk"></p><div class="soft">Your address</div><p class="mono wrapany" style="margin-top:4px">${me}</p>
      <div class="row"><button class="btn" id="drip">${lab('drop', 'Get 1 test coin')}</button><button class="btn alt" data-copy="${me}">${lab('copy', 'Copy address')}</button></div></div>
      <form class="card" id="send"><h2>Send</h2>${cfg.bridge ? `<label for="as">Asset</label><select id="as"><option value="">Test coins</option><option value="1">Bridged ${esc(cfg.ticker)}</option></select>` : ''}<label for="to">To</label><input id="to" class="mono" autocomplete="off" placeholder="zc…" required><label for="v">Amount</label><input id="v" inputmode="decimal" autocomplete="off" required><label for="m">Public memo, optional</label><input id="m" maxlength="80"><p class="soft">Fee ${amt(C.MIN_FEE)} test coins, none for bridged tokens. Amounts, addresses and memos are public.</p><button class="btn wide">${lab('send', 'Send')}</button></form></div>
      <section class="block"><div class="head"><h2>Activity</h2></div><div id="hx"></div></section>
      <section class="block"><div class="head"><h2>Backup</h2></div><p>Clearing this browser's data deletes the key. Copy it somewhere safe if you want to keep this wallet.</p><div class="row"><button class="btn alt" id="show">${lab('key', 'Show private key')}</button><button class="btn alt" id="gone">${lab('bin', 'Remove wallet')}</button></div><p class="mono wrapany" id="key"></p></section></div>`;
    const refresh = live('hx', async () => { const d = await api('address/' + me); $('#bal').textContent = amt(d.spendable); $('#tk').innerHTML = cfg.bridge || d.tokens ? `${tok(d.spendableTokens)} bridged. <a href="/bridge">Bridge</a>` : ''; return txTable([...d.pending, ...d.history], me); });
    $('#drip').onclick = async e => { const b = e.currentTarget; b.disabled = true; try { await api('faucet', { address: me }); toast('On its way. It arrives with the next block'); refresh(); } catch (x) { toast(x.message); } b.disabled = false; };
    $('#send').onsubmit = async e => {
      e.preventDefault();
      const b = $('button', e.target); b.disabled = true;
      try {
        const raw = $('#v').value.trim();
        if (!/^\d{1,8}(\.\d{1,8})?$/.test(raw)) throw new Error('Enter an amount like 0.5');
        const d = await api('address/' + me);
        const o = { utxos: d.utxos, sk, to: $('#to').value.trim(), memo: $('#m').value.trim() };
        const tx = $('#as')?.value ? C.buildTokenTx({ ...o, value: units(raw) }) : C.buildTx({ ...o, value: Math.round(+raw * C.COIN) });
        const { id } = await api('tx', tx); toast('Sent'); go('/tx/' + id);
      } catch (x) { toast(x.message); }
      b.disabled = false;
    };
    $('#show').onclick = () => { $('#key').textContent = $('#key').textContent ? '' : sk; };
    $('#gone').onclick = () => { if (confirm('Remove this wallet from the browser? Without a copy of the key, its coins are lost.')) { stopMiner(); localStorage.removeItem('zecc.key'); sk = me = null; route(); } };
    return [refresh];
  }],
  mine: ['Mine', () => {
    const goLabel = () => miner.w.length ? lab('stop', 'Stop mining') : lab('mine', 'Start mining');
    const max = Math.max(1, (navigator.hardwareConcurrency || 2) - 1);
    app.innerHTML = `<div class="wrap page"><div class="two"><div><h1>Mine</h1><p class="lede">Your browser searches for Equihash solutions. If one beats the target, you win the block reward.</p><p>The reward is ${amt(C.subsidy(0))} test coins plus fees, paid to your wallet here. They have no monetary value.</p><p>Mining uses your processor and battery until you stop it or close the tab.</p></div>
      <div class="card"><span class="soft">Solutions per second</span><div class="big" id="rate">0</div><dl><dt>Blocks won</dt><dd id="won">0</dd><dt>Paying to</dt><dd class="mono" id="payto">${me ? short(me) : 'A new wallet, created on start'}</dd></dl><label for="n">Threads, up to ${max}</label><input id="n" type="number" min="1" max="${max}" value="${miner.w.length || 1}"><p><button class="btn wide" id="go">${goLabel()}</button></p></div></div><div id="st"></div></div>`;
    $('#go').onclick = () => {
      if (miner.w.length) stopMiner(); else startMiner(Math.min(max, Math.max(1, Math.floor(+$('#n').value) || 1)));
      $('#go').innerHTML = goLabel(); $('#payto').textContent = me ? short(me) : '';
    };
    const rate = setInterval(() => {
      const el = $('#rate'); if (!el) return clearInterval(rate);
      el.textContent = miner.w.length ? Math.round(miner.sols / Math.max(1, (Date.now() - miner.from) / 1000)).toLocaleString('en-US') : '0'; $('#won').textContent = miner.found;
    }, 1000);
    return [live('st', async () => stats(await api('status')))];
  }],
  bridge: ['Bridge', () => {
    if (!cfg.bridge) { app.innerHTML = '<div class="wrap page"><h1>Bridge</h1><p class="lede">The bridge is not open yet. Do not send tokens to anyone who says it is.</p></div>'; return; }
    let out = false, busy = false;
    const T = esc(cfg.ticker);
    app.innerHTML = `<div class="wrap page"><div class="two"><div><h1>Bridge</h1><p class="lede">Move ${T} between Solana and the Classic ledger, one for one.</p>
      <p>Going in, your tokens are held in escrow on Solana and credited to your Classic wallet. Going out, they are destroyed on Classic and released from escrow. Each way usually takes a few minutes.</p>
      <div class="note"><b>Early and unaudited.</b> One operator holds the only escrow key. If it is stolen or lost, bridged tokens can be lost. Only bridge what you can afford to lose.</div><div id="rs"></div></div>
      <form class="card" id="bf"><div class="tabs"><button type="button" id="tin">To Classic</button><button type="button" id="tout">To Solana</button></div><div id="paused" class="note" hidden></div>
      <div class="soft">Solana wallet</div><p class="mono wrapany" id="sw"></p><div id="manual"><label for="sa">Solana address that receives the tokens</label><input id="sa" class="mono" autocomplete="off"></div>
      <button type="button" class="btn alt" id="con">${lab('wallet', 'Connect wallet')}</button>
      <p><span class="soft">Classic wallet</span><br><span class="mono wrapany" id="cw"></span></p>
      <label for="ba">Amount, minimum 100</label><input id="ba" inputmode="decimal" autocomplete="off" required><p class="soft" id="av"></p><button class="btn wide" id="bgo"></button></form></div>
      <section class="block"><div class="head"><h2>Your transfers</h2></div><div id="bh"></div></section></div>`;
    let sol = null;
    const paint = async () => {
      $('#tin').setAttribute('aria-pressed', !out); $('#tout').setAttribute('aria-pressed', out);
      $('#sw').textContent = sol ?? 'Not connected'; $('#cw').innerHTML = me ?? 'Created when you bridge'; $('#manual').hidden = !out;
      $('#bgo').innerHTML = lab('swap', out ? 'Withdraw to Solana' : 'Deposit to Classic'); $('#av').textContent = '';
      if (out && sol && !$('#sa').value) $('#sa').value = sol;
      try { const was = out, v = out ? (me ? (await api('address/' + me)).spendableTokens : 0) : sol ? (await api('bridge-account/' + sol)).balance : null; if (was === out && v !== null && $('#av')) $('#av').textContent = 'Available: ' + tok(v); } catch {}
    };
    const connect = async () => {
      const w = provider();
      if (!w) throw new Error('No Solana wallet found. Install Phantom or Solflare, or open this page in its browser');
      const r = await w.connect(); sol = (r?.publicKey ?? w.publicKey).toString(); await paint(); return w;
    };
    $('#tin').onclick = () => { out = false; paint(); }; $('#tout').onclick = () => { out = true; paint(); };
    $('#con').onclick = () => connect().catch(e => toast(e.message || 'Connection declined'));
    $('#bf').onsubmit = async e => {
      e.preventDefault(); if (busy) return;
      busy = true; $('#bgo').disabled = true;
      try {
        const v = units($('#ba').value.trim());
        if (v < C.MIN_BRIDGE) throw new Error('The minimum is 100 ' + cfg.ticker);
        if (out) {
          if (!sk) throw new Error('This browser has no Classic wallet');
          const to = $('#sa').value.trim(), acct = await api('bridge-account/' + to);
          if (!acct.exists) throw new Error('That Solana wallet has no ' + cfg.ticker + ' account yet. Use one that has held the token');
          if (!confirm(`Withdraw ${tok(v)} to ${to}? This cannot be undone.`)) throw new Error('Cancelled');
          await api('tx', C.buildTokenTx({ utxos: (await api('address/' + me)).utxos, sk, burnTo: to, value: v }));
          toast('Withdrawal started. Escrow releases it after the next Classic block');
        } else {
          const w = await connect();
          if (!sk) { useKey(C.newKey()); toast('Classic wallet created. Back up its key on the Wallet page'); await paint(); }
          const [{ tx }, { Transaction }] = await Promise.all([api('bridge-deposit', { owner: sol, to: me, v }), import('/bridge-client.js')]);
          await w.signAndSendTransaction(Transaction.from(Uint8Array.from(atob(tx), c => c.charCodeAt(0))));
          toast('Deposit sent. It is credited once Solana finalizes it and a Classic block is mined');
        }
        $('#ba').value = '';
      } catch (x) { toast(x.message || 'The wallet declined'); }
      busy = false; if ($('#bgo')) { $('#bgo').disabled = false; paint(); refresh(); }
    };
    paint();
    const refresh = live('bh', async () => {
      const b = await api('bridge/' + (me ?? '')), d = b.deposits ?? [], w = b.withdrawals ?? [];
      $('#paused').hidden = b.open; $('#paused').textContent = 'The bridge is paused right now. Please try again later.'; if (!busy) $('#bgo').disabled = !b.open;
      $('#rs').innerHTML = `<dl><dt>Escrow holds</dt><dd>${b.reserve === null ? 'n/a' : tok(b.reserve)}</dd><dt>Owed to users</dt><dd>${tok(b.owed)}</dd><dt>Bridge limit</dt><dd>${tok(b.cap)}</dd>${b.escrow ? `<dt>Escrow</dt><dd class="mono"><a href="https://solscan.io/account/${b.escrow}" target="_blank" rel="noopener noreferrer">${b.escrow}</a></dd>` : ''}</dl>`;
      const link = s => s ? `<a class="mono" href="https://solscan.io/tx/${s}" target="_blank" rel="noopener noreferrer">${short(s)}</a>` : 'Not sent yet';
      const rows = [...d.map(x => ['To Classic', x.v, x.sig, x.done ? 'Credited' : 'Waiting for a block']), ...w.map(x => ['To Solana', x.v, x.sig, x.done ? 'Paid' : x.sig ? 'Sending' : 'Waiting to be sent'])];
      return `<div class="scroll"><table><thead><tr><th>Direction</th><th>Solana transaction</th><th class="right">Amount</th><th class="right">Status</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td>${link(r[2])}</td><td class="right">${tok(r[1])}</td><td class="right">${r[3]}</td></tr>`).join('') || '<tr><td colspan="4">Nothing yet. Deposits appear here once Solana finalizes them</td></tr>'}</tbody></table></div>`;
    });
    return [refresh];
  }],
  token: ['Token', () => {
    app.innerHTML = `<div class="wrap page"><h1>${esc(cfg.ticker)}</h1><p class="lede">${esc(cfg.ticker)} is a community token on Solana. It is separate from the test coins mined on the Classic ledger.</p>${cfg.mint
      ? `<dl><dt>Mint</dt><dd class="mono">${esc(cfg.mint)}</dd></dl><p class="row"><button class="btn" data-copy="${esc(cfg.mint)}">${lab('copy', 'Copy mint')}</button><a class="btn alt" href="${pump()}" target="_blank" rel="noopener noreferrer">View on pump.fun</a></p>`
      : '<dl><dt>CA</dt><dd>TBA</dd></dl><div class="note"><b>CA is TBA.</b> Until a mint address appears on this page, any token using this name is not ours.</div>'}
      ${cfg.x || cfg.telegram ? `<p class="row">${cfg.x ? `<a href="${esc(cfg.x)}" target="_blank" rel="noopener noreferrer">X</a>` : ''}${cfg.telegram ? `<a href="${esc(cfg.telegram)}" target="_blank" rel="noopener noreferrer">Telegram</a>` : ''}</p>` : ''}
      <h3>Before you buy</h3><p>${cfg.bridge ? 'You can <a href="/bridge">bridge the token</a> to the Classic ledger and back. It stays separate from the mined test coins.' : 'There is no bridge.'} The token cannot be exchanged for mined coins or for ZEC, and it gives no claim on either. Tokens like this are highly volatile and can go to zero.</p></div>`;
  }],
  docs: ['Docs', () => {
    app.innerHTML = `<div class="wrap page"><h1>Docs</h1><p class="lede">ZCash Classic is a new ledger written for this project. It is not a fork of Zcash's code or its balances.</p>
      <dl><dt>Mining</dt><dd>Equihash 48,5, the small parameter set Zcash uses for regression testing. Zcash mainnet uses 200,9.</dd><dt>Block time</dt><dd>2.5 minutes, adjusted every block</dd><dt>Reward</dt><dd>12.5 coins, halving every 840,000 blocks</dd><dt>Supply</dt><dd>21,000,000 maximum, no premine</dd><dt>Signatures</dt><dd>secp256k1 ECDSA over unspent outputs</dd><dt>Addresses</dt><dd>Start with zc. They are not Zcash addresses, so never send ZEC to one.</dd></dl>
      <h3>What it lacks</h3><p>There are no shielded transactions. Every amount, address and memo is public.</p><p>One operator runs the only node. That node also mines, funds the faucet with what it earns, and could halt or reset the ledger. The code has not been audited.</p>
      <h3>Bridge</h3><p>${cfg.bridge ? '' : 'The bridge is not open yet. '}Tokens sent to escrow on Solana are credited one for one on Classic as a separate asset. Withdrawing destroys them on Classic and releases the same amount from escrow. Mined coins cannot be withdrawn.</p><p>One operator holds the only escrow key. If that key is stolen or lost, bridged tokens can be lost too.</p>
      <h3>API</h3><p>Send requests to <code>/api</code> on this site.</p><dl><dt class="mono">GET</dt><dd class="mono">/status<br>/blocks?before=100<br>/block/{height or hash}<br>/tx/{id}<br>/address/{address}<br>/mempool<br>/bridge/{address}<br>/template/{address}</dd><dt class="mono">POST</dt><dd class="mono">/tx<br>/block</dd></dl></div>`;
  }],
};

let refreshers = [], seq = 0;
async function route() {
  const my = ++seq, [, name = '', arg = ''] = location.pathname.split('/'), p = Object.hasOwn(pages, name) ? pages[name] : null;
  refreshers = [];
  document.title = !name ? 'ZCash Classic' : (p ? p[0] : 'Not found') + ' | ZCash Classic';
  document.querySelectorAll('nav a').forEach(a => a.getAttribute('href') === '/' + name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  try { if (!p) throw new Error('Not found'); const r = await p[1](arg); if (my === seq) refreshers = r || []; }
  catch (e) { if (my === seq) app.innerHTML = `<div class="wrap page"><h1>${esc(e.message)}</h1><p><a href="/explorer">Go to the explorer</a></p></div>`; }
}
function go(u) { history.pushState(null, '', u); scrollTo(0, 0); route(); }
addEventListener('popstate', route);
document.addEventListener('click', e => {
  const c = e.target.closest('[data-copy]'); if (c) return copy(c.dataset.copy);
  const a = e.target.closest('a');
  if (a && a.origin === location.origin && !a.target && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); go(a.pathname); }
});
setInterval(() => { if (!document.hidden) refreshers.forEach(f => f()); }, 5000);
try { cfg = await api('config'); } catch { toast('Could not reach the node'); }
bar(); route();
