// Notifications ANIMEDEX (Web Push sans contenu chiffré : le service worker vient chercher le texte dans sa « boîte »).
//  GET  /api/push?a=key    -> clé publique VAPID
//  POST /api/push?a=sub    -> enregistre / met à jour un abonnement {sub, u, f:[{al,i,t}], p:{d,e,g}}
//  POST /api/push?a=unsub  -> le supprime
//  POST /api/push?a=inbox  -> (service worker) messages en attente pour cet abonnement {endpoint}
//  POST /api/push?a=poke   -> invitation de jeu / demande d'ami / message d'un ami {to, k, n}
//  GET  /api/push?a=cron   -> défi du jour (Vercel Cron, une fois par jour maximum)
//  GET  /api/push?a=tick   -> nouveaux épisodes sortis (appelé toutes les 15 min par GitHub Actions)
// Abonnements stockés dans Firestore (chat_meta/ps_<id>) ; anciens abonnements encore lus dans Vercel Blob (push/).
// Les clés VAPID sont dérivées côté serveur du secret BLOB_READ_WRITE_TOKEN : aucune clé n'est stockée dans le code.
const crypto = require('crypto');
const { put, del, list } = require('@vercel/blob');
const SUB = 'https://animedexfr.fr';
const N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
const FS_KEY = 'AIzaSyA3TQ1qM2DkJiYoLv7TbmhJl-By3QwDq1Y'; // clé publique Firebase (déjà présente dans le site)
const FS = 'https://firestore.googleapis.com/v1/projects/lyrikanimemanga/databases/(default)/documents';
const COL = 'chat_meta';

const b64u = (b) => Buffer.from(b).toString('base64url');
function idOf(endpoint) { return crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 40); }
function okEndpoint(e) { try { const u = new URL(e); return u.protocol === 'https:' && e.length < 1000; } catch (_) { return false; } }
const txt = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

let KEYS = null;
function keys() {
  if (KEYS) return KEYS;
  const seed = process.env.VAPID_SEED || process.env.BLOB_READ_WRITE_TOKEN;
  if (!seed) throw new Error('secret manquant');
  const raw = crypto.createHmac('sha256', 'animedex-vapid-v1').update(seed).digest();
  let d = (BigInt('0x' + raw.toString('hex')) % (N - 1n)) + 1n;
  const dBuf = Buffer.from(d.toString(16).padStart(64, '0'), 'hex');
  const ecdh = crypto.createECDH('prime256v1'); ecdh.setPrivateKey(dBuf);
  const pub = ecdh.getPublicKey();
  const priv = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: b64u(dBuf), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' });
  KEYS = { pub: b64u(pub), priv };
  return KEYS;
}

function vapidJwt(audience) {
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUB }));
  const sig = crypto.sign('sha256', Buffer.from(head + '.' + body), { key: keys().priv, dsaEncoding: 'ieee-p1363' });
  return head + '.' + body + '.' + b64u(sig);
}

async function sendOne(endpoint, urgency) {
  const aud = new URL(endpoint).origin;
  const r = await fetch(endpoint, {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { TTL: '43200', Urgency: urgency || 'normal', 'Content-Length': '0', Authorization: 'vapid t=' + vapidJwt(aud) + ', k=' + keys().pub }
  });
  return r.status;
}

// ---------- Firestore (REST) ----------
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
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) return decF(v.mapValue.fields || {});
  return null;
}
function decF(f) { const o = {}; for (const k of Object.keys(f || {})) o[k] = dec(f[k]); return o; }
async function fsGet(id) {
  const r = await fetch(`${FS}/${COL}/${id}?key=${FS_KEY}`, { signal: AbortSignal.timeout(8000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('fs get ' + r.status);
  return decF((await r.json()).fields);
}
async function fsPatch(id, data) {
  const ks = Object.keys(data); const f = {}; ks.forEach((k) => { f[k] = enc(data[k]); });
  const mask = ks.map((k) => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
  const r = await fetch(`${FS}/${COL}/${id}?key=${FS_KEY}&${mask}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: f }), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('fs patch ' + r.status);
}
async function fsDel(id) { await fetch(`${FS}/${COL}/${id}?key=${FS_KEY}`, { method: 'DELETE', signal: AbortSignal.timeout(8000) }); }
async function fsQuery(field, op, value, limit) {
  const r = await fetch(`${FS}:runQuery?key=${FS_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: COL }], where: { fieldFilter: { field: { fieldPath: field }, op, value: enc(value) } }, limit: limit || 500 } })
  });
  if (!r.ok) throw new Error('fs query ' + r.status);
  return (await r.json()).filter((x) => x.document).map((x) => ({ id: x.document.name.split('/').pop(), ...decF(x.document.fields) }));
}

