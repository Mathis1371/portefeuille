'use strict';
/* ---------- cotations : nom, variation du jour, plus haut d'un an ---------- */
const KEY_M = 'portefeuille.cours';
let M = {}; try { M = JSON.parse(localStorage.getItem(KEY_M)) || {}; } catch (e) { }
const saveM = () => { try { localStorage.setItem(KEY_M, JSON.stringify(M)); } catch (e) { } };
const NOMS = {
  'EPA:AI': 'Air Liquide', 'EPA:ML': 'Michelin', 'EPA:MC': 'LVMH', 'EPA:RMS': 'Hermès', 'EPA:SGO': 'Saint-Gobain', 'EPA:OR': "L'Oréal", 'EPA:GTT': 'GTT', 'EPA:ADP': 'Aéroports de Paris', 'EPA:GLE': 'Société Générale', 'EPA:ACA': 'Crédit Agricole', 'EPA:TFI': 'TF1', 'EPA:MMT': 'M6', 'EPA:BB': 'Bic',
  'ETR:MUV2': 'Munich Re', 'ETR:BMW': 'BMW', 'ETR:VOW3': 'Volkswagen', 'BME:ITX': 'Inditex', 'BME:BBVA': 'BBVA', 'NASDAQ:GOOGL': 'Google', 'NASDAQ:GOOG': 'Alphabet (classe C)', 'NASDAQ:MDLZ': 'Mondelez', 'NASDAQ:MSTR': 'Strategy', 'NYSE:TSM': 'TSMC', 'NYSE:XOM': 'ExxonMobil', 'NYSE:IBM': 'IBM', 'NYSE:ABBV': 'AbbVie', 'SWX:NESN': 'Nestlé',
  'EPA:CDI': 'Christian Dior', 'BIT:G': 'Generali', 'ETR:ENR': 'Siemens Energy', 'ETR:SHL': 'Siemens Healthineers', 'ETR:MRK': 'Merck KGaA', 'ETR:DB1': 'Deutsche Börse', 'ETR:EOAN': 'E.ON', 'ETR:RWE': 'RWE', 'ETR:P911': 'Porsche', 'BME:CABK': 'CaixaBank', 'BME:ELE': 'Endesa', 'EBR:ARGX': 'argenx', 'HEL:NOKIA': 'Nokia', 'CPH:DSV': 'DSV', 'NYSE:EQNR': 'Equinor',
  'STO:INVE-B': 'Investor AB', 'STO:ATCO-A': 'Atlas Copco', 'STO:VOLV-B': 'Volvo (camions)', 'STO:NDA-SE': 'Nordea', 'SWX:RO': 'Roche', 'SWX:NOVN': 'Novartis', 'SWX:ABBN': 'ABB', 'SWX:UBSG': 'UBS', 'SWX:ZURN': 'Zurich Insurance', 'SWX:CFR': 'Richemont', 'SWX:LONN': 'Lonza', 'SWX:SREN': 'Swiss Re', 'SWX:GALD': 'Galderma', 'SWX:HOLN': 'Holcim',
  'LON:SHEL': 'Shell', 'LON:AZN': 'AstraZeneca', 'LON:HSBA': 'HSBC', 'LON:RR': 'Rolls-Royce', 'LON:RIO': 'Rio Tinto', 'LON:BATS': 'British American Tobacco', 'LON:BP': 'BP', 'LON:GSK': 'GSK', 'LON:NG': 'National Grid', 'LON:BA': 'BAE Systems', 'LON:REL': 'RELX', 'LON:BARC': 'Barclays', 'LON:LLOY': 'Lloyds', 'LON:LSEG': 'London Stock Exchange', 'LON:CPG': 'Compass', 'LON:NWG': 'NatWest', 'LON:DGE': 'Diageo', 'LON:GLEN': 'Glencore', 'LON:STAN': 'Standard Chartered', 'LON:CCEP': 'Coca-Cola Europacific',
  'EPA:CL2': 'Amundi Leveraged MSCI USA x2', 'EPA:ESE': 'SP500 BNP', 'EPA:ETZ': 'STOXX Europe 600 BNP'
};
const SURNOMS = { excelixis: 'NASDAQ:EXEL', monolithicps: 'NASDAQ:MPWR', adp: 'NASDAQ:ADP', alphabet: 'NASDAQ:GOOGL', facebook: 'NASDAQ:META', totalenergies: 'EPA:TTE', total: 'EPA:TTE' };
const nomCote = t => NOMS[t] || (M[t]?.n || t).replace(/\s*\((amsterdam|publ)\)/i, '').replace(/\s+-\s+ADR$/i, '').replace(/ (common stock|ordinary shares|ord shs)$/i, '').replace(/ class [A-C]$/i, '').replace(/,? (inc|corp|corporation|sa|se|nv|n\.v\.|plc|ltd|ag|spa|s\.p\.a\.|sca|co|ab|a\/s|holdings?)\.?(?= |$)/gi, '').trim() || t;
const norme = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, '').replace(/\b(inc|corp|sa|se|nv|plc|ltd|ab)\b/g, '').replace(/[^a-z0-9]/g, '');
const cotes = () => Object.keys(M).filter(t => !/^(CURRENCY|INDEX|CRYPTO)/.test(t));
let noms = null; /* noms simplifiés, refaits quand la feuille est relue */
/* un nom tapé (« LVMH », « Total Energies », « AAPL ») vers son code */
function trouve(s, strict) {
  if (!s || !s.trim()) return null; if (!strict && norme(s) === 'adp') return SURNOMS.adp; const c = code(s); if (M[c]) return c;
  const n = norme(s); if (n.length < 2) return null; if (SURNOMS[n] && M[SURNOMS[n]]) return SURNOMS[n];
  const l = noms ||= cotes().map(t => [t, norme(nomCote(t))]); return (l.find(([, x]) => x === n) || (!strict && n.length > 3 && l.find(([, x]) => x.startsWith(n))) || [null])[0];
}
/* tout s'affiche en euros : combien d'unités de la devise de cotation pour 1 euro */
const PLACE = { SWX: ['CHF'], STO: ['SEK'], TYO: ['JPY'], LON: ['GBP', 100], CPH: ['DKK'], 'LON:CPG': ['USD'] }, place = t => PLACE[t] || PLACE[t.split(':')[0]];
const taux = t => { if (t.startsWith('CRYPTO:') || EU.test(t)) return 1; if (US.test(t)) return S.fx.p; const [d, k = 1] = place(t) || [], x = M['CURRENCY:EUR' + d]; return x ? x.p * k : null; };
const enEUR = (v, t) => { const x = taux(t); return v > 0 && x > 0 ? v / x : null; };
const coursEUR = t => enEUR(M[t]?.p, t);
const cle = i => A(i).type === 'Crypto' ? 'CRYPTO:' + A(i).ticker : (A(i).ticker || '').toUpperCase();
const nomCle = t => { const i = Object.keys(S.assets).find(k => cle(k) === t); return i ? A(i).name : nomCote(t); };
const dujour = m => !!m?.t && new Date(m.t).toDateString() === new Date().toDateString();
const varPct = c => c == null ? '–' : pctS(c / 100);
/* gain du jour : seulement les titres cotés aujourd'hui ; les cryptos sont sur 24 heures */
function jour(F, b) {
  let g = 0, v = 0, n = 0; for (const p of held(b)) { const m = M[cle(p.asset)]; if (!F.includes(p.acc) || !dujour(m) || m.c == null) continue; g += p.value - p.value / (1 + m.c / 100); v += p.value; n++; }
  return n ? { g, v, n } : null;
}
const tdJour = p => { const m = M[cle(p.asset)]; return td(m?.c == null ? '<span class="muted">·</span>' : `<span title="${A(p.asset).type === 'Crypto' ? 'Sur 24 heures' : 'Séance du ' + dShort(m.t)}" class="${dujour(m) ? clsV(m.c) : 'muted'}">${varPct(m.c)}</span>`, 'num opt'); };

