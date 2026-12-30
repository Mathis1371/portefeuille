'use strict';
/* ---------- screener : les actions du S&P 500, filtrées et triées ----------
   Comptes : donnees/screener.js, chargé à part. Cours, P/E et capitalisation : feuille de cours, en direct.
   Performances, bêta et plus bas : onglet Screener, relu toutes les 6 heures et gardé sur l'appareil.
   Données publiques. Le filtre en cours reste sur l'appareil ; les recherches enregistrées suivent tes données, donc tous tes appareils. */
const KEY_SCR = 'portefeuille.screener', KEY_SCF = 'portefeuille.filtres';
let SP = null, spInfo = null, enSP = null, TQ = {}, enTQ = null, essaiTQ = 0;
try { TQ = JSON.parse(localStorage.getItem(KEY_SCR)) || {}; if (TQ.v && Object.values(TQ.v)[0]?.length !== 15) TQ = {}; } catch (e) { }
function lireSP(d) {
  const o = {}; spInfo = { maj: d.maj, secteurs: d.secteurs, metiers: d.metiers };
  for (const l of d.lignes) {
    const [t, n, i, f, an, r, rp, e, ep, sr, sa, al, mo, mn, ca, fcf, roce, dps, dn, nb, rq, mb, eq, roe, lq, ebd, ci, na, eb, dm, fp, dg, da] = l, x = v => v ?? null;
    o[t] = { t, n, m: d.metiers[i][0], s: d.secteurs[d.metiers[i][1]], mo: x(mo), mn: x(mn), ca: x(ca), dps: x(dps), dn: x(dn), mb: x(mb), eq: x(eq), roe: x(roe), lq: x(lq), ebd: x(ebd), ci: x(ci), na: x(na), eb: x(eb), dm: x(dm), fp: x(fp), dg: x(dg), da: x(da),
      c: { an: !!an, d: f, ca: [x(r), x(rp)], b: [x(e), x(ep)], sca: suite2(sr), sb: suite2(sa), n: rq || '', al: al || '' }, f: { d: f, f: x(fcf), cur: 'USD', r: x(roce), a: x(nb), s: '', n: '' } };
  }
  return o;
}
/* une balise de script, et non une lecture de fichier : le site doit aussi marcher ouvert depuis le dossier */
const chargeSP = () => enSP ||= new Promise(ok => { const s = document.createElement('script'); s.src = 'donnees/screener.js'; s.onload = () => { try { SP = lireSP(window.SP500); ok(true); } catch (e) { ok(false); } }; s.onerror = () => { s.remove(); enSP = null; ok(false); }; document.head.append(s); });
/* chiffres suivis à la main d'abord, comptes du S&P 500 sinon */
const crois = t => FI.c?.[t] || SP?.[t]?.c || null, fondDe = t => S.fond?.[t] || SP?.[t]?.f || null;
/* Google laisse parfois le P/E vide : on le calcule alors avec le dernier bénéfice par action */
const peDe = t => { const m = M[t], b = SP?.[t]?.c.b[0]; if (m?.e > 0) return m.e; if (!m?.p || m.e != null) return null; if (b > 0) return m.p / b;
  const c = S.fond?.[t]?.cur, x = c === 'EUR' ? 1 : c && M['CURRENCY:EUR' + c]?.p, a = FI.c?.[t]?.b[0], p = coursEUR(t); return !US.test(t) && x && a > 0 && p ? p * x / a : null; };
function lireTQ(rows) {
  if (rows[0]?.c[0]?.v !== 'Code') throw new Error('onglet'); const o = {};
  for (const { c } of rows.slice(1)) { const t = String(c[0]?.v || '').trim().toUpperCase(); if (t) o[t] = Array.from({ length: 15 }, (_, i) => { const v = c[i + 1]?.v; return typeof v === 'number' ? v : null; }); }
  return o;
}
function chargeTQ() {
  if (enTQ) return enTQ; if (!feuille() || TQ.v && Date.now() - TQ.t < 216e5 && TQ.j === today() || Date.now() - essaiTQ < 6e4) return Promise.resolve(false); essaiTQ = Date.now();
  return enTQ = readSheet(feuille(), 'sheet=Screener&range=A1:P901', lireTQ).then(v => { TQ = { t: Date.now(), j: today(), v }; try { localStorage.setItem(KEY_SCR, JSON.stringify(TQ)); } catch (e) { } return true; }).catch(() => false).finally(() => { enTQ = null; });
}

/* ---------- critères ---------- */
const pc1 = v => pct(v), pcS = v => pctS(v), fois1 = v => v === Infinity ? 'Négatif' : foisT(v), P100 = l => l.map(([n, a, b]) => [n, a == null ? null : a / 100, b == null ? null : b / 100]);
const ptS = v => v == null ? '–' : `${v >= .0005 ? '+' : ''}${clean(N1.format(Math.abs(v) < .0005 ? 0 : v * 100))}\u00a0pt`, nb2 = v => v == null ? '–' : clean(N2.format(v)), rond = v => v == null ? '–' : clean(N0.format(v)), fluxT = v => v === 'perte' ? 'Négatif' : v === 'gain' ? 'Redevenu positif' : evolT(v);
const auMoins = (...l) => P100(l.map(v => [`${v < 0 ? '−' + -v : v} % ou plus`, v, null])), PERF = P100([['En hausse', 0, null], ['+10 % ou plus', 10, null], ['+25 % ou plus', 25, null], ['+50 % ou plus', 50, null], ['En baisse', null, 0], ['−10 % ou pire', null, -10], ['−25 % ou pire', null, -25]]);
const PERF1 = P100([['En hausse', 0, null], ['+5 % ou plus', 5, null], ['+10 % ou plus', 10, null], ['+20 % ou plus', 20, null], ['En baisse', null, 0], ['−5 % ou pire', null, -5], ['−10 % ou pire', null, -10], ['−20 % ou pire', null, -20]]);
const PERFL = P100([['En hausse', 0, null], ['+50 % ou plus', 50, null], ['+100 % ou plus', 100, null], ['+200 % ou plus', 200, null], ['En baisse', null, 0]]), POUSSE = [...auMoins(0, 5, 10, 20, 50), ...P100([['En recul', null, 0]])];
/* nom, précision, groupe, affichage, unité, choix proposés ; « signe » : une couleur selon le sens ; « neg » : peut être négatif ;
   « bas » : on trie d'abord du plus petit au plus grand ; « log » : le curseur avance par paliers de plus en plus grands ; « pal » : paliers choisis ; « pet » : petit nombre entier, sans curseur */