// ajoute un message dans la boîte de l'abonnement puis réveille son service worker
async function deliver(s, item, extra) {
  const ib = (Array.isArray(s.ib) ? s.ib : []).filter((x) => x && x.g !== item.g).slice(-6);
  ib.push({ t: item.t, b: item.b, u: item.u || '/', g: item.g, ts: Date.now(), d: false });
  await fsPatch(s.id, Object.assign({ ib }, extra || {}));
  try {
    const st = await sendOne(s.e, item.urg);
    if (st === 404 || st === 410) { await fsDel(s.id); return 'gone'; }
    return st >= 200 && st < 300 ? 'sent' : 'failed';
  } catch (_) { return 'failed'; }
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (_) { return null; } }
  return await new Promise((res) => { let d = ''; req.on('data', (c) => { d += c; if (d.length > 20000) req.destroy(); }); req.on('end', () => { try { res(JSON.parse(d)); } catch (_) { res(null); } }); });
}

function parisDay() { return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date()); }

const AIRING = `query($a:Int,$b:Int,$p:Int){Page(page:$p,perPage:50){pageInfo{hasNextPage}airingSchedules(airingAt_greater:$a,airingAt_lesser:$b,sort:TIME){episode airingAt mediaId media{isAdult episodes title{romaji english}}}}}`;

