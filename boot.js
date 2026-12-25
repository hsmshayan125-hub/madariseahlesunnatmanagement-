// App shuru hone se pehle database se data lana
(() => {
  const LS = localStorage, get = k => { try { return JSON.parse(LS.getItem(k)); } catch { return null; } };
  const key = x => x && typeof x === 'object' ? String(x.id) : String(x);
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // 3-way merge: jo yahan badla woh rakho, baqi server ka lo
  const one = (b, l, r) => eq(l, b) ? r : l;
  function merge(base, loc, rem) {
    base = base || {}; const db = {};
    for (const t of new Set([...Object.keys(loc.db), ...Object.keys(rem.db)])) {
      const m = a => new Map((a || []).map(x => [key(x), x]));
      const B = m(base.db && base.db[t]), L = m(loc.db[t]), R = m(rem.db[t]), out = [];
      for (const k of new Set([...L.keys(), ...R.keys()])) { const v = one(B.get(k), L.get(k), R.get(k)); if (v !== undefined) out.push(v); }
      db[t] = out;
    }
    return { db, auth: one(base.auth, loc.auth || undefined, rem.auth) || loc.auth || null, pay: one(base.pay, loc.pay || undefined, rem.pay) || '' };
  }
  const local = () => ({ db: get('madarsa') || {}, auth: get('madarsa_auth'), pay: LS.getItem('madarsa_pay') || '' });
  window.SRV = { merge, local, get, eq };
  LS.setItem('madarsa_v', '4'); LS.setItem('madarsa_mode', 'demo'); // Firebase band, apna server
  const x = new XMLHttpRequest(); x.open('GET', '/api/data', false);
  try {
    x.send(); if (x.status !== 200) return;
    const s = JSON.parse(x.responseText); SRV.rev = s.rev;
    if (!s.json) return;
    const rem = JSON.parse(s.json), m = merge(get('srv_base'), local(), rem);
    LS.setItem('madarsa', JSON.stringify(m.db));
    if (m.auth) LS.setItem('madarsa_auth', JSON.stringify(m.auth));
    LS.setItem('madarsa_pay', m.pay);
    LS.setItem('srv_base', JSON.stringify(rem));
  } catch (e) { console.error(e); }
})();