/* ---------- alertes de prix ---------- */
const atteinte = a => { const p = a.e ? coursEUR(a.t) : M[a.t]?.p; return p != null && (a.d === 'bas' ? p <= a.p : p >= a.p); };
/* les premières alertes étaient dans la devise de cotation : passage en euros, une seule fois */
const alertesEnEuros = () => { for (const a of S.alerts || []) if (!a.e) { const x = enEUR(a.p, a.t); if (x) { a.p = +x.toFixed(x >= 10 ? 2 : 6); a.e = 1; } } };
const alertesDe = t => (S.alerts || []).filter(a => a.t === t);
function openAlerte(t) {
  const v = d => inp(alertesDe(t).find(a => a.d === d)?.p);
  open(`${head(`Alerte sur ${esc(nomCle(t))}`, `<p class="muted">Cours actuel : ${prixE(coursEUR(t))}</p>`)}<form class="db" data-form="alerte" data-v="${esc(t)}"><div class="grid"><label class="f"><span>S'il descend à (€)</span><input name="bas" inputmode="decimal" autocomplete="off" value="${v('bas')}"></label><label class="f"><span>S'il monte à (€)</span><input name="haut" inputmode="decimal" autocomplete="off" value="${v('haut')}"></label></div><p class="note" style="margin-top:12px">L'alerte s'affiche dans « À suivre », sur la vue d'ensemble, quand le site est ouvert. Laisse vide pour la retirer.</p><p class="err" role="alert" hidden></p><div class="df"><button type="button" class="btn soft" data-act="close">Annuler</button><button class="btn main">Enregistrer</button></div></form>`);
}
function formAlerte(f) {
  const t = f.dataset.v, l = []; for (const d of ['bas', 'haut']) { const s = f.elements[d].value.trim(); if (!s) continue; const p = parse(s); if (!(p > 0)) return ferr(f, 'Indique un prix supérieur à 0.'); l.push({ t, d, p, e: 1 }); }
  dlg.close(); commit(() => { S.alerts = (S.alerts || []).filter(a => a.t !== t).concat(l); }, l.length ? 'Alerte enregistrée' : 'Alerte retirée');
}

