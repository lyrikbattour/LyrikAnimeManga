// Pages de fiches ANIMEDEX pour les moteurs de recherche et les partages.
// /anime/<id> et /manga/<id> : une fiche ; /anime et /manga : la liste complète.
// Les données viennent de api/_fiches.json (générées depuis index.html).
const DATA_FR = require('./_fiches.json');
const EN = require('./_fiches_en.json');
// version anglaise : on fusionne les traductions (résumé, saisons, statut, rôles, genres)
const tg = g => EN.genres[g] || g;
const DATA_EN = {};
for (const t of ['anime', 'manga']) DATA_EN[t] = DATA_FR[t].map(x => {
  const o = EN[t][x.id] || {};
  return Object.assign({}, x, o, {
    genres: (x.genres || []).map(tg),
    status: x.status ? (EN.status[x.status] || x.status) : x.status,
    seasons: x.seasons ? (EN.seasons[x.seasons] || x.seasons) : x.seasons,
    characters: (x.characters || []).map(c => Object.assign({}, c, { role: EN.roles[c.role] || c.role, desc: (o.cdesc && o.cdesc[c.name]) || '' }))
  });
});
const DB = { fr: DATA_FR, en: DATA_EN };
const GEN = require('./_genres.json');
const GSLUG = { fr: {}, en: {} }; for (const k of Object.keys(GEN)) { GSLUG.fr[GEN[k].fr] = k; GSLUG.en[GEN[k].en] = k; }
const ART = { sport: ['meilleurs-animes-de-sport', 'Les meilleurs animés de sport'], drame: ['animes-les-plus-tristes', 'Les animés les plus tristes'], fantasy: ['decouvrir-isekai', "Découvrir l'isekai"], shonen: ['shonen-seinen-shojo-josei', 'Shōnen, seinen, shōjo, josei : les différences'], seinen: ['shonen-seinen-shojo-josei', 'Shōnen, seinen, shōjo, josei : les différences'], action: ['10-animes-pour-debuter', '10 animés pour débuter'], aventure: ['par-ou-commencer-one-piece', 'Par où commencer One Piece ?'] };
const MIN_G = 8;
const gCount = (lg, type, slug) => DB[lg][type].filter(x => (x.genres || []).includes(GEN[slug][lg])).length;
// combats vidéo ANIMEDEX liés à une série
const CB = {"toji-sukuna": ["toji-sukuna", "Toji vs Sukuna", "Toji vs Sukuna", "1:48"], "toji-sabreurs": ["toji-sabreurs", "Toji vs Zoro, Kirito et Trunks", "Toji vs Zoro, Kirito and Trunks", "2:34"], "garou-toji": ["garou-toji", "Garou vs Toji", "Garou vs Toji", "1:17"], "igris-toji": ["igris-toji", "Igris vs Toji", "Igris vs Toji", "1:08"], "jinwoo-saitama": ["jinwoo-saitama", "Jinwoo vs Saitama", "Jinwoo vs Saitama", "1:31"], "madara-saitama": ["madara-saitama", "Madara vs Saitama", "Madara vs Saitama", "1:19"], "garou-saitama": ["garou-vs-saitama", "Garou vs Saitama", "Garou vs Saitama", "0:55"]};
const CBF = {"jjk": ["toji-sukuna", "toji-sabreurs", "garou-toji", "igris-toji"], "one-punch-man-anime": ["garou-toji", "jinwoo-saitama", "madara-saitama", "garou-saitama"], "one-punch-man": ["garou-toji", "jinwoo-saitama", "madara-saitama", "garou-saitama"], "jjk-manga": ["toji-sukuna", "toji-sabreurs", "garou-toji", "igris-toji"], "solo-leveling": ["jinwoo-saitama", "igris-toji"], "naruto": ["madara-saitama"], "naruto-manga": ["madara-saitama"], "one-piece": ["toji-sabreurs"], "one-piece-manga": ["toji-sabreurs"], "sao": ["toji-sabreurs"], "dbz": ["toji-sabreurs"]};
function fights(id) {
  const l = CBF[id]; if (!l) return '';
  const en = LG === 'en';
  return `<h2>${en ? 'Our fights' : 'Nos combats en vidéo'}</h2><p class="lede">${en ? 'AI fan animations made by ANIMEDEX.' : 'Des fan-animations IA réalisées par ANIMEDEX.'}</p><ul class="fights">${l.map(k => `<li><a href="${P}/combat-${k}"><img loading="lazy" src="/videos/${CB[k][0]}-400.webp" alt="" width="400" height="225"><span>▶ ${esc(CB[k][en ? 2 : 1])} <small>${CB[k][3]}</small></span></a></li>`).join('')}</ul>`;
}
let DATA = DATA_FR, LG = 'fr', P = '';
const SITE = 'https://animedexfr.fr';
const IDX = {}; for (const l of ['fr', 'en']) IDX[l] = { anime: new Map(DB[l].anime.map(x => [x.id, x])), manga: new Map(DB[l].manga.map(x => [x.id, x])) };
const TX = {
  fr: { anime: 'Animés', manga: 'Mangas', games: 'Jeux', home: 'Accueil', allA: 'Tous les animés', allM: 'Tous les mangas', privacy: 'Confidentialité', foot: 'ANIMEDEX — encyclopédie fan-made non officielle · les œuvres citées appartiennent à leurs ayants droit', kindA: 'Animé', kindM: 'Manga',
    tItemM: t => `${t} (manga) — résumé et personnages | ANIMEDEX`, tItemA: t => `${t} — résumé, personnages, openings et OST | ANIMEDEX`, cover: 'Couverture de ', open: 'Noter et ajouter à ma liste', listen: 'Écouter les musiques', games2: 'Quiz et jeux',
    chars: t => `Personnages de ${t}`, music: t => `Musiques de ${t}`, where: t => `Où trouver ${t}`, affM: ['Le manga (tome 1)', 'Tous les tomes', 'Produits dérivés'], affA: ['Blu-ray / DVD', 'Le manga', 'Figurines'], affNote: 'Liens affiliés Amazon : ANIMEDEX peut toucher une commission, sans coût pour toi.',
    same: 'Dans le même genre', simCta: t => `Si tu as aimé ${t} : nos 10 conseils →`, simSlug: 'similaires', reco: 'Recommandations', common: 'Point commun : ', unitM: 'mangas à lire', unitA: 'animés à regarder',
    simTitle: (t, n, u) => `Si tu as aimé ${t} : ${n} ${u} ensuite | ANIMEDEX`, simDesc: (t, n, m, g) => `Tu as aimé ${t} ? Voici ${n} ${m ? 'mangas' : 'animés'} du même genre (${g}) à découvrir, avec la raison de chaque conseil.`,
    simH1: t => `Si tu as aimé ${t}`, simLede: (n, u, t, g) => `${n} ${u} ensuite, choisis pour leurs points communs avec ${t} : ${g}.`, back: t => `Revoir la fiche de ${t}`, inApp: "Ouvrir dans l'appli",
    nextM: 'Les mangas à lire ensuite', nextA: 'Les animés à regarder ensuite', crossM: 'En animé aussi', crossA: 'À lire en manga', simNote: "Conseils calculés à partir des genres, de la cible et de l'époque de chaque série du catalogue ANIMEDEX.",
    listTM: n => `Tous les mangas (${n} fiches) | ANIMEDEX`, listTA: n => `Tous les animés (${n} fiches) | ANIMEDEX`, listDM: n => `Les ${n} mangas du catalogue ANIMEDEX : résumé, auteur et personnages de chaque série.`, listDA: n => `Les ${n} animés du catalogue ANIMEDEX : résumé, personnages, openings, endings et OST de chaque série.`,
    catalog: 'Catalogue', az: n => `${n} fiches, de A à Z`, e404: 'Erreur 404', nf: 'Fiche introuvable', nfLede: "Cette fiche n'existe pas ou a changé d'adresse.", seeCat: 'Voir le catalogue', nfDesc: 'Cette fiche est introuvable sur ANIMEDEX.', locale: 'fr_FR', genre: 'Genre', byGenre: 'Par genre', gH1: (g, m) => `${m ? 'Mangas' : 'Animés'} ${g} : les séries à découvrir`, gT: (g, m, n) => `${m ? 'Mangas' : 'Animés'} ${g} : ${n} séries à découvrir | ANIMEDEX`, gPicks: 'Nos incontournables', gAll: (g, n) => `Toutes les séries ${g} (${n})`, gOther: m => `Les autres genres ${m ? 'de mangas' : "d'animés"}`, gCross: (g, m) => `${m ? 'Animés' : 'Mangas'} ${g} →`, gDesc: (g, m, n) => `${n} ${m ? 'mangas' : 'animés'} ${g} à découvrir : nos incontournables et toutes les séries du genre, avec résumé et personnages.`, amazon: 'https://www.amazon.fr/s?k=', tag: 'animedexfr-21' },
  en: { anime: 'Anime', manga: 'Manga', games: 'Games', home: 'Home', allA: 'All anime', allM: 'All manga', privacy: 'Privacy', foot: 'ANIMEDEX: unofficial fan-made encyclopedia · all works belong to their respective rights holders', kindA: 'Anime', kindM: 'Manga',
    tItemM: t => `${t} (manga): synopsis and characters | ANIMEDEX`, tItemA: t => `${t}: synopsis, characters, openings and OST | ANIMEDEX`, cover: 'Cover of ', open: 'Rate and add to my list', listen: 'Listen to the music', games2: 'Quizzes and games',
    chars: t => `${t} characters`, music: t => `${t} music`, where: t => `Where to find ${t}`, affM: ['The manga (volume 1)', 'All volumes', 'Merchandise'], affA: ['Blu-ray / DVD', 'The manga', 'Figures'], affNote: 'Amazon affiliate links: ANIMEDEX may earn a commission at no cost to you.',
    same: 'More like this', simCta: t => `If you liked ${t}: our 10 picks →`, simSlug: 'similar', reco: 'Recommendations', common: 'In common: ', unitM: 'manga to read', unitA: 'anime to watch',
    simTitle: (t, n, u) => `If you liked ${t}: ${n} ${u} next | ANIMEDEX`, simDesc: (t, n, m, g) => `Liked ${t}? Here are ${n} ${m ? 'manga' : 'anime'} in the same genre (${g}) to discover, with the reason for each pick.`,
    simH1: t => `If you liked ${t}`, simLede: (n, u, t, g) => `${n} ${u} next, picked for what they share with ${t}: ${g}.`, back: t => `Back to the ${t} page`, inApp: 'Open in the app',
    nextM: 'Manga to read next', nextA: 'Anime to watch next', crossM: 'Also as an anime', crossA: 'Also as a manga', simNote: 'Picks based on the genre, demographic and era of each series in the ANIMEDEX catalog.',
    listTM: n => `All manga (${n} pages) | ANIMEDEX`, listTA: n => `All anime (${n} pages) | ANIMEDEX`, listDM: n => `The ${n} manga in the ANIMEDEX catalog: synopsis, author and characters for each series.`, listDA: n => `The ${n} anime in the ANIMEDEX catalog: synopsis, characters, openings, endings and OST for each series.`,
    catalog: 'Catalog', az: n => `${n} pages, A to Z`, e404: 'Error 404', nf: 'Page not found', nfLede: "This page doesn't exist or has moved.", seeCat: 'See the catalog', nfDesc: "This page can't be found on ANIMEDEX.", locale: 'en_US', genre: 'Genre', byGenre: 'By genre', gH1: (g, m) => `${g} ${m ? 'manga' : 'anime'}: series to discover`, gT: (g, m, n) => `${g} ${m ? 'manga' : 'anime'}: ${n} series to discover | ANIMEDEX`, gPicks: 'Our must-sees', gAll: (g, n) => `All ${g} series (${n})`, gOther: m => `Other ${m ? 'manga' : 'anime'} genres`, gCross: (g, m) => `${g} ${m ? 'anime' : 'manga'} →`, gDesc: (g, m, n) => `${n} ${g} ${m ? 'manga' : 'anime'} to discover: our must-sees and every series in the genre, with synopsis and characters.`, amazon: 'https://www.amazon.com/s?k=', tag: '' }
};
let L = TX.fr;

