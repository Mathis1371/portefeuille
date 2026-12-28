'use strict';
/* ---------- screener : les actions du S&P 500, filtrées et triées ----------
   Comptes : donnees/screener.js, chargé à part. Cours, P/E et capitalisation : feuille de cours, en direct.
   Performances, bêta et plus bas : onglet Screener, relu toutes les 6 heures et gardé sur l'appareil.
   Données publiques. Les filtres choisis restent sur l'appareil, jamais synchronisés. */
const KEY_SCR = 'portefeuille.screener', KEY_SCF = 'portefeuille.filtres';
let SP = null, spInfo = null, enSP = null, TQ = {}, enTQ = null, essaiTQ = 0;
try { TQ = JSON.parse(localStorage.getItem(KEY_SCR)) || {}; } catch (e) { }
function lireSP(d) {
  const o = {}; spInfo = { maj: d.maj, secteurs: d.secteurs, metiers: d.metiers };
  for (const l of d.lignes) {
    const [t, n, i, f, an, r, rp, e, ep, sr, sa, al, mo, mn, ca, fcf, roce, dps, dn, nb, rq] = l, x = v => v ?? null;
    o[t] = { t, n, m: d.metiers[i][0], s: d.secteurs[d.metiers[i][1]], mo: x(mo), mn: x(mn), ca: x(ca), dps: x(dps), dn: x(dn),
      c: { an: !!an, d: f, ca: [x(r), x(rp)], b: [x(e), x(ep)], sca: suite2(sr), sb: suite2(sa), n: rq || '', al: al || '' }, f: { d: f, f: x(fcf), cur: 'USD', r: x(roce), a: x(nb), s: '', n: '' } };
  }
  return o;
}
/* une balise de script, et non une lecture de fichier : le site doit aussi marcher ouvert depuis le dossier */
const chargeSP = () => enSP ||= new Promise(ok => { const s = document.createElement('script'); s.src = 'donnees/screener.js'; s.onload = () => { try { SP = lireSP(window.SP500); ok(true); } catch (e) { ok(false); } }; s.onerror = () => { s.remove(); enSP = null; ok(false); }; document.head.append(s); });
/* chiffres suivis à la main d'abord, comptes du S&P 500 sinon */
const crois = t => FI.c?.[t] || SP?.[t]?.c || null, fondDe = t => S.fond?.[t] || SP?.[t]?.f || null;
/* Google laisse parfois le P/E vide : on le calcule alors avec le dernier bénéfice par action */
const peDe = t => { const m = M[t], b = SP?.[t]?.c.b[0]; return m?.e > 0 ? m.e : m?.p && m.e == null && b > 0 ? m.p / b : null; };
function lireTQ(rows) {
  if (rows[0]?.c[0]?.v !== 'Code') throw new Error('onglet'); const o = {};
  for (const { c } of rows.slice(1)) { const t = String(c[0]?.v || '').trim().toUpperCase(); if (t) o[t] = Array.from({ length: 9 }, (_, i) => { const v = c[i + 1]?.v; return typeof v === 'number' ? v : null; }); }
  return o;
}
function chargeTQ() {
  if (enTQ) return enTQ; if (!feuille() || TQ.v && Date.now() - TQ.t < 216e5 && TQ.j === today() || Date.now() - essaiTQ < 6e4) return Promise.resolve(false); essaiTQ = Date.now();
  return enTQ = readSheet(feuille(), 'sheet=Screener&range=A1:J821', lireTQ).then(v => { TQ = { t: Date.now(), j: today(), v }; try { localStorage.setItem(KEY_SCR, JSON.stringify(TQ)); } catch (e) { } return true; }).catch(() => false).finally(() => { enTQ = null; });
}

