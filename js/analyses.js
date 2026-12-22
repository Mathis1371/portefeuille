'use strict';
/* ---------- cours sur plusieurs années ----------
   Onglet Annees : dernier cours de chaque année. Onglet Reference : cours quotidiens de l'ETF BNP S&P 500, en euros,
   dividendes réinvestis. Relus une fois par jour et gardés sur l'appareil. */
const KEY_L = 'portefeuille.longs', REF = 'EPA:ESE';
let L = {}, essaiL = 0, enL = null; try { L = JSON.parse(localStorage.getItem(KEY_L)) || {}; } catch (e) { }
function lireAn(rows) {
  if (rows[0]?.c[0]?.v !== 'Code') throw new Error('onglet'); const ys = rows[0].c.slice(1).map(c => String(c?.v ?? '')), o = {};
  for (const { c } of rows.slice(1)) { const t = String(c[0]?.v || '').trim().toUpperCase(); if (t) ys.forEach((y, i) => { const v = c[i + 1]?.v; if (typeof v === 'number' && v > 0) (o[t] ||= {})[y] = v; }); }
  return o;
}
function chargeLong() {
  if (enL) return enL; if (!feuille() || L.j === today() || Date.now() - essaiL < 6e5) return Promise.resolve(false); essaiL = Date.now();
  return enL = Promise.all([readSheet(feuille(), 'sheet=Annees&range=A1:M601', lireAn).catch(() => null), readSheet(feuille(), 'sheet=Reference&range=A1:B2', lireHisto).catch(() => null)]).then(([a, r]) => {
    const s = r?.[REF]; enL = null; if (!a && !s) return false; if (a) L.an = a; if (s?.length > 1) L.ref = s; if (a && s) L.j = today();
    try { localStorage.setItem(KEY_L, JSON.stringify(L)); } catch (e) { } return true;
  });
}
async function longsPuis() { if (S.vide) return; if (await chargeLong() && ['bilan', 'performance'].includes(view()) && !dlg.open) rafraichir(); }
/* les cours passés sont donnés à l'action d'aujourd'hui : une action d'alors en vaut plus après une division ou une action offerte */
function facteur(ops, date) {
  let q = 0, k = 1; for (const o of ops) {
    const ap = o.date > date; if (o.type === 'split') { if (ap) k *= o.qty; q *= o.qty; } else if (o.type === 'gratuit') { if (ap && q > 0 && A(o.asset).type !== 'Crypto') k *= (q + o.qty) / q; q += o.qty; }
    else if (o.type === 'achat') q += o.qty; else if (o.type === 'vente') q = Math.max(0, q - o.qty);
  } return k;
}
const codeLong = id => cle(id) || trouve(A(id).name, true) || '';
/* dernier cours connu de l'année, quand la clôture officielle n'est pas encore arrivée (tout début janvier, ou hors ligne) */
const finHisto = (t, y) => { const f = jourN(Date.UTC(+y, 11, 31)), m = M[t]; if (m?.t && new Date(m.t).getFullYear() === +y) return coursEUR(t); return serieEUR(t).filter(x => x[0] <= f && x[0] > f - 16).at(-1)?.[1] ?? null; };
/* cours en euros au 31 décembre, null s'il est inconnu */
const prixAn = (id, y) => prixOff(id, y) ?? finHisto(codeLong(id), y);
function prixOff(id, y) {
  const a = A(id), n = L.an || {}; if (a.type === 'Crypto') return { BTC: idxAt('btc', y + '-12') ?? n['CURRENCY:BTCEUR']?.[y], ETH: idxAt('eth', y + '-12') ?? n['CURRENCY:ETHEUR']?.[y] }[a.ticker] ?? null;
  const t = codeLong(id), p = n[t]?.[y], d = deviseH(t), x = d ? n[d]?.[y] : 1; return p && x ? p / x / (PLACE[t.split(':')[0]]?.[1] || 1) : null;
}
/* gain de chaque placement sur une année : valeur de fin, moins valeur de début, moins achats, plus ventes et dividendes */
function gainsAn(F, y) {
  const cur = today().slice(0, 4), par = {}, out = []; for (const o of sorted()) if (o.asset && F.includes(o.acc)) (par[o.acc + '|' + o.asset] ||= []).push(o);
  for (const k in par) {
    const [acc, id] = k.split('|'), ops = par[k]; let flou = false;
    const val = an => { const fin = an + '-12-31', p = book(ops.filter(o => o.date <= fin)).list[0]; if (!p?.qty) return 0; if (an >= cur) return p.value; const x = prixAn(id, an); if (x == null) { flou = true; return p.cost; } return p.qty * facteur(ops, fin) * x; };
    const an = ops.filter(o => o.date.startsWith(y)), v0 = val(String(y - 1)), v1 = val(String(y)); if (!an.length && !v0 && !v1) continue;
    const achats = -an.filter(o => o.type === 'achat').reduce((s, o) => s + cashOf(o), 0), g = v1 - v0 + an.reduce((s, o) => s + cashOf(o), 0), base = v0 + achats;
    out.push({ k, acc, id, n: A(id).name, v0, v1, g, base, r: base > 0 ? g / base : null, flou, fini: !v1 });
  }
  return out.sort((a, b) => b.g - a.g);
}