const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cut = (s, n) => { s = String(s || ''); if (s.length <= n) return s; const c = s.slice(0, n - 1); return c.slice(0, Math.max(c.lastIndexOf(' '), n - 30)).replace(/[ ,;:.]+$/, '') + '…'; };
const img = u => !u ? '' : (/^https?:\/\//.test(u) ? u : '/' + String(u).replace(/^\/+/, ''));
const amazon = q => L.amazon + encodeURIComponent(q) + (L.tag ? '&tag=' + L.tag : '');

// <shell> généré par pages.py : ne pas modifier à la main
const SHELL = {"links": "<script>try{var t=localStorage.getItem('mx-theme');if(!t&&matchMedia('(prefers-color-scheme: dark)').matches)t='dark';if(t==='dark')document.documentElement.setAttribute('data-theme','dark');}catch(e){}</script>\n<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\"><link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n<link href=\"https://fonts.googleapis.com/css2?family=Archivo+Black&family=Inter:wght@400;600;700;800&family=IBM+Plex+Mono:wght@400;500;700&display=swap\" rel=\"stylesheet\">\n<link rel=\"stylesheet\" href=\"/data/shell-8ba63fdb48.css\">", "script": "<script src=\"/data/shell-a9568c9fb9.js\" defer></script>", "fr": {"foot": "<footer class=\"sh-f\">%NOTE%<br><a href=\"/\">Accueil</a> · <a href=\"/combats\">Combats</a> · <a href=\"/calendrier\">Calendrier</a> · <a href=\"/jeux\">Jeux</a> · <a href=\"/quel-anime\">Quel anime regarder ?</a> · <a href=\"/tier-list\">Tier list</a> · <a href=\"/tournoi\">Tournoi</a> · <a href=\"/anime\">Animés</a> · <a href=\"/manga\">Mangas</a> · <a href=\"/articles/\">Articles</a><br><a href=\"/a-propos.html\">À propos</a> · <a href=\"/contact.html\">Contact</a> · <a href=\"/mentions-legales.html\">Mentions légales</a> · <a href=\"/confidentialite.html\">Confidentialité</a></footer>", "anime": {"h": "<header class=\"sh-h\"><a class=\"sh-b\" href=\"/\"><i></i>ANIMEDEX</a><nav class=\"sh-n\"><a href=\"/\" aria-current=\"page\">Animés</a><a href=\"/?vue=manga\">Mangas</a><a href=\"/combats\">Combats</a><a href=\"/calendrier\">Calendrier</a><a href=\"/jeux\">Jeux</a><a class=\"x\" href=\"/?vue=community\">Communauté</a></nav><a class=\"sh-i\" href=\"%OTHER%\" title=\"English version\" aria-label=\"English version\" hreflang=\"en\">EN</a><a class=\"sh-i\" href=\"/?vue=search\" aria-label=\"Rechercher\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.5-4.5\"/></svg></a><button class=\"sh-i\" id=\"sh-th\" type=\"button\" aria-label=\"Basculer le mode sombre\"><svg class=\"moon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z\"/></svg><svg class=\"sun\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/></svg></button></header>", "t": "<nav class=\"sh-t\" aria-label=\"Navigation principale\"><a href=\"/\" aria-current=page><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"13\" rx=\"1\"/><path d=\"M8 21h8M12 17v4\"/></svg>Animés</a><a href=\"/?vue=manga\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z\"/><path d=\"M4 19V5\"/></svg>Mangas</a><a href=\"/combats\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 4l11 11M4 4v4M4 4h4M20 4L9 15M20 4v4M20 4h-4M12.5 17.5l5-5M6.5 12.5l5 5M16 16l4 4M8 16l-4 4\"/></svg>Combats</a><a href=\"/jeux\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"2\" y=\"7\" width=\"20\" height=\"11\" rx=\"3\"/><path d=\"M7 10v5M4.5 12.5h5M16 11h.01M18.5 14h.01\"/></svg>Jeux</a><a href=\"/?vue=community\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z\"/></svg>Social</a><a href=\"/?vue=profile\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8\"/></svg>Profil</a></nav>"}, "manga": {"h": "<header class=\"sh-h\"><a class=\"sh-b\" href=\"/\"><i></i>ANIMEDEX</a><nav class=\"sh-n\"><a href=\"/\">Animés</a><a href=\"/?vue=manga\" aria-current=\"page\">Mangas</a><a href=\"/combats\">Combats</a><a href=\"/calendrier\">Calendrier</a><a href=\"/jeux\">Jeux</a><a class=\"x\" href=\"/?vue=community\">Communauté</a></nav><a class=\"sh-i\" href=\"%OTHER%\" title=\"English version\" aria-label=\"English version\" hreflang=\"en\">EN</a><a class=\"sh-i\" href=\"/?vue=search\" aria-label=\"Rechercher\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.5-4.5\"/></svg></a><button class=\"sh-i\" id=\"sh-th\" type=\"button\" aria-label=\"Basculer le mode sombre\"><svg class=\"moon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z\"/></svg><svg class=\"sun\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/></svg></button></header>", "t": "<nav class=\"sh-t\" aria-label=\"Navigation principale\"><a href=\"/\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"13\" rx=\"1\"/><path d=\"M8 21h8M12 17v4\"/></svg>Animés</a><a href=\"/?vue=manga\" aria-current=page><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z\"/><path d=\"M4 19V5\"/></svg>Mangas</a><a href=\"/combats\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 4l11 11M4 4v4M4 4h4M20 4L9 15M20 4v4M20 4h-4M12.5 17.5l5-5M6.5 12.5l5 5M16 16l4 4M8 16l-4 4\"/></svg>Combats</a><a href=\"/jeux\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"2\" y=\"7\" width=\"20\" height=\"11\" rx=\"3\"/><path d=\"M7 10v5M4.5 12.5h5M16 11h.01M18.5 14h.01\"/></svg>Jeux</a><a href=\"/?vue=community\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z\"/></svg>Social</a><a href=\"/?vue=profile\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8\"/></svg>Profil</a></nav>"}}, "en": {"foot": "<footer class=\"sh-f\">%NOTE%<br><a href=\"/en\">Home</a> · <a href=\"/en/combats\">Fights</a> · <a href=\"/en/calendrier\">Calendar</a> · <a href=\"/en/jeux\">Games</a> · <a href=\"/en/quel-anime\">What to watch?</a> · <a href=\"/en/tier-list\">Tier list</a> · <a href=\"/en/tournoi\">Tournament</a> · <a href=\"/en/anime\">Anime</a> · <a href=\"/en/manga\">Manga</a><br><a href=\"/a-propos.html\">About</a> · <a href=\"/contact.html\">Contact</a> · <a href=\"/mentions-legales.html\">Legal notice</a> · <a href=\"/confidentialite.html\">Privacy</a></footer>", "anime": {"h": "<header class=\"sh-h\"><a class=\"sh-b\" href=\"/en\"><i></i>ANIMEDEX</a><nav class=\"sh-n\"><a href=\"/en\" aria-current=\"page\">Anime</a><a href=\"/en?vue=manga\">Manga</a><a href=\"/en/combats\">Fights</a><a href=\"/en/calendrier\">Calendar</a><a href=\"/en/jeux\">Games</a><a class=\"x\" href=\"/en?vue=community\">Community</a></nav><a class=\"sh-i\" href=\"%OTHER%\" title=\"Version française\" aria-label=\"Version française\" hreflang=\"fr\">FR</a><a class=\"sh-i\" href=\"/en?vue=search\" aria-label=\"Search\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.5-4.5\"/></svg></a><button class=\"sh-i\" id=\"sh-th\" type=\"button\" aria-label=\"Toggle dark mode\"><svg class=\"moon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z\"/></svg><svg class=\"sun\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/></svg></button></header>", "t": "<nav class=\"sh-t\" aria-label=\"Main navigation\"><a href=\"/en\" aria-current=page><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"13\" rx=\"1\"/><path d=\"M8 21h8M12 17v4\"/></svg>Anime</a><a href=\"/en?vue=manga\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z\"/><path d=\"M4 19V5\"/></svg>Manga</a><a href=\"/en/combats\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 4l11 11M4 4v4M4 4h4M20 4L9 15M20 4v4M20 4h-4M12.5 17.5l5-5M6.5 12.5l5 5M16 16l4 4M8 16l-4 4\"/></svg>Fights</a><a href=\"/en/jeux\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"2\" y=\"7\" width=\"20\" height=\"11\" rx=\"3\"/><path d=\"M7 10v5M4.5 12.5h5M16 11h.01M18.5 14h.01\"/></svg>Games</a><a href=\"/en?vue=community\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z\"/></svg>Social</a><a href=\"/en?vue=profile\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8\"/></svg>Profile</a></nav>"}, "manga": {"h": "<header class=\"sh-h\"><a class=\"sh-b\" href=\"/en\"><i></i>ANIMEDEX</a><nav class=\"sh-n\"><a href=\"/en\">Anime</a><a href=\"/en?vue=manga\" aria-current=\"page\">Manga</a><a href=\"/en/combats\">Fights</a><a href=\"/en/calendrier\">Calendar</a><a href=\"/en/jeux\">Games</a><a class=\"x\" href=\"/en?vue=community\">Community</a></nav><a class=\"sh-i\" href=\"%OTHER%\" title=\"Version française\" aria-label=\"Version française\" hreflang=\"fr\">FR</a><a class=\"sh-i\" href=\"/en?vue=search\" aria-label=\"Search\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.5-4.5\"/></svg></a><button class=\"sh-i\" id=\"sh-th\" type=\"button\" aria-label=\"Toggle dark mode\"><svg class=\"moon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z\"/></svg><svg class=\"sun\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/></svg></button></header>", "t": "<nav class=\"sh-t\" aria-label=\"Main navigation\"><a href=\"/en\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"13\" rx=\"1\"/><path d=\"M8 21h8M12 17v4\"/></svg>Anime</a><a href=\"/en?vue=manga\" aria-current=page><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z\"/><path d=\"M4 19V5\"/></svg>Manga</a><a href=\"/en/combats\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 4l11 11M4 4v4M4 4h4M20 4L9 15M20 4v4M20 4h-4M12.5 17.5l5-5M6.5 12.5l5 5M16 16l4 4M8 16l-4 4\"/></svg>Fights</a><a href=\"/en/jeux\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"2\" y=\"7\" width=\"20\" height=\"11\" rx=\"3\"/><path d=\"M7 10v5M4.5 12.5h5M16 11h.01M18.5 14h.01\"/></svg>Games</a><a href=\"/en?vue=community\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z\"/></svg>Social</a><a href=\"/en?vue=profile\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8\"/></svg>Profile</a></nav>"}}};
// </shell>
const CSS = `
*{margin:0;padding:0}
main{max-width:980px;margin:0 auto;padding:22px 16px 10px}
.crumb{font-family:var(--mono);font-size:11px;letter-spacing:1px;text-transform:uppercase;color:var(--ink-faint);margin-bottom:18px}
.crumb a{text-decoration:none}.crumb a:hover{text-decoration:underline}
.top{display:grid;grid-template-columns:minmax(0,230px) minmax(0,1fr);gap:26px;align-items:start}
.top img{width:100%;height:auto;aspect-ratio:2/3;object-fit:cover;border:2px solid var(--ink);display:block;background:var(--bg-alt)}
h1{font-family:var(--display);font-size:clamp(30px,6vw,52px);line-height:1.02;letter-spacing:-1px;overflow-wrap:anywhere}
.kind{font-family:var(--mono);font-size:11px;letter-spacing:2px;text-transform:uppercase;color:var(--ink-faint);margin-bottom:8px}
.meta{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0}
.meta span{font-family:var(--mono);font-size:11px;letter-spacing:1px;text-transform:uppercase;border:1px solid var(--ink);padding:4px 8px}
.meta a.gl{text-decoration:none}.meta a.gl span:hover{background:var(--ink);color:var(--bg)}
.chips{display:flex;flex-wrap:wrap;gap:8px;list-style:none}.chips a{display:inline-block;font-family:var(--mono);font-size:12px;letter-spacing:1px;text-transform:uppercase;text-decoration:none;border:1.5px solid var(--ink);padding:8px 11px}.chips a:hover{background:var(--ink);color:var(--bg)}.chips small{opacity:.6}
.meta span.soft{border-color:var(--line);color:var(--ink-soft)}
.sum{font-size:16px;max-width:62ch}
.cta{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}
.btn{font-family:var(--mono);font-size:12px;letter-spacing:1.2px;text-transform:uppercase;text-decoration:none;padding:13px 16px;border:2px solid var(--ink);display:inline-block}
.btn.main{background:var(--ink);color:var(--bg)}
h2{font-family:var(--display);font-size:22px;letter-spacing:-.4px;margin:44px 0 14px;padding-top:16px;border-top:2px solid var(--ink)}
.chars{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;list-style:none}
.chars li{border:1px solid var(--line);padding:12px;display:flex;gap:12px;align-items:flex-start}
.chars img{width:56px;height:56px;object-fit:cover;border:1px solid var(--ink);flex:none;background:var(--bg-alt)}
.chars b{display:block;font-size:15px}
.chars em{font-style:normal;font-family:var(--mono);font-size:10px;letter-spacing:1px;text-transform:uppercase;color:var(--ink-faint)}
.chars p{font-size:13.5px;color:var(--ink-soft);margin-top:4px}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:22px}
.cols h3{font-family:var(--mono);font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:var(--ink-faint);margin-bottom:8px}
.cols ul{list-style:none}.cols li{padding:7px 0;border-bottom:1px solid var(--line);font-size:14.5px}
.aff{display:flex;flex-wrap:wrap;gap:8px}
.aff a{font-size:14px;text-decoration:none;border:1px solid var(--ink);padding:9px 12px}
.note{font-size:12px;color:var(--ink-faint);margin-top:8px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:14px;list-style:none}
.grid a{text-decoration:none;display:block}
.grid img{width:100%;height:auto;aspect-ratio:2/3;object-fit:cover;border:1px solid var(--ink);display:block;background:var(--bg-alt)}
.grid span{display:block;font-size:13px;font-weight:600;margin-top:6px;line-height:1.25}
.fights{list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px;margin-top:16px}.fights a{text-decoration:none;display:block}.fights img{width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;display:block;border:2px solid var(--ink)}.fights span{display:block;font-weight:700;margin-top:7px;line-height:1.3}.fights small{color:var(--ink-faint);font-weight:500}
.flt{display:block;width:100%;max-width:520px;margin:0 0 18px;padding:13px 14px;border:2px solid var(--ink);background:var(--bg);color:var(--ink);font:16px var(--body)}.grid li{content-visibility:auto;contain-intrinsic-size:auto 250px}.none{display:none;color:var(--ink-soft)}
.lede{color:var(--ink-soft);max-width:62ch;margin-top:10px}
.avis p{line-height:1.65;max-width:70ch;margin:0 0 10px}
.recos{list-style:none;margin:0;padding:0;display:grid;gap:14px}.rc{display:grid;grid-template-columns:96px minmax(0,1fr);gap:14px;border:1.5px solid var(--ink);padding:12px;background:var(--bg)}.rc img{width:96px;height:144px;object-fit:cover;border:1.5px solid var(--ink);display:block}.rc h3{margin:2px 0 4px;font-size:18px}.rc h3 a{color:inherit}.rc p{margin:4px 0;line-height:1.5}.rc .why{font-family:var(--mono,monospace);font-size:12px;text-transform:uppercase;letter-spacing:.04em}
.w{margin-top:16px}.w b{display:block;font-family:var(--mono);font-weight:400;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:var(--ink-faint);margin-bottom:7px}.w div{display:flex;flex-wrap:wrap;gap:8px}.w a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:2px solid var(--ink);text-decoration:none;font-weight:700;font-size:14.5px}.w a:hover{background:var(--bg-alt)}
.sh-f{margin-top:56px;padding:22px 16px 26px}
@media(max-width:640px){main{padding:16px 14px 6px}.crumb{margin-bottom:14px}
/* la couverture ne mange plus tout l'écran : vignette à gauche, titre à droite, résumé dessous */
.top{display:block}.top>img{float:left;width:112px;margin:0 16px 10px 0}.top .kind{margin-bottom:4px}.top h1{font-size:clamp(23px,7vw,30px);letter-spacing:-.6px;overflow-wrap:break-word;hyphens:auto}.top .meta{margin:10px 0 0}.top .sum,.top .cta,.top .w{clear:both}.top .sum{padding-top:14px}.top .lede{clear:both;padding-top:10px}
.cta .btn{flex:1 1 44%;text-align:center}.cta .btn.main{flex-basis:100%}
.grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 10px}.grid span{font-size:12.5px;overflow-wrap:anywhere}.grid li{contain-intrinsic-size:auto 210px}
.fights{grid-template-columns:1fr 1fr;gap:14px 10px}.fights span{font-size:14px}
.chips a{padding:10px 11px}}
`;

function shell({ title, desc, path, image, body, ld, alt }) {
  const url = SITE + P + path, type = path.startsWith('/manga') ? 'manga' : 'anime';
  const other = LG === 'en' ? path.replace('/similar', '/similaires') + '?lang=fr' : '/en' + path.replace('/similaires', '/similar');
  const hl = alt === false ? '' : `<link rel="alternate" hreflang="fr" href="${SITE + path.replace('/similar', '/similaires')}"><link rel="alternate" hreflang="en" href="${SITE + '/en' + path.replace('/similaires', '/similar')}"><link rel="alternate" hreflang="x-default" href="${SITE + path.replace('/similar', '/similaires')}">`;
  return `<!doctype html><html lang="${LG}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">${hl}
<meta property="og:type" content="website"><meta property="og:site_name" content="ANIMEDEX"><meta property="og:locale" content="${L.locale}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${esc(image || SITE + '/og-image.jpg')}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon-192-v2.png"><link rel="apple-touch-icon" href="/apple-touch-icon-v2.png">
<meta name="theme-color" content="#ffffff">
<script>try{if('${LG}'==='en'||/[?&]lang=fr/.test(location.search))localStorage.setItem('mx_lang','${LG}');}catch(e){}</script>
${SHELL.links}
<style>${CSS}</style>
${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}
</head><body>
${SHELL[LG][type].h.replace('%OTHER%', other)}
<main>${body}</main>
${SHELL[LG].foot.replace('%NOTE%', L.foot)}${SHELL[LG][type].t}${SHELL.script}
</body></html>`;
}

function related(it, type) {
  const g = new Set(it.genres || []);
  return DATA[type].filter(x => x.id !== it.id)
    .map(x => [x, (x.genres || []).filter(v => g.has(v)).length])
    .filter(p => p[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 6).map(p => p[0]);
}

function card(x, type) {
  return `<li><a href="${P}/${type}/${x.id}"><img loading="lazy" src="${esc(img(x.image))}" alt="" width="230" height="345"><span>${esc(x.title)}</span></a></li>`;
}

function pageItem(it, type) {
  const isM = type === 'manga';
  const kind = isM ? L.kindM : L.kindA;
  const title = isM ? L.tItemM(it.title) : L.tItemA(it.title);
  const desc = cut(it.summary, 158);
  const meta = [
    ...(it.genres || []).map(g => { const k = GSLUG[LG][g]; return k && gCount(LG, type, k) >= MIN_G ? `<a class="gl" href="${P}/${type}/genre/${k}"><span>${esc(g)}</span></a>` : `<span>${esc(g)}</span>`; }),
    it.year ? `<span class="soft">${esc(it.year)}</span>` : '',
    it.author ? `<span class="soft">${esc(it.author)}</span>` : '',
    it.status ? `<span class="soft">${esc(it.status)}</span>` : '',
    it.seasons ? `<span class="soft">${esc(it.seasons)}</span>` : '',
    it.x && it.x.studio ? `<span class="soft">Studio ${esc(it.x.studio)}</span>` : ''
  ].join('');
  const X = it.x || null;
  const SV = { iQ: 'iQIYI', Max: 'HBO Max' };
  const links = X ? (X.tr ? [`<a href="https://www.youtube.com/watch?v=${encodeURIComponent(X.tr)}" target="_blank" rel="noopener">▶ ${LG === 'en' ? 'Trailer' : 'Bande-annonce'}</a>`] : []).concat((X.links || []).slice(0, 3).map(l => `<a href="${esc(l.u)}" target="_blank" rel="noopener">${esc(SV[l.s] || l.s)}</a>`)) : [];
  const watch = links.length ? `<div class="w"><b>${LG === 'en' ? 'Watch it' : 'Regarder'}</b><div>${links.join('')}</div></div>` : '';
  const chars = (it.characters || []).map(c => `<li>${c.image ? `<img loading="lazy" src="${esc(img(c.image))}" alt="" width="56" height="56">` : ''}<div><b>${esc(c.name)}</b>${c.role ? `<em>${esc(c.role)}</em>` : ''}${c.desc ? `<p>${esc(c.desc)}</p>` : ''}</div></li>`).join('');
  const list = (h, arr) => arr && arr.length ? `<div><h3>${h}</h3><ul>${arr.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>` : '';
  const music = isM ? '' : [list('Openings', it.openings), list('Endings', it.endings), list('OST', it.ost)].join('');
  const en = LG === 'en';
  const aff = isM
    ? [[L.affM[0], it.title + (en ? ' manga volume 1' : ' manga tome 1')], [L.affM[1], it.title + ' manga'], [L.affM[2], it.title + (en ? ' figure' : ' figurine')]]
    : [[L.affA[0], it.title + ' blu-ray dvd'], [L.affA[1], it.title + ' manga'], [L.affA[2], it.title + (en ? ' figure' : ' figurine')]];
  const rel = related(it, type);
  const body = `
<p class="crumb"><a href="${P}/">${L.home}</a> / <a href="${P}/${type}">${L[type]}</a> / ${esc(it.title)}</p>
<div class="top">
  <img src="${esc(img(it.image))}" alt="${L.cover}${esc(it.title)}" width="230" height="345">
  <div>
    <p class="kind">${kind}</p>
    <h1>${esc(it.title)}</h1>
    <div class="meta">${meta}</div>
    <p class="sum">${esc(it.summary)}</p>
    ${watch}
    <div class="cta">
      <a class="btn main" href="${P}/#${type}/${it.id}">${L.open}</a>
      ${isM || !((it.openings || []).length || (it.ost || []).length) ? '' : `<a class="btn" href="${P}/#music/${it.id}">${L.listen}</a>`}
      <a class="btn" href="${P || '/'}?vue=quiz">${L.games2}</a>
    </div>
  </div>
</div>
${fights(it.id)}
${LG === 'fr' && it.avis ? `<h2>Notre avis sur ${esc(it.title)}</h2><div class="avis"><p>${esc(it.avis.a)}</p><p><b>Pour qui ?</b> ${esc(it.avis.p)}</p><p><b>Par où commencer ?</b> ${esc(it.avis.d)}</p></div>` : ''}
${chars ? `<h2>${L.chars(esc(it.title))}</h2><ul class="chars">${chars}</ul>` : ''}
${music ? `<h2>${L.music(esc(it.title))}</h2><div class="cols">${music}</div>` : ''}
<h2>${L.where(esc(it.title))}</h2>
<div class="aff">${aff.map(a => `<a href="${amazon(a[1])}" target="_blank" rel="sponsored nofollow noopener">${a[0]}</a>`).join('')}</div>
<p class="note">${L.affNote}</p>
${rel.length ? `<h2>${L.same}</h2><ul class="grid">${rel.map(x => card(x, type)).join('')}</ul><div class="cta"><a class="btn main" href="${P}/${type}/${it.id}/${L.simSlug}">${L.simCta(esc(it.title))}</a></div>` : ''}`;
  const ld = [{
    '@context': 'https://schema.org', '@type': isM ? 'ComicSeries' : 'TVSeries',
    name: it.title, description: it.summary, genre: it.genres, image: img(it.image), inLanguage: 'ja',
    url: `${SITE}${P}/${type}/${it.id}`,
    ...(it.year && /^\d{4}$/.test(it.year) ? (isM ? { startDate: it.year } : { datePublished: it.year }) : {}),
    ...(it.author ? { author: { '@type': 'Person', name: it.author } } : {}),
    ...(it.characters && it.characters.length ? { character: it.characters.slice(0, 12).map(c => ({ '@type': 'Person', name: c.name })) } : {})
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.home, item: SITE + P + '/' },
      { '@type': 'ListItem', position: 2, name: L[type], item: `${SITE}${P}/${type}` },
      { '@type': 'ListItem', position: 3, name: it.title, item: `${SITE}${P}/${type}/${it.id}` }]
  }];
  return shell({ title, desc, path: `/${type}/${it.id}`, image: img(it.image), body, ld });
}