/* ---------- critères ---------- */
const pc1 = v => pct(v), pcS = v => pctS(v), fois1 = v => v === Infinity ? 'Négatif' : foisT(v), P100 = l => l.map(([n, a, b]) => [n, a == null ? null : a / 100, b == null ? null : b / 100]);
const auMoins = (...l) => P100(l.map(v => [`${v < 0 ? '−' + -v : v} % ou plus`, v, null])), PERF = P100([['En hausse', 0, null], ['+10 % ou plus', 10, null], ['+25 % ou plus', 25, null], ['+50 % ou plus', 50, null], ['En baisse', null, 0], ['−10 % ou pire', null, -10], ['−25 % ou pire', null, -25]]);
const PERF1 = P100([['En hausse', 0, null], ['+5 % ou plus', 5, null], ['+10 % ou plus', 10, null], ['+20 % ou plus', 20, null], ['En baisse', null, 0], ['−5 % ou pire', null, -5], ['−10 % ou pire', null, -10], ['−20 % ou pire', null, -20]]);
const POUSSE = [...auMoins(0, 5, 10, 20, 50), ...P100([['En recul', null, 0]])];
/* nom, précision, groupe, lecture, affichage, unité, choix proposés ; « signe » : une couleur selon le sens */
const CRIT = {
  cap: { n: 'Capitalisation', s: 'valeur en bourse', g: 'Entreprise', f: grand, u: 'Md€', c: [['Plus de 500 Md€', 5e11, null], ['De 100 à 500 Md€', 1e11, 5e11], ['De 50 à 100 Md€', 5e10, 1e11], ['De 20 à 50 Md€', 2e10, 5e10], ['Moins de 20 Md€', null, 2e10]] },
  pe: { n: 'P/E', s: "prix en années de bénéfice", g: 'Valorisation', f: foisT, u: '', c: [['Moins de 10', null, 10], ['Moins de 15', null, 15], ['Moins de 20', null, 20], ['De 15 à 25', 15, 25], ['De 25 à 40', 25, 40], ['Plus de 40', 40, null]] },
  pf: { n: 'P/FCF', s: 'prix en années de free cash flow', g: 'Valorisation', f: fois1, u: '', c: [['Moins de 15', null, 15], ['Moins de 20', null, 20], ['Moins de 30', null, 30], ['Plus de 30', 30, null]] },
  ps: { n: 'P/S', s: "prix en années de chiffre d'affaires", g: 'Valorisation', f: foisT, u: '', c: [['Moins de 1', null, 1], ['Moins de 2', null, 2], ['Moins de 5', null, 5], ['Plus de 10', 10, null]] },
  ca: { n: "Chiffre d'affaires, un an", t: 'CA sur un an', s: 'croissance sur les douze derniers mois', g: 'Croissance', f: evolT, u: '%', signe: 1, c: POUSSE },
  ca3: { n: "Chiffre d'affaires, par an", t: 'CA par an, 3 ans', s: 'croissance moyenne sur trois exercices', g: 'Croissance', f: evolT, u: '%', signe: 1, c: POUSSE },
  b: { n: 'BPA, un an', t: 'BPA sur un an', s: 'bénéfice par action, douze derniers mois', g: 'Croissance', f: evolT, u: '%', signe: 1, c: POUSSE },
  b3: { n: 'BPA, par an', t: 'BPA par an, 3 ans', s: 'bénéfice par action, moyenne sur trois exercices', g: 'Croissance', f: evolT, u: '%', signe: 1, c: POUSSE },
  mo: { n: 'Marge opérationnelle', t: 'Marge opér.', s: "part du chiffre d'affaires gardée par l'activité", g: 'Rentabilité', f: pc1, u: '%', c: auMoins(0, 10, 20, 30) },
  mn: { n: 'Marge nette', s: "part du chiffre d'affaires qui reste en bénéfice", g: 'Rentabilité', f: pc1, u: '%', c: [...auMoins(0, 5, 10, 20), ...P100([['En perte', null, 0]])] },
  roce: { n: 'ROCE', s: 'rentabilité des capitaux', g: 'Rentabilité', f: pc1, u: '%', c: auMoins(8, 15, 20, 30) },
  div: { n: 'Dividende', s: "versé sur un an, en % du cours", g: 'Dividende et dette', f: pc1, u: '%', c: [['Verse un dividende', .0001, null], ...auMoins(1, 2, 3, 4, 5), ['Aucun dividende', null, 0]] },
  pay: { n: 'Taux de distribution', t: 'Distribution', s: 'part du bénéfice versée en dividende', g: 'Dividende et dette', f: pc1, u: '%', c: P100([['Moins de 40 %', null, 40], ['Moins de 60 %', null, 60], ['Moins de 80 %', null, 80], ['Plus de 100 %', 100, null]]) },
  dn: { n: 'Dette nette / EBITDA', t: 'Dette / EBITDA', s: 'négatif : plus de trésorerie que de dettes', g: 'Dividende et dette', f: foisT, u: '', c: [['Aucune dette nette', null, 0], ['Moins de 1', null, 1], ['Moins de 2', null, 2], ['Moins de 3', null, 3], ['Plus de 4', 4, null]] },
  j: { n: 'Dernière séance', t: 'Séance', s: 'variation du jour, en dollars', g: 'Cours', f: pcS, u: '%', signe: 1, c: P100([['En hausse', 0, null], ['+2 % ou plus', 2, null], ['+5 % ou plus', 5, null], ['En baisse', null, 0], ['−2 % ou pire', null, -2], ['−5 % ou pire', null, -5]]) },
  m1: { n: 'Sur 1 mois', t: '1 mois', s: 'performance en euros', g: 'Cours', f: pcS, u: '%', signe: 1, c: PERF1 },
  m3: { n: 'Sur 3 mois', t: '3 mois', s: 'performance en euros', g: 'Cours', f: pcS, u: '%', signe: 1, c: PERF },
  m6: { n: 'Sur 6 mois', t: '6 mois', s: 'performance en euros', g: 'Cours', f: pcS, u: '%', signe: 1, c: PERF },
  ytd: { n: 'Depuis janvier', s: 'performance en euros', g: 'Cours', f: pcS, u: '%', signe: 1, c: PERF },
  a1: { n: 'Sur 1 an', t: '1 an', s: 'performance en euros', g: 'Cours', f: pcS, u: '%', signe: 1, c: PERF },
  hb: { n: 'Écart au plus haut', t: 'Du plus haut', s: 'sur un an, en dollars', g: 'Cours', f: v => v == null ? '–' : v > -.005 ? 'Au plus haut' : pctS(v), u: '%', c: P100([['À moins de 5 %', -5, null], ['À moins de 10 %', -10, null], ['−20 % ou pire', null, -20], ['−30 % ou pire', null, -30], ['−50 % ou pire', null, -50]]) },
  lb: { n: 'Écart au plus bas', t: 'Du plus bas', s: 'sur un an, en dollars', g: 'Cours', f: pcS, u: '%', c: P100([['À moins de 5 %', null, 5], ['À moins de 10 %', null, 10], ['+50 % ou plus', 50, null], ['+100 % ou plus', 100, null]]) },
  mm: { n: 'Tendance', s: 'écart avec le cours moyen de 40 semaines', g: 'Cours', f: pcS, u: '%', signe: 1, c: P100([['Au-dessus de la moyenne', 0, null], ['Sous la moyenne', null, 0], ['+20 % ou plus', 20, null], ['−20 % ou pire', null, -20]]) },
  beta: { n: 'Bêta', s: "1 : bouge comme le marché, 2 : deux fois plus", g: 'Cours', f: v => v == null ? '–' : clean(N2.format(v)), u: '', c: [['Moins de 0,8, calme', null, .8], ['De 0,8 à 1,2', .8, 1.2], ['Plus de 1,2, nerveux', 1.2, null], ['Plus de 1,5', 1.5, null]] }
};
const VUES = { base: ['Aperçu', ['p', 'j', 'cap', 'pe', 'ca', 'b', 'div', 'a1']], val: ['Valorisation', ['p', 'cap', 'pe', 'pf', 'ps', 'hb']], cro: ['Croissance', ['ca', 'ca3', 'b', 'b3', 'd']], ren: ['Rentabilité', ['mo', 'mn', 'roce', 'dn', 'div', 'pay']], per: ['Performance', ['j', 'm1', 'm3', 'm6', 'ytd', 'a1', 'mm', 'beta']] };
/* quelques points de départ */
const MODELES = {
  cro: ['Forte croissance', { ca: [.1, null], ca3: [.1, null], b3: [.1, null] }, 'ca', -1, 'cro'], prix: ['Prix bas', { pe: [null, 15], ca: [0, null], roce: [.1, null] }, 'pe', 1, 'val'], ren: ['Très rentables', { mo: [.2, null], roce: [.2, null] }, 'roce', -1, 'ren'],
  div: ['Bon dividende', { div: [.03, null], pay: [null, .8] }, 'div', -1, 'ren'], rep: ['Gros repli, rentables', { hb: [null, -.3], mn: [.05, null], ca: [0, null] }, 'hb', 1, 'val'], elan: ['En plein élan', { a1: [.25, null], mm: [0, null], hb: [-.1, null] }, 'a1', -1, 'per']
};
const SF0 = () => ({ f: {}, s: [], m: '', k: 'cap', d: -1, v: 'base' });
let SF = SF0(), scQ = '', scN = 50, scT = 0; const scAtt = {};
try { const x = JSON.parse(localStorage.getItem(KEY_SCF)); if (x && x.f && Array.isArray(x.s)) { SF = { ...SF, ...x, f: Object.fromEntries(Object.entries(x.f).filter(([k, v]) => CRIT[k] && Array.isArray(v))) }; if (!VUES[SF.v]) SF.v = 'base'; } } catch (e) { }
const gardeSF = () => { try { localStorage.setItem(KEY_SCF, JSON.stringify(SF)); } catch (e) { } };
const scFiltres = () => Object.keys(SF.f).length + (SF.s.length ? 1 : 0) + (SF.m ? 1 : 0);

