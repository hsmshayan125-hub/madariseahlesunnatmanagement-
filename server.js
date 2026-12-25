// Madarsa server: Node 22.13+ (SQLite built in). Gmail ke liye nodemailer.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { DatabaseSync } = require('node:sqlite');
try { process.loadEnvFile(path.join(__dirname, '.env')); } catch {}
const env = process.env;
const PORT = env.PORT || 3000, HOST = env.HOST || (env.RENDER ? '0.0.0.0' : '127.0.0.1');
const DATA = env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'madarsa.db'));
db.exec(`CREATE TABLE IF NOT EXISTS store(rev INTEGER PRIMARY KEY, json TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS auth(id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT, hash TEXT)`);
const latest = () => db.prepare('SELECT rev, json FROM store ORDER BY rev DESC LIMIT 1').get() || { rev: 0, json: null };
const user = () => db.prepare('SELECT salt, hash FROM auth WHERE id=1').get();
const hash = (p, s) => crypto.scryptSync(p, s, 32).toString('hex');
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());
const sessions = new Set(); let fails = 0, lockUntil = 0;

const gmailOn = () => !!(env.GMAIL_USER && env.GMAIL_APP_PASSWORD);
async function mail(to, subject, text, attachments) {
  const t = require('nodemailer').createTransport({ service: 'gmail', auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD.replace(/\s/g, '') } });
  await t.sendMail({ from: env.GMAIL_USER, to, subject, text, attachments });
}
const backup = () => mail(env.GMAIL_USER, 'Madarsa backup ' + new Date().toISOString().slice(0, 10), 'Database backup is email ke saath hai.',
  [{ filename: 'madarsa-backup.json', content: latest().json || '{}' }]);
let lastSent = 0;
setInterval(() => { const r = latest().rev; if (gmailOn() && r && r !== lastSent) backup().then(() => lastSent = r).catch(e => console.error('Backup email:', e.message)); }, 24 * 3600e3).unref();

