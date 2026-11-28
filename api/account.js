// Comptes ANIMEDEX : passage des anciens comptes vers Firebase Authentication.
//  POST /api/account?a=import  -> (une seule fois) met les anciens comptes à l'abri dans un coffre chiffré
//                                 et efface les e-mails / mots de passe de la base publique
//  POST /api/account?a=legacy  -> {id, pass} vérifie un ancien identifiant/mot de passe (limité en nombre d'essais)
//  POST /api/account?a=claim   -> {token, proof?} récupère les données d'un ancien compte pour le nouveau compte Firebase
// Le coffre est chiffré (AES-256-GCM) avec une clé dérivée du secret BLOB_READ_WRITE_TOKEN.
const crypto = require('crypto');
const { put, list } = require('@vercel/blob');
const FB = require('./_fb');

const ALLOWED = ['https://animedexfr.fr', 'https://www.animedexfr.fr'];
const hits = new Map();
function limited(key, max, win) {
  const now = Date.now(), h = (hits.get(key) || []).filter((t) => now - t < win);
  h.push(now); hits.set(key, h);
  if (hits.size > 5000) hits.clear();
  return h.length > max;
}
function simpleHash(str) { let h = 5381; for (let i = 0; i < str.length; i++) { h = ((h << 5) + h) + str.charCodeAt(i); h = h & h; } return 'h' + Math.abs(h).toString(16); }
const oldUid = (email) => 'u' + simpleHash(String(email).toLowerCase());

// ---------- coffre chiffré ----------
const VAULT = () => 'vault/' + FB.derive('vault-path-v1').toString('hex').slice(0, 40) + '.bin';
function seal(obj) {
  const key = FB.derive('vault-key-v1'), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]);
}
function open(buf) {
  const key = FB.derive('vault-key-v1');
  const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12)); d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8'));
}
async function vaultUrl() { const l = await list({ prefix: VAULT() }); return l.blobs[0] ? l.blobs[0].url : null; }
let CACHE = null, CACHE_AT = 0;
async function readVault(fresh) {
  if (!fresh && CACHE && Date.now() - CACHE_AT < 60e3) return CACHE;
  const u = await vaultUrl(); if (!u) return null;
  const r = await fetch(u + '?t=' + Date.now()); if (!r.ok) throw new Error('coffre ' + r.status);
  CACHE = open(Buffer.from(await r.arrayBuffer())); CACHE_AT = Date.now(); return CACHE;
}
async function writeVault(v) {
  await put(VAULT(), seal(v), { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/octet-stream', cacheControlMaxAge: 60 });
  CACHE = v; CACHE_AT = Date.now();
}
const proofOf = (email, ts) => crypto.createHmac('sha256', FB.derive('legacy-proof-v1')).update(email + '|' + ts).digest('hex').slice(0, 32);

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (_) { return null; } }
  return await new Promise((res) => { let d = ''; req.on('data', (c) => { d += c; if (d.length > 20000) req.destroy(); }); req.on('end', () => { try { res(JSON.parse(d)); } catch (_) { res(null); } }); });
}

// lecture publique (avant verrouillage) d'un document Firestore
async function pubGet(path) {
  const r = await fetch(`${FB.FS}/${path}?key=${FB.API_KEY}`, { signal: AbortSignal.timeout(8000) });
  if (r.status === 404) return null; if (!r.ok) throw new Error('lecture ' + r.status);
  return FB.decF((await r.json()).fields || {});
}
async function pubWrite(path, data, method) {
  const f = {}; Object.keys(data || {}).forEach((k) => { f[k] = FB.enc(data[k]); });
  const r = await fetch(`${FB.FS}/${path}${path.includes('?') ? '&' : '?'}key=${FB.API_KEY}`, { method: method || 'PATCH', headers: { 'Content-Type': 'application/json' }, body: method === 'DELETE' ? undefined : JSON.stringify({ fields: f }), signal: AbortSignal.timeout(8000) });
  if (!r.ok && r.status !== 404) throw new Error('écriture ' + r.status);
}

