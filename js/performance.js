'use strict';
/* ---------- page Performance : calculs, puis mise en page, puis graphiques ---------- */
const nomF = F => F.length > 1 ? 'Ton portefeuille' : 'Ton ' + { PEA: 'PEA', CTO: 'CTO', CRYPTO: 'compte cryptos' }[F[0]];
const perfPer = () => ({ all: 'depuis le début', '12m': 'sur 12 mois' }[U.perf] || 'en ' + U.perf);
const perfPick = r => { if (U.perf === '12m') return r.slice(-12); const y = r.filter(q => q.m.startsWith(U.perf)); return U.perf === 'all' || !y.length ? r : y; };
const avec = n => n === 'eth' ? "qu'Ethereum" : n === 'btc' ? 'que Bitcoin' : 'que le ' + IDX[n];
const pts = v => { const n = Math.round(v * 1000) / 10; return `${clean(N1.format(Math.abs(n)))}\u00a0point${Math.abs(n) >= 2 ? 's' : ''}`; };
/* indice contre portefeuille, arrêtés tous deux au dernier mois où l'indice est connu */
function contre(n, rs) {
  const m0 = prevMonth(rs[0].m); let c = 1, r = null; for (const q of rs) { c *= 1 + q.pp; const i = idxPerf(n, m0, q.m); if (i != null) r = { n, i, me: c - 1, m: q.m }; } return r;
}
/* les mêmes versements, aux mêmes mois, placés dans l'indice ; même convention que series() */
function memes(n, rs) {
  let w = 0, end = 0, vu = null;
  rs.forEach((q, k) => { w += k ? q.start - end : q.start; end = q.end; const r = idxPerf(n, k ? rs[k - 1].m : prevMonth(q.m), q.m); if (r != null) vu = q.m; w = w > 0 ? (w + q.flow / 2) * (1 + (r || 0)) + q.flow / 2 : q.flow * (1 + (r || 0)); });
  return vu ? { n, v: w, m: vu } : null;
}
/* baisse par rapport au plus haut, mois par mois, et la plus forte de la période */
function baisses(ch) {
  let hi = -Infinity, ih = 0, w = { d: 0 }; const d = ch.map((c, i) => { if (c == null) return null; if (c >= hi) { if (w.open) { w.fin = i; w.open = false; } hi = c; ih = i; } const x = c / hi - 1; if (x < w.d - 1e-9) w = { d: x, de: ih, a: i, fin: null, open: true }; return x; });
  return { d, w };
}
const ecart = l => { if (l.length < 6) return null; const m = l.reduce((a, b) => a + b, 0) / l.length; return Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / (l.length - 1)) * Math.sqrt(12); };
const idxMois = (n, rs) => rs.map((q, k) => idxPerf(n, k ? rs[k - 1].m : prevMonth(q.m), q.m)).filter(v => v != null);
/* l'état ouvert ou fermé des blocs repliés survit à l'actualisation */
const repli = (k, t, h) => `<details class="block full rep" data-det="${k}" ${U.det?.[k] ? 'open' : ''}><summary><h2>${t}</h2></summary>${h}</details>`;
document.addEventListener('toggle', e => { const k = e.target.dataset?.det; if (k) (U.det ||= {})[k] = e.target.open; }, true);