/* ---------- lecture et tri ---------- */
function ligneSP(x) {
  const t = x.t, m = M[t] || {}, v = valo(t), g = croissance(t), al = g?.c.al || '', q = TQ.v?.[t] || [], e = TQ.v?.['CURRENCY:EURUSD'] || [], fx = S.fx.p, usd = v.cap && x.ca > 0 ? x.ca * 1e6 / fx : null, faux = al === 'haut' || al === 'bas';
  const perf = i => m.p && q[i] && e[i] && fx ? m.p / fx / (q[i] / e[i]) - 1 : null, bpa = g?.c.b[0];
  return { t, n: x.n, s: x.s, m: x.m, p: coursEUR(t), j: m.c == null ? null : m.c / 100, cap: v.cap, pe: v.pe, pf: v.neg ? Infinity : v.pf, ps: usd ? v.cap / usd : null, ca: g?.ca ?? null, ca3: g?.ca3 ?? null, b: g?.b ?? null, b3: g?.b3 ?? null,
    mo: x.mo, mn: x.mn, roce: v.roce, dn: x.dn, div: x.dps != null && m.p ? x.dps / m.p : null, pay: x.dps != null && bpa > 0 ? x.dps / bpa : null, m1: perf(2), m3: perf(3), m6: perf(4), a1: perf(5), ytd: perf(6), hb: sousHaut(t), lb: m.p && q[0] ? Math.max(0, m.p / q[0] - 1) : null, mm: m.p && q[8] ? m.p / q[8] - 1 : null, beta: q[1] ?? null, d: g?.c.d || x.c.d,
    /* un élément exceptionnel déforme le bénéfice : ni filtré, ni classé sur ces chiffres */
    faux: { pe: faux && v.pe != null, b: !!al && g?.b != null, b3: faux && g?.b3 != null, pay: faux && x.dps > 0 } };
}
const scVal = (d, k) => d.faux[k] ? null : d[k];
/* vrai, faux, ou null quand le chiffre manque */
function passeCrit(d, k, [a, b]) { const v = scVal(d, k); if (v == null) return null; if (v === 'perte') return false; if (v === 'gain') return b == null; return (a == null || v >= a) && (b == null || v <= b); }
function scTri(l) {
  const { k, d } = SF, r = v => v == null ? 2 : typeof v === 'string' || v === Infinity ? 1 : 0;
  return l.sort((x, y) => { if (k === 'n') return d * x.n.localeCompare(y.n, 'fr'); const a = scVal(x, k), b = scVal(y, k); return r(a) - r(b) || (typeof a === 'number' && isFinite(a) ? (a - b) * d : typeof a === 'string' && k === 'd' ? (a < b ? -1 : a > b ? 1 : 0) * d : 0) || (y.cap || 0) - (x.cap || 0); });
}
function scResultat() {
  const q = norme(scQ), sym = scQ.trim().toUpperCase(), F = Object.entries(SF.f), ok = []; let manque = 0;
  for (const x of Object.values(SP)) {
    if (SF.s.length && !SF.s.includes(x.s) || SF.m && x.m !== SF.m || scQ.trim() && !(q && norme(x.n).includes(q)) && !x.t.split(':')[1].startsWith(sym)) continue;
    const d = ligneSP(x); let nul = false, non = false; for (const [k, v] of F) { const r = passeCrit(d, k, v); if (r === false) { non = true; break; } if (r == null) nul = true; }
    if (non) continue; if (nul) manque++; else ok.push(d);
  }
  /* un code tapé en entier passe devant */
  const l = scTri(ok); if (sym) l.sort((a, b) => (b.t.split(':')[1] === sym) - (a.t.split(':')[1] === sym)); return { l, manque };
}