const CRIT = {
  cap: { n: 'Capitalisation', s: 'valeur en bourse', g: 'Entreprise', f: v => grand(v), u: 'Md€', log: 1, c: [['Plus de 500 Md€', 5e11, null], ['De 100 à 500 Md€', 1e11, 5e11], ['De 50 à 100 Md€', 5e10, 1e11], ['De 20 à 50 Md€', 2e10, 5e10], ['Moins de 20 Md€', null, 2e10]] },
  tca: { n: "Taille du chiffre d'affaires", t: "Chiffre d'affaires", s: 'ventes sur douze mois', g: 'Entreprise', f: v => grand(v), u: 'Md€', log: 1, c: [['Plus de 100 Md€', 1e11, null], ['Plus de 50 Md€', 5e10, null], ['Plus de 10 Md€', 1e10, null], ['Moins de 10 Md€', null, 1e10], ['Moins de 5 Md€', null, 5e9]] },
  rn: { n: 'Bénéfice net', s: 'gagné sur douze mois', g: 'Entreprise', f: v => v == null ? '–' : (v < 0 ? '−' : '') + grand(Math.abs(v)), u: 'Md€', neg: 1, c: [['Bénéficiaire', 0, null], ['Plus de 1 Md€', 1e9, null], ['Plus de 5 Md€', 5e9, null], ['Plus de 20 Md€', 2e10, null], ['En perte', null, 0]] },
  p: { n: "Cours d'une action", t: 'Cours', s: 'pour savoir combien coûte une action entière', g: 'Entreprise', f: v => prixE(v), u: '€', log: 1, c: [['Moins de 50 €', null, 50], ['Moins de 100 €', null, 100], ['Moins de 200 €', null, 200], ['Plus de 500 €', 500, null]] },
  pe: { n: 'P/E', s: 'prix en années de bénéfice', g: 'Valorisation', f: foisT, u: '', bas: 1, log: 1, c: [['Moins de 10', null, 10], ['Moins de 15', null, 15], ['Moins de 20', null, 20], ['De 15 à 25', 15, 25], ['De 25 à 40', 25, 40], ['Plus de 40', 40, null]] },
  peg: { n: 'PEG', s: 'P/E divisé par la croissance annuelle du bénéfice sur trois ans', g: 'Valorisation', f: nb2, u: '', bas: 1, log: 1, c: [['Moins de 1', null, 1], ['Moins de 1,5', null, 1.5], ['Moins de 2', null, 2], ['Plus de 3', 3, null]] },
  pf: { n: 'P/FCF', s: 'prix en années de free cash flow', g: 'Valorisation', f: fois1, u: '', bas: 1, log: 1, c: [['Moins de 15', null, 15], ['Moins de 20', null, 20], ['Moins de 30', null, 30], ['Plus de 30', 30, null]] },
  ps: { n: 'P/S', s: "prix en années de chiffre d'affaires", g: 'Valorisation', f: foisT, u: '', bas: 1, log: 1, c: [['Moins de 1', null, 1], ['Moins de 2', null, 2], ['Moins de 5', null, 5], ['Plus de 10', 10, null]] },
  pb: { n: 'P/B', s: 'prix comparé aux fonds propres, utile pour les banques', g: 'Valorisation', f: fois1, u: '', bas: 1, log: 1, c: [['Moins de 1', null, 1], ['Moins de 2', null, 2], ['Moins de 4', null, 4], ['Plus de 10', 10, null]] },
  ve: { n: 'EV/EBITDA', s: 'prix de l’entreprise dette comprise, en années de résultat brut', g: 'Valorisation', f: foisT, u: '', bas: 1, log: 1, c: [['Moins de 8', null, 8], ['Moins de 12', null, 12], ['Moins de 16', null, 16], ['Plus de 25', 25, null]] },
  ca: { n: "Chiffre d'affaires, un an", t: 'CA sur un an', s: 'croissance sur les douze derniers mois', g: 'Croissance', f: v => evolT(v), u: '%', neg: 1, signe: 1, c: POUSSE },
  ca3: { n: "Chiffre d'affaires, par an", t: 'CA par an, 3 ans', s: 'croissance moyenne sur trois exercices', g: 'Croissance', f: v => evolT(v), u: '%', neg: 1, signe: 1, c: POUSSE },
  rca: { n: "Années de recul du chiffre d'affaires", t: 'Reculs du CA', s: 'sur les cinq derniers exercices', g: 'Croissance', f: rond, u: '', pet: 1, bas: 1, c: [['Aucune', null, 0], ['Une au plus', null, 1], ['Deux ou plus', 2, null]] },
  b: { n: 'BPA, un an', t: 'BPA sur un an', s: 'bénéfice par action, douze derniers mois', g: 'Croissance', f: v => evolT(v), u: '%', neg: 1, signe: 1, c: POUSSE },
  b3: { n: 'BPA, par an', t: 'BPA par an, 3 ans', s: 'bénéfice par action, moyenne sur trois exercices', g: 'Croissance', f: v => evolT(v), u: '%', neg: 1, signe: 1, c: POUSSE },
  rb: { n: 'Années de perte', s: 'sur les cinq derniers exercices', g: 'Croissance', f: rond, u: '', pet: 1, bas: 1, c: [['Aucune', null, 0], ['Une au plus', null, 1], ['Au moins une', 1, null]] },
  eb: { n: 'Résultat opérationnel, un an', t: 'Résultat opér.', s: "croissance du bénéfice de l'activité", g: 'Croissance', f: v => evolT(v), u: '%', neg: 1, signe: 1, c: POUSSE },
  fc: { n: 'Free cash flow, un an', t: 'FCF sur un an', s: "croissance de l'argent qui reste après investissements", g: 'Croissance', f: fluxT, u: '%', neg: 1, signe: 1, c: POUSSE },
  dm: { n: 'Évolution de la marge', t: 'Marge, évolution', s: 'marge opérationnelle comparée à un an avant', g: 'Croissance', f: ptS, u: 'pt', neg: 1, signe: 1, c: P100([['En hausse', 0, null], ['+1 point ou plus', 1, null], ['+3 points ou plus', 3, null], ['En baisse', null, 0]]) },
  mb: { n: 'Marge brute', s: 'ce qui reste après le coût des produits vendus', g: 'Rentabilité', f: pc1, u: '%', c: auMoins(20, 40, 50, 60, 70) },
  mo: { n: 'Marge opérationnelle', t: 'Marge opér.', s: "part du chiffre d'affaires gardée par l'activité", g: 'Rentabilité', f: pc1, u: '%', neg: 1, c: auMoins(0, 10, 20, 30) },
  mn: { n: 'Marge nette', s: "part du chiffre d'affaires qui reste en bénéfice", g: 'Rentabilité', f: pc1, u: '%', neg: 1, c: [...auMoins(0, 5, 10, 20), ...P100([['En perte', null, 0]])] },
  mf: { n: 'Marge de free cash flow', t: 'Marge FCF', s: "part du chiffre d'affaires transformée en argent disponible", g: 'Rentabilité', f: pc1, u: '%', neg: 1, c: auMoins(0, 5, 10, 20, 30) },
  roce: { n: 'ROCE', s: 'rentabilité des capitaux, dette comprise', g: 'Rentabilité', f: pc1, u: '%', neg: 1, c: auMoins(8, 15, 20, 30) },
  roe: { n: 'ROE', s: 'rentabilité des fonds propres, aussi pour les banques', g: 'Rentabilité', f: pc1, u: '%', neg: 1, c: auMoins(8, 12, 15, 20, 30) },
  div: { n: 'Dividende', s: 'versé sur un an, en % du cours', g: 'Dividende et dette', f: pc1, u: '%', c: [['Verse un dividende', .0001, null], ...auMoins(1, 2, 3, 4, 5), ['Aucun dividende', null, 0]] },
  pay: { n: 'Taux de distribution', t: 'Distribution', s: 'part du bénéfice versée en dividende', g: 'Dividende et dette', f: pc1, u: '%', bas: 1, c: P100([['Moins de 40 %', null, 40], ['Moins de 60 %', null, 60], ['Moins de 80 %', null, 80], ['Plus de 100 %', 100, null]]) },
  dg: { n: 'Hausse du dividende', t: 'Hausse du div.', s: 'dernier exercice comparé au précédent', g: 'Dividende et dette', f: pcS, u: '%', neg: 1, signe: 1, c: P100([['Augmenté', .1, null], ['+5 % ou plus', 5, null], ['+10 % ou plus', 10, null], ['Baissé', null, -.1]]) },
  da: { n: 'Années de hausse du dividende', t: 'Années de hausse', s: "de suite, d'après les comptes depuis 2009", g: 'Dividende et dette', f: v => v == null ? '–' : v ? `${v}\u00a0an${v > 1 ? 's' : ''}` : 'Aucune', u: 'ans', c: [['3 ans ou plus', 3, null], ['5 ans ou plus', 5, null], ['10 ans ou plus', 10, null], ['15 ans ou plus', 15, null]] },
  na: { n: "Évolution du nombre d'actions", t: "Nombre d'actions", s: "sur un an ; négatif : l'entreprise rachète ses actions", g: 'Dividende et dette', f: pcS, u: '%', neg: 1, bas: 1, c: P100([['En baisse, rachats', null, -.1], ['−2 % ou mieux', null, -2], ['−5 % ou mieux', null, -5], ['En hausse, dilution', .1, null]]) },
  dn: { n: 'Dette nette / EBITDA', t: 'Dette / EBITDA', s: 'années de résultat brut pour rembourser ; négatif : plus de trésorerie que de dettes', g: 'Dividende et dette', f: foisT, u: '', neg: 1, bas: 1, c: [['Aucune dette nette', null, 0], ['Moins de 1', null, 1], ['Moins de 2', null, 2], ['Moins de 3', null, 3], ['Plus de 4', 4, null]] },
  ci: { n: 'Couverture des intérêts', t: 'Intérêts couverts', s: "combien de fois l'activité paie les intérêts de la dette", g: 'Dividende et dette', f: v => v >= 500 ? '500 et plus' : foisT(v), u: '', neg: 1, pal: [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100, 200], c: [['Plus de 3', 3, null], ['Plus de 8', 8, null], ['Plus de 15', 15, null], ['Moins de 2, fragile', null, 2]] },
  lq: { n: 'Liquidité', s: "argent et biens à court terme, divisés par ce qui est dû dans l'année", g: 'Dividende et dette', f: nb2, u: '', c: [['Plus de 1', 1, null], ['Plus de 1,5', 1.5, null], ['Plus de 2', 2, null], ['Moins de 1', null, 1]] },
  j: { n: 'Dernière séance', t: 'Séance', s: 'variation du jour, en dollars', g: 'Performance', f: pcS, u: '%', neg: 1, signe: 1, c: P100([['En hausse', 0, null], ['+2 % ou plus', 2, null], ['+5 % ou plus', 5, null], ['En baisse', null, 0], ['−2 % ou pire', null, -2], ['−5 % ou pire', null, -5]]) },
  m1: { n: 'Sur 1 mois', t: '1 mois', s: 'performance en euros', g: 'Performance', f: pcS, u: '%', neg: 1, signe: 1, c: PERF1 },
  m3: { n: 'Sur 3 mois', t: '3 mois', s: 'performance en euros', g: 'Performance', f: pcS, u: '%', neg: 1, signe: 1, c: PERF },
  m6: { n: 'Sur 6 mois', t: '6 mois', s: 'performance en euros', g: 'Performance', f: pcS, u: '%', neg: 1, signe: 1, c: PERF },
  ytd: { n: 'Depuis janvier', s: 'performance en euros', g: 'Performance', f: pcS, u: '%', neg: 1, signe: 1, c: PERF },
  a1: { n: 'Sur 1 an', t: '1 an', s: 'performance en euros', g: 'Performance', f: pcS, u: '%', neg: 1, signe: 1, c: PERF },
  a3: { n: 'Sur 3 ans', t: '3 ans', s: 'performance totale en euros', g: 'Performance', f: pcS, u: '%', neg: 1, signe: 1, c: PERFL },
  a5: { n: 'Sur 5 ans', t: '5 ans', s: 'performance totale en euros', g: 'Performance', f: pcS, u: '%', neg: 1, signe: 1, c: PERFL },
  rs: { n: 'Face au S&P 500, 1 an', t: 'Face au S&P', s: "écart de performance avec l'indice, sans les dividendes", g: 'Performance', f: ptS, u: 'pt', neg: 1, signe: 1, c: P100([["Bat l'indice", 0, null], ['+10 points ou plus', 10, null], ['+30 points ou plus', 30, null], ["Sous l'indice", null, 0], ['−20 points ou pire', null, -20]]) },
  hb: { n: 'Écart au plus haut', t: 'Du plus haut', s: 'sur un an, en dollars', g: 'Tendance et risque', f: v => v == null ? '–' : v > -.005 ? 'Au plus haut' : pctS(v), u: '%', neg: 1, bas: 1, c: P100([['À moins de 5 %', -5, null], ['À moins de 10 %', -10, null], ['−20 % ou pire', null, -20], ['−30 % ou pire', null, -30], ['−50 % ou pire', null, -50]]) },
  lb: { n: 'Écart au plus bas', t: 'Du plus bas', s: 'sur un an, en dollars', g: 'Tendance et risque', f: pcS, u: '%', c: P100([['À moins de 5 %', null, 5], ['À moins de 10 %', null, 10], ['+50 % ou plus', 50, null], ['+100 % ou plus', 100, null]]) },
  pos: { n: "Place dans l'année", s: '0 % : au plus bas sur un an, 100 % : au plus haut', g: 'Tendance et risque', f: v => v == null ? '–' : `${clean(N0.format(v * 100))}\u00a0%`, u: '%', c: P100([['Tout en bas, moins de 20 %', null, 20], ['Moitié basse', null, 50], ['Moitié haute', 50, null], ['Tout en haut, plus de 80 %', 80, null]]) },
  mm: { n: 'Tendance longue', t: 'Tendance longue', s: 'écart avec le cours moyen de 40 semaines', g: 'Tendance et risque', f: pcS, u: '%', neg: 1, signe: 1, c: P100([['Au-dessus de la moyenne', 0, null], ['Sous la moyenne', null, 0], ['+20 % ou plus', 20, null], ['−20 % ou pire', null, -20]]) },
  mc: { n: 'Tendance courte', s: 'écart avec le cours moyen de 10 semaines', g: 'Tendance et risque', f: pcS, u: '%', neg: 1, signe: 1, c: P100([['Au-dessus de la moyenne', 0, null], ['Sous la moyenne', null, 0], ['+10 % ou plus', 10, null], ['−10 % ou pire', null, -10]]) },
  cr: { n: 'Croisement des moyennes', t: 'Croisement', s: 'moyenne de 10 semaines comparée à celle de 40 ; positif : la tendance monte', g: 'Tendance et risque', f: pcS, u: '%', neg: 1, signe: 1, c: P100([['Tendance à la hausse', 0, null], ['Tendance à la baisse', null, 0], ['Vient de se croiser', -2, 2]]) },
  rsi: { n: 'RSI', s: 'sur 14 semaines ; sous 30 : beaucoup vendue, plus de 70 : beaucoup achetée', g: 'Tendance et risque', f: rond, u: '', c: [['Moins de 30, survendue', null, 30], ['Moins de 40', null, 40], ['De 40 à 60', 40, 60], ['Plus de 70, surachetée', 70, null]] },
  vol: { n: 'Volatilité', s: "ampleur des variations sur un an ; environ 16 % pour l'indice", g: 'Tendance et risque', f: pc1, u: '%', bas: 1, c: P100([['Moins de 20 %, calme', null, 20], ['Moins de 30 %', null, 30], ['Plus de 40 %', 40, null], ['Plus de 60 %, très nerveuse', 60, null]]) },
  beta: { n: 'Bêta', s: '1 : bouge comme le marché, 2 : deux fois plus', g: 'Tendance et risque', f: nb2, u: '', bas: 1, c: [['Moins de 0,8, calme', null, .8], ['De 0,8 à 1,2', .8, 1.2], ['Plus de 1,2, nerveux', 1.2, null], ['Plus de 1,5', 1.5, null]] },
  vr: { n: 'Volume inhabituel', t: 'Volume', s: "échanges du jour face à d'habitude, comparés au reste du marché ; 2 : deux fois plus", g: 'Tendance et risque', f: nb2, u: '', log: 1, c: [['Plus de 1,5 fois la normale', 1.5, null], ['Plus de 2 fois', 2, null], ['Plus de 3 fois', 3, null], ['Moins que la normale', null, 1]] },
  vm: { n: 'Échanges par jour', s: "montant moyen échangé en bourse chaque jour", g: 'Tendance et risque', f: v => grand(v), u: 'M€', log: 1, c: [['Plus de 1 000 M€', 1e9, null], ['Plus de 500 M€', 5e8, null], ['Plus de 100 M€', 1e8, null], ['Moins de 100 M€', null, 1e8]] }
};
const GROUPES = [...new Set(Object.values(CRIT).map(c => c.g))], ECH = { '%': .01, pt: .01, 'Md€': 1e9, 'M€': 1e6 }, echD = k => ECH[CRIT[k].u] || 1;
/* face aux entreprises du même secteur */
const FACE = { b: ['Sous la médiane', 'sous la médiane du secteur'], h: ['Au-dessus de la médiane', 'au-dessus de la médiane du secteur'], bb: ['Le quart le plus bas', 'quart le plus bas du secteur'], hh: ['Le quart le plus haut', 'quart le plus haut du secteur'] };
const VUES = {
  base: ['Aperçu', ['p', 'j', 'cap', 'pe', 'ca', 'b', 'div', 'a1']], val: ['Valorisation', ['cap', 'pe', 'peg', 'pf', 'ps', 'pb', 've']], cro: ['Croissance', ['ca', 'ca3', 'b', 'b3', 'eb', 'fc', 'd']], ren: ['Rentabilité', ['mb', 'mo', 'mn', 'mf', 'roce', 'roe']],
  sol: ['Dividende et dette', ['div', 'pay', 'dg', 'da', 'na', 'dn', 'ci']], per: ['Performance', ['j', 'm1', 'm3', 'm6', 'ytd', 'a1', 'a3', 'a5']], ten: ['Tendance', ['hb', 'pos', 'mm', 'mc', 'rsi', 'vol', 'beta', 'vr']]
};
/* quelques points de départ */
const MODELES = {
  cro: ['Forte croissance', { ca: [.1, null], ca3: [.1, null], b3: [.1, null] }, 'ca', -1, 'cro'], prix: ['Prix bas', { pe: [null, 15], ca: [0, null], roce: [.1, null] }, 'pe', 1, 'val'], ren: ['Très rentables', { mo: [.2, null], roce: [.2, null] }, 'roce', -1, 'ren'],
  peg: ['Croissance à prix raisonnable', { peg: [null, 1.5], ca: [.05, null], b3: [.1, null] }, 'peg', 1, 'val'], sec: ['Moins chères que leur secteur', { pe: [null, null, 'bb'], roce: [null, null, 'h'], ca: [0, null] }, 'pe', 1, 'val'],
  div: ['Bon dividende', { div: [.03, null], pay: [null, .8] }, 'div', -1, 'sol'], aug: ['Dividende qui monte', { da: [10, null], div: [.015, null], pay: [null, .7] }, 'da', -1, 'sol'], rac: ['Rachètent leurs actions', { na: [null, -.03], mf: [.1, null] }, 'na', 1, 'sol'],
  sol: ['Solides', { dn: [null, 1], rb: [null, 0], rca: [null, 1], roce: [.15, null] }, 'roce', -1, 'ren'], rep: ['Gros repli, rentables', { hb: [null, -.3], mn: [.05, null], ca: [0, null] }, 'hb', 1, 'ten'], elan: ['En plein élan', { a1: [.25, null], mm: [0, null], hb: [-.1, null] }, 'a1', -1, 'per']
};
/* f : critères, s : secteurs, ms : métiers, su : suivi, t : nombre de critères que l'on peut manquer, x : garder quand un chiffre manque, puis tri et colonnes */
const SF0 = () => ({ f: {}, s: [], ms: [], su: '', t: 0, x: 0, k: 'cap', d: -1, v: 'base' });
const propreSF = x => {
  if (!x || typeof x !== 'object' || !objet(x.f) || !Array.isArray(x.s)) return SF0(); const z = SF0(), n = v => typeof v === 'number' && isFinite(v) ? v : null, f = {};
  for (const [k, v] of Object.entries(x.f)) if (CRIT[k] && Array.isArray(v)) { const l = [n(v[0]), n(v[1])]; if (FACE[v[2]]) l.push(v[2]); if (l.some(y => y != null)) f[k] = l; }
  return { f, s: x.s.filter(s => typeof s === 'string'), ms: Array.isArray(x.ms) ? x.ms.filter(m => typeof m === 'string') : x.m ? [x.m] : [], su: SUIVI[x.su] ? x.su : '', t: [0, 1, 2].includes(x.t) ? x.t : 0, x: x.x ? 1 : 0, k: CRIT[x.k] || x.k === 'n' || x.k === 'd' ? x.k : z.k, d: x.d === 1 ? 1 : -1, v: VUES[x.v] ? x.v : z.v };
};
const SUIVI = { det: 'Détenues', sui: 'Dans ma Watchlist', les: 'Détenues ou suivies', neu: 'Ni détenues, ni suivies' };
let SF = null, scQ = '', scN = 50, scT = 0, scLig = null, scQuart = {}, scPal = {}, scOnglet = 'Entreprise', scOuverts = new Set(); const scAtt = {};
/* lu à la première utilisation : « objet » vient d'un fichier chargé après */
const lisSF = () => { if (!SF) { try { SF = propreSF(JSON.parse(localStorage.getItem(KEY_SCF))); } catch (e) { SF = SF0(); } } return SF; };
const gardeSF = () => { try { localStorage.setItem(KEY_SCF, JSON.stringify(SF)); } catch (e) { } };
const scFiltres = () => Object.keys(SF.f).length + (SF.s.length ? 1 : 0) + (SF.ms.length ? 1 : 0) + (SF.su ? 1 : 0);

