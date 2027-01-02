// /calendrier : sorties d'épisodes des 7 prochains jours, rendues côté serveur (données AniList, cache CDN 30 min).
const SH = require('./_shell.json');
const SLUG = {};
for (const a of require('./_fiches.json').anime) SLUG[norm(a.title)] = a.id;
function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ''); }
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SITE = 'https://animedexfr.fr', TZ = 'Europe/Paris', MINPOP = 4000;
const OK = /crunchyroll|netflix|adn|disney|prime video|hidive|hulu|youtube|max$/i;
const Q = 'query($a:Int,$b:Int,$p:Int){Page(page:$p,perPage:50){pageInfo{hasNextPage}airingSchedules(airingAt_greater:$a,airingAt_lesser:$b,sort:TIME){airingAt episode media{id title{romaji english}format episodes isAdult popularity countryOfOrigin coverImage{large}externalLinks{site url type}}}}}';
const X = {
  fr: { t: "Calendrier des sorties anime de la semaine | ANIMEDEX", h: 'Le calendrier', d: "Quel épisode sort aujourd'hui ? Les sorties d'animés jour par jour, avec l'heure et les plateformes.", l: "Les épisodes qui sortent cette semaine, jour par jour. Heures de Paris, au moment de la diffusion au Japon : sur les plateformes, compte parfois un peu plus.", ep: 'Épisode', today: "Aujourd'hui", tom: 'Demain', last: 'dernier épisode', none: "Le calendrier n'est pas disponible pour le moment. Réessaie dans quelques minutes.", out: 'Sorti', upd: 'Données AniList, mises à jour toutes les 30 minutes.', cta: 'Tu ne sais pas quoi lancer ?', ctp: 'Cinq questions, trois animés choisis pour toi.', ctb: 'Trouver mon prochain anime', loc: 'fr-FR' },
  en: { t: 'Anime release calendar this week | ANIMEDEX', h: 'The calendar', d: 'Which episode is out today? Anime releases day by day, with times and streaming platforms.', l: 'Episodes coming out this week, day by day. Paris time, when they air in Japan: streaming platforms may take a little longer.', ep: 'Episode', today: 'Today', tom: 'Tomorrow', last: 'finale', none: 'The calendar is unavailable right now. Try again in a few minutes.', out: 'Out now', upd: 'AniList data, updated every 30 minutes.', cta: 'Not sure what to start?', ctp: 'Five questions, three anime picked for you.', ctb: 'Find my next anime', loc: 'en-GB' }
};
const dkey = t => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(t * 1000));
const hm = t => new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(t * 1000));

