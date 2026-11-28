// Outils serveur Firebase partagés (fichier préfixé par « _ » : ce n'est pas une route).
//  - verifyIdToken : vérifie un jeton de connexion Firebase envoyé par le site
//  - fsFetch : appels Firestore authentifiés avec le compte « serveur » d'ANIMEDEX
// Aucun secret n'est écrit dans le code : tout est dérivé du secret BLOB_READ_WRITE_TOKEN de Vercel.
const crypto = require('crypto');
const PROJECT = 'lyrikanimemanga';
const API_KEY = 'AIzaSyA3TQ1qM2DkJiYoLv7TbmhJl-By3QwDq1Y'; // clé publique Firebase (déjà présente dans le site)
const FS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const SERVER_EMAIL = 'push-server@animedexfr.fr';

function seed() {
  const s = process.env.VAPID_SEED || process.env.BLOB_READ_WRITE_TOKEN;
  if (!s) throw new Error('secret manquant');
  return s;
}
function derive(label) { return crypto.createHmac('sha256', 'animedex-' + label).update(seed()).digest(); }

// ---------- vérification des jetons Firebase (RS256) ----------
let CERTS = null, CERTS_EXP = 0;
async function certs() {
  if (CERTS && Date.now() < CERTS_EXP) return CERTS;
  const r = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com', { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('certs ' + r.status);
  const m = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
  CERTS = await r.json(); CERTS_EXP = Date.now() + (m ? +m[1] * 1000 : 3600e3);
  return CERTS;
}
async function verifyIdToken(tok) {
  if (typeof tok !== 'string' || tok.length > 4000) throw new Error('jeton invalide');
  const [h, p, s] = tok.split('.');
  if (!h || !p || !s) throw new Error('jeton invalide');
  const head = JSON.parse(Buffer.from(h, 'base64url').toString());
  const body = JSON.parse(Buffer.from(p, 'base64url').toString());
  if (head.alg !== 'RS256') throw new Error('alg');
  const c = (await certs())[head.kid]; if (!c) throw new Error('kid');
  const ok = crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), new crypto.X509Certificate(c).publicKey, Buffer.from(s, 'base64url'));
  if (!ok) throw new Error('signature');
  const now = Math.floor(Date.now() / 1000);
  if (body.aud !== PROJECT || body.iss !== 'https://securetoken.google.com/' + PROJECT) throw new Error('aud');
  if (!(body.exp > now) || !(body.iat <= now + 300) || !body.sub) throw new Error('exp');
  return { uid: body.sub, email: body.email ? String(body.email).toLowerCase() : '', verified: !!body.email_verified, provider: (body.firebase || {}).sign_in_provider || '', name: body.name || '' };
}

// ---------- compte serveur pour Firestore ----------
let TOK = null, TOK_EXP = 0, SUID = '';
async function serverToken() {
  if (TOK && Date.now() < TOK_EXP) return TOK;
  const password = derive('fs-server-v1').toString('hex');
  const call = (ep) => fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${ep}?key=${API_KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: SERVER_EMAIL, password, returnSecureToken: true }), signal: AbortSignal.timeout(8000) });
  let r = await call('signInWithPassword'); let j = await r.json();
  if (!r.ok && /EMAIL_NOT_FOUND|INVALID_LOGIN_CREDENTIALS/.test((j.error || {}).message || '')) { r = await call('signUp'); j = await r.json(); }
  if (!r.ok) throw new Error('auth serveur ' + ((j.error || {}).message || r.status));
  TOK = j.idToken; SUID = j.localId; TOK_EXP = Date.now() + (+j.expiresIn - 300) * 1000;
  return TOK;
}
async function fsFetch(path, opt) {
  opt = opt || {};
  const headers = Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + await serverToken() }, opt.headers || {});
  return fetch(path.startsWith('http') ? path : FS + path, Object.assign({}, opt, { headers, signal: AbortSignal.timeout(opt.timeout || 10000) }));
}

// ---------- conversion des valeurs Firestore ----------
function enc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  const f = {}; for (const k of Object.keys(v)) f[k] = enc(v[k]); return { mapValue: { fields: f } };
}
function dec(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) return decF(v.mapValue.fields || {});
  return null;
}
function decF(f) { const o = {}; for (const k of Object.keys(f || {})) o[k] = dec(f[k]); return o; }

module.exports = { PROJECT, API_KEY, FS, SERVER_EMAIL, derive, verifyIdToken, serverToken, serverUid: () => SUID, fsFetch, enc, dec, decF };
