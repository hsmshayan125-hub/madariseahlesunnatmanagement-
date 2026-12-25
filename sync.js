// Database sync + Gmail
(() => {
  const set = Storage.prototype.setItem;
  let timer, busy = false, again = false;
  const later = () => { clearTimeout(timer); timer = setTimeout(sync, 700); };
  Storage.prototype.setItem = function (k, v) {
    set.call(this, k, v);
    if (this === localStorage && ['madarsa', 'madarsa_auth', 'madarsa_pay'].includes(k) && !busy) later();
  };
  window.xSync = later;
  const api = (url, method, body) => fetch(url, { method, credentials: 'same-origin', headers: { 'x-app': '1', 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const typing = () => document.querySelector('#app input:focus,#app textarea:focus,#app select:focus');

  async function sync() {
    if (busy) { again = true; return; }
    busy = true;
    try {
      const res = await api('/api/data', 'GET');
      if (res.status === 401) return location.reload();
      const s = await res.json(), rem = s.json ? JSON.parse(s.json) : { db: {}, auth: null, pay: '' };
      const before = SRV.local(), m = SRV.merge(SRV.get('srv_base'), before, rem);
      if (!SRV.eq(m.db, before.db)) {
        Object.assign(DB, m.db);
        localStorage.setItem('madarsa', JSON.stringify(DB));
        if (!typing()) render();
      }
      if (m.auth) { AUTH = m.auth; localStorage.setItem('madarsa_auth', JSON.stringify(m.auth)); }
      localStorage.setItem('madarsa_pay', m.pay);
      if (s.json ? !SRV.eq(m, rem) : (m.auth || Object.values(m.db).some(a => a.length))) {
        const p = await api('/api/data', 'PUT', { json: JSON.stringify(m), baseRev: s.rev });
        if (p.status === 409) { again = true; return; }
        if (!p.ok) throw new Error('save failed');
      }
      localStorage.setItem('srv_base', JSON.stringify(m));
      status(true);
    } catch (e) { console.error(e); status(false); }
    finally { busy = false; if (again) { again = false; later(); } }
  }
  function status(on) { if (CONN !== on) { CONN = on; if (!typing()) render(); } }
  setInterval(sync, 20000); addEventListener('online', later); sync();

  // Gmail
  const btn = document.createElement('button');
  btn.textContent = '✉'; btn.title = 'Gmail';
  btn.style.cssText = 'position:fixed;right:14px;bottom:96px;z-index:99990;width:50px;height:50px;border-radius:50%;border:0;background:#c5221f;color:#fff;font-size:22px';
  const box = document.createElement('dialog');
  box.style.cssText = 'width:min(92vw,380px);border:0;border-radius:16px;padding:18px;font:15px system-ui';
  box.innerHTML = `<h3 style="margin:0 0 10px">Gmail</h3>
    <input id="em-to" type="email" placeholder="Parent ka email"><input id="em-sub" placeholder="Subject">
    <textarea id="em-msg" rows="6" placeholder="Message"></textarea>
    <button id="em-send">Email bhejein</button><button id="em-bak">Backup mere Gmail par</button>
    <button id="em-x">Band karein</button><p id="em-st"></p>`;
  box.querySelectorAll('input,textarea,button').forEach(e => e.style.cssText = 'display:block;width:100%;box-sizing:border-box;margin:6px 0;padding:10px;border:1px solid #bbb;border-radius:10px;font:inherit;background:#fff;color:#111');
  document.body.append(btn, box);
  const q = i => box.querySelector('#em-' + i);
  btn.onclick = () => {
    if (!sessionStorage.getItem('ok')) return A('Login');
    if (typeof S.m === 'string' && S.m === S.slipTxt) q('msg').value = S.m;
    q('st').textContent = ''; box.showModal();
  };
  q('x').onclick = () => box.close();
  async function post(url, body) {
    q('st').textContent = 'Bhej raha hai...';
    q('send').disabled = q('bak').disabled = true;
    try { const r = await api(url, 'POST', body), j = await r.json(); q('st').textContent = r.ok ? 'Email chali gayi ✔' : j.error; }
    catch { q('st').textContent = 'Internet / server check karein'; }
    q('send').disabled = q('bak').disabled = false;
  }
  q('send').onclick = () => post('/api/email', { to: q('to').value.trim(), subject: q('sub').value, text: q('msg').value });
  q('bak').onclick = () => post('/api/backup-email', {});
})();