/* ---------- lecture et tri ---------- */
function ligneSP(x) {
  const t = x.t, m = M[t] || {}, v = valo(t), g = croissance(t), al = g?.c.al || '', Z = TQ.v || {}, q = Z[t] || [], e = Z['CURRENCY:EURUSD'] || [], I = Z['INDEXSP:.INX'] || [], ix = M['INDEXSP:.INX']?.p, fx = S.fx.p, E = n => n * 1e6 / fx, faux = al === 'haut' || al === 'bas', P = coursEUR(t);
  const perf = i => m.p && q[i] && e[i] && fx ? m.p / fx / (q[i] / e[i]) - 1 : null, bpa = g?.c.b[0], cap = v.cap, sc = x.c.sca, sb = x.c.sb, fcf = x.f.f, h = m.h, b3 = g?.b3 ?? null, cv = (a, b) => a != null && b ? a / b - 1 : null;
  return { t, n: x.n, s: x.s, m: x.m, p: P, j: m.c == null ? null : m.c / 100, cap, tca: x.ca > 0 ? E(x.ca) : null, rn: x.ca > 0 && x.mn != null ? E(x.ca * x.mn) : null, pe: v.pe, peg: v.pe && b3 > 0 ? v.pe / (b3 * 100) : null, pf: v.neg ? Infinity : v.pf, ps: cap && x.ca > 0 ? cap / E(x.ca) : null, pb: x.eq == null || !cap ? null : x.eq > 0 ? cap / E(x.eq) : Infinity, ve: cap && x.ebd > 0 && x.dn != null ? cap / E(x.ebd) + x.dn : null,
    ca: g?.ca ?? null, ca3: g?.ca3 ?? null, rca: sc.length > 3 ? sc.filter((y, i) => i && y[1] < sc[i - 1][1]).length : null, b: g?.b ?? null, b3, rb: sb.length > 3 ? sb.filter(y => y[1] < 0).length : null, eb: x.eb ? evol(...x.eb) : null, fc: x.fp != null && fcf != null ? evol(fcf, x.fp) : null, dm: x.dm,
    mb: x.mb, mo: x.mo, mn: x.mn, mf: fcf != null && x.ca > 0 ? fcf / x.ca : null, roce: v.roce, roe: x.roe, div: x.dps != null && m.p ? x.dps / m.p : null, pay: x.dps != null && bpa > 0 ? x.dps / bpa : null, dg: x.dg, da: x.da ?? (x.dps === 0 ? 0 : null), na: x.na, dn: x.dn, ci: x.ci, lq: x.lq,
    m1: perf(2), m3: perf(3), m6: perf(4), a1: perf(5), ytd: perf(6), a3: perf(13), a5: perf(14), rs: m.p && q[5] && ix && I[5] ? m.p / q[5] - ix / I[5] : null, hb: sousHaut(t), lb: m.p && q[0] ? Math.max(0, m.p / q[0] - 1) : null, pos: m.p && h > q[0] && q[0] ? Math.min(1, Math.max(0, (m.p - q[0]) / (h - q[0]))) : null, mm: cv(m.p, q[8]), mc: cv(m.p, q[7]), cr: cv(q[7], q[8]),
    rsi: q[10] ?? null, vol: q[9] ?? null, beta: q[1] ?? null, vr: q[11] && q[12] != null ? q[12] / q[11] : null, vm: q[11] && P ? q[11] * P : null, d: g?.c.d || x.c.d,
    /* un élément exceptionnel déforme le bénéfice : ni filtré, ni classé sur ces chiffres */
    faux: { pe: faux && v.pe != null, peg: faux && v.pe != null && b3 > 0, b: !!al && g?.b != null, b3: faux && b3 != null, pay: faux && x.dps > 0 } };
}
const scVal = (d, k) => d.faux[k] ? null : d[k];
/* les 503 lignes ne changent qu'avec les cours : calculées une fois par affichage, puis relues à chaque filtre */
const scLignes = () => {
  if (scLig) return scLig; const l = Object.values(SP).map(ligneSP), v = l.map(d => d.vr).filter(Boolean).sort((a, b) => a - b), m = v.length > 50 && v[v.length >> 1];
  /* en pleine séance, tout le monde a peu échangé : on compare à l'action du milieu */
  for (const d of l) d.vr = m && d.vr != null ? d.vr / m : null; return scLig = l;
}, scVide = () => { scLig = null; scQuart = {}; scPal = {}; };
const quantile = (l, q) => { const i = (l.length - 1) * q, a = Math.floor(i); return l[a] + ((l[a + 1] ?? l[a]) - l[a]) * (i - a); };
const nombres = (k, l = scLignes()) => l.map(d => scVal(d, k)).filter(v => typeof v === 'number' && isFinite(v)).sort((a, b) => a - b);
const quarts = (k, s) => (scQuart[k] ||= Object.fromEntries(spInfo.secteurs.map(s => { const v = nombres(k, scLignes().filter(d => d.s === s)); return [s, v.length > 3 ? [quantile(v, .25), quantile(v, .5), quantile(v, .75)] : null]; })))[s];
/* vrai, faux, ou null quand le chiffre manque */
function passeCrit(d, k, [a, b, r]) {
  const v = scVal(d, k); if (v == null) return null; if (v === 'perte') return r === 'b' || r === 'bb' ? a == null && b == null : false; if (v === 'gain') return b == null && r !== 'b' && r !== 'bb';
  if (!((a == null || v >= a) && (b == null || v <= b))) return false; if (!r) return true; const q = quarts(k, d.s); return !q ? null : r === 'b' ? v <= q[1] : r === 'h' ? v >= q[1] : r === 'bb' ? v <= q[0] : v >= q[2];
}
function scTri(l) {
  const { k, d } = SF, r = v => v == null ? 2 : typeof v === 'string' || v === Infinity ? 1 : 0;
  return l.sort((x, y) => { if (k === 'n') return d * x.n.localeCompare(y.n, 'fr'); const a = scVal(x, k), b = scVal(y, k); return r(a) - r(b) || (typeof a === 'number' && isFinite(a) ? (a - b) * d : typeof a === 'string' && k === 'd' ? (a < b ? -1 : a > b ? 1 : 0) * d : 0) || (y.cap || 0) - (x.cap || 0); });
}
const scMoi = () => { const moi = new Set(held(book()).map(p => cle(p.asset))), sui = new Set(S.watch.flatMap(w => w.groups.flatMap(g => g.items)).map(n => trouve(n))); return { moi, sui }; };
/* « sauf » : un critère à ne pas appliquer, pour savoir ce que donnent les autres */
function scPasse(sauf) {
  const q = norme(scQ), sym = scQ.trim().toUpperCase(), F = Object.entries(SF.f).filter(([k]) => k !== sauf), ok = [], { moi, sui } = SF.su ? scMoi() : {}; let manque = 0;
  for (const d of scLignes()) {
    if (SF.s.length && !SF.s.includes(d.s) || SF.ms.length && !SF.ms.includes(d.m) || sym && !(q && norme(d.n).includes(q)) && !d.t.split(':')[1].startsWith(sym)) continue;
    if (SF.su) { const a = moi.has(d.t), b = sui.has(d.t); if (!(SF.su === 'det' ? a : SF.su === 'sui' ? b : SF.su === 'les' ? a || b : !a && !b)) continue; }
    const non = [], nul = []; for (const [k, v] of F) { const r = passeCrit(d, k, v); if (r === false) { non.push(k); if (non.length > SF.t) break; } else if (r == null) nul.push(k); }
    const t = Math.min(SF.t, Math.max(0, F.length - 1)); if (non.length > t) continue; if (!SF.x && non.length + nul.length > t) { manque++; continue; }
    ok.push(non.length + nul.length ? { ...d, sauf: [...non, ...nul] } : d);
  }
  return { ok, manque };
}
function scResultat() {
  /* un code tapé en entier passe devant */
  const { ok, manque } = scPasse(), l = scTri(ok), sym = scQ.trim().toUpperCase(); if (sym) l.sort((a, b) => (b.t.split(':')[1] === sym) - (a.t.split(':')[1] === sym)); return { l, manque };
}