/* ---------- textes ---------- */
const versAff = (k, v) => v == null ? '' : inp(+(CRIT[k].u === '%' ? v * 100 : CRIT[k].u === 'Md€' ? v / 1e9 : v).toFixed(2)), versVal = (k, s) => { const v = parse(s); return v == null ? null : CRIT[k].u === '%' ? v / 100 : CRIT[k].u === 'Md€' ? v * 1e9 : v; };
const memeCrit = ([a, b], [c, d]) => (a ?? null) === (c ?? null) && (b ?? null) === (d ?? null);
function texteCrit(k) {
  const c = CRIT[k], v = SF.f[k], p = c.c.find(x => memeCrit([x[1], x[2]], v)); if (p) return p[0].replace(/ (?=[%€]|Md)/g, '\u00a0'); const a = x => versAff(k, x).replace('-', '−') + (c.u ? '\u00a0' + c.u : '');
  return v[0] == null ? `${a(v[1])} ou moins` : v[1] == null ? `${a(v[0])} ou plus` : `de ${versAff(k, v[0]).replace('-', '−')} à ${a(v[1])}`;
}
const scOpts = k => { const v = SF.f[k], c = CRIT[k].c, i = v ? c.findIndex(x => memeCrit([x[1], x[2]], v)) : -1; return `<option value="">Peu importe</option>${c.map((x, j) => `<option value="${j}"${i === j ? ' selected' : ''}>${esc(x[0])}</option>`).join('')}${v && i < 0 ? `<option value="x" selected>${esc(texteCrit(k))}</option>` : ''}`; };
const scSelect = k => `<label class="f${SF.f[k] ? ' mis' : ''}"><span>${CRIT[k].n}</span><select data-scr="${k}" data-k="scr:${k}">${scOpts(k)}</select></label>`;
const scNb = n => `${clean(N0.format(n))} action${n > 1 ? 's' : ''}`;