module.exports = async (req, res) => {
  const a = (req.query && req.query.a) || '';
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (a === 'key') return res.status(200).json({ key: keys().pub });

    if (a === 'sub' || a === 'unsub') {
      if (req.method !== 'POST') return res.status(405).json({ error: 'POST attendu' });
      const b = (await readBody(req)) || {};
      const sub = b.sub || b; const endpoint = sub && sub.endpoint;
      if (!endpoint || !okEndpoint(endpoint)) return res.status(400).json({ error: 'abonnement invalide' });
      const id = idOf(endpoint), path = 'push/' + id + '.json';
      if (a === 'unsub') {
        await fsDel('ps_' + id).catch(() => {});
        try { const l = await list({ prefix: path }); if (l.blobs[0]) await del(l.blobs[0].url); } catch (_) {}
        return res.status(200).json({ ok: true });
      }
      const data = { e: endpoint, ts: Date.now() };
      if (b.sub) {
        // nouveau format : préférences + séries suivies
        const p = b.p || {};
        data.pd = p.d !== false; data.pe = p.e !== false; data.pg = p.g !== false;
        data.pu = typeof b.u === 'string' && /^[ug][a-z0-9]{1,40}$/i.test(b.u) ? b.u : '';
        const f = Array.isArray(b.f) ? b.f.slice(0, 300) : [];
        data.pf = []; data.pn = {};
        f.forEach((x) => { const al = parseInt(x && x.al, 10); if (al > 0 && al < 1e7 && data.pf.indexOf(al) < 0) { data.pf.push(al); data.pn['a' + al] = { i: txt(x.i, 80), t: txt(x.t, 80) }; } });
        await fsPatch('ps_' + id, data);
        if (b.legacy) { try { const l = await list({ prefix: path }); if (l.blobs[0]) await del(l.blobs[0].url); } catch (_) {} }
      } else {
        // ancien format (rappel du défi uniquement)
        const cur = await fsGet('ps_' + id).catch(() => null);
        if (cur) await fsPatch('ps_' + id, { e: endpoint, ts: Date.now(), pd: true });
        else await put(path, JSON.stringify({ endpoint, ts: Date.now() }), { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' });
      }
      return res.status(200).json({ ok: true });
    }

    if (a === 'inbox') {
      if (req.method !== 'POST') return res.status(405).json({ error: 'POST attendu' });
      const b = (await readBody(req)) || {};
      if (!b.endpoint || !okEndpoint(b.endpoint)) return res.status(400).json({ error: 'abonnement invalide' });
      const id = 'ps_' + idOf(b.endpoint);
      const s = await fsGet(id);
      if (!s || s.e !== b.endpoint) return res.status(200).json({ legacy: true, items: [] });
      const ib = Array.isArray(s.ib) ? s.ib : [];
      const items = ib.filter((x) => x && !x.d).map(({ t, b: bb, u, g, ts }) => ({ t, b: bb, u, g, ts }));
      const last = ib.filter((x) => x && x.d).slice(-1).map(({ t, b: bb, u, g, ts }) => ({ t, b: bb, u, g, ts }))[0] || null;
      if (items.length) await fsPatch(id, { ib: ib.map((x) => Object.assign({}, x, { d: true })).slice(-6) });
      return res.status(200).json({ items, last });
    }

    if (a === 'poke') {
      if (req.method !== 'POST') return res.status(405).json({ error: 'POST attendu' });
      const b = (await readBody(req)) || {};
      const to = String(b.to || ''); if (!/^u[a-z0-9]{1,40}$/i.test(to)) return res.status(400).json({ error: 'destinataire invalide' });
      const who = txt(b.n, 30) || 'Un ami';
      const K = { game: ['🎮 Invitation à jouer', who + ' t\'invite à une partie' + (b.g ? ' de ' + txt(b.g, 30) : '') + ' sur ANIMEDEX', '/?amis=1', 30e3],
        friend: ['👋 Nouvelle demande d\'ami', who + ' veut t\'ajouter en ami sur ANIMEDEX', '/?amis=1', 60e3],
        msg: ['💬 Nouveau message', who + ' t\'a envoyé un message', '/?amis=1', 10 * 60e3] }[b.k];
      if (!K) return res.status(400).json({ error: 'type inconnu' });
      const subs = (await fsQuery('pu', 'EQUAL', to, 10)).filter((s) => s.pg !== false && s.e);
      let sent = 0;
      for (const s of subs) {
        const lp = (s.lp && s.lp[b.k]) || 0;
        if (Date.now() - lp < K[3]) continue; // anti-spam
        const r = await deliver(s, { t: K[0], b: K[1], u: K[2], g: 'p-' + b.k, urg: 'high' }, { lp: Object.assign({}, s.lp || {}, { [b.k]: Date.now() }) });
        if (r === 'sent') sent++;
      }
      return res.status(200).json({ sent });
    }

    if (a === 'tick') {
      const now = Math.floor(Date.now() / 1000);
      const st = (await fsGet('push_tick')) || {};
      const last = st.at || now - 900;
      if (now - last < 8 * 60) return res.status(200).json({ skipped: 'trop tôt' });
      const from = Math.max(last, now - 6 * 3600);
      await fsPatch('push_tick', { at: now });
      const eps = [];
      for (let p = 1; p <= 3; p++) {
        const r = await fetch('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query: AIRING, variables: { a: from, b: now, p } }), signal: AbortSignal.timeout(10000) });
        if (!r.ok) { await fsPatch('push_tick', { at: last }); return res.status(502).json({ error: 'anilist ' + r.status }); }
        const pg = (await r.json()).data.Page; eps.push(...pg.airingSchedules.filter((x) => x.media && !x.media.isAdult));
        if (!pg.pageInfo.hasNextPage) break;
      }
      let sent = 0, gone = 0, failed = 0, hit = 0;
      for (const ep of eps) {
        const subs = await fsQuery('pf', 'ARRAY_CONTAINS', ep.mediaId, 500);
        for (const s of subs) {
          if (s.pe === false || !s.e) continue; hit++;
          const n = (s.pn && s.pn['a' + ep.mediaId]) || {};
          const title = n.t || ep.media.title.english || ep.media.title.romaji;
          const fin = ep.media.episodes && ep.episode >= ep.media.episodes ? ' (dernier épisode !)' : '';
          const r = await deliver(s, { t: '📺 ' + title, b: 'L\'épisode ' + ep.episode + fin + ' vient de sortir au Japon. Il arrive en streaming très bientôt.', u: n.i ? '/#anime/' + encodeURIComponent(n.i) : '/', g: 'ep-' + ep.mediaId + '-' + ep.episode });
          if (r === 'sent') sent++; else if (r === 'gone') gone++; else failed++;
        }
      }
      return res.status(200).json({ episodes: eps.length, hit, sent, gone, failed });
    }

    if (a === 'cron') {
      // Autorisé si le secret de Vercel Cron est présent, sinon une seule fois par jour (anti-spam)
      const auth = req.headers['authorization'] || '';
      const cronOk = process.env.CRON_SECRET && auth === 'Bearer ' + process.env.CRON_SECRET;
      const day = parisDay();
      const lastL = await list({ prefix: 'meta/last-' });
      if (!cronOk && lastL.blobs.some((b) => b.pathname === 'meta/last-' + day + '.txt')) return res.status(200).json({ skipped: 'déjà envoyé aujourd\'hui' });
      for (const b of lastL.blobs) { try { await del(b.url); } catch (_) {} }
      await put('meta/last-' + day + '.txt', day, { access: 'public', addRandomSuffix: false, allowOverwrite: true, contentType: 'text/plain' });
      let sent = 0, gone = 0, failed = 0;
      // abonnements Firestore (défi activé)
      try {
        const subs = await fsQuery('pd', 'EQUAL', true, 1000);
        for (const s of subs) {
          if (!s.e) continue;
          const r = await deliver(s, { t: '🎯 Le défi du jour est dispo !', b: '5 nouvelles questions t’attendent sur ANIMEDEX. Garde ta série 🔥', u: '/?daily=1', g: 'daily' });
          if (r === 'sent') sent++; else if (r === 'gone') gone++; else failed++;
        }
      } catch (_) { failed++; }
      // anciens abonnements (Blob)
      let cursor;
      do {
        const page = await list({ prefix: 'push/', cursor, limit: 500 });
        cursor = page.hasMore ? page.cursor : undefined;
        for (const blob of page.blobs) {
          try {
            const sub = await (await fetch(blob.url + '?t=' + Date.now())).json();
            const stt = await sendOne(sub.endpoint);
            if (stt === 404 || stt === 410) { await del(blob.url); gone++; }
            else if (stt >= 200 && stt < 300) sent++; else failed++;
          } catch (_) { failed++; }
        }
      } while (cursor);
      return res.status(200).json({ sent, gone, failed });
    }
    return res.status(404).json({ error: 'action inconnue' });
  } catch (e) {
    return res.status(500).json({ error: 'erreur serveur' });
  }
};