async function week() {
  const now = Math.floor(Date.now() / 1000);
  let a = now - 86400; while (dkey(a) !== dkey(now)) a += 900; // minuit à Paris
  const out = [];
  for (let p = 1; p <= 8; p++) {
    const r = await fetch('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query: Q, variables: { a: a - 900, b: a + 7 * 86400, p } }), signal: AbortSignal.timeout(7000) });
    if (!r.ok) { if (out.length) break; throw new Error('anilist ' + r.status); }
    const g = (await r.json()).data.Page; out.push(...g.airingSchedules);
    if (!g.pageInfo.hasNextPage) break;
  }
  return out.filter(s => s.media && !s.media.isAdult && s.media.countryOfOrigin === 'JP' && s.media.popularity >= MINPOP && s.airingAt >= a - 900);
}

module.exports = async (req, res) => {
  const lg = (req.query || {}).lang === 'en' ? 'en' : 'fr', L = X[lg], P = lg === 'en' ? '/en' : '', url = SITE + P + '/calendrier';
  let list = null; try { list = await week(); } catch (e) { console.error('calendrier', String(e)); }
  const now = Math.floor(Date.now() / 1000), days = new Map();
  (list || []).forEach(s => { const k = dkey(s.airingAt); if (!days.has(k)) days.set(k, []); days.get(k).push(s); });
  const t0 = dkey(now), t1 = dkey(now + 86400);
  const name = (k, short) => k === t0 ? L.today : k === t1 ? L.tom : new Intl.DateTimeFormat(L.loc, { timeZone: 'UTC', weekday: short ? 'short' : 'long', day: 'numeric', ...(short ? {} : { month: 'long' }) }).format(new Date(k + 'T12:00:00Z'));
  const item = s => {
    const m = s.media, t = m.title.english || m.title.romaji, id = SLUG[norm(m.title.english)] || SLUG[norm(m.title.romaji)];
    const seen = {}, ln = m.externalLinks.filter(l => l.type === 'STREAMING' && OK.test(l.site) && /^https?:\/\//.test(l.url) && !seen[l.site] && (seen[l.site] = 1)).slice(0, 3);
    return `<li${s.airingAt < now ? ' class="o"' : ''}><time datetime="${new Date(s.airingAt * 1000).toISOString()}">${hm(s.airingAt)}</time><img loading="lazy" src="${esc(m.coverImage.large)}" alt="" width="52" height="74"><div><b>${id ? `<a href="${P}/anime/${id}">${esc(t)}</a>` : esc(t)}</b><span>${L.ep} ${s.episode}${m.episodes === s.episode && m.episodes > 1 ? ' · ' + L.last : ''}${s.airingAt < now ? ' · ' + L.out : ''}</span>${ln.length ? `<p>${ln.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.site)}</a>`).join('')}</p>` : ''}</div></li>`;
  };
  const ks = [...days.keys()].slice(0, 7);
  const body = ks.length ? `<nav class="dn" aria-label="${L.h}">${ks.map(k => `<a href="#j${k}">${esc(name(k, 1))}</a>`).join('')}</nav>` + ks.map(k => `<section id="j${k}"><h2>${esc(name(k))}</h2><ul class="cal">${days.get(k).map(item).join('')}</ul></section>`).join('') : `<p class="lede">${L.none}</p>`;
  const ld = ks.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'ItemList', name: L.h, itemListElement: list.slice(0, 60).map((s, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'TVEpisode', episodeNumber: s.episode, name: `${s.media.title.english || s.media.title.romaji} · ${L.ep} ${s.episode}`, datePublished: new Date(s.airingAt * 1000).toISOString(), partOfSeries: { '@type': 'TVSeries', name: s.media.title.english || s.media.title.romaji } } })) }).replace(/</g, '\\u003c')}</script>` : '';
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', ks.length ? 'public, s-maxage=1800, stale-while-revalidate=21600' : 'no-store');
  const S = SH[lg];
  return res.status(ks.length ? 200 : 503).send(`<!doctype html><html lang="${lg}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${L.t}</title><meta name="description" content="${esc(L.d)}"><link rel="canonical" href="${url}"><link rel="alternate" hreflang="fr" href="${SITE}/calendrier"><link rel="alternate" hreflang="en" href="${SITE}/en/calendrier"><link rel="alternate" hreflang="x-default" href="${SITE}/calendrier">
<meta property="og:type" content="website"><meta property="og:site_name" content="ANIMEDEX"><meta property="og:title" content="${esc(L.t)}"><meta property="og:description" content="${esc(L.d)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}/og-image.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon-192-v2.png"><link rel="apple-touch-icon" href="/apple-touch-icon-v2.png"><link rel="preconnect" href="https://s4.anilist.co"><meta name="theme-color" content="#ffffff">${ld}${SH.links}<style>${SH.css}</style></head><body>${S.header}<main><div class="tw"><h1 class="hub">${L.h}</h1><p class="lede">${L.l}</p>${body}<a class="ctab" href="${P}/quel-anime"><span><strong>${L.cta}</strong>${L.ctp}</span><b class="btn p">${L.ctb} →</b></a><p class="legal">${L.upd}</p></div></main>${S.foot}</body></html>`);
};