/* ---------- textes ---------- */
const versAff = (k, v) => v == null ? '' : inp(+(v / echD(k)).toFixed(2)), versVal = (k, s) => { const v = parse(s); return v == null ? null : +(v * echD(k)).toPrecision(12); };
const memeCrit = ([a, b, r], [c, d, s]) => (a ?? null) === (c ?? null) && (b ?? null) === (d ?? null) && (r ?? null) === (s ?? null), unite = k => { const u = CRIT[k].u; return u ? '\u00a0' + u.replace('€', '\u00a0€').replace(/^\u00a0/, '') : ''; };
const inseq = t => t.replace(/ (?=[%€]|Md|M€|ans)/g, '\u00a0').replace(/(Md?)€/g, '$1\u00a0€');
function texteBorne(k) {
  const [x, y] = SF.f[k], p = CRIT[k].c.find(z => memeCrit([z[1], z[2]], [x, y])); if (p) return inseq(p[0]); const a = v => versAff(k, v).replace('-', '−') + unite(k);
  return x == null ? `${a(y)} ou moins` : y == null ? `${a(x)} ou plus` : x === y ? a(x) : `de ${versAff(k, x).replace('-', '−')} à ${a(y)}`;
}
function texteCrit(k) { const [a, b, r] = SF.f[k], f = r ? FACE[r][1] : ''; return a == null && b == null ? f : texteBorne(k) + (r ? `, ${f}` : ''); }
const scOpts = (k, plus) => {
  const v = SF.f[k], c = CRIT[k].c, i = v && !v[2] ? c.findIndex(x => memeCrit([x[1], x[2]], v)) : -1, r = v?.[2] && v[0] == null && v[1] == null ? v[2] : '', sel = b => b ? ' selected' : '';
  return `<option value="">Peu importe</option>${c.map((x, j) => `<option value="${j}"${sel(i === j)}>${esc(inseq(x[0]))}</option>`).join('')}<optgroup label="Face à son secteur">${Object.entries(FACE).map(([a, x]) => `<option value="${a}"${sel(r === a)}>${x[0]}</option>`).join('')}</optgroup>${v && i < 0 && !r ? `<option value="x" selected>${esc(texteCrit(k))}</option>` : ''}${plus ? '<option value="r">Régler précisément…</option>' : ''}`;
};
const scSelect = k => `<label class="f${SF.f[k] ? ' mis' : ''}"><span>${CRIT[k].n}</span><select data-scr="${k}" data-k="scr:${k}">${scOpts(k, true)}</select></label>`;
const scNb = n => `${clean(N0.format(n))} action${n > 1 ? 's' : ''}`;

