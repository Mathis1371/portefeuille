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
/* un relevé par semaine, en partant du dernier */
const hebdo = l => { const r = []; for (const x of [...l].sort((a, b) => b[0] - a[0])) if (!r.length || r.at(-1)[0] - x[0] >= 6.5 * 864e5) r.push(x); return r.reverse(); };
/* cryptos : Coinbase d'abord, qui accepte bien plus de demandes ; CoinGecko pour les monnaies qui n'y sont pas */
async function histoCrypto(s) {
  try { const d = await get(`https://api.coinbase.com/v2/prices/${s}-EUR/historic?period=year`), l = (d.data?.prices || []).map(x => [x.time * 1000, +x.price]).filter(x => x[0] > 0 && x[1] > 0); if (l.length > 90) return hebdo(l); } catch (e) { }
  const d = await get(`https://api.coingecko.com/api/v3/coins/${CG[s]}/market_chart?vs_currency=eur&days=365&interval=daily`); return hebdo((d.prices || []).filter(x => x[1] > 0));
}
async function chargeHisto(l) {
  const j = today(), il = [...new Set(l.flatMap(t => [t, deviseH(t)]).filter(Boolean))].filter(t => H[t]?.j !== j && !(Date.now() - essais[t] < 6e5)); if (!il.length) return false;
  for (const t of il) essais[t] = Date.now(); let neuf = false; const mets = (t, v) => { if (v.length > 1) { H[t] = { j, v }; neuf = true; } };
  const act = il.filter(t => !t.startsWith('CRYPTO:') && /^[\w.:\-]+$/.test(t)), cry = il.filter(t => CG[t.slice(7)] && t.startsWith('CRYPTO:'));
  await Promise.all([
    act.length && feuille() ? readSheet(feuille(), `sheet=Historique&tq=${encodeURIComponent('select A,B where ' + act.map(t => `A='${t}'`).join(' or '))}`, lireHisto).then(o => { for (const t of act) if (o[t]) mets(t, o[t]); }).catch(() => { }) : null,
    (async () => { for (const t of cry) try { mets(t, (await histoCrypto(t.slice(7))).map(x => [jourN(x[0]), +x[1].toPrecision(7)])); } catch (e) { } })()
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
  await chargeHisto([t]); if (CO !== moi || !box.isConnected) return; dessineCourbe(); if (FO === t) remplitFiche(t);
}
function dessineCourbe() {
  const box = $('#courbe', dlg), { t, ops, pru } = CO, mois = +(U.co || 12), tout = serieEUR(t), n = tout.at(-1)?.[0], s = tout.filter(p => p[0] >= n - mois * 30.5);
  box.classList.toggle('sans', s.length < 3); if (s.length < 3) { box.innerHTML = '<p class="note">Pas encore de courbe pour cette valeur.</p>'; return; }
  const g = s.at(-1)[1] / s[0][1] - 1, nomP = { 3: '3 mois', 6: '6 mois', 12: 'un an' }[mois];
  /* une division d'actions change le prix : les achats d'avant sont ramenés à l'action d'aujourd'hui */
  const m = ops.filter(o => (o.type === 'achat' || o.type === 'vente') && o.price > 0 && o.p !== 'y' && o.p !== '?').map(o => ({ d: jourN(Date.parse(o.date)), p: o.price / facteur([...ops].reverse(), o.date), o })).filter(x => x.d >= s[0][0]);
  const vs = s.map(p => p[1]).concat(m.map(x => x.p)), a = Math.min(...vs), b = Math.max(...vs), avec = pru > a * .8 && pru < b * 1.2;
  box.innerHTML = `<div class="head"><h3>Cours sur ${nomP} <span class="${cls(g)}">${pctS(g)}</span></h3>${seg('co', String(mois), [['3', '3 mois'], ['6', '6 mois'], ['12', '1 an']], 'Période de la courbe')}</div><div class="plot"></div><div class="key"><span class="ka"${m.some(x => x.o.type === 'achat') ? '' : ' hidden'}><b class="rond plein"></b>Achat</span><span${m.some(x => x.o.type === 'vente') ? '' : ' hidden'}><b class="rond"></b>Vente</span><span${avec ? '' : ' hidden'}><b class="tirets"></b>Ton prix moyen</span></div>`;
  const pl = $('.plot', box), W = pl.clientWidth, Hh = pl.clientHeight, L = 58, R = 10, T = 12, B = 24; let lo = Math.min(a, avec ? pru : a), hi = Math.max(b, avec ? pru : b); const e = (hi - lo || hi) * .08; lo = Math.max(0, lo - e); hi += e;
  const x = d => L + (d - s[0][0]) / (n - s[0][0]) * (W - L - R), y = v => T + (Hh - T - B) * (1 - (v - lo) / (hi - lo)), tk = ticks(lo, hi, 4), dec = (d => d && Math.max(2, Math.min(6, d)))(Math.max(0, ...tk.map(q => (String(+q.toFixed(8)).split('.')[1] || '').length)));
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
  /* chiffres du S&P 500 pas encore lus : la fiche se complète dès qu'ils arrivent */
  if (!SP && US.test(t) && !S.fond?.[t]) chargeSP().then(ok => { if (ok && SP[t] && dlg.open && FO === t) openCote(t); });
  const p = held(book()).find(x => cle(x.asset) === t); if (p) return openAsset(`${p.acc}|${p.asset}`);
  const m = M[t]; if (!m) return; const f = ficheDe(t), hb = m.h ? m.p / m.h - 1 : null, s = serieEUR(t), bas = s.length > 2 ? Math.min(...s.map(q => q[1])) : null;
  open(`${head(esc(nomCote(t)), `<p class="muted">${esc([f.type, t, f.type === 'Action' ? f.sector || SP?.[t]?.m : '', f.zone].filter(Boolean).join(', '))}</p>`)}<div class="db"><dl class="facts"><div><dt>Cours</dt><dd>${prixE(coursEUR(t))}</dd></div><div><dt>${dujour(m) ? "Aujourd'hui" : 'Dernière séance'}</dt><dd class="${clsV(m.c)}">${varPct(m.c)}</dd></div><div><dt>Écart au plus haut</dt><dd>${hb == null ? '–' : hb > -.005 ? 'Au plus haut' : pctS(hb)}</dd></div>${factRes(t)}</dl>
    <div class="df gestes"><button class="btn main" data-act="opcote" data-v="${esc(t)}">Acheter</button><button class="btn soft" data-act="alerte" data-v="${esc(t)}">Alerte de prix</button>${f.type === 'Action' ? `<button class="btn soft" data-act="comparer" data-v="${esc(t)}">Comparer</button>` : ''}${dansListe(t) ? '' : `<button class="btn soft" data-act="lister" data-v="${esc(t)}">Suivre</button>`}</div>${courbeHTML}${f.type === 'Action' ? avisSec + ratios(t) + croisSec : ''}</div>`, true); FO = null; if (f.type === 'Action') suiteFiche(t); courbe(t);
}
function acheteCote(t) {
  const id = Object.keys(S.assets).find(i => cle(i) === t); openOp({ type: 'achat', asset: id || '+', ...(U.acc === 'ALL' && US.test(t) ? { acc: 'CTO' } : {}) });
  if (!id) { Object.assign(D.n, ficheDe(t), { name: nomCote(t), auto: true }); drawOp(); }
}
/* watchlist classée : toutes les listes ensemble */
const CLASSE = { liste: 'Par secteur', hausse: 'Hausses', baisse: 'Baisses', repli: 'Replis' };
function classement(ligne) {
  const v = U.wv, l = [...new Map(S.watch.flatMap(w => w.groups.flatMap(g => g.items)).map(n => [trouve(n), n])).entries()].map(([t, n]) => ({ n, m: M[t] })).filter(x => x.m && (v === 'repli' ? x.m.h : x.m.c != null)), k = v === 'repli' ? x => x.m.p / x.m.h : x => v === 'hausse' ? -x.m.c : x.m.c;
  const r = l.filter(x => v === 'repli' || clsV(x.m.c) === (v === 'hausse' ? 'up' : 'down')).sort((a, b) => k(a) - k(b)).slice(0, 30);
  return `<section class="block"><div class="board"><div class="flat"><ul>${r.map(x => `<li>${ligne(x.n)}</li>`).join('')}</ul>${r.length ? '' : '<p class="note">Aucune valeur dans ce cas.</p>'}</div></div></section>`;
}

/* ---------- vue d'ensemble : les titres détenus, du plus au moins remuant ---------- */
function mesValeurs(F, b) {
  const l = held(b).filter(p => F.includes(p.acc) && M[cle(p.asset)]?.c != null).map(p => { const m = M[cle(p.asset)]; return { p, m, g: p.value - p.value / (1 + m.c / 100), j: dujour(m) }; }).sort((x, y) => y.j - x.j || Math.abs(y.g) - Math.abs(x.g)); if (l.length < 2) return '';
  return `<section class="valeurs neuf" aria-label="Tes valeurs"><ul style="--col:${l.length < 8 ? l.length : [7, 6, 5].map(c => [Math.ceil(l.length / c) * c - l.length, c]).sort((x, y) => x[0] - y[0])[0][1]}">${l.map(({ p, m, g, j }) => `<li><button data-act="asset" data-v="${p.acc}|${p.asset}"><span class="vn" title="${esc(A(p.asset).name)}">${esc(A(p.asset).name)}</span>${mini(cle(p.asset), 120, 34) || '<span class="mini"></span>'}<span class="vj"><b class="${j ? clsV(m.c) : 'muted'}">${varPct(m.c)}</b><span>${j ? eurS(g) : dShort(m.t)}</span></span></button></li>`).join('')}</ul></section>`;
}

/* ---------- dividendes sur 12 mois, à partir du mois en cours ----------
   Reçus : ceux du mois en cours.    Annoncés : date et montant connus. Estimés : ceux de l'année écoulée, décalés d'un an, pour les titres encore détenus.
   Un titre qui verse au moins trois fois par an est estimé à son dernier montant, les autres au montant du même versement. */
const unAn = (d, k = 1) => `${+d.slice(0, 4) + k}${d.slice(4)}`;
const jourM = d => +d.slice(8) === 1 ? '1er' : +d.slice(8);
const moisSuivants = n => { const l = [curMonth()]; while (l.length < n) l.push(nextMonth(l.at(-1))); return l; };
function prevision(F) {
  const t = today(), fin = moisSuivants(12).at(-1) + '-31', out = dividendes(F).filter(d => d.pay > t && d.pay <= fin && !d.op).map(d => ({ ...d, sur: true })), ratio = unefois('div', rapproche).ratio;
  for (const p of held(book()).filter(p => F.includes(p.acc) && A(p.asset).type !== 'Crypto')) {
    const c = cle(p.asset), l = (S.divs || []).filter(x => x.t === c && x.v > 0 && x.pay).sort((a, b) => a.pay < b.pay ? -1 : 1); if (!l.length) continue;
    const der = l.at(-1), an = l.filter(x => jours(x.pay, der.pay) < 350), regulier = an.length >= 3;
    for (const x of an) { const pay = unAn(x.pay); if (pay <= t || pay > fin || l.some(y => jours(y.pay, pay) < 45)) continue; const y = regulier ? der : x, brut = p.qty * y.v / (y.cur === 'USD' ? S.fx.p : 1); out.push({ acc: p.acc, asset: p.asset, qty: p.qty, pay, brut, net: +(brut * ratio(p.acc + '|' + p.asset, p.acc)).toFixed(2), sur: false }); }
  }
  return out.sort((a, b) => a.pay < b.pay ? -1 : 1);
}
function calDiv(F) {
  if (!S.divs || !F.some(a => a !== 'CRYPTO')) return ''; const t = today(), deja = sorted().filter(o => o.type === 'dividende' && F.includes(o.acc) && o.date.startsWith(curMonth()) && o.date <= t).map(o => ({ acc: o.acc, asset: o.asset, pay: o.date, net: o.amount, sur: true, recu: o.p ? 'reçu' : `reçu le ${jourM(o.date)}` })), l = [...deja, ...prevision(F)]; if (!l.length) return '';
  const som = a => a.reduce((s, d) => s + d.net, 0), tot = som(l), sur = som(l.filter(d => d.sur)), recu = S.ops.filter(o => o.type === 'dividende' && F.includes(o.acc) && o.date > unAn(t, -1) && o.date <= t).reduce((s, o) => s + o.amount, 0);
  const ms = moisSuivants(12);
  const mx = Math.max(...ms.map(m => som(l.filter(d => d.pay.startsWith(m)))));
  return `<section class="block caldiv neuf"><div class="head"><h2>Tes dividendes sur 12 mois</h2></div><p class="lead">Environ <b>${eur(tot)}</b> net de ${mLong(ms[0])} à ${mLong(ms[11])}${recu ? `, contre <b>${eur(recu)}</b> reçus sur les 12 derniers mois` : ''}.</p>
    <ol class="mois">${ms.map(m => { const d = l.filter(x => x.pay.startsWith(m)), s = som(d); return `<li${d.length ? '' : ' class="rien"'}><p><b>${cap(mShort(m))}</b><span class="num">${d.length ? eur(s) : '–'}</span></p><span class="track"><i style="width:${mx ? s / mx * 100 : 0}%"></i></span>${d.length ? `<ul>${d.map(x => `<li class="${x.sur ? 'sur' : 'est'}"><span><button class="lk" data-act="asset" data-v="${x.acc}|${x.asset}">${esc(A(x.asset).name)}</button><small>${x.recu || `${x.sur ? 'le' : 'vers le'} ${jourM(x.pay)}`}</small></span><span class="num">${eur(x.net)}</span></li>`).join('')}</ul>` : ''}</li>`; }).join('')}</ol>
    <p class="note"><span class="pt sur"></span>Reçu ou annoncé : ${eur(sur)}. <span class="pt est"></span>Estimé : ${eur(tot - sur)}, d'après les dividendes versés sur un an et les titres que tu détiens aujourd'hui. Une entreprise peut changer la date ou le montant.</p></section>`;
}
