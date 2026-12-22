'use strict';
/* ---------- mode discret : masque les montants, sur cet appareil seulement ---------- */
const KEY_D = 'portefeuille.discret', CACHE = '•\u2060\u200a\u2060•\u2060\u200a\u2060•';
let discret = false; try { discret = localStorage.getItem(KEY_D) === '1'; } catch (e) { }
function basculeDiscret() { discret = !discret; try { discret ? localStorage.setItem(KEY_D, '1') : localStorage.removeItem(KEY_D); } catch (e) { } boutonDiscret(); hideTip(); render(); }
function boutonDiscret() { const n = $('#oeil'), l = discret ? 'Afficher les montants' : 'Masquer les montants'; n.innerHTML = ic(discret ? 'cache' : 'oeil'); n.title = l; n.setAttribute('aria-label', l); n.setAttribute('aria-pressed', discret); }
const noteOp = o => discret ? (o.note || '').replace(/[\d\s\u00a0\u202f.,]*\d[\s\u00a0\u202f]*€/g, ` ${CACHE}\u00a0€`).replace(/[\d,.]+ ×/, CACHE + ' ×') : o.note || '';

/* ---------- historique des cours sur un an ----------
   Un point par semaine. Actions et ETF : onglet Historique de la feuille de cours. Cryptos : CoinGecko.
   Gardé sur l'appareil et relu une fois par jour, seulement pour les valeurs affichées. */
const KEY_H = 'portefeuille.histo', essais = {};
let H = {}; try { H = JSON.parse(localStorage.getItem(KEY_H)) || {}; } catch (e) { }
const jourN = t => Math.floor(t / 864e5), dateN = n => new Date(n * 864e5).toISOString().slice(0, 10);
const deviseH = t => US.test(t) ? 'CURRENCY:EURUSD' : PLACE[t.split(':')[0]] ? 'CURRENCY:EUR' + PLACE[t.split(':')[0]][0] : null;
function lireHisto(rows) {
  const o = {}; for (const { c } of rows) { const t = String(c[0]?.v || '').toUpperCase(), s = c[1]?.v; if (t && typeof s === 'string' && s.includes(':')) o[t] = s.split(';').map(x => x.split(':').map(Number)).filter(x => x[0] > 0 && x[1] > 0).map(([d, p]) => [d - 25569, p]); }
  return o;
}
async function chargeHisto(l) {
  const j = today(), il = [...new Set(l.flatMap(t => [t, deviseH(t)]).filter(Boolean))].filter(t => H[t]?.j !== j && !(Date.now() - essais[t] < 6e5)); if (!il.length) return false;
  for (const t of il) essais[t] = Date.now(); let neuf = false; const mets = (t, v) => { if (v.length > 1) { H[t] = { j, v }; neuf = true; } };
  const act = il.filter(t => !t.startsWith('CRYPTO:') && /^[\w.:\-]+$/.test(t)), cry = il.filter(t => CG[t.slice(7)] && t.startsWith('CRYPTO:'));
  await Promise.all([
    act.length && feuille() ? readSheet(feuille(), `sheet=Historique&tq=${encodeURIComponent('select A,B where ' + act.map(t => `A='${t}'`).join(' or '))}`, lireHisto).then(o => { for (const t of act) if (o[t]) mets(t, o[t]); }).catch(() => { }) : null,
    (async () => { for (const t of cry) try { const d = await get(`https://api.coingecko.com/api/v3/coins/${CG[t.slice(7)]}/market_chart?vs_currency=eur&days=365&interval=daily`), p = (d.prices || []).filter(x => x[1] > 0); mets(t, p.filter((_, i) => (p.length - 1 - i) % 7 === 0).map(x => [jourN(x[0]), +x[1].toPrecision(7)])); } catch (e) { } })()
  ]);
  if (neuf) try { localStorage.setItem(KEY_H, JSON.stringify(H)); } catch (e) { try { localStorage.removeItem(KEY_H); } catch (x) { } }
  return neuf;
}
/* en euros, au taux de chaque semaine, terminé par le cours actuel */
function serieEUR(t) {
  const h = H[t]?.v; if (!h) return []; const c = deviseH(t), x = c ? H[c]?.v : null, k = PLACE[t.split(':')[0]]?.[1] || 1, n = jourN(Date.now()); if (c && !x) return [];
  let i = 0; const r = h.filter(p => p[0] < n).map(([d, p]) => { if (!c) return [d, p]; while (i < x.length - 1 && x[i + 1][0] <= d) i++; return [d, p / x[i][1] / k]; }), a = coursEUR(t); if (a) r.push([n, a]); return r;
}
/* les titres détenus, en arrière-plan : pour les mini-courbes */
async function histoDetenus() {
  if (S.vide) return; const neuf = await chargeHisto([...new Set(held(book()).map(p => cle(p.asset)))].filter(Boolean));
  if (neuf && ['apercu', 'positions'].includes(view()) && !dlg.open && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) rafraichir();
}
/* mini-courbe, sans axe : verte ou rouge selon le sens sur un an */
function mini(t, W = 84, Hh = 26) {
  const s = serieEUR(t); if (s.length < 3) return ''; const v = s.map(p => p[1]), lo = Math.min(...v), hi = Math.max(...v), a = s[0][0], z1 = s.at(-1)[0], up = v.at(-1) >= v[0], g = v.at(-1) / v[0] - 1;
  return `<svg class="mini ${up ? 'up' : 'down'}" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" role="img" aria-label="${pctS(g)} sur un an"><path d="${P(s.map(p => (p[0] - a) / (z1 - a) * W), v.map(y => 2 + (Hh - 4) * (1 - (y - lo) / (hi - lo || 1))))}" fill="none" stroke="currentColor" vector-effect="non-scaling-stroke"/></svg>`;
}