function pagePerf(F, b, t) {
  const all = series(F); if (!all.length) return '<p class="empty">Aucun historique sur ce compte.</p>';
  const ys = years(F), rs = perfPick(all), ids = idxFor(F), chain = rs.reduce((x, q) => x * (1 + q.pp), 1) - 1, gain = rs.reduce((x, q) => x + q.perf, 0), flow = rs.reduce((x, q) => x + q.flow, 0), s = [...rs].sort((a, c) => a.pp - c.pp), hi = s.at(-1), lo = s[0], pos = rs.filter(q => q.pp > 0).length;
  const ref = F.length === 1 && F[0] === 'CRYPTO' ? 'btc' : 'sp500', vs = contre(ref, rs), tri = U.perf === 'all' ? xirr(F, t.value) : null, ch = [1]; rs.forEach(q => ch.push(ch.at(-1) * (1 + q.pp))); const ms = [prevMonth(rs[0].m), ...rs.map(q => q.m)], { w } = baisses(ch), vol = ecart(rs.map(q => q.pp)), volI = ecart(idxMois(ref, rs));
  const tuile = (n, v, sub, c = '') => `<div><dt>${n}</dt><dd class="${c}">${v}<small>${sub}</small></dd></div>`, diff = vs ? vs.me - vs.i : null;
  const cmp = ids.map(n => contre(n, rs)).filter(Boolean), dit = cmp.map(c => { const d = c.me - c.i; return Math.abs(d) < .0005 ? `autant ${avec(c.n)}` : `<b class="${cls(d)}">${pts(d)} de ${d > 0 ? 'plus' : 'moins'}</b> ${avec(c.n)}`; });
  const tard = cmp.filter(c => c.m !== rs.at(-1).m), sim0 = ids.map(n => memes(n, rs)).filter(Boolean), fin = sim0.map(x => x.m).sort().at(-1) || rs.at(-1).m, rf = rs.filter(q => q.m <= fin), moi = rf.at(-1).end, sim = sim0.filter(x => x.m === fin).map(x => memes(x.n, rf)), sims = [{ n: 'me', v: moi }, ...sim].sort((a, c) => c.v - a.v), mx = Math.max(...sims.map(x => x.v));
  const xs = classes(F), tn = { ETF: 'ETF', Action: 'Actions', Crypto: 'Cryptos' }, cy = [...new Set(xs.map(x => x.y))].sort(), tous = ['sp500', 'world', 'ndx', 'cac40', 'btc', 'eth'], full = [...all].reverse(), vieux = y => cy.indexOf(y) < cy.length - 2 ? ' opt' : '';
  return `<div class="filters">${seg('perf', U.perf, [['all', longCourt('Depuis le début', 'Début')], ...(all.length > 12 ? [['12m', longCourt('12 derniers mois', '12 mois')]] : []), ...ys.map(y => [y.y, y.y])], 'Période')}<span class="sp"></span><a class="btn soft neuf" href="#bilan">Bilan de l'année</a></div>
  <dl class="stats huit">
    ${tuile('Performance', pctS(chain), `${eurS(gain)} ${perfPer()}`, cls(chain))}
    ${U.perf === 'all' ? tuile('Rendement par an', pctS(tri), 'en moyenne, selon tes versements', cls(tri)) : tuile('Versé sur la période', eur(flow), 'retraits déduits')}
    ${vs ? tuile(`Écart avec ${ref === 'btc' ? IDX[ref] : 'le ' + IDX[ref]}`, `${diff > .0005 ? '+' : diff < -.0005 ? '−' : ''}${pts(diff).replace(/point.*/, 'pt')}`, `${IDX[ref]} : ${pctS(vs.i)}`, cls(diff)) : tuile('Écart avec les indices', '–', 'pas encore de relevé')}
    ${tuile('Mois gagnants', `${pos} sur ${rs.length}`, `${clean(N0.format(pos / rs.length * 100))}\u00a0% des mois`)}
    ${tuile('Meilleur mois', pctS(hi.pp), mLong(hi.m), cls(hi.pp))}
    ${tuile('Moins bon mois', pctS(lo.pp), mLong(lo.m), cls(lo.pp))}
    ${tuile('Plus forte baisse', w.d ? pctS(w.d) : 'Aucune', w.d ? `de ${mShort(ms[w.de])} à ${mShort(ms[w.a])}, ${w.fin ? `effacée en ${mShort(ms[w.fin])}` : 'pas encore effacée'}` : 'aucun mois sous le plus haut', w.d ? 'down' : '')}
    ${tuile('Ampleur des variations', vol == null ? '–' : `±\u00a0${pct(vol)}`, vol == null ? 'il faut au moins 6 mois' : `sur un an ; ${IDX[ref]} : ${volI == null ? '–' : `±\u00a0${pct(volI)}`}`)}
  </dl>
  <section class="block full"><div class="head"><h2>Face aux indices</h2></div>${dit.length ? `<p class="lead">${nomF(F)} fait ${dit.length > 1 ? dit.slice(0, -1).join(', ') + ' et ' + dit.at(-1) : dit[0]}.</p>` : ''}
    <div class="leg">${ids.map(n => `<label class="${U.off[n] ? 'off' : ''}" style="--c:var(--${n})"><input type="checkbox" data-idx="${n}" data-k="idx:${n}" ${U.off[n] ? '' : 'checked'}><i></i>${IDX[n]}</label>`).join('')}</div><div class="plot haut" id="cmp"></div>
    <p class="note" style="margin-top:10px">Tout part de 0 % au début de la période. Les indices américains et mondiaux sont convertis en euros, au taux de chaque fin de mois. Les dividendes des indices ne sont pas comptés.${tard.length ? ` ${tard.map(c => IDX[c.n]).join(', ')} : comparé jusqu'à fin ${mLong(tard[0].m)}, dernier relevé.` : ''}</p></section>
  <div class="cols">
    <section class="block"><div class="head"><h2>Si tu avais choisi un indice</h2></div><p class="note">Ce que vaudraient les mêmes versements, aux mêmes mois, placés dans l'indice. Ici, les périodes où tu avais plus d'argent investi pèsent plus : l'écart peut donc différer du graphique.${fin !== rs.at(-1).m ? ` Valeurs à fin ${mLong(fin)}, dernier relevé des indices.` : ''}</p>
      <ul class="alloc sim">${sims.map(x => `<li${x.n === 'me' ? ' class="moi"' : ''}><span>${x.n === 'me' ? nomF(F) : IDX[x.n]}</span><span class="track"><i style="width:${x.v / mx * 100}%;--c:${x.n === 'me' ? 'var(--ink)' : `var(--${x.n})`}"></i></span><span class="num"><b>${eur(x.v)}</b></span><span class="num muted">${x.n === 'me' ? '' : eurS(x.v - moi)}</span></li>`).join('')}</ul></section>
    <section class="block"><div class="head"><h2>Baisses depuis le plus haut</h2><div class="key"><span style="--c:var(--ink)"><i></i>${F.length > 1 ? 'Portefeuille' : ACC[F[0]]}</span><span style="--c:var(--${ref})"><i></i>${IDX[ref]}</span></div></div><p class="note">À 0 %, tu es à ton meilleur niveau. Plus la courbe descend, plus tu en es loin.</p><div class="plot low" id="ddc"></div></section>
  </div>
  <section class="block full"><div class="head"><h2>Mois par mois</h2></div><p class="note">Plus la couleur est forte, plus le mois a compté. La dernière colonne donne l'année entière.</p>
    <div class="scroll opt"><table class="cal"><thead><tr><th scope="col">Année</th>${MC.map(m => `<th scope="col">${cap(m)}</th>`).join('')}<th scope="col">Année</th></tr></thead><tbody>${[...ys].reverse().map(y => `<tr><th scope="row">${y.y}</th>${MC.map((_, i) => { const q = all.find(r => r.m === `${y.y}-${pad(i + 1)}`); return q ? cell(q.pp, `${cap(mLong(q.m))} : ${eurS(q.perf)}`) : '<td class="vide"></td>'; }).join('')}<td class="an ${cls(y.pp)}" title="${eurS(y.perf)}">${pctS(y.pp)}</td></tr>`).join('')}</tbody></table></div>
    <div class="mob"><table class="cal debout"><thead><tr><th scope="col">En %</th>${ys.slice(-4).map(y => `<th scope="col">${y.y}</th>`).join('')}</tr></thead><tbody>${MC.map((m, i) => `<tr><th scope="row">${cap(m)}</th>${ys.slice(-4).map(y => { const q = all.find(r => r.m === `${y.y}-${pad(i + 1)}`); return q ? cell(q.pp, `${cap(mLong(q.m))} : ${eurS(q.perf)}`) : '<td class="vide"></td>'; }).join('')}</tr>`).join('')}<tr><th scope="row">Année</th>${ys.slice(-4).map(y => `<td class="an ${cls(y.pp)}">${pctS(y.pp)}</td>`).join('')}</tr></tbody></table></div>
    <div class="head" style="margin-top:26px"><h3>Gain ou perte de chaque mois</h3>${seg('mu', U.mu || 'eur', [['eur', 'En euros'], ['pct', 'En %']], 'Unité')}</div><div class="plot low" id="mon"></div></section>
  <section class="block full"><div class="head"><h2>Année par année</h2><div class="key"><span style="--c:var(--ink)"><i></i>${F.length > 1 ? 'Portefeuille' : ACC[F[0]]}</span>${ids.map(n => `<span style="--c:var(--${n})"><i></i>${IDX[n]}</span>`).join('')}</div></div><div class="plot low" id="yrs"></div>
    <div class="sheet" style="margin-top:18px"><table class="ans"><thead><tr>${th('Année')}${th('Début', 'num opt o1')}${th('Versements', 'num opt o1')}${th('Dividendes', 'num opt o1')}${th('Fin', 'num')}${th('Gain', 'num')}${th(longCourt('Performance', 'Perf.'), 'num')}${ids.map(n => th(IDX[n], 'num opt')).join('')}</tr></thead><tbody>${[...ys].reverse().map(y => div([td(`<b>${y.y}</b>`), td(eur(y.start), 'num opt o1'), td(eur(y.flow), 'num opt o1'), td(eur(y.div), 'num opt o1'), td(eur(y.end), 'num'), td(eurS(y.perf), 'num ' + cls(y.perf)), td(`<b>${pctS(y.pp)}</b>`, 'num ' + cls(y.pp)), ...ids.map(n => td(pctS(y.idx[n]), 'num opt'))])).join('')}</tbody></table></div>${idxAt('sp500', all.at(-1).m) == null ? `<p class="note" style="margin-top:10px">En ${ys.at(-1).y}, les indices s'arrêtent à fin ${mLong(ys.at(-1).to)}, dernier relevé.</p>` : ''}</section>
  ${apports(F, b, t)}
  ${faceSP(F, b)}
  ${blocFrais(F, t)}
  ${xs.length ? `<section class="block full"><div class="head"><h2>Par type de placement</h2></div><p class="note">Performance de l'année, puis gain en euros. Les achats et les ventes sont retirés du calcul.</p><div class="sheet"><table><thead><tr>${th('Type')}${cy.map(y => th(y, 'num' + vieux(y))).join('')}${th('Gain total', 'num')}</tr></thead><tbody>${['ETF', 'Action', 'Crypto'].filter(k => xs.some(x => x.t === k)).map(k => { const l = xs.filter(x => x.t === k), g = l.every(x => x.perf != null) ? l.reduce((q, x) => q + x.perf, 0) : null; return div([td(`<b>${tn[k]}</b>`), ...cy.map(y => { const x = l.find(q => q.y === y); return td(x ? `<b class="${cls(x.pp)}">${pctS(x.pp)}</b><span class="sub">${eurS(x.perf)}</span>` : '<span class="muted">·</span>', 'num' + vieux(y)); }), td(`<b>${eurS(g)}</b>`, 'num ' + cls(g))]); }).join('')}</tbody></table></div></section>` : ''}
  ${bilan(F)}
  ${repli('mois', 'Tous les chiffres mois par mois', `<p class="note">Chaque 1er du mois à 00 h 01, les indices et les cours de fin de mois sont relevés, et le mois s'ajoute ici à l'ouverture du site. Les niveaux du S&P 500, du MSCI World et du NASDAQ 100 sont ceux affichés en bourse ; sous chaque montant, la variation du mois en euros. Touche un mois pour le corriger.</p>
    <div class="sheet fixe"><table class="dense"><thead><tr>${th('Mois')}${th('Début', 'num opt')}${th('Versements', 'num opt')}${th('Dividendes', 'num opt')}${th('Fin', 'num')}${th('Gain', 'num')}${th('Perf.', 'num')}${tous.map(n => th(IDX[n], 'num opt')).join('')}</tr></thead><tbody>${full.map(q => div([td(`<button class="lk" data-act="month" data-v="${q.m}" title="Corriger ce mois">${moisLC(q.m)}</button>${q.m === curMonth() ? '<span class="sub">en cours</span>' : ''}`, 'date'), td(eur(q.start), 'num opt'), td(q.flow ? eur(q.flow) : '<span class="muted">·</span>', 'num opt'), td(q.div ? eur(q.div) : '<span class="muted">·</span>', 'num opt'), td(eur(q.end), 'num'), td(eurS(q.perf), 'num ' + cls(q.perf)), td(pctS(q.pp), 'num ' + cls(q.pp)), ...tous.map(n => { const x = idxAt(n, q.m), v = idxPerf(n, prevMonth(q.m), q.m); return td(x == null ? '<span class="muted">·</span>' : `${clean(N0.format(x))}${n === 'btc' || n === 'eth' ? '\u00a0€' : ''}<span class="sub ${cls(v)}">${pctS(v)}</span>`, 'num opt'); })], ` class="go" data-act="month" data-v="${q.m}"`)).join('')}</tbody></table></div>`)}
  ${repli('lex', 'Comprendre les chiffres', `<dl class="lex">
    <div><dt>Performance</dt><dd>Ce que tes placements ont gagné en pourcentage, sans compter l'argent que tu as ajouté. C'est le chiffre à comparer à un indice. Un versement compte pour la moitié du mois où il arrive.</dd></div>
    <div><dt>Rendement par an</dt><dd>Le taux annuel qui donnerait la même valeur finale avec tes versements, à leurs dates. Il dépend donc du moment où tu as versé.</dd></div>
    <div><dt>Écart en points</dt><dd>La différence entre deux pourcentages : 12 % contre 10 %, c'est 2 points d'écart.</dd></div>
    <div><dt>Plus forte baisse</dt><dd>La plus grande chute entre un plus haut et le plus bas qui a suivi, mesurée en fin de mois. Une baisse au milieu d'un mois n'apparaît pas.</dd></div>
    <div><dt>Ampleur des variations</dt><dd>À quel point tes résultats changent d'un mois à l'autre, ramené à un an. Plus le chiffre est grand, plus ça bouge. Les professionnels parlent de volatilité.</dd></div></dl>`)}`;
}
/* case du calendrier : la couleur double le signe, jamais seule */
const cell = (v, t) => `<td title="${esc(t)}" style="background:${Math.abs(v) < .0005 ? 'var(--wash)' : `color-mix(in srgb,var(--${v > 0 ? 'upbar' : 'downbar'}) ${Math.round(10 + 50 * Math.min(1, Math.abs(v) / .1))}%,var(--sheet))`}">${pctS(v).replace(/\u00a0%/, '')}</td>`;

/* gain total de chaque placement, vendu ou non */
function apports(F, b, t) {
  const l = b.list.filter(p => F.includes(p.acc)).map(p => ({ n: A(p.asset).name, a: p.acc, k: `${p.acc}|${p.asset}`, q: p.qty, lat: p.gain, real: p.real, div: p.div, s: p.gain + p.real + p.div })).filter(x => Math.abs(x.s) >= .005).sort((x, y) => y.s - x.s); if (!l.length) return '';
  const reste = t.gain - l.reduce((s, x) => s + x.s, 0), mx = Math.max(0, ...l.map(x => x.s)), mn = Math.min(0, ...l.map(x => x.s)), w = mx - mn || 1, z0 = -mn / w * 100, v = x => Math.abs(x) < .005 ? '<span class="muted">·</span>' : eurS(x), g = l.filter(x => x.s > 0), top = g.slice(0, 3).reduce((s, x) => s + x.s, 0), tg = g.reduce((s, x) => s + x.s, 0);
  return `<section class="block full"><div class="head"><h2>Ce qui a rapporté, ce qui a coûté</h2></div>${g.length > 3 ? `<p class="lead">${g.slice(0, 3).map(x => esc(x.n)).join(', ').replace(/, ([^,]*)$/, ' et $1')} font <b>${clean(N0.format(top / tg * 100))}\u00a0%</b> de tes gains.</p>` : ''}<p class="note">Depuis le début, quelle que soit la période choisie en haut. Les placements vendus sont compris.</p>
  <div class="sheet"><table class="app"><thead><tr>${th('Placement')}${th('', 'opt barre')}${th('Encore en portefeuille', 'num opt')}${th('Ventes', 'num opt')}${th('Dividendes', 'num opt')}${th('Total', 'num')}</tr></thead><tbody>${l.map(x => `<tr class="go" data-act="asset" data-v="${x.k}">${td(`<button class="lk" data-act="asset" data-v="${x.k}">${esc(x.n)}</button><span class="sub">${ACC[x.a]}${x.q ? '' : ', vendu'}</span>`)}<td class="opt barre"><span class="axe"><i class="${x.s < 0 ? 'neg' : ''}" style="left:${x.s < 0 ? z0 + x.s / w * 100 : z0}%;width:${Math.abs(x.s) / w * 100}%"></i><u style="left:${z0}%"></u></span></td>${td(v(x.lat), 'num opt')}${td(v(x.real), 'num opt')}${td(v(x.div), 'num opt')}${td(`<b>${eurS(x.s)}</b>`, 'num ' + cls(x.s))}</tr>`).join('')}${Math.abs(reste) >= .005 ? `<tr>${td('Intérêts, frais et ajustements')}<td class="opt barre"></td><td class="opt"></td><td class="opt"></td><td class="opt"></td>${td(eurS(reste), 'num ' + cls(reste))}</tr>` : ''}<tr class="tot">${td('Total')}<td class="opt barre"></td><td class="opt"></td><td class="opt"></td><td class="opt"></td>${td(eurS(t.gain), 'num ' + cls(t.gain))}</tr></tbody></table></div>${(d => Math.abs(d) >= .01 ? `<p class="note" style="margin-top:10px">${eur(Math.abs(d))} d'écart avec le gain du haut de page : c'est la valeur de départ de tes cryptos, qui n'a jamais été comptée comme un versement.</p>` : '')(U.perf === 'all' ? t.gain - series(F).reduce((s, q) => s + q.perf, 0) : 0)}</section>`;
}

/* ---------- graphiques de la page ---------- */
function ddChart(box, ms, sers) {
  const W = box.clientWidth, H = box.clientHeight, L = 46, R = 8, T = 10, B = 26, n = ms.length; let lo = Math.min(-.01, ...sers.flatMap(s => s.vals.filter(v => v != null))) * 1.08;
  const x = i => L + i * (W - L - R) / Math.max(1, n - 1), y = v => T + (H - T - B) * (v / lo), xs = ms.map((_, i) => x(i)), s = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': 'Baisse par rapport au plus haut, mois par mois.' });
  for (const t of ticks(lo, 0, 4)) s.append(el('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: t === 0 ? 'var(--faint)' : 'var(--line)' }), el('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, axeP(t)));
  xLabels(s, ms, xs, H - 6, 66);
  sers.forEach((r, k) => { const p = r.vals.map((v, i) => v == null ? null : [xs[i], y(v)]).filter(Boolean); if (!p.length) return; const d = P(p.map(q => q[0]), p.map(q => q[1])); if (!k) s.append(el('path', { d: `${d}L${p.at(-1)[0]} ${y(0)}L${p[0][0]} ${y(0)}Z`, fill: r.color, 'fill-opacity': .12 })); s.append(el('path', { d, fill: 'none', stroke: r.color, 'stroke-width': k ? 2 : 2.5, 'stroke-linejoin': 'round' })); });
  const cr = el('line', { y1: T, y2: H - B, stroke: 'var(--muted)', visibility: 'hidden' }); s.append(cr); box.replaceChildren(s);
  hover(s, xs, (i, cx, cy) => { cr.setAttribute('x1', xs[i]); cr.setAttribute('x2', xs[i]); cr.setAttribute('visibility', 'visible'); showTip(cx, cy, cap(mLong(ms[i])), sers.filter(r => r.vals[i] != null).map(r => [r.name, r.vals[i] > -.0005 ? 'au plus haut' : pctS(r.vals[i]), r.color])); }, () => cr.setAttribute('visibility', 'hidden'));
}
/* barres groupées : une série par couleur, un groupe par année */
function grpChart(box, grps) {
  const W = box.clientWidth, H = box.clientHeight, L = 46, R = 4, T = 22, B = 26, vs = grps.flatMap(g => g.s.map(q => q.v ?? 0)); let lo = Math.min(0, ...vs), hi = Math.max(0, ...vs); if (hi === lo) hi = .01; const pd = (hi - lo) * .06; if (lo < 0) lo -= pd * 2; hi += pd;
  const gw = (W - L - R) / grps.length, k = grps[0].s.length, w = Math.min(34, (gw * .8) / k - 2), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo)), xs = grps.map((_, i) => L + gw * (i + .5)), s = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': 'Performance de chaque année, comparée aux indices. Valeurs dans le tableau ci-dessous.' });
  for (const t of ticks(lo, hi, 4)) s.append(el('line', { x1: L, x2: W, y1: y(t), y2: y(t), stroke: t === 0 ? 'var(--faint)' : 'var(--line)' }), el('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, axeP(t)));
  grps.forEach((g, i) => { g.s.forEach((q, j) => { if (q.v == null) return; const x0 = xs[i] - k * (w + 2) / 2 + j * (w + 2), a = y(0), b = y(q.v), h = Math.abs(a - b), r = Math.min(4, h, w / 2), up = q.v >= 0, d = up ? r : -r; if (h >= .5) s.append(el('path', { d: `M${x0} ${a}L${x0} ${b + d}Q${x0} ${b} ${x0 + r} ${b}L${x0 + w - r} ${b}Q${x0 + w} ${b} ${x0 + w} ${b + d}L${x0 + w} ${a}Z`, fill: q.color, class: 'pousse', style: `transform-origin:0 ${a}px;--i:${i * 3 + j}` })); if (!j && w > 14) { const v2 = g.s[1]?.v, gene = v2 != null && (up ? v2 > q.v : v2 < q.v); /* la barre voisine est plus haute : le chiffre se cale à gauche */ s.append(el('text', { x: gene ? x0 + w : x0 + w / 2, y: up ? b - 6 : b + 15, 'text-anchor': gene ? 'end' : 'middle', style: 'fill:var(--ink);font-weight:650' }, pctS(q.v))); } }); s.append(el('text', { x: xs[i], y: H - 6, 'text-anchor': 'middle' }, g.x)); });
  box.replaceChildren(s); hover(s, xs, (i, cx, cy) => showTip(cx, cy, grps[i].x, grps[i].s.filter(q => q.v != null).map(q => [q.name, pctS(q.v), q.color])), () => { });
}
function dessinPerf(F) {
  if (!$('#cmp')) return; const rs = perfPick(series(F)), ms = [prevMonth(rs[0].m), ...rs.map(r => r.m)], ids = idxFor(F), nom = F.length > 1 ? 'Portefeuille' : ACC[F[0]], ch = [1]; rs.forEach(r => ch.push(ch.at(-1) * (1 + r.pp)));
  const sers = [{ name: nom, color: 'var(--ink)', main: true, vals: ch.map(c => c - 1) }]; for (const n of ids) if (!U.off[n]) sers.push({ name: IDX[n], color: `var(--${n})`, vals: ms.map(m => idxPerf(n, ms[0], m)) });
  lineChart($('#cmp'), ms, sers);
  const ref = F.length === 1 && F[0] === 'CRYPTO' ? 'btc' : 'sp500'; ddChart($('#ddc'), ms, [{ name: nom, color: 'var(--ink)', vals: baisses(ch).d }, { name: IDX[ref], color: `var(--${ref})`, vals: baisses(ms.map(m => { const v = idxPerf(ref, ms[0], m); return v == null ? null : 1 + v; })).d }]);
  const e = (U.mu || 'eur') === 'eur'; barChart($('#mon'), rs.map(r => ({ x: mShort(r.m), v: e ? r.perf : r.pp, title: cap(mLong(r.m)), rows: [['Gain', eurS(r.perf)], ['Performance', pctS(r.pp)], ...(r.flow ? [['Versements', eur(r.flow)]] : [])] })), { fmt: e ? axeE : axeP, axis: e ? 58 : 46, label: 'Gain ou perte de chaque mois' });
  grpChart($('#yrs'), years(F).map(y => ({ x: y.y, s: [{ name: nom, v: y.pp, color: 'var(--ink)' }, ...ids.map(n => ({ name: IDX[n], v: y.idx[n], color: `var(--${n})` }))] })));
}