/* ---------- page Bilan de l'année ---------- */
const anBilan = F => { const l = years(F); return l.find(r => r.y === U.an) || l.at(-1); };
function pageBilan(F) {
  const l = years(F), r = anBilan(F); if (!r) return '<p class="empty">Aucun historique sur ce compte.</p>';
  const y = r.y, enCours = y === today().slice(0, 4), ms = series(F).filter(q => q.m.startsWith(y)), tri = [...ms].sort((a, b) => a.pp - b.pp), hi = tri.at(-1), lo = tri[0], ref = F.length === 1 && F[0] === 'CRYPTO' ? 'btc' : 'sp500', nr = ref === 'btc' ? 'Bitcoin' : 'le S&amp;P 500';
  const vs = contre(ref, ms), d = vs ? vs.me - vs.i : null, ops = S.ops.filter(o => F.includes(o.acc) && o.date.startsWith(y)), nb = t => ops.filter(o => o.type === t).length, pl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`, vendu = ops.filter(o => o.type === 'vente').reduce((s, o) => s + cashOf(o), 0), investi = -ops.filter(o => o.type === 'achat').reduce((s, o) => s + cashOf(o), 0);
  const tuile = (n, v, sub, c = '') => `<div><dt>${n}</dt><dd class="${c}">${v}<small>${sub}</small></dd></div>`, plein = ms[0].m.endsWith('-01'), quand = enCours ? `Depuis le 1er janvier ${y}` : plein ? `En ${y}` : `De ${MOIS[+ms[0].m.slice(5) - 1]} à décembre ${y}`;
  const g = L.an ? gainsAn(F, y) : null, som = g?.reduce((s, x) => s + x.g, 0), reste = g ? r.perf - som : 0, net = g?.filter(x => !x.flou), best = net?.[0], pire = net?.at(-1), mn = g ? Math.max(0, ...g.map(x => -x.g)) : 0, mx = g ? Math.max(0, ...g.map(x => x.g)) : 0, span = mn + mx || 1;
  const cpt = F.length > 1 ? F.map(a => ({ a, r: years([a]).find(q => q.y === y) })).filter(x => x.r) : [];
  return `<div class="filters">${seg('an', y, l.map(q => [q.y, q.y]), 'Année')}<span class="sp"></span><a class="btn soft" href="#performance">Voir toute la performance</a></div>
  <section class="block"><p class="lead">${quand}, ${F.length > 1 ? 'ton portefeuille' : nomF(F).replace('Ton', 'ton')} ${r.perf < 0 ? 'a perdu' : 'a gagné'} <b class="${cls(r.perf)}">${eur(Math.abs(r.perf))}</b>, soit <b class="${cls(r.pp)}">${pctS(r.pp)}</b>.${vs ? ` ${Math.abs(d) < .0005 ? `C'est autant que ${nr}` : `C'est <b class="${cls(d)}">${pts(d)} de ${d > 0 ? 'plus' : 'moins'}</b> que ${nr}`} (${pctS(vs.i)}${vs.m !== r.last ? ` à fin ${mLong(vs.m)}` : ''}).` : ''}</p>
    ${best?.g > 0 ? `<p class="phrase">Ce qui a le plus rapporté : <button class="lk" data-act="asset" data-v="${best.k}">${esc(best.n)}</button>, <b class="up">${eurS(best.g)}</b> (${pctS(best.r)}).${pire !== best && pire.g < 0 ? ` Ce qui a le plus coûté : <button class="lk" data-act="asset" data-v="${pire.k}">${esc(pire.n)}</button>, <b class="down">${eurS(pire.g)}</b> (${pctS(pire.r)}).` : pire !== best && g.every(x => x.g >= 0) ? ' Aucun placement en perte.' : ''}</p>` : ''}</section>
  <dl class="stats huit full">
    ${tuile(enCours ? "Valeur aujourd'hui" : `Valeur au 31 décembre`, eur(r.end), `${eur(r.start)} au départ`)}
    ${tuile('Versé', eur(r.flow), 'retraits déduits')}
    ${tuile('Dividendes', eur(r.div), nb('dividende') ? pl(nb('dividende'), 'versement') : 'aucun reçu')}
    ${tuile('Opérations', pl(nb('achat'), 'achat'), pl(nb('vente'), 'vente'))}
    ${tuile('Meilleur mois', pctS(hi.pp), `${MOIS[+hi.m.slice(5) - 1]}, ${eurS(hi.perf)}`, cls(hi.pp))}
    ${tuile('Moins bon mois', pctS(lo.pp), `${MOIS[+lo.m.slice(5) - 1]}, ${eurS(lo.perf)}`, cls(lo.pp))}
    ${tuile('Acheté', eur(investi), 'frais compris')}
    ${tuile('Vendu', eur(vendu), 'frais déduits')}</dl>
  <section class="block full"><div class="head"><h2>Placement par placement</h2></div><p class="note">Ce que chacun a gagné ou perdu pendant l'année, dividendes compris, qu'il soit vendu ou non. Le pourcentage est calculé sur la valeur de début d'année plus les achats.</p>
    ${!g ? '<p class="note">Les cours de fin d\'année arrivent à la prochaine actualisation.</p>' : g.length ? `<ul class="src pos${F.length > 1 ? ' cpt' : ''}">${g.map(x => `<li><span><button class="lk" data-act="asset" data-v="${x.k}">${esc(x.n)}</button>${x.fini ? ' <span class="muted">vendu</span>' : ''}</span>${F.length > 1 ? `<span class="opt">${tag(x.acc)}</span>` : ''}<span class="axis"><i class="${x.g < 0 ? 'neg' : ''}" style="left:${(x.g < 0 ? mn + x.g : mn) / span * 100}%;width:${Math.abs(x.g) / span * 100}%"></i></span><span class="num ${cls(x.g)}">${eurS(x.g)}</span><span class="num muted">${pctS(x.r)}</span></li>`).join('')}${Math.abs(reste) >= .005 ? `<li><span class="muted">Intérêts et écarts</span>${F.length > 1 ? '<span class="opt"></span>' : ''}<span class="axis"></span><span class="num">${eurS(reste)}</span><span></span></li>` : ''}<li class="sum"><span>Total</span>${F.length > 1 ? '<span class="opt"></span>' : ''}<span></span><span class="num">${eurS(r.perf)}</span><span class="num">${pctS(r.pp)}</span></li></ul>${Math.abs(reste) >= .5 ? `<p class="note" style="margin-top:10px">Intérêts et écarts : intérêts, ajustements, et petites différences entre tes relevés de fin de mois et les cours officiels du 31 décembre.</p>` : ''}${g.some(x => x.flou) ? `<p class="note">Cours de fin d'année inconnu pour ${g.filter(x => x.flou).map(x => esc(x.n)).join(', ')} : le prix d'achat est utilisé.</p>` : ''}` : '<p class="note">Aucun placement cette année-là.</p>'}</section>
  <div class="cols${cpt.length > 1 ? '' : ' une'}"><section class="block"><div class="head"><h2>Mois par mois</h2></div><div class="plot low" id="bmois"></div></section>
    ${cpt.length > 1 ? `<section class="block"><div class="head"><h2>Par compte</h2></div><table><thead><tr>${th('Compte')}${th('Versé', 'num opt')}${th('Gain', 'num')}${th('Performance', 'num')}</tr></thead><tbody>${cpt.map(({ a, r }) => div([td(tag(a)), td(eur(r.flow), 'num opt'), td(eurS(r.perf), 'num ' + cls(r.perf)), td(`<b>${pctS(r.pp)}</b>`, 'num ' + cls(r.pp))])).join('')}</tbody></table></section>` : ''}</div>`;
}
function dessinBilan(F) {
  const box = $('#bmois'); if (!box) return; const y = anBilan(F).y, sr = series(F);
  barChart(box, MOIS.map((m, i) => { const q = sr.find(r => r.m === `${y}-${pad(i + 1)}`); return { x: MC[i], v: q ? q.perf : 0, title: `${cap(m)} ${y}`, rows: q ? [['Gain', eurS(q.perf)], ['Performance', pctS(q.pp)], ...(q.flow ? [['Versements', eur(q.flow)]] : [])] : [['Pas de relevé', '']] }; }), { all: true, fmt: axeE, axis: 58, label: `Gain ou perte de chaque mois en ${y}` });
}

/* ---------- face au S&P 500 : le même argent, aux mêmes dates, dans l'ETF BNP S&P 500 ---------- */
const refMaintenant = () => coursEUR(REF) || L.ref?.at(-1)[1] || null;
function refLe(date) {
  const l = L.ref, n = jourN(Date.parse(date)); if (!l || n < l[0][0]) return null; if (n > l.at(-1)[0] + 6) return refMaintenant();
  let a = 0, b = l.length - 1; while (a < b) { const m = (a + b + 1) >> 1; l[m][0] <= n ? a = m : b = m - 1; } return l[a][1];
}
const datee = o => o.p !== 'y' && o.p !== '?';
function facePos(p) {
  if (cle(p.asset) === REF || !L.ref) return null; const ops = sorted().filter(o => o.acc === p.acc && o.asset === p.asset), now = refMaintenant(); let u = 0, q = 0, mis = 0, rendu = 0;
  for (const o of ops) {
    if (o.type === 'gratuit') q += o.qty; else if (o.type === 'split') q *= o.qty; if (o.type !== 'achat' && o.type !== 'vente') continue;
    const x = datee(o) ? refLe(o.date) : null; if (!x) return null;
    if (o.type === 'achat') { u -= cashOf(o) / x; q += o.qty; mis -= cashOf(o); } else { const f = q ? Math.min(1, o.qty / q) : 1; rendu += u * f * x; u *= 1 - f; q -= o.qty; }
  }
  return mis > 0 ? { p, mis, moi: p.gain + p.real + p.div, sp: rendu + u * now - mis } : null;
}
function faceSP(F, b) {
  if (!L.ref) return ''; const l = b.list.filter(p => F.includes(p.acc)).map(facePos).filter(Boolean).map(x => ({ ...x, d: x.moi - x.sp })).sort((x, y) => y.d - x.d); if (!l.length) return '';
  const m = l.reduce((s, x) => s + x.moi, 0), i = l.reduce((s, x) => s + x.sp, 0), n = l.filter(x => x.d > 0).length;
  return `<section class="block full neuf"><div class="head"><h2>Chaque placement face au S&amp;P 500</h2></div><p class="lead"><b>${n} sur ${l.length}</b> ${n > 1 ? 'font' : 'fait'} mieux que le S&amp;P 500. Au total, tes choix t'ont ${m >= i ? 'rapporté' : 'coûté'} <b class="${cls(m - i)}">${eur(Math.abs(m - i))}</b> ${m >= i ? 'de plus' : 'par rapport à lui'}.</p><p class="note">Le même argent, investi et retiré aux mêmes dates, dans l'ETF S&amp;P 500 de BNP. Tes dividendes et tes frais sont comptés.</p>
  <div class="sheet"><table class="face"><thead><tr>${th('Placement')}${th('Investi', 'num opt')}${th('Ton gain', 'num')}${th('S&amp;P 500', 'num opt')}${th('Écart', 'num')}</tr></thead><tbody>${l.map(x => `<tr class="go" data-act="asset" data-v="${x.p.acc}|${x.p.asset}">${td(`<button class="lk" data-act="asset" data-v="${x.p.acc}|${x.p.asset}">${esc(A(x.p.asset).name)}</button><span class="sub">${ACC[x.p.acc]}${x.p.qty ? '' : ', vendu'}</span>`)}${td(eur(x.mis), 'num opt')}${td(`${eurS(x.moi)}<span class="sub mob">S&amp;P : ${eurS(x.sp)}</span>`, 'num')}${td(eurS(x.sp), 'num opt')}${td(`<b>${eurS(x.d)}</b>`, 'num ' + cls(x.d))}</tr>`).join('')}<tr class="tot">${td('Total')}${td(eur(l.reduce((s, x) => s + x.mis, 0)), 'num opt')}${td(`${eurS(m)}<span class="sub mob">S&amp;P : ${eurS(i)}</span>`, 'num')}${td(eurS(i), 'num opt')}${td(eurS(m - i), 'num ' + cls(m - i))}</tr></tbody></table></div>${F.includes('PEA') && b.list.some(p => cle(p.asset) === REF) ? '<p class="note" style="margin-top:10px">Ton ETF S&amp;P 500 n\'y est pas : c\'est la référence. Un achat sans date précise ne peut pas être comparé.</p>' : ''}</section>`;
}
/* dans une fiche : achat par achat */
async function faceFiche(p) {
  const box = $('#face', dlg); if (!box) return; await chargeLong(); if (!box.isConnected) return; const x = facePos(p); if (!x) return box.remove();
  const ops = sorted().filter(o => o.acc === p.acc && o.asset === p.asset), now = refMaintenant(), d = x.moi - x.sp, l = p.qty ? ops.filter(o => o.type === 'achat').map(o => ({ o, moi: o.qty * facteur(ops, o.date) * p.price / -cashOf(o) - 1, sp: now / refLe(o.date) - 1 })).reverse() : [];
  box.innerHTML = `<h3>Face au S&amp;P 500</h3><p>${x.moi < 0 ? p.qty ? 'Ce placement te coûte' : "Ce placement t'a coûté" : p.qty ? 'Ce placement te rapporte' : "Ce placement t'a rapporté"} <b class="${cls(x.moi)}">${eur(Math.abs(x.moi))}</b>. Le même argent dans le S&amp;P 500 : <b>${eurS(x.sp)}</b>. ${Math.abs(d) < .005 ? 'Résultat égal.' : `Écart\u00a0:\u00a0<b class="${cls(d)}" style="white-space:nowrap">${eurS(d)}</b>.`}</p>${l.length ? `<table class="histo"><thead><tr>${th('Achat')}${th('Toi', 'num')}${th('S&amp;P 500', 'num')}${th('Écart', 'num')}</tr></thead><tbody>${l.map(q => div([td(`${dOp(q.o)}<span class="sub">${eur(-cashOf(q.o))}</span>`), td(pctS(q.moi), 'num'), td(pctS(q.sp), 'num'), td(`<b>${clean(N1.format((q.moi - q.sp) * 100)).replace(/^(?=\d)/, '+')}\u00a0pt</b>`, 'num ' + cls(q.moi - q.sp))])).join('')}</tbody></table>` : ''}<p class="note">Comparé à l'ETF S&amp;P 500 de BNP, en euros.${l.length && p.div ? ' Achat par achat, tes dividendes ne sont pas comptés.' : ''}</p>`;
}