/* ---------- page ---------- */
const RAPIDES = ['cap', 'pe', 'ca', 'b', 'roce', 'div', 'a1'];
const recherches = () => Array.isArray(S.recherches) ? S.recherches : [], filtreDe = r => ({ f: r.f, s: r.s, ms: r.ms, su: r.su, t: r.t, x: r.x }), rechActive = () => scFiltres() ? recherches().find(r => pareil(filtreDe(propreSF(r)), filtreDe(SF))) : null;
function pageScreener() {
  lisSF(); if (!SP) return `<p class="empty" id="scr">${enSP ? 'Chargement des 500 entreprises…' : 'Les chiffres des entreprises ne se chargent pas. Vérifie ta connexion, puis rouvre la page.'}</p>`;
  const actif = Object.keys(MODELES).find(k => scModele(k)), act = rechActive(), nf = Object.keys(SF.f).length, opt = l => l.map(([v, n]) => `<option value="${v}"${+v === SF.t ? ' selected' : ''}>${n}</option>`).join('');
  return `<section class="block scf">${recherches().length ? `<div class="sci mes" role="group" aria-label="Mes recherches"><span class="muted">Mes recherches</span>${recherches().map(r => `<span class="rech${r === act ? ' mis' : ''}"><button data-act="screch" data-v="${esc(r.id)}" data-k="screch:${esc(r.id)}" aria-pressed="${r === act}">${esc(r.nom)}</button><button data-act="scoubli" data-v="${esc(r.id)}" aria-label="Supprimer la recherche ${esc(r.nom)}">${ic('x')}</button></span>`).join('')}</div>` : ''}<div class="sci" role="group" aria-label="Exemples de recherche"><span class="muted">Exemples</span>${Object.entries(MODELES).map(([k, x]) => `<button data-act="scmod" data-v="${k}" data-k="scmod:${k}" aria-pressed="${k === actif}">${x[0]}</button>`).join('')}</div>
    <div class="scg"><label class="f${SF.s.length ? ' mis' : ''}"><span>Secteur</span><select data-scr="s" data-k="scr:s"><option value="">Peu importe</option>${SF.s.length > 1 ? `<option value="x" selected>${SF.s.length} secteurs</option>` : ''}${spInfo.secteurs.map(s => `<option${SF.s.length === 1 && SF.s[0] === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}<option value="r">Plusieurs secteurs ou métiers…</option></select></label>${[...RAPIDES, ...Object.keys(SF.f).filter(k => !RAPIDES.includes(k))].map(scSelect).join('')}</div>
    <div class="scb"><input id="scq" type="search" placeholder="Nom ou code" aria-label="Chercher une entreprise" autocomplete="off" value="${esc(scQ)}" data-k="scq"><button class="btn soft" data-act="scfil" data-k="scfil">${ic('reglettes')}<span>${longCourt('Tous les filtres', 'Filtres')}${scFiltres() ? ` (${scFiltres()})` : ''}</span></button></div>
    ${scFiltres() ? `<ul class="puces">${pucesHTML()}<li class="fin"><button class="raz" data-act="scraz">Tout effacer</button>${act || actif ? '' : `<button class="raz" data-act="scgarde">Enregistrer cette recherche</button>`}</li></ul>` : ''}
    ${nf ? `<div class="scx">${nf > 1 ? `<label>Remplir <select data-scr="t" data-k="scr:t">${opt([[0, 'tous les critères'], [1, 'tous sauf un'], ...(nf > 2 ? [[2, 'tous sauf deux']] : [])])}</select></label>` : ''}<label><input type="checkbox" data-scr="x" data-k="scr:x"${SF.x ? ' checked' : ''}> Garder les actions dont un chiffre manque</label></div>` : ''}</section><section class="block full" id="scr"></section>`;
}
const puce = (v, n, t, tab) => `<li class="puce"><button data-act="${tab ? 'sconglet' : 'scpan'}" data-v="${esc(tab || v)}">${esc(n)}${t ? ` <b>${esc(t)}</b>` : ''}</button><button data-act="scx" data-v="${esc(v)}" aria-label="Retirer le filtre ${esc(n)}">${ic('x')}</button></li>`;
const pucesHTML = () => [...SF.s.map(s => puce('s:' + s, s, '', 'Entreprise')), ...SF.ms.map(s => puce('m:' + s, s, '', 'Entreprise')), SF.su ? puce('su', SUIVI[SF.su], '', 'Entreprise') : '', ...Object.keys(SF.f).map(k => puce(k, CRIT[k].n, texteCrit(k)))].join('');
const COLS = { p: ['Cours', d => `<b>${prixE(d.p)}</b>`], d: ['Comptes au', d => `${MC[+d.d.slice(5, 7) - 1]} ${d.d.slice(0, 4)}`] };
function scCell(d, k) {
  if (COLS[k]) return td(COLS[k][1](d), 'num'); const c = CRIT[k], v = d[k]; if (d.faux[k]) return td('<span class="muted" title="Un élément exceptionnel déforme le bénéfice">faussé</span>', 'num');
  return td(c.f(v), 'num' + (c.signe ? ' ' + (k === 'j' ? clsV(v == null ? null : v * 100) : evolC(v)) : v === Infinity ? ' down' : '') + (typeof v === 'string' ? ' mot' : ''));
}
/* les colonnes de la vue, précédées des critères filtrés ou triés qui n'y sont pas */
const scCols = () => { const l = VUES[SF.v][1]; return [...[SF.k, ...Object.keys(SF.f)].filter((k, i, a) => CRIT[k] && !l.includes(k) && a.indexOf(k) === i), ...l]; };
const DE_TQ = ['m1', 'm3', 'm6', 'ytd', 'a1', 'a3', 'a5', 'rs', 'mm', 'mc', 'cr', 'beta', 'lb', 'pos', 'rsi', 'vol', 'vr', 'vm'];
/* aucun résultat : ce que chaque filtre retiré laisserait passer */
const scBloque = () => Object.keys(SF.f).map(k => [k, scPasse(k).ok.length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 4);
function dessineScr(doux) {
  const box = $('#scr'); if (!box || !SP) return; lisSF(); scVide(); const { l, manque } = scResultat(), cs = scCols(), { moi, sui } = scMoi(), bl = l.length ? [] : scBloque();
  const h = (k, n) => `<th scope="col" class="${k === 'n' ? '' : 'num'}"${SF.k === k ? ` aria-sort="${SF.d > 0 ? 'ascending' : 'descending'}"` : ''}><button data-act="sctri" data-v="${k}" data-k="sctri:${k}">${n}</button></th>`, attend = !TQ.v && cs.some(k => DE_TQ.includes(k));
  pose(box, `<div class="head"><h2>${l.length ? scNb(l.length) : 'Aucune action'}${l.length < 503 ? ' <small class="muted">sur 503</small>' : ''}</h2><div class="scv">${seg('scvue', SF.v, Object.entries(VUES).map(([k, x]) => [k, x[0]]), 'Colonnes')}</div></div>
    ${l.length ? `<div class="tabx sct colle"><table><thead><tr>${h('n', 'Entreprise')}${cs.map(k => h(k, COLS[k]?.[0] || CRIT[k].t || CRIT[k].n)).join('')}</tr></thead><tbody>${l.slice(0, scN).map(d => `<tr class="go" data-act="cote" data-v="${esc(d.t)}"><td><button class="lk" data-act="cote" data-v="${esc(d.t)}">${esc(d.n)}</button><span class="sub">${esc(d.t.split(':')[1])}${moi.has(d.t) ? ', <b class="nv">détenue</b>' : sui.has(d.t) ? ', <b class="nv">suivie</b>' : ''}<span class="scm">, ${esc(d.m)}</span></span>${d.sauf ? `<span class="sub sauf">Manque : ${d.sauf.map(k => esc(CRIT[k].t || CRIT[k].n)).join(', ')}</span>` : ''}</td>${cs.map(k => scCell(d, k)).join('')}</tr>`).join('')}</tbody></table></div>` : `<div class="empty"><p>Aucune entreprise ne remplit tous ces critères.${bl.length ? ' En retirant un filtre :' : ' Élargis ou retire un filtre.'}</p>${bl.length ? `<p class="sci bloc">${bl.map(([k, n]) => `<button data-act="scx" data-v="${k}">Sans ${esc(CRIT[k].n)} : <b>${scNb(n)}</b></button>`).join('')}</p>` : ''}</div>`}
    ${l.length > scN ? `<p class="suite"><button class="btn soft" data-act="scplus">Afficher ${Math.min(100, l.length - scN)} de plus</button></p>` : ''}
    <p class="note">${attend ? '<b>Chargement des performances…</b> ' : ''}${manque ? `${scNb(manque)} de plus ${manque > 1 ? 'ont été écartées' : 'a été écartée'} : un des chiffres filtrés manque ou est faussé. ` : ''}Touche une entreprise pour ouvrir sa fiche, un titre de colonne pour trier. Cours, capitalisation et ratios de prix suivent la bourse. Croissance, marges, rentabilité, dividendes et dette viennent des derniers comptes publiés, relevés le ${dLong(spInfo.maj)}. Un tiret : chiffre absent, ou qui n'a pas de sens pour ce métier, comme la dette d'une banque. «\u00a0Faussé\u00a0» : un élément exceptionnel déforme le bénéfice. C'est un outil de tri, pas un conseil d'achat.</p>`, doux); if (!doux) scMontre('.scv [aria-pressed=true]');
}
/* dans une rangée qui défile, le bouton choisi reste visible */
const scMontre = q => { const n = $(q), z = n?.parentElement.scrollWidth > n?.parentElement.clientWidth ? n.parentElement : n?.closest('.scv, .sci, .scgr'); if (z) z.scrollLeft = n.offsetLeft - z.offsetLeft - (z.clientWidth - n.offsetWidth) / 2; };
async function apresScreener(doux) {
  dessineScr(doux); if (!doux) scMontre('.sci:not(.mes) [aria-pressed=true]'); if (!SP) { if (await chargeSP() && view() === 'screener') { $('#main').pose = null; render(); } else if (!SP && view() === 'screener') { $('#main').pose = null; pose($('#main'), pageScreener()); } }
  Promise.all([chargeTQ(), chargeFiches()]).then(r => { if (r.some(Boolean) && view() === 'screener') { dessineScr(true); if ($('#scn', dlg) && dlg.open) compteScr(); } });
}

/* ---------- curseur double et répartition ---------- */
/* les paliers du curseur, en unités affichées : 2 % des valeurs sont laissées au-delà de chaque bout, qui veut dire « sans limite » */
function paliers(k) {
  return scPal[k] ||= (() => {
    const e = echD(k), v = nombres(k), l = []; if (v.length < 20) return []; const a = quantile(v, .02) / e, b = quantile(v, .98) / e, garde = L => L.filter((x, i) => (L[i + 1] ?? 1e99) > a && (L[i - 1] ?? -1e99) < b);
    if (CRIT[k].pal) return garde(CRIT[k].pal); if (CRIT[k].signe && b > 100) return garde([-90, -75, -60, -50, -40, -30, -25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 150, 200, 300, 500, 1000]);
    if (CRIT[k].log && a > 0) { const n = [1, 1.2, 1.5, 1.8, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8]; for (let p = Math.floor(Math.log10(a)); p <= Math.log10(b) + 1; p++) for (const x of n) { const y = +(x * 10 ** p).toPrecision(6); if (l.length < 2 || l.at(-1) < b) l.push(y); } while (l.length > 2 && l[1] <= a) l.shift(); return l; }
    const br = (b - a) / 36, p = 10 ** Math.floor(Math.log10(br)), s = k === 'da' ? 1 : [1, 2, 5, 10].map(x => x * p).find(x => x >= br); for (let i = Math.floor(a / s); i <= Math.ceil(b / s); i++) l.push(+(i * s).toFixed(6)); return l;
  })();
}
const palier = (k, v, i) => { const l = paliers(k), e = echD(k); return v == null ? i ? l.length - 1 : 0 : l.reduce((m, x, j) => Math.abs(x - v / e) < Math.abs(l[m] - v / e) ? j : m, 0); };
/* une barre par palier : en clair les 503 actions, en couleur celles que gardent les autres filtres */
function barres(k) {
  const l = paliers(k), e = echD(k), n = l.length - 1, tas = L => { const o = Array(n).fill(0); for (const d of L) { const v = scVal(d, k); if (typeof v !== 'number' || !isFinite(v)) continue; let i = 0; while (i < n - 1 && v / e >= l[i + 1]) i++; o[i]++; } return o; };
  const T = tas(scLignes()), R = tas(scPasse(k).ok), mx = Math.max(1, ...T), [a, b] = SF.f[k] || [], H = 46, r = (x, c) => x ? Math.max(1.5, x / mx * H) : 0;
  return `<svg viewBox="0 0 ${n * 10} ${H}" preserveAspectRatio="none" aria-hidden="true">${T.map((x, i) => { const mi = (l[i] + l[i + 1]) / 2 * e, ici = (a == null || mi >= a) && (b == null || mi <= b), y = r(x), z = r(R[i]); return `<rect x="${i * 10 + 1}" y="${(H - y).toFixed(1)}" width="8" height="${y.toFixed(1)}"/>${z ? `<rect class="r${ici ? ' ici' : ''}" x="${i * 10 + 1}" y="${(H - z).toFixed(1)}" width="8" height="${z.toFixed(1)}"/>` : ''}`; }).join('')}</svg>`;
}
const aff1 = (k, v) => CRIT[k].f(v), libP = (k, x) => { const u = unite(k), a = Math.abs(x); return clean((a >= 100 || a % 1 === 0 ? N0 : a < 10 && a * 10 % 1 > 1e-6 ? N2 : N1).format(x)) + u; };
function reglHTML(k) {
  const c = CRIT[k], v = nombres(k), l = paliers(k), n = l.length - 1, [a, b, r] = SF.f[k] || [], q = SF.s.length === 1 && quarts(k, SF.s[0]);
  return `<div class="regl">${c.pet || n < 4 ? '' : `<div class="curs"><div class="bar">${barres(k)}</div><i class="rail"></i>${[a, b].map((x, i) => `<input type="range" min="0" max="${n}" step="1" value="${palier(k, x, i)}" data-scc="${k}:${i}" aria-label="${esc(c.n)}, ${i ? 'maximum' : 'minimum'}" aria-valuetext="${x == null ? 'sans limite' : esc(versAff(k, x) + unite(k))}">`).join('')}</div><p class="bouts"><span>${libP(k, l[0])} et moins</span><span>${libP(k, l[n])} et plus</span></p>`}
    <p class="note">Médiane des 503 actions : <b>${aff1(k, quantile(v, .5))}</b>. La moitié est entre ${aff1(k, quantile(v, .25))} et ${aff1(k, quantile(v, .75))}.${q ? ` Médiane en ${esc(SF.s[0])} : <b>${aff1(k, q[1])}</b>.` : ''}${v.length < 480 ? ` Chiffre connu pour ${v.length} actions.` : ''}</p>
    <div class="versus" role="group" aria-label="Face à son secteur"><span class="muted">Face à son secteur</span>${Object.entries(FACE).map(([x, t]) => `<button data-act="scface" data-v="${k}:${x}" aria-pressed="${r === x}">${t[0]}</button>`).join('')}</div></div>`;
}

/* ---------- tous les filtres, ou un seul ---------- */
const scLigne = (k, un) => {
  const c = CRIT[k], v = SF.f[k] || [], ouv = un || scOuverts.has(k), ch = (i, n) => `<label class="scm1"><span>${n}</span><input data-scm="${k}:${i}" inputmode="${c.neg ? 'text' : 'decimal'}" autocomplete="off" value="${versAff(k, v[i])}" aria-label="${esc(c.n)}, ${i ? 'maximum' : 'minimum'}${c.u ? ` en ${c.u}` : ''}"></label>`;
  return `<div class="scl${SF.f[k] ? ' mis' : ''}${ouv ? ' ouv' : ''}" data-crit="${k}"><div class="nom">${un ? '' : `<button data-act="scouvre" data-v="${k}" aria-expanded="${ouv}"><b>${c.n}</b>${ic('reglettes')}</button>`}<span class="sub">${c.s}${c.u ? `, en ${c.u.replace('Md€', 'milliards d’euros').replace('M€', 'millions d’euros').replace('pt', 'points')}` : ''}</span></div><select data-scr="${k}" aria-label="${esc(c.n)}">${scOpts(k)}</select>${ch(0, 'de')}${ch(1, 'à')}${ouv ? reglHTML(k) : ''}</div>`;
};
const scPied = `<div class="df stick"><button class="btn soft" data-act="scraz">Tout effacer</button><button class="btn main" data-act="close" id="scvoir"></button></div>`;
function openPanneau(k) { if (!SP) return; open(`${head(CRIT[k].n, '<p class="muted" id="scn"></p>')}<div class="db scd seul">${scLigne(k, true)}<div class="df stick"><button class="btn soft" data-act="scfil">Tous les filtres</button><button class="btn main" data-act="close" id="scvoir"></button></div></div>`); compteScr(); }
function openFiltres(tab) {
  if (!SP) return; if (typeof tab === 'string' && tab) scOnglet = tab; else if (scOnglet === 'Choisis' && !Object.keys(SF.f).length) scOnglet = 'Entreprise';
  open(`${head('Tous les filtres', '<p class="muted" id="scn"></p>')}<div class="db scd"><div class="scht"><input id="sccherche" type="search" placeholder="Chercher un critère : marge, dette, RSI…" aria-label="Chercher un critère" autocomplete="off"><div class="scgr" role="group" aria-label="Familles de critères"></div></div><div id="scliste"></div>${scPied}</div>`, true); dessineOnglet(); compteScr();
}
const ongletsHTML = () => [...(Object.keys(SF.f).length ? ['Choisis'] : []), ...GROUPES].map(g => { const n = g === 'Choisis' ? Object.keys(SF.f).length : Object.keys(SF.f).filter(k => CRIT[k].g === g).length + (g === 'Entreprise' ? (SF.s.length ? 1 : 0) + (SF.ms.length ? 1 : 0) + (SF.su ? 1 : 0) : 0); return `<button data-act="sconglet" data-v="${esc(g)}" aria-pressed="${g === scOnglet}">${g}${n ? ` <b>${n}</b>` : ''}</button>`; }).join('');
const caseHTML = (nom, v, on) => `<label><input type="checkbox" ${nom} value="${esc(v)}"${on ? ' checked' : ''}><span>${esc(v)}</span></label>`;
const metiersHTML = () => { const S2 = spInfo.secteurs.map((s, i) => [s, i]).filter(([s, i]) => SF.s.length ? SF.s.includes(s) : SF.ms.some(m => spInfo.metiers.some(x => x[0] === m && x[1] === i))); return S2.length ? S2.map(([s, i]) => `<p class="sub">${esc(s)}</p><div class="types">${spInfo.metiers.filter(m => m[1] === i).map(m => caseHTML('data-scmt', m[0], SF.ms.includes(m[0]))).join('')}</div>`).join('') : '<p class="note">Choisis d’abord un secteur : ses métiers apparaissent ici.</p>'; };
const entrepriseHTML = () => `<h3>Secteurs</h3><div class="types">${spInfo.secteurs.map(s => caseHTML('data-scs', s, SF.s.includes(s))).join('')}</div><h3>Métiers</h3><div id="scmet">${metiersHTML()}</div><h3>Dans mon site</h3><label class="f"><span>Montrer</span><select data-scr="su"><option value="">Toutes les actions</option>${Object.entries(SUIVI).map(([k, n]) => `<option value="${k}"${SF.su === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label><h3>Taille et prix</h3>`;
function dessineOnglet() {
  const z = $('#scliste', dlg); if (!z) return; const q = norme($('#sccherche', dlg).value), g = scOnglet, ks = Object.keys(CRIT).filter(k => q ? [CRIT[k].n, CRIT[k].t || '', CRIT[k].s, CRIT[k].g].some(x => norme(x).includes(q)) : g === 'Choisis' ? SF.f[k] : CRIT[k].g === g);
  $('.scgr', dlg).innerHTML = ongletsHTML(); $('.scgr', dlg).hidden = !!q; z.innerHTML = (!q && g === 'Entreprise' ? entrepriseHTML() : '') + (ks.map(k => scLigne(k)).join('') || `<p class="empty">Aucun critère ne correspond à cette recherche.</p>`); scMontre('.scgr [aria-pressed=true]');
}
function compteScr() { const n = scResultat().l.length, a = $('#scn', dlg), b = $('#scvoir', dlg); if (a) a.textContent = `${n ? scNb(n) : 'Aucune action'} sur 503`; if (b) b.textContent = n ? `Voir ${n > 1 ? `les ${scNb(n)}` : "l'action"}` : 'Fermer'; }
/* la ligne d'un critère suit sans être recréée : le curseur que l'on tient ne bouge pas de la main */
function majLigne(k, qui) {
  const l = $(`[data-crit="${k}"]`, dlg), v = SF.f[k] || []; if (!l) return; l.classList.toggle('mis', !!SF.f[k]); const s = $('select', l); if (qui !== s) s.innerHTML = scOpts(k);
  for (const i of [0, 1]) { const n = $(`[data-scm="${k}:${i}"]`, l), c = $(`[data-scc="${k}:${i}"]`, l); if (n !== qui) n.value = versAff(k, v[i]); if (c) { if (c !== qui) c.value = palier(k, v[i], i); c.setAttribute('aria-valuetext', v[i] == null ? 'sans limite' : versAff(k, v[i]) + unite(k)); } }
  const b = $('.bar', l); if (b) b.innerHTML = barres(k); for (const x of $$('[data-act=scface]', l)) x.setAttribute('aria-pressed', x.dataset.v === `${k}:${v[2]}`);
  if (SF.f[k] && qui === s && !l.classList.contains('ouv')) ouvreLigne(k, true);
}
function ouvreLigne(k, on) {
  const l = $(`[data-crit="${k}"]`, dlg); if (!l) return; scOuverts[on ? 'add' : 'delete'](k); l.classList.toggle('ouv', on); $('.regl', l)?.remove(); if (on) l.insertAdjacentHTML('beforeend', reglHTML(k)); $('[aria-expanded]', l)?.setAttribute('aria-expanded', on);
}
function changeScr(k, qui) {
  scN = 50; gardeSF(); const d = $('#scn', dlg) && dlg.open; if (d) { compteScr(); if (k) majLigne(k, qui); for (const l of $$('.scl.ouv', dlg)) if (l.dataset.crit !== k) { const b = $('.bar', l); if (b) b.innerHTML = barres(l.dataset.crit); } const g = $('.scgr', dlg); if (g) { const x = g.scrollLeft; g.innerHTML = ongletsHTML(); g.scrollLeft = x; } }
  if (view() !== 'screener') return; const page = () => { const m = $('#main'), y = scrollY; m.pose = null; render(); scrollTo(0, y); };
  clearTimeout(scAtt.page); if (d && qui) scAtt.page = setTimeout(page, 200); else page();
}
const scMet = (k, a, b, r) => { if (a == null && b == null && !r) delete SF.f[k]; else SF.f[k] = r ? [a ?? null, b ?? null, r] : [a ?? null, b ?? null]; };
const scModele = k => { const f = MODELES[k][1], c = Object.keys(f); return !SF.s.length && !SF.ms.length && !SF.su && !SF.t && Object.keys(SF.f).length === c.length && c.every(x => SF.f[x] && memeCrit(f[x], SF.f[x])); };
/* enregistrer : le nom proposé dit ce que fait la recherche */
function openGarde() {
  const p = [...SF.s, ...SF.ms, ...(SF.su ? [SUIVI[SF.su]] : []), ...Object.keys(SF.f).map(k => `${CRIT[k].t || CRIT[k].n} ${texteCrit(k)}`)].slice(0, 2).join(', ').slice(0, 60);
  open(`${head('Enregistrer cette recherche', '<p class="muted">Tu la retrouveras en haut du screener, sur tous tes appareils reliés.</p>')}<form class="db" data-form="scgarde"><label class="f"><span>Nom</span><input name="nom" maxlength="60" required autocomplete="off" value="${esc(p)}"></label><div class="df"><button type="button" class="btn soft" data-act="close">Annuler</button><button class="btn main">Enregistrer</button></div></form>`); $('[name=nom]', dlg).select();
}
function formGarde(f) {
  const nom = f.elements.nom.value.trim(); if (!nom) return; dlg.close(); const r = { id: 'r' + Date.now().toString(36), nom, ...clone(SF) };
  commit(() => { const l = recherches().filter(x => norme(x.nom) !== norme(nom)); S.recherches = [...l, r]; }, `Recherche « ${nom} » enregistrée`);
}
const ACT_SCR = {
  scfil: () => openFiltres(), sconglet: g => { if ($('#scliste', dlg) && dlg.open) { scOnglet = g; $('#sccherche', dlg).value = ''; dessineOnglet(); dlg.scrollTop = 0; } else openFiltres(g); }, scpan: k => openPanneau(k), scouvre: k => ouvreLigne(k, !scOuverts.has(k)),
  scface: v => { const [k, r] = v.split(':'), [a, b, x] = SF.f[k] || []; scMet(k, a, b, x === r ? '' : r); changeScr(k); },
  scraz: () => { SF = { ...SF, f: {}, s: [], ms: [], su: '', t: 0 }; scQ = ''; scOuverts.clear(); changeScr(); if ($('#scliste', dlg) && dlg.open) dessineOnglet(); },
  scx: v => { if (v === 'su') SF.su = ''; else if (v.startsWith('s:')) SF.s = SF.s.filter(s => s !== v.slice(2)); else if (v.startsWith('m:')) SF.ms = SF.ms.filter(s => s !== v.slice(2)); else { delete SF.f[v]; scOuverts.delete(v); } if (Object.keys(SF.f).length <= SF.t) SF.t = 0; changeScr(); },
  scvue: v => { SF.v = v; gardeSF(); dessineScr(); $(`[data-k="scvue:${v}"]`)?.focus({ preventScroll: true }); }, scplus: () => { scN += 100; dessineScr(); },
  sctri: k => { SF.d = SF.k === k ? -SF.d : k === 'n' || CRIT[k]?.bas ? 1 : -1; SF.k = k; gardeSF(); dessineScr(); $(`[data-k="sctri:${k}"]`)?.focus({ preventScroll: true }); },
  scmod: k => { if (scModele(k)) return ACT_SCR.scraz(); const [, f, tri, d, v] = MODELES[k]; SF = { ...SF0(), f: clone(f), k: tri, d, v }; scQ = ''; changeScr(); },
  scgarde: openGarde, screch: id => { const r = recherches().find(x => x.id === id); if (!r) return; if (rechActive() === r) return ACT_SCR.scraz(); SF = propreSF(r); scQ = ''; changeScr(); },
  scoubli: id => { const r = recherches().find(x => x.id === id); if (r) commit(() => { S.recherches = recherches().filter(x => x.id !== id); }, `Recherche « ${r.nom} » supprimée`); },
  lister: openLister
};
document.addEventListener('change', e => {
  const n = e.target, k = n.dataset?.scr;
  if (n.dataset?.scs != null) { SF.s = $$('[data-scs]:checked', dlg).map(x => x.value); if (SF.s.length) SF.ms = SF.ms.filter(m => SF.s.includes(spInfo.secteurs[spInfo.metiers.find(x => x[0] === m)?.[1]])); $('#scmet', dlg).innerHTML = metiersHTML(); return changeScr(); }
  if (n.dataset?.scmt != null) { SF.ms = $$('[data-scmt]:checked', dlg).map(x => x.value); return changeScr(); }
  if (n.dataset?.scc != null) { clearTimeout(scAtt.page); return changeScr(); }
  if (!k || n.value === 'x' && k !== 'x') return; if (k === 'x') { SF.x = n.checked ? 1 : 0; return changeScr(); } if (k === 't') { SF.t = +n.value; return changeScr(); } if (k === 'su') { SF.su = n.value; return changeScr(); }
  if (n.value === 'r') { const v = SF.f[k]; if (k === 's') { openFiltres('Entreprise'); n.value = SF.s.length > 1 ? 'x' : SF.s[0] || ''; } else { openPanneau(k); n.innerHTML = scOpts(k, true); } return; }
  if (k === 's') { SF.s = n.value ? [n.value] : []; SF.ms = []; return changeScr(); }
  if (FACE[n.value]) scMet(k, null, null, n.value); else { const c = n.value === '' ? [] : CRIT[k].c[+n.value]; scMet(k, c[1], c[2]); } changeScr(k, dlg.contains(n) ? n : null);
});
document.addEventListener('input', e => {
  const n = e.target; if (n.id === 'scq') { scQ = n.value; scN = 50; clearTimeout(scT); scT = setTimeout(() => dessineScr(), 120); return; } if (n.id === 'sccherche') { clearTimeout(scT); scT = setTimeout(dessineOnglet, 100); return; }
  if (n.dataset?.scc != null) {
    const [k, i] = n.dataset.scc.split(':'), l = paliers(k), z = l.length - 1, o = $(`[data-scc="${k}:${1 - i}"]`, dlg), e2 = echD(k); /* les deux poignées ne se croisent pas */
    if (+i ? +n.value <= +o.value : +n.value >= +o.value) n.value = +i ? Math.min(z, +o.value + 1) : Math.max(0, +o.value - 1); n.style.zIndex = 3; o.style.zIndex = 2;
    const lim = j => { const v = +(+i === j ? n : o).value; return +i === j ? v === (j ? z : 0) ? null : +(l[v] * e2).toPrecision(12) : SF.f[k]?.[j]; }; scMet(k, lim(0), lim(1), SF.f[k]?.[2]); return changeScr(k, n);
  }
  if (n.dataset?.scm == null) return; const [k] = n.dataset.scm.split(':');
  /* une attente par critère : passer vite d'une case à l'autre ne perd rien */
  clearTimeout(scAtt[k]); scAtt[k] = setTimeout(() => { const [a, b] = [0, 1].map(i => versVal(k, $(`[data-scm="${k}:${i}"]`, dlg)?.value)); if (!$('#scn', dlg)) return; scMet(k, a, b, SF.f[k]?.[2]); changeScr(k, n); }, 250);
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
  open(`${head(`Ajouter ${esc(nomListe(t))}`, '<p class="muted">Elle apparaîtra dans ta Watchlist, et ses points seront ' + (FI.a?.[t] ? 'relus chaque samedi' : 'écrits à la relecture du samedi') + '.</p>')}<form class="db" data-form="lister" data-v="${esc(t)}"><div class="grid"><label class="f f6"><span>Liste</span><select name="w">${S.watch.map((w, j) => `<option value="${j}"${i === j ? ' selected' : ''}>${esc(w.name)}</option>`).join('')}</select></label><div class="f f6" id="lsec">${listesHTML(i, secteurListe(t))}</div></div><div class="df"><button type="button" class="btn soft" data-act="cote" data-v="${esc(t)}">Retour à la fiche</button><button class="btn main">Ajouter</button></div></form>`);
  $('[name=w]', dlg).onchange = e => { $('#lsec', dlg).innerHTML = listesHTML(+e.target.value, secteurListe(t)); };
}
function formLister(f) {
  const t = f.dataset.v, w = S.watch[+f.elements.w.value], s = f.elements.g?.value || '', n = nomListe(t); dlg.close(); if (w.groups.some(g => g.items.some(x => trouve(x) === t))) return toast(`${n} est déjà dans la liste.`);
  commit(() => { let g = w.groups.find(x => (x.sector || '') === s); if (!g) w.groups.push(g = { sector: s, items: [] }); g.items.push(n); }, `${n} ajouté à ${w.name}`);
}