/* ---------- « À suivre » sur la vue d'ensemble ---------- */
function suivre7(F, b) {
  const l = [], add = (h, act, v, lib) => l.push(`<li><span>${h.replace(/\.\.$/, '.').replace(/(\d(?:er)?) (?=(?:janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)\b)/g, '$1\u00a0')}</span>${act ? `<button class="btn soft" data-act="${act}" data-v="${esc(v)}">${lib}</button>` : v ? `<a class="btn soft" href="#${v}">${lib}</a>` : ''}</li>`);
  if (souci) add(esc(souci), '', 'reglages', 'Réglages');
  if (!storageOK) add("<b>Le navigateur n'enregistre plus tes changements.</b> Télécharge une sauvegarde avant de fermer la page.", 'backup', '', 'Télécharger');
  for (const a of S.alerts || []) if (atteinte(a)) add(`<b>${esc(nomCle(a.t))}</b> est à ${prixE(coursEUR(a.t))}, ${a.d === 'bas' ? 'sous' : 'au-dessus de'} ton alerte à ${prixE(a.e ? a.p : enEUR(a.p, a.t))}.`, 'alerte', a.t, 'Modifier');
  for (const p of held(b).filter(p => F.includes(p.acc))) { const m = M[cle(p.asset)]; if (dujour(m) && Math.abs(m.c) >= 4) add(`<b>${esc(A(p.asset).name)}</b> : <b class="${cls(m.c)}">${varPct(m.c)}</b> ${A(p.asset).type === 'Crypto' ? 'sur 24 heures' : "aujourd'hui"}.`, 'asset', `${p.acc}|${p.asset}`, 'Voir'); }
  const t = today(), lim = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
  for (const d of dividendes(F)) if (!d.op && d.pay > t && d.pay <= lim) add(`Dividende <b>${esc(A(d.asset).name)}</b> le ${dShort(d.pay)}, environ ${eur(d.net)} net.`, '', 'dividendes', 'Voir');
  const ver = S.ops.filter(o => o.auto && F.includes(o.acc)).length; if (ver) add(`${ver} dividende${ver > 1 ? 's' : ''} ajouté${ver > 1 ? 's' : ''} automatiquement, montant à vérifier.`, '', 'dividendes', 'Vérifier');
  { const r = ligneRes(F); if (r) add(r, 'resultats', '', 'Voir'); }
  for (const x of nouvelles(F, b)) add(x.h, x.act, x.v, 'Voir');
  if (F.includes('PEA')) { const e = goalSets(F, b).flatMap(g => g.r.map(([, n, v, o]) => ({ n, g: g.n, v, o, d: v - o }))).filter(x => Math.abs(x.d) >= .05).sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0]; if (e) add(`<b>${esc(e.n)}</b> (${esc(e.g)}) : ${pct(e.v)} pour un objectif de ${pct(e.o)}.`, 'goals', '', 'Modifier'); }
  if (lie.cle && lie.etat && lie.etat !== 'reseau') add('<b>La synchronisation est arrêtée.</b> Tes changements restent sur cet appareil.', '', 'reglages', 'Réparer');
  if ((S.settings.unsaved || 0) >= 5 && !auto.h && !lie.cle) add(`${S.settings.unsaved} modifications sans sauvegarde.`, 'backup', '', 'Télécharger');
  return l.length ? `<section class="block suivre"><div class="head"><h2>À suivre</h2></div><ul>${l.slice(0, 7).join('')}</ul></section>` : '';
}