const send = (res, code, body, type = 'application/json', extra = {}) => {
  res.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const read = (req, max) => new Promise((ok, no) => {
  const parts = []; let n = 0;
  req.on('data', c => { n += c.length; if (n > max) { no(new Error('too large')); req.destroy(); } else parts.push(c); });
  req.on('end', () => ok(Buffer.concat(parts).toString('utf8'))); req.on('error', no);
});
const loginPage = setup => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Madarsa Login</title>
<body style="font:16px system-ui;display:grid;place-items:center;min-height:90vh;background:#111;color:#fff">
<form method="post" action="/login" style="display:grid;gap:12px;width:260px"><h2>Madarsa Server</h2>
<input type="password" name="password" minlength="8" required placeholder="${setup ? 'Naya password (kam az kam 8)' : 'Server password'}" style="padding:12px;border-radius:10px;border:0">
<button style="padding:12px;border-radius:10px;border:0">${setup ? 'Password banayein' : 'Login'}</button></form>`;

// app ke andar database + Gmail ka code jorna (asal file waisi hi rehti hai)
let page;
function appPage() {
  if (!page) {
    let h = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
    const first = h.indexOf("<script>try{sessionStorage.removeItem('ok')");
    const end = h.lastIndexOf('</body>');
    if (first < 0) throw new Error('index.html badal gayi hai');
    const cut = end < 0 ? h.length : end;
    h = h.slice(0, first) + '<script src="/boot.js"></script>' + h.slice(first, cut) + '<script src="/sync.js"></script>' + h.slice(cut);
    page = { raw: Buffer.from(h), gz: zlib.gzipSync(h) };
  }
  return page;
}

http.createServer(async (req, res) => {
  try {
    const url = req.url.split('?')[0];
    const sid = /(?:^|; )sid=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1];
    const authed = !!sid && sessions.has(sid);
    const hasPass = !!env.APP_PASSWORD || !!user();
    const local = !env.RENDER && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    if (url === '/qari' || url === '/nazim') return send(res, 303, '', 'text/plain', { Location: '/',
      'Set-Cookie': url === '/qari' ? 'only=qari; Max-Age=31536000; SameSite=Lax; Path=/' : 'only=; Max-Age=0; Path=/' });
    if (url === '/login' && req.method === 'POST') {
      if (Date.now() < lockUntil) return send(res, 429, 'Zyada ghalat koshishein. Ek minute baad try karein.', 'text/plain');
      const pass = new URLSearchParams(await read(req, 2000)).get('password') || '';
      let good;
      if (env.APP_PASSWORD) good = same(pass, env.APP_PASSWORD);
      else if (user()) good = same(hash(pass, user().salt), user().hash);
      else {
        if (!local || pass.length < 8) return send(res, 403, 'Online server par APP_PASSWORD set karein. Computer par kam az kam 8 harf ka password banayein.', 'text/plain');
        const salt = crypto.randomBytes(16).toString('hex');
        db.prepare('INSERT INTO auth VALUES(1,?,?)').run(salt, hash(pass, salt)); good = true;
      }
      if (!good) { if (++fails >= 5) { lockUntil = Date.now() + 60000; fails = 0; } return send(res, 401, 'Ghalat password. Wapas ja kar dobara likhein.', 'text/plain'); }
      fails = 0; const id = crypto.randomBytes(24).toString('hex'); sessions.add(id);
      const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      return send(res, 303, '', 'text/plain', { Location: '/', 'Set-Cookie': `sid=${id}; HttpOnly; SameSite=Strict; Path=/${secure}` });
    }
    if (url === '/logout') { sessions.delete(sid); return send(res, 303, '', 'text/plain', { Location: '/' }); }
    if (url === '/' || url === '/index.html') {
      if (!authed) return send(res, 200, loginPage(!hasPass), 'text/html');
      const p = appPage(), gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
      return send(res, 200, gz ? p.gz : p.raw, 'text/html', gz ? { 'Content-Encoding': 'gzip' } : {});
    }
    if (!authed) return send(res, 401, { error: 'login' });
    if (url === '/boot.js' || url === '/sync.js') return send(res, 200, fs.readFileSync(path.join(__dirname, 'public', url.slice(1))), 'text/javascript');
    if (url === '/api/data' && req.method === 'GET') return send(res, 200, latest());
    const mine = req.headers['x-app'] === '1';
    if (url === '/api/data' && req.method === 'PUT' && mine) {
      const { json, baseRev } = JSON.parse(await read(req, 30e6));
      JSON.parse(json);
      const cur = latest().rev;
      if (baseRev !== cur) return send(res, 409, { rev: cur });
      db.prepare('INSERT INTO store VALUES(?,?,?)').run(cur + 1, json, new Date().toISOString());
      db.prepare('DELETE FROM store WHERE rev <= ?').run(cur + 1 - 30); // aakhri 30 versions
      return send(res, 200, { rev: cur + 1 });
    }
    if ((url === '/api/email' || url === '/api/backup-email') && req.method === 'POST' && mine) {
      if (!gmailOn()) return send(res, 503, { error: 'Gmail set nahin. GMAIL_USER aur GMAIL_APP_PASSWORD daalein.' });
      try {
        if (url === '/api/backup-email') await backup();
        else {
          const { to, subject, text } = JSON.parse(await read(req, 100e3));
          if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(to || '') || !text) return send(res, 400, { error: 'Sahi email aur message likhein' });
          await mail(to, String(subject || 'Madarsa').slice(0, 200), String(text));
        }
        return send(res, 200, { ok: true });
      } catch (e) { console.error('Email:', e.message); return send(res, 502, { error: 'Email nahin gayi. App Password check karein.' }); }
    }
    send(res, 404, { error: 'not found' });
  } catch (e) { console.error(e.message); if (!res.headersSent) send(res, 400, { error: 'bad request' }); }
}).listen(PORT, HOST, () => console.log(`Chal gaya: http://localhost:${PORT}`));
