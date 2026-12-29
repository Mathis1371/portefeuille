'use strict';
/* ---------- croissance, points positifs et négatifs, comparaison de deux actions ----------
   Onglet Croissance : chiffre d'affaires et BPA d'après les comptes publiés. Onglet Avis : points écrits, avec leur date.
   Données publiques, relues toutes les 6 heures et gardées sur l'appareil, jamais synchronisées. */
const KEY_FI = 'portefeuille.fiches', KEY_DUEL = 'portefeuille.comparer';
let FI = {}, enF = null, essaiF = 0; try { FI = JSON.parse(localStorage.getItem(KEY_FI)) || {}; } catch (e) { }
const dateF = v => { const m = /^Date\((\d+),(\d+),(\d+)/.exec(v || ''); return m ? `${m[1]}-${pad(+m[2] + 1)}-${pad(m[3])}` : /^\d{4}-\d\d-\d\d$/.test(v) ? v : null; };
const insec = s => String(s || '').replace(/ (?=[%€:;!?»]|M€|Md€)/g, '\u00a0');
const suite2 = s => String(s || '').split(';').map(x => { const i = x.lastIndexOf(':'); return [x.slice(0, i).trim(), parseFloat(x.slice(i + 1))]; }).filter(x => x[0] && isFinite(x[1]));
function lireCrois(rows) {
  if (rows[0]?.c[0]?.v !== 'Code') throw new Error('onglet'); const n = v => typeof v === 'number' ? v : null, o = {};
  for (const { c } of rows.slice(1)) { const t = String(c[0]?.v || '').trim().toUpperCase(); if (t) o[t] = { an: c[1]?.v === 'exercice', d: dateF(c[2]?.v), ca: [n(c[3]?.v), n(c[4]?.v)], b: [n(c[5]?.v), n(c[6]?.v)], sca: suite2(c[7]?.v), sb: suite2(c[8]?.v), n: insec(c[9]?.v), al: c[10]?.v || '' }; }
  return o;
}
/* « thème > texte », suivi de « > aaaa-mm-jj » quand le point vient d'une nouvelle récente */
const lirePoints = s => insec(s).split('|').map(x => { const [k, ...r] = x.split('>').map(y => y.trim()), d = r.length > 1 && /^\d{4}-\d\d-\d\d$/.test(r.at(-1)) ? r.pop() : null; return r.length ? [k, r.join(' > '), ...(d ? [d] : [])] : null; }).filter(x => x && x[0] && x[1]);
/* un point reste « nouveau » dix jours */
const recent = d => (Date.parse(today()) - Date.parse(d)) / 864e5 < 10;
const nouveaux = t => { const a = FI.a?.[t]; return a ? [['plus', a.plus], ['moins', a.moins]].flatMap(([s, l]) => l.filter(x => x[2] && recent(x[2])).map(x => ({ s, x: x[1], d: x[2] }))).sort((x, y) => x.d < y.d ? 1 : -1) : []; };
/* sur l'accueil : le point le plus récent des titres détenus, puis les noms de la Watchlist */
function nouvelles(F, b) {
  const vu = new Set(), l = held(b).filter(p => F.includes(p.acc)).map(p => ({ p, t: cle(p.asset) })).filter(({ t }) => t && !vu.has(t) && vu.add(t)).map(q => ({ ...q, n: nouveaux(q.t) })).filter(q => q.n.length).sort((x, y) => x.n[0].d < y.n[0].d ? 1 : -1).slice(0, 3);
  const r = l.map(({ p, n }) => ({ h: `<b>${esc(A(p.asset).name)}</b>, ${n[0].s === 'plus' ? 'point positif' : 'point négatif'} : ${esc(n[0].x)}${n.length > 1 ? ` <span class="muted">Et ${n.length - 1} autre${n.length > 2 ? 's' : ''}.</span>` : ''}`, act: 'asset', v: `${p.acc}|${p.asset}` }));
  if (F.length > 1) { const w = [...new Map(S.watch.flatMap(w => w.groups.flatMap(g => g.items)).map(n => [trouve(n), n])).entries()].filter(([t]) => t && !vu.has(t) && nouveaux(t).length).map(([, n]) => `<b>${esc(n)}</b>`); if (w.length) r.push({ h: `Du nouveau dans ta Watchlist : ${w.slice(0, 5).join(', ')}${w.length > 5 ? ` et ${w.length - 5} autre${w.length > 6 ? 's' : ''}` : ''}.`, act: '', v: 'watchlist' }); }
  return r;
}
/* P/E dans la Watchlist ; signalé quand un élément exceptionnel fausse le bénéfice */
const peW = t => { const v = valo(t).pe, al = crois(t)?.al; return !v ? '' : al === 'haut' || al === 'bas' ? 'P/E\u00a0faussé' : `P/E\u00a0${clean(N1.format(v))}`; };
const datePt = d => { const n = (Date.parse(today()) - Date.parse(d)) / 864e5, t = d.slice(0, 4) === today().slice(0, 4) || n < 300 ? dShort(d).replace(/^1 /, '1er ') : dLong(d); return ` <small${n < 10 ? ' class="nv"' : ''}>${n < 10 ? 'Nouveau, le' : 'Le'} ${t}</small>`; };
function lireAvis(rows) {
  if (rows[0]?.c[0]?.v !== 'Code') throw new Error('onglet'); const o = {};
  for (const { c } of rows.slice(1)) { const t = String(c[0]?.v || '').trim().toUpperCase(); if (t) o[t] = { d: dateF(c[1]?.v), p: c[2]?.v || '', plus: lirePoints(c[3]?.v), moins: lirePoints(c[4]?.v) }; }
  return o;
}
function chargeFiches(manual) {
  if (enF) return enF; if (!feuille() || Date.now() - essaiF < 6e4 || !manual && Date.now() - (FI.t || 0) < 216e5) return Promise.resolve(false); essaiF = Date.now();
  return enF = Promise.all([readSheet(feuille(), 'sheet=Croissance&range=A1:K500', lireCrois).catch(() => null), readSheet(feuille(), 'sheet=Avis&range=A1:E800', lireAvis).catch(() => null)]).then(([c, a]) => {
    enF = null; if (!c && !a) return false; if (c) FI.c = c; if (a) FI.a = a; if (c && a) FI.t = Date.now();
    try { localStorage.setItem(KEY_FI, JSON.stringify(FI)); } catch (e) { } return true;
  });
}
async function fichesPuis(manual) { if (S.vide || !await chargeFiches(manual)) return; if (dlg.open && FO) remplitFiche(FO); else if (['apercu', 'watchlist'].includes(view()) && !/^(INPUT|SELECT)$/.test(document.activeElement?.tagName) || view() === 'comparer' && !document.activeElement?.dataset?.cmp) rafraichir(); }

/* ---------- croissance ---------- */
/* nombre : croissance ; « gain » : passé de la perte au bénéfice ; « perte » : en perte ; null : inconnu */
const evol = (a, b) => a == null || b == null ? null : a < 0 ? 'perte' : b <= 0 ? 'gain' : a / b - 1;
const parAn = l => { const n = l.length; if (n < 4) return null; const e = evol(l[n - 1][1], l[n - 4][1]); return typeof e === 'number' ? (1 + e) ** (1 / 3) - 1 : e; };
const evolT = v => v == null ? '–' : v === 'gain' ? 'Passé en positif' : v === 'perte' ? 'En perte' : pctS(v);
const evolC = v => v === 'gain' ? 'up' : v === 'perte' ? 'down' : cls(v);
function croissance(t) { const c = crois(t); return c ? { c, ca: evol(...c.ca), b: evol(...c.b), ca3: parAn(c.sca), b3: parAn(c.sb) } : null; }
const anF = s => /^\d{4}$/.test(s) ? s : '20' + s.slice(-2);
const dLong = d => `${dShort(d).replace(/^1 /, '1er ')} ${d.slice(0, 4)}`;
const periode = c => c.an ? /-12-31$/.test(c.d) ? `Année ${c.d.slice(0, 4)}, comparée à la précédente.` : `Exercice clos le ${dLong(c.d)}, comparé au précédent.` : `Douze mois arrêtés au ${dLong(c.d)}, comparés aux douze précédents.`;
function croisHTML(t) {
  const g = croissance(t); if (!g) return `<h3>Croissance</h3><p class="note">${FI.c ? 'La croissance de cette action sera ajoutée à la prochaine relecture, samedi matin.' : enF ? 'Chargement…' : 'La croissance arrive à la prochaine actualisation des cours.'}</p>`;
  if (g.ca == null && g.b == null) return `<h3>Croissance</h3><p class="note">Les comptes publiés de cette entreprise ne permettent pas encore de mesurer sa croissance.${g.c.n ? ' ' + esc(g.c.n) : ''}</p>`;
  const c = g.c, q = c.an ? c.d.endsWith('12-31') ? `en ${c.d.slice(0, 4)}` : 'sur le dernier exercice' : 'sur douze mois', f = (n, v, s) => `<div><dt>${n}</dt><dd class="${evolC(v)}${typeof v === 'string' ? ' mot' : ''}">${evolT(v)}<small>${s}</small></dd></div>`, y = c.sca.at(-4)?.[0], y2 = c.sb.at(-4)?.[0];
  return `<h3>Croissance</h3><dl class="facts">${f('Chiffre d\'affaires', g.ca, q)}${f('Chiffre d\'affaires', g.ca3, y ? `par an depuis ${anF(y)}` : 'par an, sur trois ans')}${f('BPA', g.b, q)}${f('BPA', g.b3, y2 ? `par an depuis ${anF(y2)}` : 'par an, sur trois ans')}</dl>
    ${c.sca.length < 2 && c.sb.length < 2 ? '' : `<div class="duo">${c.sca.length < 2 ? '' : `<figure><figcaption>Chiffre d'affaires, par exercice</figcaption><div class="plot barres" data-serie="sca"></div></figure>`}${c.sb.length < 2 ? '' : `<figure><figcaption>Bénéfice par action, par exercice</figcaption><div class="plot barres" data-serie="sb"></div></figure>`}</div>`}
    <p class="note">${periode(c)} BPA : bénéfice par action.${c.n ? ` ${esc(c.n)}` : ''}</p>`;
}
/* une barre par exercice ; au-dessus, la croissance sur un an. Aucun montant : les comptes ne sont pas tous en euros. */
function barresAn(box, l, nom, coul = 'var(--brand)') {
  const W = box.clientWidth, Hh = box.clientHeight, T = 20, B = 22, n = l.length; if (!W || n < 2) return; const vs = l.map(x => x[1]), hi = Math.max(0, ...vs), lo = Math.min(0, ...vs), e = hi - lo || 1, bas = lo < 0 ? 4 : 0;
  const y = v => T + (Hh - T - B - bas) * (1 - (v - lo) / e), bw = W / n, w = Math.min(30, bw - 10), xs = l.map((_, i) => bw * (i + .5)), g = l.map((x, i) => i ? evol(x[1], l[i - 1][1]) : null);
  const court = v => clean(N0.format(Math.round(v * 100) || 0)), s = el('svg', { viewBox: `0 0 ${W} ${Hh}`, role: 'img', tabindex: 0, 'aria-label': `${nom} : ${l.map((x, i) => i ? `${x[0]} ${evolT(g[i])}` : '').filter(Boolean).join(', ')}` });
  s.append(el('line', { x1: 0, x2: W, y1: y(0), y2: y(0), stroke: 'var(--faint)' }));
  const bars = l.map((x, i) => {
    const h = Math.max(1.5, Math.abs(y(0) - y(x[1]))), r = Math.min(4, h), up = x[1] >= 0, a = y(0), b = up ? a - h : a + h, k = up ? r : -r, x0 = xs[i] - w / 2, x1 = xs[i] + w / 2;
    const p = el('path', { d: `M${x0} ${a}L${x0} ${b + k}Q${x0} ${b} ${x0 + r} ${b}L${x1 - r} ${b}Q${x1} ${b} ${x1} ${b + k}L${x1} ${a}Z`, fill: up ? coul : 'var(--downbar)', class: 'pousse', style: `transform-origin:0 ${a}px;--i:${i}` }); s.append(p);
    if (typeof g[i] === 'number') s.append(el('text', { x: xs[i], y: (up ? b : a) - 6, 'text-anchor': 'middle', style: 'fill:var(--ink)' }, `${Math.round(g[i] * 100) > 0 ? '+' : ''}${court(g[i])}${bw < 39 && Math.abs(g[i]) >= .995 ? '' : '\u00a0%'}`));
    s.append(el('text', { x: xs[i], y: Hh - 5, 'text-anchor': 'middle' }, bw < 58 && x[0].includes(' ') ? anF(x[0]) : x[0])); return p;
  });
  box.replaceChildren(s); const dim = k => bars.forEach((b, i) => b.setAttribute('opacity', k < 0 || i === k ? 1 : .45));
  hover(s, xs, (i, cx, cy) => { dim(i); showTip(cx, cy, `${nom}, ${l[i][0]}`, [i ? ['Sur un an', evolT(g[i])] : ['Premier exercice affiché', '']]); }, () => dim(-1));
}
const dessineBarres = (box, t, coul, q = '') => { const c = crois(t); if (c) for (const n of $$(`[data-serie]${q}`, box)) barresAn(n, c[n.dataset.serie], n.dataset.serie === 'sca' ? "Chiffre d'affaires" : 'BPA', coul); };

/* ---------- points positifs et négatifs ----------
   Valorisation, croissance, rentabilité et cours sont déduits des chiffres du moment ; le reste est écrit après lecture des résultats. */
const ORDRE = ['Valorisation', 'Croissance', 'Rentabilité', 'Perspectives', 'Activité', 'Finances', 'Dividende', 'Concurrence', 'Risque', 'Historique', 'Cours'];
/* même fenêtre que la courbe d'une fiche, pour afficher le même pourcentage partout */
const fenetre = (t, mois) => { const s = serieEUR(t), n = s.at(-1)?.[0]; return s.filter(p => p[0] >= n - mois * 30.5); };
const surUnAn = t => { const s = fenetre(t, 12); return s.length > 25 && s.at(-1)[0] - s[0][0] > 300 ? s.at(-1)[1] / s[0][1] - 1 : null; };
const sousHaut = t => M[t]?.h ? Math.min(0, M[t].p / M[t].h - 1) : null;
function points(t) {
  const v = valo(t), g = croissance(t), a = FI.a?.[t], plus = [], moins = [], al = g?.c.al || '', p0 = x => clean(N0.format(Math.abs(x) * 100)) + '\u00a0%', ps = x => (x > 0 ? '+' : '') + clean(N0.format(x * 100)) + '\u00a0%', f1 = x => clean((x < 20 ? N1 : N0).format(x));
  const ca = typeof g?.ca === 'number' ? g.ca : null, b = !al && typeof g?.b === 'number' ? g.b : null, dit = l => (l || []).some(x => /free cash flow/i.test(x[1])), quand = !g ? '' : g.c.an ? g.c.d.endsWith('12-31') ? `en ${g.c.d.slice(0, 4)}` : 'sur le dernier exercice' : 'sur douze mois';
  const vieux = !!g?.c.an && Date.now() - Date.parse(g.c.d) > 200 * 864e5; // comptes annuels déjà anciens
  if (v.pe) {
    if (al === 'haut') moins.push(['Valorisation', `Le P/E de ${f1(v.pe)} est trompeur : des éléments exceptionnels gonflent le bénéfice.`]);
    else if (al !== 'bas') {
      if (v.pe < 15) plus.push(['Valorisation', `P/E de ${f1(v.pe)} : un prix bas par rapport au bénéfice.`]);
      else if (v.pe >= 35) moins.push(['Valorisation', `P/E de ${f1(v.pe)} : un prix élevé, qui laisse peu de place à une déception.`]);
      else if (v.pe > 25 && (vieux || (b ?? ca ?? 0) < .1)) moins.push(['Valorisation', `P/E de ${f1(v.pe)} : ${vieux ? 'un prix assez élevé par rapport au bénéfice' : 'plutôt cher pour une croissance modérée'}.`]);
      else if (v.pe <= 25 && (b ?? ca ?? 0) >= .1) plus.push(['Valorisation', `P/E de ${f1(v.pe)} : raisonnable ${vieux ? `au vu de la croissance ${quand.startsWith('en') ? 'de ' + quand.slice(3) : 'du dernier exercice'}` : 'pour cette croissance'}.`]);
    }
  }
  if (v.pf && v.pf < 18 && !dit(a?.plus)) plus.push(['Valorisation', `P/FCF de ${f1(v.pf)} : beaucoup de trésorerie produite pour ce prix.`]);
  if (v.pf > 45 && !dit(a?.moins)) moins.push(['Valorisation', `P/FCF de ${f1(v.pf)} : peu de trésorerie produite pour ce prix.`]);
  if (v.neg && !dit(a?.moins)) moins.push(['Finances', 'Free cash flow négatif : plus de dépenses que de rentrées.']);
  if (g) {
    const haut = [ca >= .1 && `chiffre d'affaires ${ps(ca)}`, b >= .1 && `BPA ${ps(b)}`].filter(Boolean), bas = [ca != null && ca < .02 && (Math.abs(ca) < .005 ? "chiffre d'affaires stable" : `chiffre d'affaires ${ps(ca)}`), b != null && b < -.005 && `BPA ${ps(b)}`].filter(Boolean);
    if (haut.length) plus.push(['Croissance', cap(haut.join(' et ')) + ` ${quand}.`]); if (g.b === 'gain') plus.push(['Croissance', `L'entreprise est devenue bénéficiaire ${quand}.`]);
    if (bas.length) moins.push(['Croissance', cap(bas.join(' et ')) + ` ${quand}.`]);
    const y = g.c.sb.at(-4)?.[0]; if (!al && y && typeof g.b3 === 'number') { if (g.b3 >= .12) plus.push(['Historique', g.b3 >= .4 ? `Le BPA a été multiplié par ${f1((1 + g.b3) ** 3)} depuis ${anF(y)}.` : `Le BPA grandit de ${p0(g.b3)} par an depuis ${anF(y)}.`]); else if (g.b3 < -.005) moins.push(['Historique', `Le BPA recule de ${p0(g.b3)} par an depuis ${anF(y)}.`]); }
  }
  if (v.roce >= .2) plus.push(['Rentabilité', `ROCE de ${p0(v.roce)} : l'argent investi dans l'activité rapporte beaucoup.`]); else if (v.roce != null && v.roce < .08) moins.push(['Rentabilité', `ROCE de ${clean(N1.format(v.roce * 100))}\u00a0% : l'argent investi dans l'activité rapporte peu.`]);
  const an = surUnAn(t), hb = sousHaut(t); if (an >= .15) plus.push(['Cours', `L'action a gagné ${p0(an)} en un an.`]); else if (an != null && an <= -.15) moins.push(['Cours', `L'action a perdu ${p0(an)} en un an.`]);
  if (hb != null && hb > -.03) moins.push(['Cours', 'Au plus haut sur un an, ou presque : peu de marge si une mauvaise nouvelle arrive.']);
  const tri = l => l.map((x, i) => [x, i]).sort((x, y) => (ORDRE.indexOf(x[0][0]) + 1 || 9) - (ORDRE.indexOf(y[0][0]) + 1 || 9) || x[1] - y[1]).map(x => x[0]);
  return { plus: tri([...plus, ...(a?.plus || [])]), moins: tri([...moins, ...(a?.moins || [])]), a };
}
const listeP = (l, c, n) => `<div class="pm ${c}"><h4>${ic(c)}${n}</h4>${l.length ? `<ul>${l.map(([k, x, d]) => `<li><b>${esc(k)}</b> ${esc(x)}${d ? datePt(d) : ''}</li>`).join('')}</ul>` : '<p class="note">Rien de marquant.</p>'}</div>`;
/* des résultats plus récents que la dernière relecture, ou une relecture hebdomadaire arrêtée depuis plus d'un mois */
function perime(t, a) { if (!a?.d) return ''; const r = (S.res || []).some(x => x.t === t && x.d > a.d && x.d < today()), v = Date.now() - Date.parse(a.d) > 31 * 864e5; return r || v ? ` <b>${r ? 'De nouveaux résultats sont sortis depuis' : 'La dernière relecture a plus d\'un mois'} : ces points sont à revoir.</b>` : ''; }
const sourceP = (t, a, seul) => a ? `${seul ? "Perspectives, activité et risques : d'après les" : 'Les autres viennent des'} ${esc(a.p || 'derniers résultats')} et de l'actualité, relus le ${dLong(a.d)}.${perime(t, a)}` : FI.a ? !suivieSite(t) ? 'Les points sur l\'activité, les perspectives et les risques ne sont écrits que pour les actions que tu suis : ajoute-la à ta Watchlist, ils arriveront à la relecture du samedi matin.' : 'Les points sur l\'activité, les perspectives et les risques seront ajoutés à la prochaine relecture, samedi matin.' : 'Les points sur l\'activité et les perspectives arrivent à la prochaine actualisation des cours.';
function avisHTML(t) {
  const p = points(t); if (!p.a && !crois(t) && !p.plus.length && !p.moins.length) return '';
  return `<h3>Pourquoi l'acheter, ou non</h3><div class="duo">${listeP(p.plus, 'plus', 'Points positifs')}${listeP(p.moins, 'moins', 'Points négatifs')}</div><p class="note">Valorisation, croissance, ROCE et cours suivent les chiffres du moment. ${sourceP(t, p.a)} C'est une aide pour réfléchir, pas un conseil d'achat.</p>`;
}

/* ---------- dans une fiche ---------- */
let FO = null;
const croisSec = '<section class="ratios crois" id="crois"></section>', avisSec = '<section class="ratios avis" id="avis"></section>';
function remplitFiche(t) {
  const c = $('#crois', dlg), a = $('#avis', dlg); if (!c || !a) return; const h = croisHTML(t), k = avisHTML(t);
  if (c.pose !== h) { c.innerHTML = c.pose = h; dessineBarres(c, t); } if (a.pose !== k) a.innerHTML = a.pose = k; a.hidden = !k;
}
function suiteFiche(t) { FO = t; remplitFiche(t); const q = chargeFiches(); if (enF) { remplitFiche(t); q.then(() => { if (FO === t && dlg.open) remplitFiche(t); }); } }

/* ---------- actions européennes : toutes celles dont l'analyse est écrite, de la plus grosse à la plus petite ---------- */
const europeennes = () => Object.keys(FI.a || {}).filter(t => M[t]?.p && !SP?.[t] && ficheDe(t).zone === 'Europe' && ficheDe(t).type === 'Action').map(t => [t, valo(t).cap || 0]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
function openEurope() {
  const l = europeennes(); if (!l.length) { chargeFiches(true).then(ok => ok && europeennes().length && openEurope()); return; }
  open(`${head('Actions européennes', `<p class="muted">${l.length} sociétés, de la plus grosse à la plus petite. Touche un nom pour voir ses chiffres, ses points positifs et négatifs.</p>`)}<div class="db"><div class="board"><div class="flat"><ul>${l.map(t => `<li><span class="wn"><button class="lk" data-act="cote" data-v="${esc(t)}">${esc(nomCote(t))}</button><span class="sub">${[ficheDe(t).sector, grand(valo(t).cap)].filter(x => x && x !== '–').join(', ')}</span></span><span class="wp">${prixE(coursEUR(t))}<span class="sub ${clsV(M[t].c)}">${varPct(M[t].c)}</span></span></li>`).join('')}</ul></div></div></div>`, true);
}

/* ---------- comparer deux actions ---------- */
let CP = null; try { CP = JSON.parse(localStorage.getItem(KEY_DUEL)); } catch (e) { }
function choixCmp() {
  const vu = new Set(), g = [], mets = (n, l) => { const r = l.filter(t => t && M[t]?.p && ficheDe(t).type === 'Action' && !vu.has(t) && vu.add(t)).sort((a, b) => nomCle(a).localeCompare(nomCle(b), 'fr')); if (r.length) g.push([n, r]); };
  mets('Tes actions', held(book()).sort((a, b) => b.value - a.value).map(p => p.asset).filter(i => A(i).type === 'Action').map(cle));
  for (const w of S.watch) mets(w.name, w.groups.flatMap(x => x.items).map(n => trouve(n)));
  mets('Déjà vendues', Object.keys(S.assets).filter(i => A(i).type === 'Action').map(cle)); if (SP) mets('Autres actions du S&P 500', Object.keys(SP)); mets('Autres actions européennes', europeennes()); return g;
}
/* la voisine proposée : même secteur si possible */
const voisine = (t, l) => { const s = ficheDe(t).sector; return l.find(x => x !== t && s && ficheDe(x).sector === s) || l.find(x => x !== t); };
function paire() {
  const g = choixCmp(), l = g.flatMap(x => x[1]); if (l.length < 2) return null; let [a, b] = Array.isArray(CP) ? CP : [];
  if (!l.includes(a)) a = held(book()).sort((x, y) => y.value - x.value).map(p => cle(p.asset)).find(t => l.includes(t)) || l[0]; if (!l.includes(b) || b === a) b = voisine(a, l); CP = [a, b]; return { g, a, b };
}
function choisit(a, b) { CP = [a, b]; try { localStorage.setItem(KEY_DUEL, JSON.stringify(CP)); } catch (e) { } }
function ouvreComparer(t) { choisit(t, CP?.[1] !== t && CP?.[0] === t ? CP[1] : null); dlg.close(); if (view() === 'comparer') render(); else location.hash = 'comparer'; scrollTo(0, 0); }
/* dividendes versés sur un an, rapportés au cours ; null si l'action n'est pas suivie dans l'onglet Dividendes */
function rendement(t) {
  const l = (S.divs || []).filter(x => x.t === t), p = coursEUR(t); if (!l.length || !p) return null; const j = today(), d = unAn(j, -1), fx = c => c === 'EUR' ? 1 : c === 'USD' ? S.fx.p : M['CURRENCY:EUR' + c]?.p;
  return l.filter(x => x.pay > d && x.pay <= j && x.v > 0).reduce((s, x) => s + x.v / (fx(x.cur) || NaN), 0) / p;
}
const foisT = v => v == null ? '–' : clean(N1.format(v));
const LIGNES = [
  ['Valorisation'], ['P/E', 'plus bas : moins cher', d => d.v.pe, foisT, -1, d => d.al === 'haut' || d.al === 'bas'], ['P/FCF', 'plus bas : moins cher', d => d.v.neg ? Infinity : d.v.pf, v => v === Infinity ? 'Négatif' : foisT(v), -1], ['Market cap', 'valeur en bourse', d => d.v.cap, grand, 0],
  ['Croissance'], ["Chiffre d'affaires", 'sur un an', d => d.g?.ca, evolT, 1], ["Chiffre d'affaires", 'par an, sur trois ans', d => d.g?.ca3, evolT, 1], ['BPA', 'sur un an', d => d.g?.b, evolT, 1, d => !!d.al], ['BPA', 'par an, sur trois ans', d => d.g?.b3, evolT, 1, d => d.al === 'haut'],
  ['Rentabilité'], ['ROCE', 'rentabilité des capitaux', d => d.v.roce, v => pct(v), 1], ['Dividende', 'versé sur un an, en % du cours', d => d.div, v => pct(v), 0],
  ['Cours'], ['Sur un an', 'en euros', d => d.an, v => pctS(v), 1], ['Écart au plus haut', 'sur un an', d => d.hb, v => v == null ? '–' : v > -.005 ? 'Au plus haut' : pctS(v), 0]
];
const donnees = t => { const g = croissance(t); return { t, n: nomCle(t), v: valo(t), g, al: g?.c.al || '', div: rendement(t), an: surUnAn(t), hb: sousHaut(t) }; };
function faceAFace(a, b) {
  const pts = [0, 0]; let n = 0, faux = false, trou = false;
  const h = LIGNES.map(([nom, sub, f, fmt, sens, tr]) => {
    if (!f) return `<tr class="grp"><th colspan="3" scope="colgroup">${nom}</th></tr>`; const x = f(a) ?? null, y = f(b) ?? null; if (x == null && y == null) return '';
    const fx = tr?.(a) && x != null, fy = tr?.(b) && y != null, ok = sens && !fx && !fy && typeof x === 'number' && typeof y === 'number' && x !== y && (!isFinite(x + y) || Math.abs(x - y) > Math.abs(x + y) * .005), m = ok ? (x - y) * sens > 0 ? 0 : 1 : -1; if (ok) { n++; pts[m]++; } if (fx || fy) faux = true; if (x == null || y == null) trou = true;
    const c = (v, i, q) => `<td class="num${m === i ? ' mieux' : ''}">${m === i ? ic('ok') : ''}<b>${fmt(v)}</b>${q ? '<span class="sub">faussé</span>' : ''}</td>`;
    return `<tr><td>${nom}<span class="sub">${sub}</span></td>${c(x, 0, fx)}${c(y, 1, fy)}</tr>`;
  }).join('');
  return { h, pts, n, faux, trou };
}
function bilan2(a, b, { n, pts }) {
  if (!n) return ''; const [x, y] = pts[1] > pts[0] ? [[b, pts[1]], [a, pts[0]]] : [[a, pts[0]], [b, pts[1]]], sur = n > 1 ? `Sur ${n} critères comparables` : 'Sur un seul critère comparable', q = d => `<b>${esc(d.n)}</b>`;
  return `<p class="phrase">${sur}, ${x[1] === y[1] ? `${q(a)} et ${q(b)} font jeu égal` : `${q(x[0])} fait mieux ${x[1] > 1 || y[1] ? `${x[1]} fois` : ''}${y[1] ? ` et ${q(y[0])} ${y[1]} fois` : ''}`.trim()}.</p>`;
}
function pageComparer() {
  const p = paire(); if (!p) return '<p class="empty">Il faut au moins deux actions dans tes positions ou ta watchlist.</p>'; const { g, a: ta, b: tb } = p, a = donnees(ta), b = donnees(tb), f = faceAFace(a, b), pa = points(ta), pb = points(tb);
  const sel = (i, t, autre) => `<label class="f"><span><i class="pc c${i}"></i>${i ? 'Deuxième action' : 'Première action'}</span><select data-cmp="${i}" data-k="cmp:${i}">${g.map(([n, l]) => `<optgroup label="${esc(n)}">${l.map(x => `<option value="${esc(x)}"${x === t ? ' selected' : ''}${x === autre ? ' disabled' : ''}>${esc(nomCle(x))}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
  const nom = d => `<button class="lk" data-act="cote" data-v="${esc(d.t)}">${esc(d.n)}</button>`, per = d => d.g ? `${esc(d.n)} : ${periode(d.g.c).replace(/^./, c => c.toLowerCase())}` : `${esc(d.n)} : croissance pas encore renseignée.`;
  const carte = (d, i, q) => `<section class="block"><div class="head"><h2><i class="pc c${i}"></i>${esc(d.n)}</h2><button class="lk" data-act="cote" data-v="${esc(d.t)}">Voir la fiche</button></div>${listeP(q.plus, 'plus', 'Points positifs')}${listeP(q.moins, 'moins', 'Points négatifs')}<p class="note">${sourceP(d.t, q.a, true)}</p></section>`;
  const barres = (serie, n) => { const l = [a, b].filter(d => d.g?.c[serie].length > 1); return l.length ? `<h3>${n}</h3><div class="duo">${l.map(d => `<figure><figcaption><i class="pc c${d === a ? 0 : 1}"></i>${esc(d.n)}</figcaption><div class="plot barres" data-serie="${serie}" data-de="${d === a ? 0 : 1}"></div></figure>`).join('')}</div>` : ''; }, evolue = barres('sca', "Chiffre d'affaires") + barres('sb', 'Bénéfice par action');
  return `<div class="choix">${sel(0, ta, tb)}<span class="vs" aria-hidden="true">et</span>${sel(1, tb, ta)}</div>
  <div class="cols cmp"><section class="block"><div class="head"><h2>Face à face</h2></div>
    ${bilan2(a, b, f)}
    <table class="cmpt"><thead><tr><th scope="col"><span class="muted">Critère</span></th><th scope="col" class="num"><i class="pc c0"></i>${nom(a)}</th><th scope="col" class="num"><i class="pc c1"></i>${nom(b)}</th></tr></thead><tbody>${f.h}</tbody></table>
    <p class="note">${per(a)} ${per(b)}${f.trou ? ' Un tiret : chiffre non renseigné pour cette action.' : ''}${f.faux ? ` Un chiffre «\u00a0faussé\u00a0» contient des éléments exceptionnels et n'est pas départagé. ${[a, b].filter(d => d.al && d.g.c.n).map(d => `${esc(d.n)} : ${esc(d.g.c.n)}`).join(' ')}` : ''}</p></section>
  <div class="pile"><section class="block"><div class="head"><h2>Cours en euros</h2>${seg('cmpp', U.cmpp || '12', [['3', '3 mois'], ['6', '6 mois'], ['12', '1 an']], 'Période')}</div><div class="plot haut" id="duel"><p class="note attente">Chargement des courbes…</p></div><div class="key" id="duelk"></div><p class="note">Les deux actions partent de 0 % au début de la période.</p></section>${evolue ? `<section class="block evolue"><div class="head"><h2>Croissance par exercice</h2></div>${evolue}</section>` : ''}</div></div>
  <div class="cols">${carte(a, 0, pa)}${carte(b, 1, pb)}</div>
  <p class="note fin">Faire mieux sur plus de critères ne veut pas dire que l'action va monter. C'est une aide pour réfléchir, pas un conseil d'achat.</p>`;
}
async function dessinComparer() {
  if (!CP || !$('#duel')) return; const [a, b] = CP; dessineDuel(); [a, b].forEach((t, i) => dessineBarres($('#main'), t, `var(--c${i})`, `[data-de="${i}"]`)); chargeFiches().then(r => { if (r && view() === 'comparer' && CP[0] === a && CP[1] === b) rafraichir(); });
  if (await chargeHisto([a, b]) && view() === 'comparer' && CP[0] === a && CP[1] === b && !document.activeElement?.dataset?.cmp) rafraichir(); dessineDuel();
}
function dessineDuel() {
  const box = $('#duel'); if (!box) return; const mois = +(U.cmpp || 12), n = jourN(Date.now()), l = CP.map((t, i) => ({ i, n: nomCle(t), s: fenetre(t, mois), c: `var(--c${i})` }));
  if (l.some(x => x.s.length < 3)) { if (!enF && l.some(x => Date.now() - (essais[CP[x.i]] || 0) > 16e3 || H[CP[x.i]])) box.innerHTML = '<p class="note attente">Pas encore de courbe pour ces deux actions.</p>'; return; }
  /* une action cotée depuis peu : les deux courbes partent de sa première semaine */
  const da = l.map(x => x.s[0][0]), d1 = Math.max(...da), d0 = d1 - Math.min(...da) > 8 ? d1 : Math.min(...da); for (const x of l) { if (x.s[0][0] < d1 - 8) x.s = x.s.filter(p => p[0] >= d1 - 6); x.v = x.s.map(p => p[1] / x.s[0][1] - 1); x.g = x.v.at(-1); }
  const W = box.clientWidth, Hh = box.clientHeight, L = 54, R = 12, T = 12, B = 24, vs = l.flatMap(x => x.v); let lo = Math.min(0, ...vs), hi = Math.max(0, ...vs); const e = (hi - lo || .1) * .07; lo -= e; hi += e;
  const x = d => L + Math.max(0, d - d0) / (n - d0) * (W - L - R), y = v => T + (Hh - T - B) * (1 - (v - lo) / (hi - lo)), nomP = { 3: '3 mois', 6: '6 mois', 12: 'un an' }[mois];
  const s = el('svg', { viewBox: `0 0 ${W} ${Hh}`, role: 'img', tabindex: 0, 'aria-label': `Cours sur ${nomP} : ${l.map(q => `${q.n} ${pctS(q.g)}`).join(', ')}` });
  for (const t of ticks(lo, hi, 5)) s.append(el('line', { x1: L, x2: W, y1: y(t), y2: y(t), stroke: t === 0 ? 'var(--faint)' : 'var(--line2)' }), el('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, axeP(t)));
  const pas = mois === 12 ? W < 460 ? 3 : 2 : 1, d = new Date(n * 864e5); for (let i = 0; i <= mois; i += pas) { const q = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)), px = x(jourN(q)); if (jourN(q) <= d0 || px < L + 8 || px > W - 24) continue; s.append(el('text', { x: px, y: Hh - 5, 'text-anchor': 'middle' }, mShort(q.toISOString()))); }
  for (const q of [...l].reverse()) s.append(el('path', { d: P(q.s.map(p => x(p[0])), q.v.map(y)), fill: 'none', stroke: q.c, 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), el('circle', { cx: x(q.s.at(-1)[0]), cy: y(q.g), r: 4.5, fill: q.c, stroke: 'var(--sheet)', 'stroke-width': 2 }));
  const cr = el('line', { y1: T, y2: Hh - B, stroke: 'var(--muted)', visibility: 'hidden' }); s.append(cr); box.replaceChildren(s);
  $('#duelk').innerHTML = l.map(q => `<span><i class="pc c${q.i}"></i>${esc(q.n)} <b class="${cls(q.g)}">${pctS(q.g)}</b></span>`).join('');
  const xs = l[0].s.map(p => x(p[0])), pres = (q, j) => q.s.reduce((b, p, i) => Math.abs(p[0] - j) < Math.abs(q.s[b][0] - j) ? i : b, 0);
  hover(s, xs, (i, cx, cy) => { const j = l[0].s[i][0]; cr.setAttribute('x1', xs[i]); cr.setAttribute('x2', xs[i]); cr.setAttribute('visibility', 'visible'); showTip(cx, cy, dLong(dateN(j)), l.map(q => [q.n, pctS(q.v[pres(q, j)]), q.c])); }, () => cr.setAttribute('visibility', 'hidden'));
}
document.addEventListener('change', e => { const i = e.target.dataset?.cmp; if (i == null) return; const v = e.target.value; e.target.blur(); choisit(i === '0' ? v : CP[0], i === '1' ? v : CP[1]); render(); });