/* ---------- ventes et revenus par année, hors PEA ---------- */
function bilan(F) {
  const R = []; for (const a of F.filter(a => a !== 'PEA')) {
    const ops = sorted().filter(o => o.acc === a), ys = [...new Set(ops.map(o => o.date.slice(0, 4)))].sort(); let z = { real: 0, div: 0, int: 0 };
    for (const y of ys) { const c = book(ops.filter(o => o.date.slice(0, 4) <= y)).acc[a], v = ops.filter(o => o.type === 'vente' && o.date.startsWith(y)).reduce((s, o) => s + cashOf(o), 0), r = { a, y, v, real: c.real - z.real, div: c.div - z.div, int: c.int - z.int }; z = c; if (r.v || r.div || r.int) R.push(r); }
  }
  if (!R.length) return ''; R.sort((p, q) => p.y < q.y ? 1 : p.y > q.y ? -1 : 0);
  return repli('ventes', 'Ventes et revenus par année', `<p class="note">CTO et cryptos, pour préparer ta déclaration. À comparer aux documents fiscaux de ton courtier, qui font foi. Pour les cryptos, la plus-value imposable se calcule autrement.</p><div class="sheet"><table><thead><tr>${th('Année')}${th('Compte', 'opt')}${th(longCourt('Montant des ventes', 'Ventes'), 'num')}${th('Gain des ventes', 'num opt')}${th(longCourt('Dividendes reçus', 'Dividendes'), 'num')}${th('Intérêts', 'num opt')}</tr></thead><tbody>${R.map(r => div([td(`<b>${r.y}</b><span class="sub mob">${ACC[r.a]}</span>`), td(tag(r.a), 'opt'), td(`${eur(r.v)}<span class="sub mob ${cls(r.real)}">${eurS(r.real)}</span>`, 'num'), td(eurS(r.real), 'num opt ' + cls(r.real)), td(`${eur(r.div)}${r.int ? `<span class="sub mob">intérêts : ${eur(r.int)}</span>` : ''}`, 'num'), td(eur(r.int), 'num opt')])).join('')}</tbody></table></div>`, !petit());
}

