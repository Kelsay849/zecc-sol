// Static snapshot of the ZCash Classic node API, captured 2026-12-23.
// Read-only GET requests are answered from /api-snapshot/snapshot.json so the mirror works without the live node.
// Write requests (sending, mining submissions, faucet, bridge deposits) are not possible on a static host.
(() => {
  const realFetch = window.fetch.bind(window);
  let snapPromise = null;
  const load = () => snapPromise ??= realFetch('/api-snapshot/snapshot.json').then(r => r.json());
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const OFFLINE = 'This is a static mirror: writing to the ledger needs the live ZCash Classic node.';
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url ?? String(input), location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return realFetch(input, init);
    const method = String(init?.method ?? (typeof input === 'object' && input !== null ? input.method : undefined) ?? 'GET').toUpperCase();
    if (method !== 'GET') return json({ error: OFFLINE }, 503);
    const p = decodeURIComponent(url.pathname.slice(5));
    const s = await load();
    if (p === 'config') return json({ ...s.config, x: 'https://x.com/ZCashClassicX' });
    if (p === 'status') return json(s.status);
    if (p === 'markets') return json(s.markets);
    if (p === 'memos') return json(s.memos);
    if (p === 'mempool') return json(s.mempool);
    if (p === 'blocks') {
      const before = url.searchParams.get('before');
      let list = s.allblocks;
      if (before !== null) list = list.filter(b => b.height < +before);
      return json(list.slice(0, 20));
    }
    if (p.startsWith('block/')) { const b = s.blockdetail[p.slice(6)]; return b ? json(b) : json({ error: 'Not found' }, 404); }
    if (p.startsWith('tx/')) { const t = s.tx[p.slice(3)]; return t ? json(t) : json({ error: 'Not found' }, 404); }
    if (p.startsWith('address/')) { const a = s.address[p.slice(8)]; return a ? json(a) : json({ error: 'Not found' }, 404); }
    if (p.startsWith('bridge-account/')) return json({ exists: false, balance: 0 });
    if (p === 'bridge' || p.startsWith('bridge/')) return json({ ...s['bridge/'], deposits: [], withdrawals: [] });
    if (p.startsWith('template/')) return json({ error: OFFLINE }, 503);
    return json({ error: 'Not found' }, 404);
  };
})();