module.exports = async (req, res) => {
  const a = (req.query && req.query.a) || '';
  res.setHeader('Cache-Control', 'no-store');
  const origin = req.headers.origin || '';
  if (ALLOWED.includes(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); res.setHeader('Access-Control-Allow-Methods', 'POST'); return res.status(204).end(); }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST attendu' });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  try {
    if (a === 'import') {
      if (await vaultUrl()) return res.status(409).json({ error: 'déjà fait' });
      const data = (await pubGet('animedex/data')) || {};
      const accounts = data.accounts || {}, favorites = data.favorites || {}, ratings = data.ratings || {}, comments = data.comments || {};
      const users = {};
      for (const email of Object.keys(accounts)) {
        const acc = accounts[email] || {}; const em = String(acc.email || email).toLowerCase();
        const ou = oldUid(em);
        let xp = null, ml = null;
        try { xp = await pubGet('chat_meta/xp_' + ou); } catch (_) {}
        try { ml = await pubGet('chat_meta/ml_' + ou); } catch (_) {}
        const profile = Object.assign({}, acc); delete profile.pass;
        users[em] = { pass: acc.pass || null, name: acc.name || '', profile, favorites: favorites[email] || favorites[em] || [], xp, ml, oldUid: ou, claimedBy: null };
      }
      // notes : on garde seulement un total anonyme par fiche
      const agg = {};
      Object.keys(ratings).forEach((k) => { const vals = Object.values(ratings[k] || {}).filter((v) => typeof v === 'number'); if (vals.length) agg[k] = { s: vals.reduce((x, y) => x + y, 0), n: vals.length }; });
      await writeVault({ v: 1, at: Date.now(), users, comments });
      // nouvelles notes anonymes + effacement des données privées de la base publique
      for (const k of Object.keys(agg)) await pubWrite('ratings/' + encodeURIComponent(k) + '?updateMask.fieldPaths=legacy', { legacy: agg[k] });
      for (const em of Object.keys(users)) { await pubWrite('chat_meta/xp_' + users[em].oldUid, null, 'DELETE').catch(() => {}); await pubWrite('chat_meta/ml_' + users[em].oldUid, null, 'DELETE').catch(() => {}); }
      await pubWrite('animedex/data', null, 'DELETE');
      return res.status(200).json({ ok: true, users: Object.keys(users).length, ratings: Object.keys(agg).length, comments: Object.keys(comments).length });
    }

    if (a === 'legacy') {
      const b = (await readBody(req)) || {};
      const id = String(b.id || '').trim().toLowerCase().slice(0, 120), pass = String(b.pass || '');
      if (!id || !pass) return res.status(400).json({ error: 'champs manquants' });
      if (limited('ip:' + ip, 20, 3600e3) || limited('id:' + id, 6, 900e3)) return res.status(429).json({ error: 'trop d\'essais, réessaie plus tard' });
      const v = await readVault(); if (!v) return res.status(200).json({ ok: false });
      let em = v.users[id] ? id : Object.keys(v.users).find((k) => String(v.users[k].name || '').toLowerCase() === id);
      const u = em && v.users[em];
      if (!u || !u.pass || u.pass !== simpleHash(pass)) return res.status(200).json({ ok: false });
      const ts = Date.now();
      return res.status(200).json({ ok: true, email: em, name: u.name, proof: ts + '.' + proofOf(em, ts), short: pass.length < 6, claimed: !!u.claimedBy });
    }

    if (a === 'claim') {
      const b = (await readBody(req)) || {};
      let t; try { t = await FB.verifyIdToken(b.token); } catch (_) { return res.status(401).json({ error: 'connexion requise' }); }
      if (!t.email || t.provider === 'anonymous') return res.status(400).json({ error: 'compte sans e-mail' });
      if (limited('claim:' + t.uid, 10, 3600e3)) return res.status(429).json({ error: 'trop d\'essais' });
      const v = await readVault(true); const u = v && v.users[t.email];
      if (!u) return res.status(200).json({ found: false });
      let ok = t.verified;
      if (!ok && typeof b.proof === 'string') { const [ts, pr] = b.proof.split('.'); ok = Date.now() - +ts < 30 * 60e3 && pr === proofOf(t.email, +ts); }
      if (!ok) return res.status(200).json({ found: true, needProof: true });
      if (u.claimedBy && u.claimedBy !== t.uid) return res.status(200).json({ found: true, claimed: true });
      if (!u.claimedBy) { u.claimedBy = t.uid; u.claimedAt = Date.now(); await writeVault(v); }
      return res.status(200).json({ found: true, profile: u.profile, favorites: u.favorites, xp: u.xp, ml: u.ml, oldUid: u.oldUid });
    }
    return res.status(404).json({ error: 'action inconnue' });
  } catch (e) {
    return res.status(500).json({ error: 'erreur serveur' });
  }
};