/* ---------- courbe dans une fiche ---------- */
let CO = null;
const courbeHTML = '<section class="courbe" id="courbe"><p class="note attente">Chargement de la courbe…</p></section>';
async function courbe(t, ops = [], pru = null) {
  const box = $('#courbe', dlg), moi = CO = { t, ops, pru }; if (!box) return; if (H[t] && serieEUR(t).length > 2) dessineCourbe();
  await chargeHisto([t]); if (CO !== moi || !box.isConnected) return; dessineCourbe();
}
function dessineCourbe() {
  const box = $('#courbe', dlg), { t, ops, pru } = CO, mois = +(U.co || 12), tout = serieEUR(t), n = tout.at(-1)?.[0], s = tout.filter(p => p[0] >= n - mois * 30.5);
  if (s.length < 3) { box.innerHTML = '<p class="note attente">Pas encore de courbe pour cette valeur.</p>'; return; }
  const g = s.at(-1)[1] / s[0][1] - 1, nomP = { 3: '3 mois', 6: '6 mois', 12: 'un an' }[mois];
  /* une division d'actions change le prix : les achats d'avant sont ramenés à l'action d'aujourd'hui */
  const m = ops.filter(o => (o.type === 'achat' || o.type === 'vente') && o.price > 0 && o.p !== 'y' && o.p !== '?').map(o => ({ d: jourN(Date.parse(o.date)), p: o.price / ops.filter(x => x.type === 'split' && x.date > o.date).reduce((k, x) => k * x.qty, 1), o })).filter(x => x.d >= s[0][0]);
  const vs = s.map(p => p[1]).concat(m.map(x => x.p)), a = Math.min(...vs), b = Math.max(...vs), avec = pru > a * .8 && pru < b * 1.2;
  box.innerHTML = `<div class="head"><h3>Cours sur ${nomP} <span class="${cls(g)}">${pctS(g)}</span></h3>${seg('co', String(mois), [['3', '3 mois'], ['6', '6 mois'], ['12', '1 an']], 'Période de la courbe')}</div><div class="plot"></div><div class="key"><span class="ka"${m.some(x => x.o.type === 'achat') ? '' : ' hidden'}><b class="rond plein"></b>Achat</span><span${m.some(x => x.o.type === 'vente') ? '' : ' hidden'}><b class="rond"></b>Vente</span><span${avec ? '' : ' hidden'}><b class="tirets"></b>Ton prix moyen</span></div>`;
  const pl = $('.plot', box), W = pl.clientWidth, Hh = pl.clientHeight, L = 58, R = 10, T = 12, B = 24; let lo = Math.min(a, avec ? pru : a), hi = Math.max(b, avec ? pru : b); const e = (hi - lo || hi) * .08; lo = Math.max(0, lo - e); hi += e;
  const x = d => L + (d - s[0][0]) / (n - s[0][0]) * (W - L - R), y = v => T + (Hh - T - B) * (1 - (v - lo) / (hi - lo)), tk = ticks(lo, hi, 4), dec = tk.length > 1 && tk[1] - tk[0] < 1 ? 2 : 0;
  const v = el('svg', { viewBox: `0 0 ${W} ${Hh}`, role: 'img', tabindex: 0, 'aria-label': `Cours sur ${nomP} : de ${prixE(s[0][1])} à ${prixE(s.at(-1)[1])}` });
  for (const q of tk) v.append(el('line', { x1: L, x2: W, y1: y(q), y2: y(q), stroke: 'var(--line2)' }), el('text', { x: L - 8, y: y(q) + 4, 'text-anchor': 'end' }, clean(nf(dec).format(q)) + '\u00a0€'));
  const xs = s.map(p => x(p[0])), ys = s.map(p => y(p[1])), pas = W < 460 && mois === 12 ? 3 : mois === 12 ? 2 : 1;
  { const d = new Date(n * 864e5); for (let i = 0; i <= mois; i += pas) { const q = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)), px = x(jourN(q)); if (px < L || px > W - 24) continue; v.append(el('text', { x: px, y: Hh - 5, 'text-anchor': 'middle' }, mShort(q.toISOString()))); } }
  v.append(el('path', { d: P(xs, ys) + `L${xs.at(-1)} ${Hh - B}L${xs[0]} ${Hh - B}Z`, fill: 'var(--brand)', 'fill-opacity': .09 }));
  if (avec) v.append(el('line', { x1: L, x2: W - R, y1: y(pru), y2: y(pru), stroke: 'var(--muted)', 'stroke-width': 1.5, 'stroke-dasharray': '5 5' }));
  v.append(el('path', { d: P(xs, ys), fill: 'none', stroke: 'var(--brand)', 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  for (const q of m) v.append(el('circle', { cx: x(q.d), cy: y(q.p), r: 5, fill: q.o.type === 'achat' ? 'var(--ink)' : 'var(--sheet)', stroke: q.o.type === 'achat' ? 'var(--sheet)' : 'var(--ink)', 'stroke-width': 2 }));
  const cr = el('line', { y1: T, y2: Hh - B, stroke: 'var(--muted)', visibility: 'hidden' }), pt = el('circle', { r: 5, fill: 'var(--brand)', stroke: 'var(--sheet)', 'stroke-width': 2, visibility: 'hidden' }); v.append(cr, pt); pl.append(v);
  const voir = q => [cr, pt].forEach(z => z.setAttribute('visibility', q));
  hover(v, xs, (i, cx, cy) => { voir('visible'); cr.setAttribute('x1', xs[i]); cr.setAttribute('x2', xs[i]); pt.setAttribute('cx', xs[i]); pt.setAttribute('cy', ys[i]);
    const d0 = i ? s[i - 1][0] : -1, pres = m.filter(q => q.d > d0 && q.d <= s[i][0]); showTip(cx, cy, `${dShort(dateN(s[i][0]))} ${dateN(s[i][0]).slice(0, 4)}`, [['Cours', prixE(s[i][1]), 'var(--brand)'], ...pres.slice(0, 4).map(q => [`${TYPES[q.o.type]} le ${dShort(q.o.date)}`, prixE(q.p)])]); }, () => voir('hidden'));
  if (!calm() && CO.vu !== t) { CO.vu = t; for (const p of $$('path[fill=none]', v)) p.setAttribute('pathLength', 1); pl.classList.add('trace'); setTimeout(() => pl.classList.remove('trace'), 1400); }
}

/* ---------- fiche d'une valeur suivie, sans la détenir ---------- */
function openCote(t) {
  const p = held(book()).find(x => cle(x.asset) === t); if (p) return openAsset(`${p.acc}|${p.asset}`);
  const m = M[t]; if (!m) return; const f = ficheDe(t), hb = m.h ? m.p / m.h - 1 : null, s = serieEUR(t), bas = s.length > 2 ? Math.min(...s.map(q => q[1])) : null;
  open(`${head(esc(nomCote(t)), `<p class="muted">${esc([f.type, t, f.type === 'Action' ? f.sector : '', f.zone].filter(Boolean).join(', '))}</p>`)}<div class="db"><dl class="facts"><div><dt>Cours</dt><dd>${prixE(coursEUR(t))}</dd></div><div><dt>${dujour(m) ? "Aujourd'hui" : 'Dernière séance'}</dt><dd class="${cls(m.c)}">${varPct(m.c)}</dd></div><div><dt>Écart au plus haut</dt><dd>${hb == null ? '–' : hb > -.005 ? 'Au plus haut' : pctS(hb)}</dd></div></dl>${courbeHTML}
    ${f.type === 'Action' ? ratios(t) : ''}<div class="df gestes"><button class="btn main" data-act="opcote" data-v="${esc(t)}">Acheter</button><button class="btn soft" data-act="alerte" data-v="${esc(t)}">Alerte de prix</button></div></div>`, true); courbe(t);
}
function acheteCote(t) {
  const id = Object.keys(S.assets).find(i => cle(i) === t); openOp({ type: 'achat', asset: id || '+', ...(U.acc === 'ALL' && US.test(t) ? { acc: 'CTO' } : {}) });
  if (!id) { Object.assign(D.n, ficheDe(t), { name: nomCote(t), auto: true }); drawOp(); }
}
/* watchlist classée : toutes les listes ensemble */
const CLASSE = { liste: 'Par secteur', hausse: 'Hausses', baisse: 'Baisses', repli: 'Replis' };
function classement(ligne) {
  const v = U.wv, l = [...new Map(S.watch.flatMap(w => w.groups.flatMap(g => g.items)).map(n => [trouve(n), n])).entries()].map(([t, n]) => ({ n, m: M[t] })).filter(x => x.m && (v === 'repli' ? x.m.h : x.m.c != null)), k = v === 'repli' ? x => x.m.p / x.m.h : x => v === 'hausse' ? -x.m.c : x.m.c;
  const r = l.filter(x => v === 'repli' || (v === 'hausse' ? x.m.c > 0 : x.m.c < 0)).sort((a, b) => k(a) - k(b)).slice(0, 30);
  return `<section class="block"><div class="board"><div class="flat"><ul>${r.map(x => `<li>${ligne(x.n)}</li>`).join('')}</ul>${r.length ? '' : '<p class="note">Aucune valeur dans ce cas.</p>'}</div></div></section>`;
}

/* ---------- vue d'ensemble : les titres détenus, du plus au moins remuant ---------- */
function mesValeurs(F, b) {
  const l = held(b).filter(p => F.includes(p.acc) && M[cle(p.asset)]?.c != null).map(p => { const m = M[cle(p.asset)]; return { p, m, g: p.value - p.value / (1 + m.c / 100), j: dujour(m) }; }).sort((x, y) => y.j - x.j || Math.abs(y.g) - Math.abs(x.g)); if (l.length < 2) return '';
  return `<section class="valeurs neuf" aria-label="Tes valeurs"><ul>${l.map(({ p, m, g, j }) => `<li><button data-act="asset" data-v="${p.acc}|${p.asset}"><span class="vn">${esc(A(p.asset).name)}</span>${mini(cle(p.asset), 120, 34) || '<span class="mini"></span>'}<span class="vj"><b class="${j ? cls(m.c) : 'muted'}">${varPct(m.c)}</b><span>${j ? eurS(g) : dShort(m.t)}</span></span></button></li>`).join('')}</ul></section>`;
}
