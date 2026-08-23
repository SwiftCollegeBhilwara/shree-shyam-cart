const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, 'data.json');
const sessions = new Map();
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'shreeshyamcart123';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '8859919249';

const starterProducts = [
  ['Oxidised Silver Earring Combo',999,'Oxidised Silver','oxidised-earrings-1.jpeg'],['Premium Black Jewellery Organiser',599,'Jewellery Storage','jewellery-box.jpeg'],['Handpicked Oxidised Earring Set',899,'Oxidised Silver','oxidised-earrings-2.jpeg'],['Traditional Oxidised Earrings Collection',799,'Oxidised Silver','oxidised-earrings-3.jpeg'],['Classic Jhumka Earring Set',649,'Oxidised Silver','oxidised-earrings-1.jpeg'],['Velvet Jewellery Travel Case',499,'Jewellery Storage','jewellery-box.jpeg'],['Silver Tone Chandbali Earrings',749,'Oxidised Silver','oxidised-earrings-2.jpeg'],['Boho Oxidised Statement Earrings',699,'Oxidised Silver','oxidised-earrings-3.jpeg'],['Festive Silver Earring Collection',1099,'Oxidised Silver','oxidised-earrings-1.jpeg'],['Compact Earring Storage Box',549,'Jewellery Storage','jewellery-box.jpeg'],['Ethnic Oxidised Drop Earrings',599,'Oxidised Silver','oxidised-earrings-2.jpeg'],['Vintage Silver Tone Jhumkas',699,'Oxidised Silver','oxidised-earrings-3.jpeg'],['Designer Oxidised Earring Gift Set',1199,'Oxidised Silver','oxidised-earrings-1.jpeg'],['Premium Jewellery Organiser Box',649,'Jewellery Storage','jewellery-box.jpeg'],['Everyday Oxidised Earring Pair',449,'Oxidised Silver','oxidised-earrings-2.jpeg']
].map(([name, price, category, image], i) => ({ id: `p${i + 1}`, name, price, category, description: 'A beautifully detailed piece selected to bring effortless charm to your everyday and festive looks.', image: `/assets/${image}` }));

function readData() {
  if (!fs.existsSync(DATA_FILE)) return { products: starterProducts, orders: [], settings: { whatsapp: '8859919249', upiId: '8859919249-4@ybl', qrImage: '/assets/phonepe-qr.jpeg' } };
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}
function writeData(data) { fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2)); }
function json(res, status, data) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); }
function body(req) { return new Promise((resolve, reject) => { let raw = ''; req.on('data', c => raw += c); req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(); } }); }); }
function cookie(req) { return (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('session='))?.slice(8); }
function admin(req) { const token = cookie(req); return token && sessions.has(token); }
function safeProduct(p) { const images = Array.isArray(p.images) ? p.images.slice(0, 4).map(String).filter(Boolean) : (p.image ? [String(p.image)] : []); return { id: p.id || crypto.randomUUID(), name: String(p.name || '').trim(), price: Number(p.price || 0), category: String(p.category || 'Jewellery'), description: String(p.description || ''), image: images[0] || '', images }; }

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`); const key = `${req.method} ${url.pathname}`;
  try {
    if (key === 'GET /api/store') { const d = readData(); return json(res, 200, { products: d.products, settings: d.settings }); }
    if (key === 'POST /api/login') { const b = await body(req); if (b.username !== ADMIN_USERNAME || b.password !== ADMIN_PASSWORD) return json(res, 401, { error: 'Invalid username or password.' }); const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, Date.now()); res.writeHead(200, { 'Set-Cookie': `session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`, 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: true })); }
    if (key === 'POST /api/logout') { const token = cookie(req); sessions.delete(token); res.writeHead(200, { 'Set-Cookie': 'session=; Path=/; Max-Age=0' }); return res.end(); }
    if (key === 'GET /api/admin') { if (!admin(req)) return json(res, 401, { error: 'Login required.' }); return json(res, 200, readData()); }
    if (key === 'POST /api/orders') { const b = await body(req); if (!b.customer?.name || !b.customer?.phone || !Array.isArray(b.items) || !b.items.length) return json(res, 400, { error: 'Please complete your details and cart.' }); const d = readData(); const order = { id: `SSC-${Date.now().toString().slice(-7)}`, createdAt: new Date().toISOString(), customer: b.customer, items: b.items, total: Number(b.total || 0), status: 'Payment pending' }; d.orders.unshift(order); writeData(d); return json(res, 201, { order, settings: d.settings }); }
    if (!admin(req) && (key === 'POST /api/products' || key.startsWith('DELETE /api/products/') || key.startsWith('PUT /api/products/') || key === 'PUT /api/settings' || key.startsWith('PUT /api/orders/'))) return json(res, 401, { error: 'Login required.' });
    if (key === 'POST /api/products') { const d = readData(); const p = safeProduct(await body(req)); if (!p.name || !p.price) return json(res, 400, { error: 'Name and price are required.' }); d.products.unshift(p); writeData(d); return json(res, 201, p); }
    if (key.startsWith('PUT /api/products/')) { const d = readData(); const index = d.products.findIndex(p => p.id === url.pathname.split('/').pop()); if (index < 0) return json(res, 404, { error: 'Not found' }); const p = safeProduct({ ...(await body(req)), id: d.products[index].id }); if (!p.name || !p.price) return json(res, 400, { error: 'Name and price are required.' }); d.products[index] = p; writeData(d); return json(res, 200, p); }
    if (key.startsWith('DELETE /api/products/')) { const d = readData(); d.products = d.products.filter(p => p.id !== url.pathname.split('/').pop()); writeData(d); return json(res, 200, { ok: true }); }
    if (key === 'PUT /api/settings') { const d = readData(); d.settings = { ...d.settings, ...(await body(req)) }; writeData(d); return json(res, 200, d.settings); }
    if (key.startsWith('PUT /api/orders/')) { const d = readData(); const o = d.orders.find(x => x.id === url.pathname.split('/').pop()); if (!o) return json(res, 404, { error: 'Not found' }); o.status = (await body(req)).status || o.status; writeData(d); return json(res, 200, o); }
  } catch { return json(res, 400, { error: 'Could not process this request.' }); }
  const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1); const resolved = path.normalize(path.join(ROOT, 'public', file));
  if (file === 'index.html' && fs.existsSync(resolved)) { const page = fs.readFileSync(resolved, 'utf8').replace('</footer>', '<p style="color:#d7b874;margin:0">Contact support: <a style="color:#f9f4e9" href="tel:+918859919249">+91 88599 19249</a> · <a style="color:#f9f4e9" href="mailto:ecommercebygaurav@gmail.com">ecommercebygaurav@gmail.com</a></p></footer>'); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(page); }
  if (!resolved.startsWith(path.join(ROOT, 'public')) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
  const ext = path.extname(resolved); const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' }; res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' }); fs.createReadStream(resolved).pipe(res);
});
server.listen(PORT, () => console.log(`Shri Shyam Cart is live at http://localhost:${PORT}`));