/* ---------- fiche d'un nouvel actif remplie à partir de son nom ---------- */
const SECT = {
  Technologie: 'CAP DSY STMPA STMMI SOI SOP ATO OVH WLN VU EXENS LSS NRO ASML ASM BESI ADYEN PRX SAP IFX NVDA AAPL MSFT GOOGL GOOG META AVGO AMD CSCO INTC QCOM TXN INTU AMAT MU LRCX KLAC ADI PANW CRWD PLTR MRVL ARM DDOG ZS TEAM WDAY ADSK SNPS CDNS SMCI APP NXPI NBIS IREN ORCL CRM NOW IBM ACN SHOP SNOW NET TSM ANET IONQ TTD QLYS VEEV MPWR INFY CHKP FTNT ADBE MSTR BIDU',
  Santé: 'EL ERF SAN BIM GBT IPN VIRP VLA DIM LNA PHIA BAYN UCB AMGN ISRG GILD VRTX REGN MRNA LLY UNH JNJ ABBV MRK PFE TMO ABT DHR BMY HIMS ZTS EXEL MEDP NVO',
  Finance: 'CS BNP ACA GLE AMUN COFA RF SCR MF TKO LTA AYV INGA ALV MUV2 DBK ISP UCG BBVA KBC PYPL COIN HOOD SOFI BRK.B JPM MA V BAC WFC GS MS C AXP BLK SPGI MCO NU MSCI SEIC',
  Luxe: 'MC RMS KER ITP RACE', Automobile: 'ML RNO STLAP FRVIA FR OPM BMW VOW3 MBG TSLA RIVN LCID F GM', Energie: 'TTE ENGI VIE RUI TE GTT ENI ENEL IBE XOM CVX NEE GEV OKLO',
  'Aérospatial/Défense': 'AIR SAF HO AM EXA RHM BA LMT RTX RKLB ASTS', Immobilier: 'URW COV GFC ICAD LI MERY NXI ALTA ARG KOF O',
  Consommation: 'OR BN CA RI RCO SK BB BVI EDEN AC SW TRI FDJU FNAC UNA HEIA AD ADS ITX ABI NESN EVO AMZN COST PEP SBUX MNST MDLZ LULU MELI PDD JD PG KO HD MCD NKE LOW TGT WMT PM MO CMG BABA ABNB BKNG MAR',
  Industrie: 'AI ALO MT EN FGR LR SGO SU DG AKE ELIS ERA NK NEX RXL SPIE VK VCT VRLA GET STF IDL SIE BAS DHL HON GE CAT DE UPS LIN VRT'
};
/* mêmes secteurs, pour les codes dont les lettres servent à une autre société ailleurs */
const SECT2 = {
  Télécoms: 'ETR:DTE EPA:ORA', Technologie: 'HEL:NOKIA NYSE:SPOT', Santé: 'EBR:ARGX ETR:MRK ETR:SHL LON:AZN LON:GSK SWX:RO SWX:NOVN SWX:LONN SWX:GALD',
  Finance: 'BME:SAN STO:INVE-B BME:CABK BIT:G ETR:DB1 STO:NDA-SE LON:HSBA LON:BARC LON:LLOY LON:LSEG LON:NWG LON:STAN SWX:UBSG SWX:ZURN SWX:SREN', Luxe: 'EPA:CDI SWX:CFR', Automobile: 'ETR:P911',
  Energie: 'ETR:ENR ETR:EOAN ETR:RWE LON:SHEL LON:BP LON:NG NYSE:EQNR BME:ELE', 'Aérospatial/Défense': 'LON:RR LON:BA',
  Consommation: 'LON:BATS LON:CPG LON:DGE LON:CCEP', Industrie: 'STO:ATCO-A STO:VOLV-B LON:RIO LON:REL LON:GLEN SWX:ABBN SWX:HOLN CPH:DSV'
};
function ficheDe(t) {
  const n = M[t]?.n || '', etf = !SP?.[t] && /\bET[FC]\b|Trust/i.test(n), sym = t.split(':')[1];
  const zone = etf ? (/world|monde/i.test(n) ? 'Monde' : /S&P|USA|US Tech|Nasdaq|Russell|Total Stock/i.test(n) ? 'USA' : /Em |Emerg|Asie|Inde|Chine|Japon/i.test(n) ? 'Asie' : /Euro|CAC/i.test(n) ? 'Europe' : '') : US.test(t) ? 'USA' : /^(TYO)/.test(t) ? 'Asie' : 'Europe';
  const US_AILLEURS = { 'NYSE:NVO': 'Europe', 'NASDAQ:ASML': 'Europe', 'NASDAQ:ARM': 'Europe', 'NYSE:SPOT': 'Europe', 'NYSE:EQNR': 'Europe', 'NYSE:RACE': 'Europe', 'NASDAQ:NXPI': 'Europe', 'NASDAQ:NBIS': 'Europe', 'NYSE:TSM': 'Asie', 'NYSE:BABA': 'Asie', 'NASDAQ:JD': 'Asie', 'NASDAQ:PDD': 'Asie', 'NASDAQ:BIDU': 'Asie', 'NYSE:SE': 'Asie', 'NASDAQ:GRAB': 'Asie', 'NYSE:INFY': 'Asie', 'NASDAQ:MELI': 'Amérique latine', 'NYSE:NU': 'Amérique latine' };
  return { ticker: t, cur: devise(t, 'EUR'), type: etf ? 'ETF' : 'Action', zone: US_AILLEURS[t] || zone, sector: etf ? 'ETF' : Object.keys(SECT2).find(k => SECT2[k].split(' ').includes(t)) || Object.keys(SECT).find(k => SECT[k].split(' ').includes(sym)) || '' };
}
/* cours du jour en euros proposé dans le formulaire ; ne remplace jamais un prix saisi */
function prixAuto() {
  if (D.id || !['achat', 'vente'].includes(D.type) || !D.asset || (D.s.price && D.s.price !== D.ap)) return;
  let v = null; if (D.date === today()) { if (D.asset !== '+') v = priceEUR(D.asset); else { v = coursEUR(code(D.n.ticker || '')); } }
  D.ap = v == null ? '' : inp(+v.toFixed(v >= 10 ? 2 : 6)); D.s.price = D.ap;
}