/* ---------- page ---------- */
const RAPIDES = ['cap', 'pe', 'ca', 'b', 'roce', 'div', 'a1'];
function pageScreener() {
  if (!SP) return `<p class="empty" id="scr">${enSP ? 'Chargement des 500 entreprises…' : 'Les chiffres des entreprises ne se chargent pas. Vérifie ta connexion, puis rouvre la page.'}</p>`;
  const actif = Object.keys(MODELES).find(k => scModele(k));
  return `<section class="block scf"><div class="sci" role="group" aria-label="Exemples de recherche"><span class="muted">Exemples</span>${Object.entries(MODELES).map(([k, x]) => `<button data-act="scmod" data-v="${k}" data-k="scmod:${k}" aria-pressed="${k === actif}">${x[0]}</button>`).join('')}</div>
    <div class="scg"><label class="f${SF.s.length ? ' mis' : ''}"><span>Secteur</span><select data-scr="s" data-k="scr:s"><option value="">Peu importe</option>${SF.s.length > 1 ? `<option value="x" selected>${SF.s.length} secteurs</option>` : ''}${spInfo.secteurs.map(s => `<option${SF.s.length === 1 && SF.s[0] === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>${RAPIDES.map(scSelect).join('')}</div>
    <div class="scb"><input id="scq" type="search" placeholder="Nom ou code" aria-label="Chercher une entreprise" autocomplete="off" value="${esc(scQ)}" data-k="scq"><button class="btn soft" data-act="scfil" data-k="scfil">${ic('reglettes')}<span>${longCourt('Tous les filtres', 'Filtres')}${scFiltres() ? ` (${scFiltres()})` : ''}</span></button></div>
    ${scFiltres() ? `<ul class="puces">${pucesHTML()}<li><button class="raz" data-act="scraz">Tout effacer</button></li></ul>` : ''}</section><section class="block full" id="scr"></section>`;
}
const puce = (v, n, t) => `<li><button data-act="scx" data-v="${esc(v)}" aria-label="Retirer le filtre ${esc(n)}">${esc(n)}${t ? ` <b>${esc(t)}</b>` : ''}${ic('x')}</button></li>`;
const pucesHTML = () => [...SF.s.map(s => puce('s:' + s, s)), SF.m ? puce('m', SF.m) : '', ...Object.keys(SF.f).map(k => puce(k, CRIT[k].n, texteCrit(k)))].join('');
const COLS = { p: ['Cours', d => `<b>${prixE(d.p)}</b>`], d: ['Comptes au', d => `${MC[+d.d.slice(5, 7) - 1]} ${d.d.slice(0, 4)}`] };
function scCell(d, k) {
  if (COLS[k]) return td(COLS[k][1](d), 'num'); const c = CRIT[k], v = d[k]; if (d.faux[k]) return td('<span class="muted" title="Un élément exceptionnel déforme le bénéfice">faussé</span>', 'num');
  return td(c.f(v), 'num' + (c.signe ? ' ' + (k === 'j' ? clsV(v == null ? null : v * 100) : evolC(v)) : v === Infinity ? ' down' : '') + (typeof v === 'string' ? ' mot' : ''));
}
/* les colonnes de la vue, précédées des critères filtrés ou triés qui n'y sont pas */
const scCols = () => { const l = VUES[SF.v][1]; return [...[SF.k, ...Object.keys(SF.f)].filter((k, i, a) => CRIT[k] && !l.includes(k) && a.indexOf(k) === i), ...l]; };
function dessineScr(doux) {
  const box = $('#scr'); if (!box || !SP) return; const { l, manque } = scResultat(), cs = scCols(), moi = new Set(held(book()).map(p => cle(p.asset))), sui = new Set(S.watch.flatMap(w => w.groups.flatMap(g => g.items)).map(n => trouve(n)));
  const h = (k, n) => `<th scope="col" class="${k === 'n' ? '' : 'num'}"${SF.k === k ? ` aria-sort="${SF.d > 0 ? 'ascending' : 'descending'}"` : ''}><button data-act="sctri" data-v="${k}" data-k="sctri:${k}">${n}</button></th>`;
  const attend = !TQ.v && cs.some(k => ['m1', 'm3', 'm6', 'ytd', 'a1', 'mm', 'beta', 'lb'].includes(k));
  pose(box, `<div class="head"><h2>${l.length ? scNb(l.length) : 'Aucune action'}${l.length < 503 ? ' <small class="muted">sur 503</small>' : ''}</h2><div class="scv">${seg('scvue', SF.v, Object.entries(VUES).map(([k, x]) => [k, x[0]]), 'Colonnes')}</div></div>
    ${l.length ? `<div class="tabx sct"><table><thead><tr>${h('n', 'Entreprise')}${cs.map(k => h(k, COLS[k]?.[0] || CRIT[k].t || CRIT[k].n)).join('')}</tr></thead><tbody>${l.slice(0, scN).map(d => `<tr class="go" data-act="cote" data-v="${esc(d.t)}"><td><button class="lk" data-act="cote" data-v="${esc(d.t)}">${esc(d.n)}</button><span class="sub">${esc(d.t.split(':')[1])}${moi.has(d.t) ? ', <b class="nv">détenue</b>' : sui.has(d.t) ? ', <b class="nv">suivie</b>' : ''}<span class="scm">, ${esc(d.m)}</span></span></td>${cs.map(k => scCell(d, k)).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="empty">Aucune entreprise ne remplit tous ces critères. Élargis ou retire un filtre.</p>`}
    ${l.length > scN ? `<p class="suite"><button class="btn soft" data-act="scplus">Afficher ${Math.min(100, l.length - scN)} de plus</button></p>` : ''}
    <p class="note">${attend ? '<b>Chargement des performances…</b> ' : ''}${manque ? `${scNb(manque)} de plus ${manque > 1 ? 'ont été écartées' : 'a été écartée'} : un des chiffres filtrés manque ou est faussé. ` : ''}Touche une entreprise pour ouvrir sa fiche, un titre de colonne pour trier. Cours, P/E et capitalisation suivent la bourse. Croissance, marges, ROCE, dividendes et dette viennent des derniers comptes publiés, relevés le ${dLong(spInfo.maj)}. Un tiret : chiffre absent, ou qui n'a pas de sens pour ce métier, comme la dette d'une banque. «\u00a0Faussé\u00a0» : un élément exceptionnel déforme le bénéfice. C'est un outil de tri, pas un conseil d'achat.</p>`, doux); if (!doux) scMontre('.scv [aria-pressed=true]');
}
/* dans une rangée qui défile, le bouton choisi reste visible */
const scMontre = q => { const n = $(q), z = n?.parentElement.scrollWidth > n?.parentElement.clientWidth ? n.parentElement : n?.closest('.scv'); if (z) z.scrollLeft = n.offsetLeft - z.offsetLeft - (z.clientWidth - n.offsetWidth) / 2; };
async function apresScreener(doux) {
  dessineScr(doux); if (!doux) scMontre('.sci [aria-pressed=true]'); if (!SP) { if (await chargeSP() && view() === 'screener') { $('#main').pose = null; render(); } else if (!SP && view() === 'screener') { $('#main').pose = null; pose($('#main'), pageScreener()); } }
  Promise.all([chargeTQ(), chargeFiches()]).then(r => { if (r.some(Boolean) && view() === 'screener') dessineScr(true); });
}

/* ---------- tous les filtres ---------- */
function openFiltres() {
  const gs = [...new Set(Object.values(CRIT).map(c => c.g))], ligne = k => { const c = CRIT[k], v = SF.f[k] || [], neg = !['cap', 'pe', 'pf', 'ps', 'div', 'pay', 'beta'].includes(k), ch = (i, n) => `<label class="scm1"><span>${n}</span><input data-scm="${k}:${i}" inputmode="${neg ? 'text' : 'decimal'}" autocomplete="off" value="${versAff(k, v[i])}" aria-label="${esc(c.n)}, ${i ? 'maximum' : 'minimum'}${c.u ? ` en ${c.u}` : ''}"></label>`;
    return `<div class="scl${SF.f[k] ? ' mis' : ''}" data-crit="${k}"><p><b>${c.n}</b><span class="sub">${c.s}${c.u ? `, en ${c.u}` : ''}</span></p><select data-scr="${k}" aria-label="${esc(c.n)}">${scOpts(k)}</select>${ch(0, 'de')}${ch(1, 'à')}</div>`; };
  open(`${head('Tous les filtres', '<p class="muted" id="scn"></p>')}<div class="db scd"><h3>Secteur</h3><div class="types">${spInfo.secteurs.map(s => `<label><input type="checkbox" data-scs value="${esc(s)}"${SF.s.includes(s) ? ' checked' : ''}><span>${esc(s)}</span></label>`).join('')}</div><label class="f"><span>Métier</span><select data-scr="m" id="scmet">${metiersHTML()}</select></label>
    ${gs.map(g => `<h3>${g}</h3>${Object.keys(CRIT).filter(k => CRIT[k].g === g).map(ligne).join('')}`).join('')}
    <div class="df stick"><button class="btn soft" data-act="scraz">Tout effacer</button><button class="btn main" data-act="close" id="scvoir"></button></div></div>`, true); compteScr();
}
const metiersHTML = () => `<option value="">Peu importe</option>${spInfo.secteurs.map((s, i) => SF.s.length && !SF.s.includes(s) ? '' : `<optgroup label="${esc(s)}">${spInfo.metiers.filter(m => m[1] === i).map(m => `<option${SF.m === m[0] ? ' selected' : ''}>${esc(m[0])}</option>`).join('')}</optgroup>`).join('')}`;
function compteScr() { const n = scResultat().l.length, a = $('#scn', dlg), b = $('#scvoir', dlg); if (a) a.textContent = `${n ? scNb(n) : 'Aucune action'} sur 503`; if (b) b.textContent = n ? `Voir ${n > 1 ? `les ${scNb(n)}` : "l'action"}` : 'Fermer'; }
function changeScr(k) {
  scN = 50; gardeSF(); if ($('#scn', dlg) && dlg.open) { compteScr(); const l = k && $(`[data-crit="${k}"]`, dlg); if (l) l.classList.toggle('mis', !!SF.f[k]); }
  if (view() === 'screener') { const m = $('#main'), y = scrollY; m.pose = null; render(); scrollTo(0, y); }
}
const scMet = (k, a, b) => { if (a == null && b == null) delete SF.f[k]; else SF.f[k] = [a ?? null, b ?? null]; };
const scModele = k => { const f = MODELES[k][1], c = Object.keys(f); return !SF.s.length && !SF.m && Object.keys(SF.f).length === c.length && c.every(x => SF.f[x] && memeCrit(f[x], SF.f[x])); };
const ACT_SCR = {
  scfil: openFiltres, scraz: () => { SF = { ...SF, f: {}, s: [], m: '' }; scQ = ''; changeScr(); if ($('#scn', dlg) && dlg.open) openFiltres(); },
  scx: v => { if (v === 'm') SF.m = ''; else if (v.startsWith('s:')) SF.s = SF.s.filter(s => s !== v.slice(2)); else delete SF.f[v]; changeScr(); },
  scvue: v => { SF.v = v; gardeSF(); dessineScr(); $(`[data-k="scvue:${v}"]`)?.focus({ preventScroll: true }); }, scplus: () => { scN += 100; dessineScr(); },
  sctri: k => { SF.d = SF.k === k ? -SF.d : ['n', 'pe', 'pf', 'ps', 'dn', 'pay', 'hb'].includes(k) ? 1 : -1; SF.k = k; gardeSF(); dessineScr(); $(`[data-k="sctri:${k}"]`)?.focus({ preventScroll: true }); },
  scmod: k => { if (scModele(k)) return ACT_SCR.scraz(); const [, f, tri, d, v] = MODELES[k]; SF = { f: JSON.parse(JSON.stringify(f)), s: [], m: '', k: tri, d, v }; scQ = ''; changeScr(); },
  lister: openLister
};
document.addEventListener('change', e => {
  const n = e.target, k = n.dataset?.scr; if (n.dataset?.scs != null) { SF.s = $$('[data-scs]:checked', dlg).map(x => x.value); if (SF.m && SF.s.length && !SF.s.includes(spInfo.secteurs[spInfo.metiers.find(m => m[0] === SF.m)[1]])) SF.m = ''; $('#scmet', dlg).innerHTML = metiersHTML(); return changeScr(); }
  if (!k || n.value === 'x') return; if (k === 's') { SF.s = n.value ? [n.value] : []; SF.m = ''; return changeScr(); } if (k === 'm') { SF.m = n.value; return changeScr(); }
  const c = n.value === '' ? [] : CRIT[k].c[+n.value]; scMet(k, c[1], c[2]); if (dlg.contains(n)) for (const i of [0, 1]) $(`[data-scm="${k}:${i}"]`, dlg).value = versAff(k, SF.f[k]?.[i]); changeScr(k);
});
document.addEventListener('input', e => {
  const n = e.target; if (n.id === 'scq') { scQ = n.value; scN = 50; clearTimeout(scT); scT = setTimeout(() => dessineScr(), 120); return; } if (n.dataset?.scm == null) return; const [k] = n.dataset.scm.split(':');
  /* une attente par critère : passer vite d'une case à l'autre ne perd rien */
  clearTimeout(scAtt[k]); scAtt[k] = setTimeout(() => { const [a, b] = [0, 1].map(i => versVal(k, $(`[data-scm="${k}:${i}"]`, dlg)?.value)); if (!$('#scn', dlg)) return; scMet(k, a, b); const s = $(`select[data-scr="${k}"]`, dlg); if (s) s.innerHTML = scOpts(k); changeScr(k); }, 250);
});

/* ---------- ajouter une action à une liste de la Watchlist ---------- */
const LISTE_DE = { Industrie: 'Industriels', 'Consommation, loisirs': 'Consommation', 'Consommation courante': 'Consommation', 'Énergie': 'Energie' };
const dansListe = t => S.watch.some(w => w.groups.some(g => g.items.some(n => trouve(n) === t)));
/* suivie : détenue, ou dans une liste */
const suivieSite = t => held(book()).some(p => cle(p.asset) === t) || dansListe(t);
/* le nom enregistré doit redonner la même action */
const nomListe = t => [SP?.[t]?.n, nomCote(t)].find(n => n && trouve(n) === t) || t;
const listesHTML = (i, s) => { const w = S.watch[i], gs = w.groups.filter(g => g.sector); return !gs.length ? '' : `<label class="f f6"><span>Secteur</span><select name="g">${gs.map(g => `<option${norme(g.sector) === norme(s) ? ' selected' : ''}>${esc(g.sector)}</option>`).join('')}${s && !gs.some(g => norme(g.sector) === norme(s)) ? `<option selected>${esc(s)}</option>` : ''}</select></label>`; };
const secteurListe = t => ficheDe(t).sector || LISTE_DE[SP?.[t]?.s] || SP?.[t]?.s || '';
function openLister(t) {
  const i = Math.max(0, S.watch.findIndex(w => new RegExp(US.test(t) ? 'cto|us' : 'pea|eur', 'i').test(w.name)));
  open(`${head(`Ajouter ${esc(nomListe(t))}`, '<p class="muted">Elle apparaîtra dans ta Watchlist, et ses points seront écrits à la relecture du samedi.</p>')}<form class="db" data-form="lister" data-v="${esc(t)}"><div class="grid"><label class="f f6"><span>Liste</span><select name="w">${S.watch.map((w, j) => `<option value="${j}"${i === j ? ' selected' : ''}>${esc(w.name)}</option>`).join('')}</select></label><div class="f f6" id="lsec">${listesHTML(i, secteurListe(t))}</div></div><div class="df"><button type="button" class="btn soft" data-act="cote" data-v="${esc(t)}">Retour à la fiche</button><button class="btn main">Ajouter</button></div></form>`);
  $('[name=w]', dlg).onchange = e => { $('#lsec', dlg).innerHTML = listesHTML(+e.target.value, secteurListe(t)); };
}
function formLister(f) {
  const t = f.dataset.v, w = S.watch[+f.elements.w.value], s = f.elements.g?.value || '', n = nomListe(t); dlg.close(); if (w.groups.some(g => g.items.some(x => trouve(x) === t))) return toast(`${n} est déjà dans la liste.`);
  commit(() => { let g = w.groups.find(x => (x.sector || '') === s); if (!g) w.groups.push(g = { sector: s, items: [] }); g.items.push(n); }, `${n} ajouté à ${w.name}`);
}