/* ---------- exposition réelle : titres détenus, plus ce que contiennent les ETF ---------- */
const dateG = v => { const m = /^Date\((\d+),(\d+),(\d+)/.exec(v || ''); return m ? `${m[1]}-${pad(+m[2] + 1)}-${pad(m[3])}` : /^\d{4}-\d\d-\d\d$/.test(v) ? v : null; };
function lireCompo(rows) {
  if (rows[0]?.c[0]?.v !== 'ETF') throw new Error('onglet'); const o = {};
  for (const { c } of rows.slice(1)) { const t = String(c[0]?.v || '').trim().toUpperCase(), l = String(c[4]?.v || '').split(';').map(x => x.split('|')).filter(x => x.length === 3 && +x[2] > 0).map(([k, n, w]) => [k, n, +w / 100]); if (t && l.length) o[t] = { d: dateG(c[1]?.v), i: c[2]?.v || '', l }; }
  return o;
}
const nu = t => t.replace(/^(NASDAQ|NYSE|NYSEARCA|NYSEAMERICAN|BATS):/, '');
function exposition(F, b) {
  const C = S.compo || {}, h = held(b).filter(p => F.includes(p.acc) && A(p.asset).type !== 'Crypto'), tot = h.reduce((s, p) => s + p.value, 0), noms = new Map(Object.values(C).flatMap(c => c.l.map(([k, n]) => [k, n]))), m = new Map(), sans = []; let vu = 0, etf = 0;
  const r = n => { if (!m.has(n)) m.set(n, { n, dir: 0, etf: 0, par: [], k: null }); return m.get(n); };
  for (const p of h) {
    const t = cle(p.asset); if (A(p.asset).type !== 'ETF') { const x = r(noms.get(nu(t)) || A(p.asset).name); x.dir += p.value; x.k ||= p.acc + '|' + p.asset; continue; }
    etf += p.value; const c = C[t]; if (!c) { sans.push(A(p.asset).name); continue; } for (const [, n, w] of c.l) { const x = r(n); x.etf += p.value * w; vu += p.value * w; if (!x.par.includes(c.i)) x.par.push(c.i); }
  }
  return { tot, etf, vu, sans, l: [...m.values()].map(x => ({ ...x, v: x.dir + x.etf })).sort((a, c) => c.v - a.v) };
}
function blocExpo(F, b) {
  if (!S.compo) return ''; const e = exposition(F, b), C = S.compo; if (!e.tot || !e.etf || !e.l.length) return '';
  const l = e.l.slice(0, 12), mx = l[0].v, t = l[0], dix = e.l.slice(0, 10).reduce((s, x) => s + x.v, 0) / e.tot, dates = held(b).filter(p => F.includes(p.acc) && C[cle(p.asset)]).map(p => C[cle(p.asset)].d).filter(Boolean).sort();
  return `<section class="block full neuf"><div class="head"><h2>Ton exposition réelle</h2><div class="key"><span style="--c:var(--brand)"><i></i>En direct</span><span style="--c:var(--viaetf)"><i></i>Par tes ETF</span></div></div><p class="lead"><b>${esc(t.n)}</b> pèse <b>${pct(t.v / e.tot)}</b> de tes actions et ETF${t.dir && t.etf ? `, dont ${pct(t.etf / e.tot)} par tes ETF` : ''}. Tes dix premières entreprises en font <b>${pct(dix)}</b>.</p>
    <ul class="alloc expo">${l.map(x => `<li><span>${x.k ? `<button class="lk" data-act="asset" data-v="${x.k}">${esc(x.n)}</button>` : esc(x.n)}<small>${x.dir && x.etf / e.tot >= .0005 ? longCourt(`${pct(x.dir / e.tot)} en direct, ${pct(x.etf / e.tot)} par ETF`, `${pct(x.dir / e.tot)} direct, ${pct(x.etf / e.tot)} ETF`) : x.dir ? 'en direct' : 'par ETF'}</small></span><span class="track">${x.dir ? `<i style="width:${x.dir / mx * 100}%"></i>` : ''}${x.etf ? `<i class="via" style="width:${x.etf / mx * 100}%"></i>` : ''}</span><b class="num">${pct(x.v / e.tot)}</b><span class="num muted">${eur(x.v)}</span></li>`).join('')}</ul>
    <p class="note" style="margin-top:12px">Pourcentage de tes actions et ETF, hors cryptos et liquidités. Tes ETF suivent leur indice : c'est le poids dans l'indice qui compte ici${dates.length ? `, relevé le ${dates[0].split('-').reverse().join('/')}` : ''}. Leurs plus grosses entreprises sont détaillées, soit ${pct(e.vu / e.etf)} de tes ETF ; le reste est réparti sur des centaines de petites lignes.${e.sans.length ? ` Composition inconnue : ${e.sans.map(esc).join(', ')}.` : ''}</p></section>`;
}

/* ---------- dates de résultats ---------- */
function lireRes(rows) {
  if (rows[0]?.c[0]?.v !== 'Code') throw new Error('onglet');
  return rows.slice(1).map(({ c }) => ({ t: String(c[0]?.v || '').trim().toUpperCase(), d: dateG(c[1]?.v), sur: /^conf/i.test(c[2]?.v || '') })).filter(x => x.t && x.d);
}
const resDe = t => (S.res || []).filter(x => x.t === t && x.d >= today()).sort((a, b) => a.d < b.d ? -1 : 1)[0] || null;
const dateRes = x => `${x.sur ? 'le' : 'vers le'} ${dShort(x.d).replace(/^1 /, '1er ')}`;
const resDetenus = F => [...new Set(held(book()).filter(p => F.includes(p.acc) && A(p.asset).type === 'Action').map(p => cle(p.asset)))].map(t => ({ t, x: resDe(t) })).sort((a, b) => (a.x?.d || '9') < (b.x?.d || '9') ? -1 : 1);
const factRes = t => (x => x ? `<div class="neuf"><dt>Prochains résultats</dt><dd>${cap(dateRes(x))}</dd></div>` : '')(resDe(t));
function ligneRes(F) {
  const lim = dateN(jourN(Date.now()) + 45), l = resDetenus(F).filter(r => r.x && r.x.d <= lim); return l.length ? `Prochains résultats : ${l.map(r => `<b>${esc(nomCle(r.t))}</b> ${dateRes(r.x)}`).join(', ')}.` : '';
}
function openResultats() {
  const l = resDetenus(FA());
  open(`${head('Prochains résultats', '<p class="note">Quand tes entreprises publient leurs comptes. Le cours bouge souvent ce jour-là.</p>')}<div class="db"><table><tbody>${l.map(r => div([td(`<b>${esc(nomCle(r.t))}</b>`), td(r.x ? `${cap(dateRes(r.x))} ${r.x.d.slice(0, 4)}<span class="sub">${r.x.sur ? 'date confirmée' : 'date estimée'}</span>` : '<span class="muted">Pas encore connue</span>', 'num')])).join('')}</tbody></table></div>`);
}

/* ---------- simulateur de vente ----------
   Règles françaises vérifiées en décembre 2026 : prélèvement forfaitaire de 31,4 %, dont 18,6 % de prélèvements sociaux. */
const PFU = .314, PS = .186, SEUIL = 305;
const gainsVentes = acc => { const ops = sorted().filter(o => o.acc === acc), r = {}; let z = 0; for (const y of [...new Set(ops.map(o => o.date.slice(0, 4)))].sort()) { const v = book(ops.filter(o => o.date.slice(0, 4) <= y)).acc[acc].real; r[y] = v - z; z = v; } return r; };
const peaDepuis = () => S.settings.peadate || sorted().find(o => o.acc === 'PEA')?.date || today();
function simule(acc, id, q, px, fees = 0) {
  const b = book(), p = b.list.find(x => x.acc === acc && x.asset === id), y = today().slice(0, 4), brut = q * px, net = brut - fees, g = net - p.cost * Math.min(1, q / p.qty), r = { brut, net, g, reste: p.qty - q, impot: 0 };
  if (acc === 'CTO') {
    /* les pertes d'une année s'imputent sur les gains des suivantes */
    const R = gainsVentes('CTO'), deja = R[y] || 0; let rep = 0; for (const a in R) if (a < y) rep = R[a] < 0 ? rep - R[a] : Math.max(0, rep - R[a]);
    const du = x => PFU * Math.max(0, x - rep); r.impot = du(deja + g) - du(deja); r.deja = deja; r.rep = rep;
  } else if (acc === 'PEA') {
    const t = totals(['PEA'], b), v = t.value + q * (px - p.price) - fees, gain = Math.max(0, v - t.paid); r.ouv = peaDepuis(); r.cinq = unAn(r.ouv, 5); r.plein = today() >= r.cinq; r.retrait = r.plein ? PS * gain * Math.min(1, net / v) : PFU * gain; r.plan = v; r.gainPlan = gain;
  } else {
    /* chaque vente emporte sa part du prix d'achat de l'ensemble des cryptos */
    const h = held(b).filter(x => A(x.asset).type === 'Crypto'), V = h.reduce((s, x) => s + (x.asset === id ? x.qty * px : x.value), 0), C = h.reduce((s, x) => s + x.cost, 0), v = S.ops.filter(o => o.type === 'vente' && A(o.asset)?.type === 'Crypto' && o.date.startsWith(y)).reduce((s, o) => s + o.qty * o.price, 0), deja = gainsVentes(acc)[y] || 0;
    r.pv = net - C * (V ? brut / V : 1); r.an = v + brut; r.exo = r.an <= SEUIL; r.impot = (r.exo ? 0 : PFU * Math.max(0, deja + r.pv)) - (v > SEUIL ? PFU * Math.max(0, deja) : 0);
  }
  return r;
}
let SI = null;
function openSimu(k) {
  const l = held(book()).filter(p => p.price > 0 && !p.noprice), p = l.find(x => `${x.acc}|${x.asset}` === k) || l.filter(x => FA().includes(x.acc)).sort((a, b) => b.value - a.value)[0] || l[0]; if (!p) return toast("Tu n'as aucun titre à vendre.");
  const fr = sorted().filter(o => o.acc === p.acc && (o.type === 'achat' || o.type === 'vente') && o.fees).at(-1)?.fees; SI = p;
  open(`${head('Simuler une vente', '<p class="note">Rien n\'est enregistré.</p>')}<form class="db" data-form="simu"><div class="grid"><label class="f f6"><span>Placement</span><select name="k">${ALL.map(a => { const g = l.filter(x => x.acc === a).sort((x, y) => y.value - x.value); return g.length ? `<optgroup label="${ACC[a]}">${g.map(x => `<option value="${a}|${x.asset}" ${x === p ? 'selected' : ''}>${esc(A(x.asset).name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>
    <label class="f f2"><span>Quantité</span><input name="qty" inputmode="decimal" autocomplete="off" value="${inp(p.qty)}"></label><label class="f f2"><span>Prix en €</span><input name="price" inputmode="decimal" autocomplete="off" value="${inpP(p.price)}"></label><label class="f f2 seul"><span>Frais en €</span><input name="fees" inputmode="decimal" autocomplete="off" placeholder="0" value="${inp(p.acc === 'CRYPTO' ? null : fr)}"></label></div>
    <div class="row parts" role="group" aria-label="Part à vendre">${[['1', 'Tout'], ['.5', 'La moitié'], ['.25', 'Un quart']].map(([v, n]) => `<button type="button" class="btn soft" data-act="simup" data-v="${v}">${n}</button>`).join('')}</div>
    <div id="sim"></div>${p.acc === 'PEA' ? `<label class="f f6 ouv"><span>Ton PEA est ouvert depuis le</span><input type="date" name="ouv" value="${peaDepuis()}" max="${today()}"></label>` : ''}<p class="note regle"></p><div class="df"><button type="button" class="btn soft" data-act="close">Fermer</button><button class="btn main">J'ai vendu, l'enregistrer</button></div></form>`);
  dessineSimu();
}
const lisSimu = () => { const f = $('[data-form=simu]', dlg), q = parse(f.qty.value), px = parse(f.price.value), fe = f.fees.value.trim() ? parse(f.fees.value) : 0; return { f, q, px, fe, ok: q > 0 && q <= SI.qty + 1e-9 && px > 0 && fe >= 0 }; };
function dessineSimu() {
  const { f, q, px, fe, ok } = lisSimu(), box = $('#sim', dlg), note = $('.regle', dlg), row = (a, b, c = '', x = '') => `<div class="${x}"><span class="muted">${a}</span><b class="${c}">${b}</b></div>`; $('.btn.main', f).disabled = !ok;
  if (!ok) { box.innerHTML = `<p class="err">${q > SI.qty ? `Tu n'en as que ${qty(SI.qty)}.` : 'Indique une quantité et un prix supérieurs à 0.'}</p>`; note.textContent = ''; return; }
  const r = simule(SI.acc, SI.asset, q, px, fe), y = today().slice(0, 4), d = x => x.split('-').reverse().join('/'), L1 = [row('Tu reçois', eur(r.net)), row(r.g < 0 ? 'Perte' : 'Gain', `${eurS(r.g)} (${pctS(r.g / (r.net - r.g))})`, cls(r.g))], cout = r.net - r.g, apres = i => row(r.g - i < 0 ? 'Perte après impôt' : 'Gain réel après impôt', `${eurS(r.g - i)} (${pctS((r.g - i) / cout)})`, cls(r.g - i)); let n = '';
  if (SI.acc === 'PEA') {
    L1.push(row('Impôt, si l\'argent reste dans le PEA', eur(0)), row('Il te reste', eur(r.net), '', 'gros'), apres(0));
    n = r.plein ? `Ton PEA a plus de 5 ans. Si tu retires cet argent, tu ne paies que les prélèvements sociaux de 18,6 % sur la part de gain : environ ${eur(r.retrait)}.` : `Vendre dans un PEA ne coûte aucun impôt. Un retrait avant le ${d(r.cinq)}, ses 5 ans, fermerait en principe le plan : environ ${eur(r.retrait)} d'impôt sur ses ${eur(r.gainPlan)} de gain (31,4 %). Après cette date, seulement 18,6 %.`;
    if (r.g > 0) n += ` Une fois l'argent sorti du PEA, le gain réel de cette vente serait d'environ ${pctS(r.g * (1 - (r.plein ? PS : PFU)) / cout)}.`;
  } else if (SI.acc === 'CTO') {
    L1.push(row(r.impot < -.005 ? 'Impôt en moins sur tes autres ventes' : 'Impôt estimé', eur(Math.abs(r.impot)), r.impot > .005 ? 'down' : ''), row('Il te reste', eur(r.net - r.impot), '', 'gros'), apres(r.impot));
    n = `Impôt de 31,4 % sur les gains de l'année, à payer après ta déclaration. ${Math.abs(r.deja) >= .005 || r.rep >= .005 ? `Le calcul tient compte de tes ventes de ${y} (${eurS(r.deja)})${r.rep >= .005 ? ` et de ${eur(r.rep)} de pertes des années passées` : ''}.` : ''}${r.g < 0 ? ' Une perte réduit l\'impôt sur tes autres gains, cette année ou pendant les dix suivantes.' : ''}`;
  } else {
    L1.push(row('Impôt estimé', eur(Math.max(0, r.impot)), r.impot > .005 ? 'down' : ''), row('Il te reste', eur(r.net - Math.max(0, r.impot)), '', 'gros'), apres(Math.max(0, r.impot)));
    n = r.exo ? `Aucun impôt tant que tes ventes de cryptos de l'année ne dépassent pas ${SEUIL} €. Avec celle-ci : ${eur(r.an)}.` : `Tes ventes de l'année dépassent ${SEUIL} € : l'impôt est de 31,4 % sur le gain imposable, calculé sur l'ensemble de tes cryptos (${eurS(r.pv)} pour cette vente).`;
    n += ' Échanger une crypto contre une autre ne compte pas comme une vente.';
  }
  box.innerHTML = `<div class="recap">${L1.join('')}</div>`; note.textContent = `${n} Estimation d'après les règles de décembre 2026.`.replace(/ {2,}/g, ' ');
}
document.addEventListener('input', e => { if (!e.target.closest?.('[data-form=simu]') || e.target.name === 'k') return; if (e.target.name === 'ouv') { if (!/^\d{4}-\d\d-\d\d$/.test(e.target.value) || e.target.value > today()) return; S.settings.peadate = e.target.value; save(false); } dessineSimu(); });
document.addEventListener('change', e => { if (e.target.name === 'k' && e.target.closest('[data-form=simu]')) openSimu(e.target.value); });
function vendSimu() { const { q, px, fe, ok } = lisSimu(); if (ok) openOp({ type: 'vente', acc: SI.acc, asset: SI.asset, qty: q, price: px, fees: fe }); }

/* ---------- frais ---------- */
const pct2 = v => clean(N2.format(v * 100)) + '\u00a0%', milieu = l => { const s = [...l].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; };
/* un ordre exécuté en plusieurs fois (même jour, même titre, même sens) ne compte qu'une fois */
function ordres(F) {
  const m = new Map(); for (const o of sorted()) {
    if (!F.includes(o.acc) || (o.type !== 'achat' && o.type !== 'vente') || !(o.qty * o.price > 0)) continue; const k = [o.acc, o.date, o.type, o.asset].join('|'), x = m.get(k) || { acc: o.acc, date: o.date, o, type: o.type, asset: o.asset, v: 0, f: 0 };
    x.v += o.qty * o.price; x.f += o.fees || 0; m.set(k, x);
  } return [...m.values()].map(x => ({ ...x, r: x.f / x.v }));
}
/* tarif des achats récents d'un compte : le même montant à chaque fois, ou un pourcentage */
function tarif(acc) {
  const l = ordres([acc]).filter(x => x.type === 'achat').slice(-10); if (l.length < 3 || l.filter(x => x.f > .02).length < l.length * .8) return null;
  const f = l.map(x => x.f), m = milieu(f), fixe = Math.max(...f) - Math.min(...f) <= m * .15; return fixe ? { fixe, f: m } : { fixe, r: milieu(l.map(x => x.r)), lo: Math.min(...l.map(x => x.r)), hi: Math.max(...l.map(x => x.r)) };
}
function blocFrais(F, t) {
  const l = ordres(F), autres = S.ops.filter(o => o.type === 'frais' && F.includes(o.acc)), tot = l.reduce((s, x) => s + x.f, 0) + autres.reduce((s, o) => s + o.amount, 0); if (!l.length || tot < .005) return '';
  const vol = l.reduce((s, x) => s + x.v, 0), ys = [...new Set([...l, ...autres].map(x => x.date.slice(0, 4)))].sort(), cher = l.filter(x => x.r >= .01).sort((a, b) => b.r - a.r).slice(0, 5), rond = v => Math.ceil(v - 1e-6);
  const som = (a, y) => l.filter(x => x.acc === a && (!y || x.date.startsWith(y))).reduce((s, x) => s + x.f, 0) + autres.filter(o => o.acc === a && (!y || o.date.startsWith(y))).reduce((s, o) => s + o.amount, 0), lignes = F.map(a => ({ a, v: l.filter(x => x.acc === a).reduce((s, x) => s + x.v, 0), n: l.filter(x => x.acc === a).length })).filter(x => x.n);
  const conseils = F.map(a => { const q = tarif(a); if (!q) return ''; return q.fixe ? `<li>${tag(a)}<p>Chaque achat te coûte environ <b>${prixE(q.f)}</b>, quel que soit le montant. Plus l'achat est petit, plus ça pèse.</p><dl class="seuils">${[.02, .01, .005].map(r => `<div><dt>Frais sous ${clean(nf(0, { maximumFractionDigits: 1 }).format(r * 100))}\u00a0%</dt><dd>à partir de ${clean(N0.format(rond(q.f / r)))}\u00a0€</dd></div>`).join('')}</dl></li>` : `<li>${tag(a)}<p>Tes frais suivent le montant : environ <b>${pct2(q.r)}</b> par achat, de ${pct2(q.lo)} à ${pct2(q.hi)}. Grouper tes achats n'y change presque rien.</p></li>`; }).filter(Boolean).join('');
  const vides = F.filter(a => { const x = l.filter(q => q.acc === a); return x.length && x.filter(q => q.f > .0005).length < x.length / 2; });
  return `<section class="block full neuf frais"><div class="head"><h2>Tes frais</h2></div><p class="lead">Tu as payé <b>${eur(tot)}</b> de frais sur ${l.length} ordre${l.length > 1 ? 's' : ''}, soit <b>${pct2(tot / vol)}</b> des sommes achetées et vendues.${t.gain > 0 ? ` Sans eux, ta plus-value serait de ${eur(t.gain + tot)} au lieu de ${eur(t.gain)}.` : ''}</p>
  <div class="tabx"><table class="face"><thead><tr>${th('Compte')}${ys.map(y => th(y, 'num opt')).join('')}${th('Total', 'num')}${th('Par ordre', 'num')}${th('Poids', 'num')}</tr></thead><tbody>${lignes.map(x => div([td(`${tag(x.a)}<span class="sub">${x.n} ordre${x.n > 1 ? 's' : ''}</span>`), ...ys.map(y => td(eur(som(x.a, y)), 'num opt')), td(`<b>${eur(som(x.a))}</b>`, 'num'), td(eur(som(x.a) / x.n), 'num'), td(pct2(som(x.a) / x.v), 'num')])).join('')}${lignes.length > 1 ? `<tr class="tot">${td('Total')}${ys.map(y => td(eur(lignes.reduce((s, x) => s + som(x.a, y), 0)), 'num opt')).join('')}${td(eur(tot), 'num')}${td(eur(tot / l.length), 'num')}${td(pct2(tot / vol), 'num')}</tr>` : ''}</tbody></table></div>
  ${conseils ? `<h3>À partir de quel montant acheter ?</h3><ul class="tarifs">${conseils}</ul>` : ''}
  ${cher.length ? `<h3>Les ordres où les frais ont le plus pesé</h3><table class="histo chers"><thead><tr>${th('Ordre')}${th('Montant', 'num')}${th('Frais', 'num')}${th('Poids', 'num')}</tr></thead><tbody>${cher.map(x => div([td(`<button class="lk" data-act="asset" data-v="${x.acc}|${x.asset}">${esc(A(x.asset).name)}</button><span class="sub">${TYPES[x.type]}, ${dOp(x.o)}</span>`), td(eur(x.v), 'num'), td(eur(x.f), 'num'), td(`<b>${pct2(x.r)}</b>`, 'num')])).join('')}</tbody></table>` : ''}
  <p class="note" style="margin-top:14px">Une vente a aussi ses frais : un aller-retour coûte environ le double. Les frais de change et l'écart entre prix d'achat et de vente sont souvent compris dans le cours, donc invisibles ici.${vides.length ? ` ${vides.map(a => ACC[a]).join(', ')} : presque aucun frais n'est saisi.` : ''}${F.includes('PEA') ? ' Pour les actions françaises, la taxe sur les transactions financières fait monter le pourcentage.' : ''}</p></section>`;
}