// ----- Recommandations « Si tu as aimé X » -----
const DEMO = new Set(['Shonen', 'Seinen', 'Shojo', 'Josei', 'Kodomo']);
function simScore(a, b) {
  const ga = new Set(a.genres || []), gb = new Set(b.genres || []);
  let inter = 0; ga.forEach(g => { if (gb.has(g)) inter++; });
  if (!inter) return 0;
  const uni = new Set([...ga, ...gb]).size;
  let sc = inter / uni * 10 + inter;
  ga.forEach(g => { if (DEMO.has(g) && gb.has(g)) sc += 1.5; });
  const ya = parseInt(a.year, 10), yb = parseInt(b.year, 10);
  if (ya && yb) sc += Math.max(0, 2 - Math.abs(ya - yb) / 6);
  const ta = a.title.toLowerCase().split(/[^a-z0-9]+/)[0], tb = b.title.toLowerCase().split(/[^a-z0-9]+/)[0];
  if (ta.length > 3 && ta === tb) sc -= 6; // évite de recommander la même franchise
  return sc;
}
function recos(it, type, n) {
  return DATA[type].filter(x => x.id !== it.id && x.title !== it.title)
    .map(x => [x, simScore(it, x)]).filter(p => p[1] > 0)
    .sort((a, b) => b[1] - a[1]).slice(0, n).map(p => p[0]);
}
function shared(a, b) { const g = new Set(a.genres || []); return (b.genres || []).filter(x => g.has(x)); }
function recoItem(x, it, type, i) {
  const why = shared(it, x).slice(0, 3).join(', ');
  return `<li class="rc"><a href="${P}/${type}/${x.id}"><img loading="lazy" src="${esc(img(x.image))}" alt="" width="120" height="180"></a><div>
<p class="kind">${i + 1}. ${type === 'manga' ? L.kindM : L.kindA}${x.year ? ' · ' + esc(x.year) : ''}</p>
<h3><a href="${P}/${type}/${x.id}">${esc(x.title)}</a></h3>
<p class="why">${L.common}${esc(why)}</p>
<p>${esc(cut(x.summary, 210))}</p></div></li>`;
}
function pageSimilar(it, type) {
  const isM = type === 'manga', other = isM ? 'anime' : 'manga';
  const main = recos(it, type, 10), cross = recos(it, other, 4);
  const unit = isM ? L.unitM : L.unitA;
  const title = L.simTitle(it.title, main.length, unit);
  const desc = cut(L.simDesc(it.title, main.length, isM, (it.genres || []).slice(0, 3).join(', ')), 158);
  const body = `
<p class="crumb"><a href="${P}/">${L.home}</a> / <a href="${P}/${type}">${L[type]}</a> / <a href="${P}/${type}/${it.id}">${esc(it.title)}</a> / ${L.reco}</p>
<div class="top"><img src="${esc(img(it.image))}" alt="${L.cover}${esc(it.title)}" width="230" height="345"><div>
<p class="kind">${L.reco}</p><h1>${L.simH1(esc(it.title))}</h1>
<p class="lede">${L.simLede(main.length, unit, esc(it.title), esc((it.genres || []).join(', ')))}</p>
<div class="cta"><a class="btn main" href="${P}/${type}/${it.id}">${L.back(esc(it.title))}</a><a class="btn" href="${P}/#${type}/${it.id}">${L.inApp}</a></div></div></div>
<h2>${isM ? L.nextM : L.nextA}</h2>
<ol class="recos">${main.map((x, i) => recoItem(x, it, type, i)).join('')}</ol>
${cross.length ? `<h2>${isM ? L.crossM : L.crossA}</h2><ul class="grid">${cross.map(x => card(x, other)).join('')}</ul>` : ''}
<p class="note">${L.simNote}</p>`;
  const ld = [{ '@context': 'https://schema.org', '@type': 'ItemList', name: L.simH1(it.title), itemListElement: main.map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}${P}/${type}/${x.id}`, name: x.title })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.home, item: SITE + P + '/' },
      { '@type': 'ListItem', position: 2, name: L[type], item: `${SITE}${P}/${type}` },
      { '@type': 'ListItem', position: 3, name: it.title, item: `${SITE}${P}/${type}/${it.id}` },
      { '@type': 'ListItem', position: 4, name: L.reco, item: `${SITE}${P}/${type}/${it.id}/${L.simSlug}` }] }];
  return shell({ title, desc, path: `/${type}/${it.id}/${L.simSlug}`, image: img(it.image), body, ld });
}

function pageList(type) {
  const items = [...DATA[type]].sort((a, b) => a.title.localeCompare(b.title, LG));
  const isM = type === 'manga';
  const title = isM ? L.listTM(items.length) : L.listTA(items.length);
  const desc = isM ? L.listDM(items.length) : L.listDA(items.length);
  const body = `
<p class="crumb"><a href="${P}/">${L.home}</a> / ${L[type]}</p>
<p class="kind">${L.catalog}</p>
<h1>${isM ? L.allM : L.allA}</h1>
<p class="lede">${desc}</p>
<h2>${L.byGenre}</h2>
${genreChips(type)}
<h2>${L.az(items.length)}</h2>
<input class="flt" id="flt" type="search" autocomplete="off" placeholder="${LG === 'en' ? 'Type a title…' : 'Tape un titre…'}" aria-label="${LG === 'en' ? 'Filter by title' : 'Filtrer par titre'}">
<p class="none" id="none">${LG === 'en' ? 'No title matches. Check the spelling or try a shorter word.' : "Aucun titre ne correspond. Vérifie l'orthographe ou essaie un mot plus court."}</p>
<ul class="grid" id="all">${items.map(x => card(x, type)).join('')}</ul>
<script>(function(){var i=document.getElementById('flt'),l=[].slice.call(document.querySelectorAll('#all li')),n=function(s){return s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g,'')},t=l.map(function(x){return n(x.textContent+' '+x.firstChild.getAttribute('href').split('/').pop())});i.oninput=function(){var q=n(i.value),c=0;l.forEach(function(x,k){var o=t[k].indexOf(q)>=0;x.hidden=!o;if(o)c++});document.getElementById('none').style.display=c?'none':'block'}})()</script>`;
  return shell({ title, desc, path: `/${type}`, body });
}

function genreChips(type, except) {
  const ks = Object.keys(GEN).filter(k => k !== except).map(k => [k, gCount(LG, type, k)]).filter(p => p[1] >= MIN_G).sort((a, b) => b[1] - a[1]);
  return `<ul class="chips">${ks.map(([k, n]) => `<li><a href="${P}/${type}/genre/${k}">${esc(GEN[k][LG])} <small>${n}</small></a></li>`).join('')}</ul>`;
}
function pageGenre(type, slug) {
  const G = GEN[slug], gn = G[LG], isM = type === 'manga', other = isM ? 'anime' : 'manga';
  const items = DATA[type].filter(x => (x.genres || []).includes(gn)).sort((a, b) => a.title.localeCompare(b.title, LG));
  const picks = (isM ? G.pm : G.pa).map(i => IDX[LG][type].get(i)).filter(Boolean);
  const intro = LG === 'en' ? G.ien : G.ifr;
  const title = L.gT(gn, isM, items.length);
  const desc = cut(L.gDesc(gn, isM, items.length), 158);
  const crossN = gCount(LG, other, slug);
  const art = LG === 'fr' && ART[slug];
  const body = `
<p class="crumb"><a href="${P}/">${L.home}</a> / <a href="${P}/${type}">${L[type]}</a> / ${L.genre} / ${esc(gn)}</p>
<p class="kind">${L.genre} · ${isM ? L.kindM : L.kindA}</p>
<h1>${esc(L.gH1(gn, isM))}</h1>
<p class="lede" style="color:var(--ink);font-size:16.5px;line-height:1.65;max-width:68ch">${esc(intro)}</p>
${crossN >= MIN_G || art ? `<div class="cta">${crossN >= MIN_G ? `<a class="btn" href="${P}/${other}/genre/${slug}">${esc(L.gCross(gn, isM))}</a>` : ''}${art ? `<a class="btn" href="/articles/${art[0]}.html">${esc(art[1])} →</a>` : ''}</div>` : ''}
${picks.length ? `<h2>${L.gPicks}</h2><ol class="recos">${picks.map(x => `<li class="rc"><a href="${P}/${type}/${x.id}"><img loading="lazy" src="${esc(img(x.image))}" alt="${L.cover}${esc(x.title)}" width="96" height="144"></a><div><h3><a href="${P}/${type}/${x.id}">${esc(x.title)}</a></h3><p class="why">${esc([x.year, ...(x.genres || []).slice(0, 3)].filter(Boolean).join(' · '))}</p><p>${esc(cut(x.summary, 260))}</p></div></li>`).join('')}</ol>` : ''}
<h2>${L.gAll(esc(gn), items.length)}</h2>
<ul class="grid">${items.map(x => card(x, type)).join('')}</ul>
<h2>${L.gOther(isM)}</h2>
${genreChips(type, slug)}`;
  const ld = [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: L.gH1(gn, isM), description: desc, url: `${SITE}${P}/${type}/genre/${slug}`, inLanguage: LG,
    mainEntity: { '@type': 'ItemList', numberOfItems: items.length, itemListElement: items.slice(0, 50).map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}${P}/${type}/${x.id}`, name: x.title })) } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.home, item: SITE + P + '/' },
      { '@type': 'ListItem', position: 2, name: L[type], item: `${SITE}${P}/${type}` },
      { '@type': 'ListItem', position: 3, name: gn, item: `${SITE}${P}/${type}/genre/${slug}` }] }];
  return shell({ title, desc, path: `/${type}/genre/${slug}`, image: picks[0] ? img(picks[0].image) : '', body, ld });
}