/* ---------- sauvegarde automatique dans un fichier (Chrome, Edge) ---------- */
const auto = { h: null, attente: false, tm: 0, vu: '', err: false, ok: 'showSaveFilePicker' in window };
const essentiel = () => JSON.stringify([S.ops, S.assets, S.watch, S.alerts, S.targets, S.fict]);
const idb = (mode, f) => new Promise((ok, ko) => { const r = indexedDB.open('portefeuille', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onerror = () => ko(r.error); r.onsuccess = () => { const q = f(r.result.transaction('f', mode).objectStore('f')); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); }; });
async function autoEcrire() {
  if (!auto.h || auto.attente) return; adopt(); const e = essentiel(); if (e === auto.vu) return;
  try { const w = await auto.h.createWritable(); await w.write(JSON.stringify(S, null, 1)); await w.close(); auto.vu = e; auto.err = false; S.settings.unsaved = 0; S.settings.backup = new Date().toISOString(); localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (x) { auto.err = true; } if (view() === 'reglages' && !dlg.open) render();
}
const autoBientot = () => { if (auto.h) { clearTimeout(auto.tm); auto.tm = setTimeout(autoEcrire, 1200); } };
async function autoChoisir() {
  try { const h = await window.showSaveFilePicker({ suggestedName: 'portefeuille-sauvegarde.json', types: [{ description: 'Sauvegarde', accept: { 'application/json': ['.json'] } }] }); await idb('readwrite', s => s.put(h, 'h')); auto.h = h; auto.attente = false; auto.vu = ''; await autoEcrire(); toast(auto.err ? "Le fichier n'a pas pu être écrit." : 'Sauvegarde automatique activée'); render(); }
  catch (e) { if (e.name !== 'AbortError') toast("La sauvegarde automatique n'a pas pu être activée."); }
}
async function autoReprendre() {
  if (!auto.ok) return; try { auto.h = await idb('readonly', s => s.get('h')) || null; if (!auto.h) return; auto.attente = await auto.h.queryPermission({ mode: 'readwrite' }) !== 'granted'; } catch (e) { return; }
  if (!auto.attente) return autoBientot();
  document.addEventListener('click', async () => { try { auto.attente = await auto.h.requestPermission({ mode: 'readwrite' }) !== 'granted'; } catch (e) { } autoBientot(); }, { once: true });
}
const autoHTML = () => !auto.ok ? '<p class="note" style="margin-top:12px">La sauvegarde automatique marche dans Chrome et Edge, pas dans ce navigateur.</p>' : auto.h ? `<p style="margin-top:12px">Sauvegarde automatique <b>${auto.err ? 'en échec : choisis à nouveau le fichier' : auto.attente ? "en attente de l'accord du navigateur" : 'active'}</b>, dans « ${esc(auto.h.name)} ». <button class="btn soft" data-act="${auto.err || auto.attente ? 'autoon' : 'autooff'}">${auto.err || auto.attente ? 'Choisir le fichier' : 'Arrêter'}</button></p>` : '<p style="margin-top:12px"><button class="btn soft" data-act="autoon">Sauvegarder automatiquement dans un fichier</button></p>';

/* ---------- fin de mois : une ligne complète par mois, même si le site était fermé ----------
   Les cours de fin de mois viennent de l'onglet « Mois » de la feuille (relevé le 1er à 00 h 01)
   et de CoinGecko pour les cryptos. La valeur des comptes se calcule ici, rien n'est envoyé. */
const MOIS1 = '2026-12', nextMonth = m => { let [y, k] = m.split('-').map(Number); if (++k > 12) { k = 1; y++; } return `${y}-${pad(k)}`; };
const aClore = () => { const l = []; for (let m = MOIS1; m < curMonth(); m = nextMonth(m)) if (!S.snaps[m]?.clos) l.push(m); return l; };
const lireMois = rows => { const m = {}; for (const { c } of rows) { const k = String(c[0]?.v ?? '').trim().toUpperCase(), v = c[1]?.v; if (k && typeof v === 'number' && v > 0) m[k] = v; } return m; };
const finMois = m => { const [y, k] = m.split('-').map(Number); return new Date(y, k, 1).getTime(); };
async function cryptoFin(id, m) {
  const t = finMois(m), d = await get(`https://api.coingecko.com/api/v3/coins/${id}/market_chart/range?vs_currency=eur&from=${Math.floor(t / 1000) - 14400}&to=${Math.floor(t / 1000) + 600}`), l = (d.prices || []).filter(q => q[1] > 0); if (!l.length) throw 0;
  return l.reduce((a, q) => Math.abs(q[0] - t) < Math.abs(a[0] - t) ? q : a)[1];
}
async function clore(m) {
  const q = await readSheet(feuille(), `sheet=Mois&tq=${encodeURIComponent(`select B,C where A='${m}'`)}`, lireMois); if (!q['INDEXSP:.INX']) return false;
  const ops = () => sorted().filter(o => o.date < nextMonth(m)), ids = [...new Set(['bitcoin', 'ethereum', ...held(book(ops())).filter(p => A(p.asset).type === 'Crypto').map(p => CG[A(p.asset).ticker]).filter(Boolean)])], c = {};
  for (const i of ids) try { c[i] = await cryptoFin(i, m); } catch (e) { const k = q[{ bitcoin: 'CURRENCY:BTCEUR', ethereum: 'CURRENCY:ETHEUR' }[i]]; if (k) c[i] = k; }
  if (!c.bitcoin || !c.ethereum) return false;
  adopt(); if (S.snaps[m]?.clos) return false;
  const s = S.snaps[m] ||= { v: {}, idx: {} }, P0 = S.prices, F0 = S.fx, t = new Date(finMois(m) - 1).toISOString();
  try {
    S.fx = { p: q['CURRENCY:EURUSD'] || F0.p, t }; S.prices = { ...P0 };
    for (const i in S.assets) { const a = A(i), k = (a.ticker || '').toUpperCase(), x = a.type === 'Crypto' ? c[CG[a.ticker]] : US.test(k) ? q[k] : q[k] && (EU.test(k) ? q[k] : (d => d && q['CURRENCY:EUR' + d[0]] ? q[k] / (q['CURRENCY:EUR' + d[0]] * (d[1] || 1)) : null)(place(k))); if (x) S.prices[i] = { p: x, t, src: 'fin de mois' }; }
    const b = book(ops()); s.v = {}; s.c = {};
    for (const a of ALL) { const z = totals([a], b); if (Math.abs(z.value) > .004 || z.paid) s.v[a] = +z.value.toFixed(4); }
    for (const p of b.list) if (p.qty) { const k = p.acc + '|' + A(p.asset).type; s.c[k] = +((s.c[k] || 0) + p.value).toFixed(4); }
  } finally { S.prices = P0; S.fx = F0; }
  s.idx ||= {}; for (const n in IDX_TICK) if (q[IDX_TICK[n]]) s.idx[n] = q[IDX_TICK[n]]; if (q['CURRENCY:EURUSD']) s.fx = q['CURRENCY:EURUSD']; s.idx.btc = +c.bitcoin.toFixed(2); s.idx.eth = +c.ethereum.toFixed(2);
  s.t = today(); s.clos = new Date().toISOString(); save(false); return true;
}
let cloEn = false, cloT = 0;
async function cloture() {
  if (cloEn || !feuille() || Date.now() - cloT < 5 * MIN) return; const l = aClore(); if (!l.length) return; cloEn = true; cloT = Date.now(); const ok = [];
  for (const m of l) try { if (await clore(m)) ok.push(m); } catch (e) { }
  cloEn = false; if (!ok.length) return;
  if (!dlg.open && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) rafraichir();
  toast(`${ok.map(m => cap(mLong(m))).join(', ')} : ligne ajoutée au tableau mensuel.`);
}

/* indices cotés en dollars, ramenés en euros. Taux BCE de fin de mois ; septembre 2024 porte le relevé du 28/10/2024, date de départ. */
const USD = ['sp500', 'world', 'ndx'];
const TAUX_FIN = { '2024-09': 1.0818, '2024-10': 1.0882, '2024-11': 1.0562, '2024-12': 1.0389, '2025-01': 1.0393, '2025-02': 1.0411, '2025-03': 1.0815, '2025-04': 1.1373, '2025-05': 1.1339, '2025-06': 1.1720, '2025-07': 1.1446, '2025-08': 1.1658, '2025-09': 1.1741, '2025-10': 1.1554, '2025-11': 1.1566, '2025-12': 1.1750, '2026-01': 1.1919, '2026-02': 1.1805, '2026-03': 1.1498, '2026-04': 1.1702, '2026-05': 1.1644, '2026-06': 1.1394, '2026-07': 1.1485, '2026-08': 1.1596, '2026-09': 1.1355, '2026-10': 1.1172, '2026-11': 1.0894 };
const fxFin = m => TAUX_FIN[m] || S.snaps[m]?.fx || (m === curMonth() ? S.fx?.p : null) || null;

const corrige = s => s;

/* ---------- valorisation et rentabilité d'une action ----------
   P/E et capitalisation : Google Finance. Free cash flow et ROCE : onglet Fondamentaux, d'après les comptes publiés. */
function lireFond(rows) {
  if (rows[0]?.c[0]?.v !== 'Code') throw new Error('onglet');
  const d = v => { const m = /^Date\((\d+),(\d+),(\d+)/.exec(v || ''); return m ? `${m[1]}-${pad(+m[2] + 1)}-${pad(m[3])}` : /^\d{4}-\d\d-\d\d$/.test(v) ? v : null; }, n = v => typeof v === 'number' ? v : null, o = {};
  for (const { c } of rows.slice(1)) { const t = String(c[0]?.v || '').trim().toUpperCase(); if (t) o[t] = { d: d(c[1]?.v), f: n(c[2]?.v), cur: c[3]?.v || 'EUR', r: n(c[4]?.v), a: n(c[5]?.v), s: c[6]?.v || '', n: c[7]?.v || '' }; }
  return o;
}
/* Google donne ici une capitalisation dans une autre devise ou manifestement fausse : on n'affiche rien plutôt qu'un faux chiffre */
const CAP_FAUX = new Set(['NYSE:TSM', 'NYSE:BABA', 'NASDAQ:JD', 'NASDAQ:BIDU', 'NYSE:INFY', 'NASDAQ:ASML', 'NYSE:RACE', 'NYSE:BLK']);
function valo(t) {
  const m = M[t] || {}, f = fondDe(t), nb = f?.a || SP?.[t]?.f.a, p = coursEUR(t), x = taux(t), k = place(t)?.[1] || 1, fx = c => c === 'EUR' ? 1 : c === 'USD' ? S.fx.p : M['CURRENCY:EUR' + c]?.p;
  const cap = nb && p ? nb * 1e6 * p : m.k > 0 && x && !CAP_FAUX.has(t) ? m.k * k / x : null, fcf = f?.f != null && fx(f.cur) ? f.f * 1e6 / fx(f.cur) : null;
  return { pe: peDe(t), cap, pf: cap && fcf > 0 ? cap / fcf : null, neg: fcf != null && fcf <= 0, roce: f?.r ?? null, f };
}
const grand = v => v == null ? '–' : v >= 1e11 ? `${clean(N0.format(v / 1e9))}\u00a0Md\u00a0€` : v >= 1e9 ? `${clean(N1.format(v / 1e9))}\u00a0Md\u00a0€` : `${clean(N0.format(v / 1e6))}\u00a0M\u00a0€`;
function ratios(t) {
  const v = valo(t), f = v.f, c = (n, x, s) => `<div><dt>${n}</dt><dd>${x}<small>${s}</small></dd></div>`, fois = x => clean(N1.format(x));
  return `<section class="ratios"><h3>Valorisation et rentabilité</h3><dl class="facts">
    ${c('P/E', v.pe ? fois(v.pe) : '–', v.pe ? 'années de bénéfice' : M[t] ? 'pas de bénéfice, ou non publié' : 'action absente de la feuille')}
    ${!f ? '' : c('P/FCF', v.pf ? fois(v.pf) : v.neg ? 'Négatif' : '–', v.pf ? 'années de free cash flow' : v.neg ? 'plus de dépenses que de rentrées' : 'non disponible')}
    ${!f ? '' : c('ROCE', v.roce == null ? '–' : pct(v.roce), v.roce == null ? 'non disponible' : 'rentabilité des capitaux')}
    ${c('Market cap', grand(v.cap), v.cap ? 'valeur en bourse' : 'non disponible')}</dl>
    <p class="note">P/E et market cap suivent le cours.${f ? `${f.f != null || f.r != null ? ` Free cash flow et ROCE : douze mois arrêtés au ${/\d{4}/.test(dShort(f.d)) ? dShort(f.d) : dShort(f.d) + ' ' + f.d.slice(0, 4)}, d'après les comptes publiés.` : ''}${f.n ? ' ' + esc(f.n) : ''}` : ' Le free cash flow et le ROCE de cette action ne sont pas encore renseignés.'}</p></section>`;
}