function notFound(type) {
  const body = `<p class="kind">${L.e404}</p><h1>${L.nf}</h1>
<p class="lede">${L.nfLede}</p>
<div class="cta"><a class="btn main" href="${P}/${type === 'manga' ? 'manga' : 'anime'}">${L.seeCat}</a><a class="btn" href="${P}/">${L.home}</a></div>`;
  return shell({ title: L.nf + ' | ANIMEDEX', desc: L.nfDesc, path: '/', body, alt: false });
}

module.exports = (req, res) => {
  const q = req.query || {};
  LG = q.lang === 'en' ? 'en' : 'fr'; L = TX[LG]; DATA = DB[LG]; P = LG === 'en' ? '/en' : '';
  const INDEX = IDX[LG];
  const type = q.type === 'manga' ? 'manga' : 'anime';
  const id = String(q.id || '').toLowerCase();
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (q.genre !== undefined) {
    const k = String(q.genre).toLowerCase();
    if (!GEN[k] || gCount(LG, type, k) < MIN_G) { res.setHeader('X-Robots-Tag', 'noindex'); return res.status(404).send(notFound(type)); }
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).send(pageGenre(type, k));
  }
  if (!id) {
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).send(pageList(type));
  }
  const it = INDEX[type].get(id);
  if (!it) {
    res.setHeader('X-Robots-Tag', 'noindex');
    return res.status(404).send(notFound(type));
  }
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
  return res.status(200).send(q.sim ? pageSimilar(it, type) : pageItem(it, type));
};
