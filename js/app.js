'use strict';
/* ---------- données et calculs ---------- */
const KEY = 'portefeuille.v1';
const ACC = { PEA: 'PEA', CTO: 'CTO', CRYPTO: 'Cryptos' };
const ALL = Object.keys(ACC);
const TYPES = {
  achat: 'Achat', vente: 'Vente', dividende: 'Dividende', versement: 'Versement', retrait: 'Retrait', interet: 'Intérêts',
  frais: 'Frais', gratuit: 'Attribution gratuite', split: "Division d'action", ajustement: 'Ajustement'
};
const IDX = { sp500: 'S&P 500', cac40: 'CAC 40', world: 'MSCI World', ndx: 'NASDAQ 100', btc: 'Bitcoin', eth: 'Ethereum' };
const IDX_TICK = { sp500: 'INDEXSP:.INX', cac40: 'INDEXEURO:PX1', ndx: 'INDEXNASDAQ:NDX', world: 'INDEXMSCI:WORLD' };
const CG = { BTC: 'bitcoin', ETH: 'ethereum', BNB: 'binancecoin', XRP: 'ripple', USDC: 'usd-coin', USDT: 'tether', TRX: 'tron', ADA: 'cardano', SOL: 'solana', DOGE: 'dogecoin', DOT: 'polkadot', AVAX: 'avalanche-2', LINK: 'chainlink', LTC: 'litecoin', BCH: 'bitcoin-cash', XLM: 'stellar', ATOM: 'cosmos', UNI: 'uniswap', NEAR: 'near', SUI: 'sui' };
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const SEED = window.HISTORIQUE;
let S, undo = [], storageOK = true;

const clone = o => JSON.parse(JSON.stringify(o));
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const curMonth = () => today().slice(0, 7);

function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { storageOK = false; }
  S = lisible(raw);
  /* données abîmées : on les garde de côté et on reprend la copie de la veille, jamais l'import en silence */
  if (raw && !S) {
    let c = null; try { localStorage.setItem(KEY + '.abime', raw); c = lisible(localStorage.getItem(KEY + '.secours')); } catch (e) { }
    S = c; souci = c ? `Les données enregistrées étaient illisibles. Le site a repris sa copie de secours (${dShort(c.savedAt)}).` : "Les données enregistrées étaient illisibles. Le site est revenu à l'import : restaure ta dernière sauvegarde dans Réglages.";
  } else if (S && (S.savedAt || '').slice(0, 10) < new Date().toISOString().slice(0, 10)) try { localStorage.setItem(KEY + '.secours', raw); } catch (e) { }
  if (!S) S = clone(SEED);
  corrige(repare(S));
}
let souci = '';
const lisible = raw => { try { const s = raw ? JSON.parse(raw) : null; return valid(s) ? s : null; } catch (e) { return null; } };
/* complète ce qui manquerait dans une sauvegarde ancienne ou modifiée à la main, sans toucher au reste */
function repare(s) {
  for (const k of ['settings', 'targets', 'fx', 'watch', 'fict']) if (s[k] == null) s[k] = clone(SEED[k] ?? (k === 'watch' || k === 'fict' ? [] : {}));
  for (const m in s.snaps) { s.snaps[m].v ||= {}; s.snaps[m].idx ||= {}; }
  for (const o of s.ops) if (o.asset && !s.assets[o.asset]) s.assets[o.asset] = { name: `Actif inconnu (${o.asset})`, type: o.acc === 'CRYPTO' ? 'Crypto' : 'Action', ticker: '', cur: 'EUR', sector: '', zone: '' };
  return s;
}
const valid = s => !!(s && s.v === 1 && Array.isArray(s.ops) && s.assets && s.snaps && s.prices);
function save(changed, recu) {
  snapshot();
  S.savedAt = new Date().toISOString();
  if (changed) S.settings.unsaved = (S.settings.unsaved || 0) + 1;
  try { localStorage.setItem(KEY, JSON.stringify(S)); storageOK = true; } catch (e) { storageOK = false; }
  autoBientot(); if (!recu && lie.cle && !lie.cours && enAttente()) synchroBientot();
}
/* toute modification passe par ici : sauvegarde, annulation, rafraîchissement */
function commit(fn, msg) {
  undo.push(JSON.stringify(S)); if (undo.length > 30) undo.shift();
  fn(); save(true); render(); toast(msg, true);
}

const isEUR = a => S.assets[a].cur !== 'USD';
function priceEUR(a) {
  const p = S.prices[a]; if (!p) return null;
  return isEUR(a) ? p.p : p.p / S.fx.p;
}
const ORDER = { versement: 0, interet: 0, ajustement: 0, split: 1, achat: 2, gratuit: 2, vente: 3 };
/* pendant un affichage rien ne change : chaque calcul n'est fait qu'une fois, puis oublié */
let passe = null;
const unefois = (k, f) => { if (!passe) return f(); if (!passe.has(k)) passe.set(k, f()); return passe.get(k); };
const sorted = () => [...unefois('ops', trier)];
const trier = () => S.ops.map((o, i) => [o, i]).sort((a, b) => a[0].date < b[0].date ? -1 : a[0].date > b[0].date ? 1 : (ORDER[a[0].type] ?? 4) - (ORDER[b[0].type] ?? 4) || a[1] - b[1]).map(x => x[0]);

/* effet d'une opération sur les liquidités */
function cashOf(o) {
  const t = (o.qty || 0) * (o.price || 0), f = o.fees || 0;
  switch (o.type) {
    case 'achat': return -t - f;
    case 'vente': return t - f;
    case 'retrait': case 'frais': return -o.amount;
    case 'gratuit': case 'split': return 0;
    default: return o.amount || 0;
  }
}
/* positions au prix de revient moyen pondéré, frais compris */
const book = ops => ops ? livre(ops) : unefois('livre', () => livre(sorted()));
function livre(ops) {
  const pos = {}, acc = {};
  for (const a of ALL) acc[a] = { cash: 0, paid: 0, real: 0, div: 0, int: 0, adj: 0, fees: 0 };
  for (const o of ops) {
    const c = acc[o.acc]; c.cash += cashOf(o);
    if (o.type === 'versement') c.paid += o.amount;
    if (o.type === 'retrait') c.paid -= o.amount;
    if (o.type === 'interet') c.int += o.amount;
    if (o.type === 'ajustement') c.adj += o.amount;
    if (o.type === 'frais') c.fees += o.amount;
    if (!o.asset) { if (o.type === 'dividende') c.div += o.amount; continue; }
    const k = o.acc + '|' + o.asset;
    const p = pos[k] ||= { acc: o.acc, asset: o.asset, qty: 0, cost: 0, bought: 0, sold: 0, soldCost: 0, real: 0, div: 0, first: null, last: null };
    if (o.type === 'achat') { p.qty += o.qty; p.cost -= cashOf(o); p.bought -= cashOf(o); p.first ||= o.date; }
    else if (o.type === 'gratuit') { p.qty += o.qty; p.first ||= o.date; }
    else if (o.type === 'split') p.qty *= o.qty;
    else if (o.type === 'vente') {
      const part = p.qty ? p.cost * Math.min(1, o.qty / p.qty) : 0, g = cashOf(o) - part;
      p.real += g; c.real += g; p.sold += cashOf(o); p.soldCost += part; p.cost -= part; p.qty -= o.qty; p.last = o.date;
    } else if (o.type === 'dividende') { p.div += o.amount; c.div += o.amount; }
    if (Math.abs(p.qty) < 1e-9) { p.qty = 0; p.cost = 0; }
  }
  const list = Object.values(pos);
  for (const p of list) {
    const x = priceEUR(p.asset);
    p.pru = p.qty ? p.cost / p.qty : 0;
    p.noprice = p.qty > 0 && x == null;
    p.price = x ?? p.pru; p.value = p.qty * p.price; p.gain = p.value - p.cost; p.gp = p.cost ? p.gain / p.cost : null;
  }
  return { list, acc };
}
function totals(F, b) {
  const t = { cash: 0, paid: 0, real: 0, div: 0, int: 0, adj: 0, fees: 0, hold: 0, latent: 0 };
  for (const a of F) for (const k in b.acc[a]) t[k] += b.acc[a][k];
  for (const p of b.list) if (F.includes(p.acc)) { t.hold += p.value; t.latent += p.gain; }
  t.value = t.hold + t.cash; t.gain = t.value - t.paid; t.gp = t.paid > 0 ? t.gain / t.paid : null;
  return t;
}
/* la valeur du mois en cours se met à jour seule ; elle se fige quand le mois change */
function snapshot() {
  const b = book(), m = curMonth(), s = S.snaps[m] ||= { v: {}, idx: {} };
  s.v = {}; s.c = {}; s.t = today(); if (S.fx?.p) s.fx = S.fx.p;
  for (const a of ALL) {
    const t = totals([a], b);
    if (Math.abs(t.value) > .004 || t.paid) s.v[a] = +t.value.toFixed(4);
  }
  for (const p of b.list) if (p.qty) { const k = p.acc + '|' + S.assets[p.asset].type; s.c[k] = +((s.c[k] || 0) + p.value).toFixed(4); }
}
/* historique mensuel : début, versements, fin, performance */
const series = F => [...unefois('mois' + F, () => suite(F))];
function suite(F) {
  const ms = Object.keys(S.snaps).filter(m => m <= curMonth() && F.some(a => S.snaps[m].v[a] != null)).sort();
  const last = {}, out = []; let prev = '0000-00', start = 0, paid = 0, chain = 1;
  for (const m of ms) {
    let end = 0, init = 0, flow = 0, div = 0;
    for (const a of F) {
      const s = S.snaps[m]; if (s.v[a] != null) last[a] = s.v[a];
      end += last[a] || 0; init += (s.init && s.init[a]) || 0;
    }
    for (const o of S.ops) {
      const om = o.date.slice(0, 7); if (!F.includes(o.acc) || om <= prev || om > m) continue;
      if (o.type === 'versement') flow += o.amount; else if (o.type === 'retrait') flow -= o.amount; else if (o.type === 'dividende') div += o.amount;
    }
    paid += flow;
    /* un versement compte pour la moitié du mois où il arrive */
    const perf = end - start - flow - init, base = start + init > 0 ? start + init + flow / 2 : flow;
    const pp = base > 0 ? perf / base : 0; chain *= 1 + pp;
    out.push({ m, start: start + init, flow, div, end, perf, pp, paid, chain });
    prev = m; start = end;
  }
  return out;
}
const prevMonth = m => { let [y, k] = m.split('-').map(Number); if (--k < 1) { k = 12; y--; } return `${y}-${pad(k)}`; };
const idxAt = (n, m) => S.snaps[m]?.idx?.[n] ?? null;
function idxPerf(n, from, to) { const a = idxAt(n, from), b = idxAt(n, to); if (!a || !b) return null; if (!USD.includes(n)) return b / a - 1; const x = fxFin(from), y = fxFin(to); return x && y ? b / y / (a / x) - 1 : null; }

function years(F) {
  const by = {};
  for (const r of series(F)) (by[r.m.slice(0, 4)] ||= []).push(r);
  return Object.entries(by).map(([y, rs]) => {
    const f = rs[0], l = rs.at(-1);
    let to = l.m; const idx = {}; while (to > f.m && idxAt('sp500', to) == null) to = prevMonth(to);
    for (const n in IDX) { let t = l.m; while (t > f.m && idxAt(n, t) == null) t = prevMonth(t); idx[n] = idxPerf(n, prevMonth(f.m), t); }
    return { y, to, last: l.m, start: f.start, flow: rs.reduce((s, r) => s + r.flow, 0), div: rs.reduce((s, r) => s + r.div, 0), end: l.end, perf: rs.reduce((s, r) => s + r.perf, 0), pp: rs.reduce((s, r) => s * (1 + r.pp), 1) - 1, idx };
  });
}
/* performance par classe d'actifs et par an, entrées et sorties retirées */
function classes(F) {
  const ys = [...new Set(S.ops.map(o => o.date.slice(0, 4)))].filter(y => y <= curMonth().slice(0, 4)).sort(), cur = curMonth(), out = [];
  const val = (y, t) => {
    const m = y === cur.slice(0, 4) ? cur : y + '-12', c = S.snaps[m]?.c; if (!c) return null;
    return Object.entries(c).reduce((s, [k, v]) => { const [a, ty] = k.split('|'); return F.includes(a) && ty === t ? s + v : s; }, 0);
  };
  for (const t of ['ETF', 'Action', 'Crypto']) for (const y of ys) {
    const flow = S.ops.reduce((s, o) => F.includes(o.acc) && o.asset && S.assets[o.asset].type === t && o.date.startsWith(y) && (o.type === 'achat' || o.type === 'vente') ? s - cashOf(o) : s, 0);
    const a = y === ys[0] ? 0 : val(String(y - 1), t), b = val(y, t);
    if (!flow && !a && !b) continue;
    const perf = a == null || b == null ? null : b - a - flow, base = (a || 0) + flow / 2;
    out.push({ t, y, start: a, flow, end: b, perf, pp: perf != null && base > 0 ? perf / base : null });
  }
  return out;
}
/* rendement annualisé pondéré par les flux (TRI) */
function xirr(F, value) {
  const fl = S.ops.filter(o => F.includes(o.acc) && (o.type === 'versement' || o.type === 'retrait')).map(o => [Date.parse(o.date), o.type === 'versement' ? -o.amount : o.amount]);
  if (!fl.length) return null;
  const t0 = Math.min(...fl.map(f => f[0])), now = Date.parse(today()); if (now - t0 < 90 * 864e5) return null;
  fl.push([now, value]);
  const npv = r => fl.reduce((s, [t, v]) => s + v / (1 + r) ** ((t - t0) / 31557600000), 0);
  let lo = -.99, hi = 10; if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 90; i++) { const mid = (lo + hi) / 2; npv(lo) * npv(mid) <= 0 ? hi = mid : lo = mid; }
  return (lo + hi) / 2;
}

/* ---------- mise en forme ---------- */
const clean = s => s.replace(/[\u202f\u2009]/g, '\u00a0').replace(/^-/, '−').replace(/-(?=\d)/g, '−');
const nf = (d, o = {}) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d, ...o });
const N2 = nf(2), N0 = nf(0), NQ = nf(0, { maximumFractionDigits: 8 }), N1 = nf(1);
const z = v => Math.abs(v) < .005 ? 0 : v;
const prixE = v => v == null ? '–' : clean(N2.format(z(v))) + '\u00a0€';
const eur = v => v != null && discret ? CACHE + '\u00a0€' : prixE(v);
const eur0 = v => (discret ? CACHE : clean(N0.format(v))) + '\u00a0€';
/* graduations : les décimales seulement quand il en faut, sinon 32,5 s'écrit 33 */
const NA = nf(0, { maximumFractionDigits: 2 }), axeE = v => (discret ? CACHE : clean(NA.format(v))) + '\u00a0€', axeP = v => clean(NA.format(+(v * 100).toFixed(4))) + '\u00a0%';
/* total d'un compte dans un onglet : la place est comptée */
const eurT = v => Math.abs(v) < 1e5 ? eur(v) : Math.abs(v) < 1e6 || discret ? eur0(v) : clean(N2.format(v / 1e6)) + '\u00a0M€';
const sg = v => v > 0 ? '+' : '';
const eurS = v => v == null ? '–' : (discret && z(v) < 0 ? '−' : sg(z(v))) + eur(v);
const pct = v => v == null || !isFinite(v) ? '–' : clean(N1.format(Math.abs(v) < .0005 ? 0 : v * 100)) + '\u00a0%';
const pctS = v => v == null || !isFinite(v) ? '–' : (v >= .0005 ? '+' : '') + pct(v);
const qtyV = v => clean(NQ.format(+v.toFixed(10))), qty = v => discret ? CACHE : qtyV(v);
const cls = v => v == null || Math.abs(v) < .0005 ? '' : v > 0 ? 'up' : 'down';
/* variation du jour, donnée en pourcent par la feuille de cours */
const clsV = c => c == null ? '' : cls(c / 100);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mShort = m => `${MC[+m.slice(5, 7) - 1]} ${m.slice(2, 4)}`;
const mLong = m => `${MOIS[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
const cap = s => s[0].toUpperCase() + s.slice(1);
/* « Décembre 2026 » sur ordinateur, « Déc. 2026 » sur téléphone */
const longCourt = (l, c) => l === c ? l : `<span class="long">${l}</span><span class="court">${c}</span>`;
const moisLC = m => longCourt(cap(mLong(m)), `${cap(MC[+m.slice(5, 7) - 1])} ${m.slice(0, 4)}`);
function dOp(o) {
  if (o.p === '?') return 'Sans date';
  if (o.p === 'y') return o.date.slice(0, 4);
  if (o.p === 'm') return moisLC(o.date);
  return o.date.split('-').reverse().join('/');
}
const hm = iso => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const quand = iso => dShort(iso) === dShort(new Date()) ? `aujourd'hui à ${hm(iso)}` : `le ${dShort(iso)} à ${hm(iso)}`;
const dShort = iso => { const d = new Date(iso); return `${d.getDate()} ${MC[d.getMonth()]}`; };
/* accepte 1 234,56 comme 1234.56 */
function parse(s) { s = String(s ?? '').replace(/[\s\u00a0\u202f€$]/g, '').replace('−', '-').replace(',', '.'); if (s === '' || !/^-?\d*\.?\d+$/.test(s) && !/^-?\d+\.$/.test(s)) return null; return parseFloat(s); }
const inpP = v => v == null ? '' : inp(+v.toFixed(v >= 10 ? 2 : 6));
const inp = v => v == null ? '' : String(+(+v).toFixed(10)).replace('.', ',');

/* ---------- graphiques SVG ---------- */
const NS = 'http://www.w3.org/2000/svg';
function el(tag, at = {}, ...kids) {
  const n = document.createElementNS(NS, tag);
  for (const k in at) if (at[k] != null) n.setAttribute(k, at[k]);
  n.append(...kids); return n;
}
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const tip = document.getElementById('tip');
function showTip(x, y, title, rows) {
  tip.replaceChildren();
  const p = document.createElement('p'); p.textContent = title; tip.append(p);
  for (const [name, val, color] of rows) {
    const d = document.createElement('div');
    if (color) { const i = document.createElement('i'); i.style.setProperty('--c', color); d.append(i); }
    const s = document.createElement('span'); s.textContent = name; const b = document.createElement('b'); b.textContent = val;
    d.append(s, b); tip.append(d);
  }
  const r = tip.getBoundingClientRect(); let l = x + 16; if (l + r.width > innerWidth - 8) l = x - r.width - 16;
  tip.style.left = Math.max(8, l) + 'px'; tip.style.top = Math.max(8, Math.min(y - r.height / 2, innerHeight - r.height - 8)) + 'px';
  tip.classList.add('on');
}
const hideTip = () => tip.classList.remove('on');
function ticks(lo, hi, n) {
  const raw = (hi - lo || 1) / n, mag = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= raw * .999), out = [];
  for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-6; v += st) out.push(+v.toFixed(8) || 0); return out;
}
/* survol, toucher et flèches du clavier : l'index le plus proche */
function hover(svg, xs, on, off) {
  let k = -1; const go = (i, cx, cy) => { k = i; on(i, cx, cy); };
  const near = x => xs.reduce((b, v, i) => Math.abs(v - x) < Math.abs(xs[b] - x) ? i : b, 0);
  svg.onpointermove = svg.onpointerdown = e => { const r = svg.getBoundingClientRect(); go(near(e.clientX - r.left), e.clientX, e.clientY); };
  svg.onpointerleave = svg.onblur = () => { k = -1; hideTip(); off(); };
  svg.onkeydown = e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault();
    const i = k < 0 ? xs.length - 1 : Math.max(0, Math.min(xs.length - 1, k + (e.key === 'ArrowLeft' ? -1 : 1))), r = svg.getBoundingClientRect();
    go(i, r.left + xs[i], r.top + r.height / 3);
  };
}
const P = (xs, ys) => xs.map((x, i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + ys[i].toFixed(1)).join('');
function xLabels(g, ms, xs, y, min = 58) {
  const n = ms.length, W = g.viewBox.baseVal.width, bord = i => xs[i] + 24 > W, e = n > 1 ? xs[1] - xs[0] : min, pas = Math.max(1, Math.ceil((bord(n - 1) ? Math.max(min, 76) : min) / e));
  for (let i = n - 1; i >= 0; i -= pas) g.append(el('text', { x: bord(i) ? Math.min(xs[i], W) : xs[i], y, 'text-anchor': bord(i) ? 'end' : xs[i] < 20 ? 'start' : 'middle' }, mShort(ms[i])));
}
function resample(a, n) { if (a.length === n) return a; return Array.from({ length: n }, (_, i) => { const t = n > 1 ? i * (a.length - 1) / (n - 1) : 0, j = Math.floor(t); return a[j] + ((a[j + 1] ?? a[j]) - a[j]) * (t - j); }); }

/* grand graphique : valeur contre versements, la courbe glisse d'un compte à l'autre */
let heroPrev = null, heroRaf = 0;
function heroChart(box, rows) {
  cancelAnimationFrame(heroRaf);
  const W = box.clientWidth, H = box.clientHeight, L = 62, R = 8, T = 16, B = 26, n = rows.length;
  const val = rows.map(r => r.end), inv = rows.map(r => r.paid), all = [...val, ...inv];
  let lo = Math.min(...all), hi = Math.max(...all); const pd = (hi - lo || hi || 1) * .1; lo = Math.max(0, lo - pd); hi += pd * .4;
  const tk = ticks(lo, hi, 4), x = i => n > 1 ? L + i * (W - L - R) / (n - 1) : W / 2, y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo)), xs = rows.map((_, i) => x(i));
  const s = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': `Valeur du portefeuille et total versé, de ${mLong(rows[0].m)} à ${mLong(rows[n - 1].m)}. Valeurs détaillées dans l'onglet Performance.` });
  for (const t of tk) s.append(el('line', { x1: L, x2: W, y1: y(t), y2: y(t), stroke: 'var(--band3)', 'stroke-opacity': .7 }), el('text', { x: 0, y: y(t) + 4 }, axeE(t)));
  const ca = el('path'), cb = el('path'), gain = el('path', { fill: 'var(--btn)', 'fill-opacity': .24, 'clip-path': 'url(#cu)' }), loss = el('path', { fill: '#ff8d7d', 'fill-opacity': .42, 'clip-path': 'url(#cd)' });
  const li = el('path', { fill: 'none', stroke: 'var(--onband2)', 'stroke-width': 2, 'stroke-linejoin': 'round' }), lv = el('path', { fill: 'none', stroke: 'var(--btn)', 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  const dot = el('circle', { r: 5.5, fill: 'var(--btn)', stroke: 'var(--band)', 'stroke-width': 2.5 }), cross = el('line', { y1: T, y2: H - B, stroke: 'var(--onband)', 'stroke-opacity': .6, visibility: 'hidden' });
  const d1 = el('circle', { r: 5, fill: 'var(--btn)', stroke: 'var(--band)', 'stroke-width': 2, visibility: 'hidden' }), d2 = el('circle', { r: 4.5, fill: 'var(--onband2)', stroke: 'var(--band)', 'stroke-width': 2, visibility: 'hidden' });
  s.append(el('defs', {}, el('clipPath', { id: 'cu' }, ca), el('clipPath', { id: 'cd' }, cb)), gain, loss, li, lv, cross, dot, d2, d1);
  xLabels(s, rows.map(r => r.m), xs, H - 6, 74);
  const draw = (V, I) => {
    const yv = V.map(y), yi = I.map(y), pv = P(xs, yv), pi = P(xs, yi), area = pv + P([...xs].reverse(), [...yi].reverse()).replace('M', 'L') + 'Z';
    ca.setAttribute('d', pi + `L${xs[n - 1]} -20L${xs[0]} -20Z`); cb.setAttribute('d', pi + `L${xs[n - 1]} ${H + 20}L${xs[0]} ${H + 20}Z`);
    gain.setAttribute('d', area); loss.setAttribute('d', area); li.setAttribute('d', pi); lv.setAttribute('d', pv); dot.setAttribute('cx', xs[n - 1]); dot.setAttribute('cy', yv[n - 1]);
  };
  box.replaceChildren(s);
  /* on part de la forme précédente (en position à l'écran), ou d'une courbe à plat à l'ouverture */
  const unit = v => (v - lo) / (hi - lo), from = heroPrev ? { v: resample(heroPrev.v, n), i: resample(heroPrev.i, n) } : { v: inv.map(unit), i: inv.map(unit) }, to = { v: val.map(unit), i: inv.map(unit) }, back = u => lo + u * (hi - lo);
  const same = heroPrev && JSON.stringify(heroPrev) === JSON.stringify(to); heroPrev = to;
  if (calm() || same || document.hidden) draw(val, inv); else {
    const t0 = performance.now(), D = 620;
    const step = t => { const k = Math.min(1, Math.max(0, (t - t0) / D)), e = 1 - (1 - k) ** 3; draw(to.v.map((b, i) => back(from.v[i] + (b - from.v[i]) * e)), to.i.map((b, i) => back(from.i[i] + (b - from.i[i]) * e))); if (k < 1) heroRaf = requestAnimationFrame(step); };
    step(t0);
  }
  const vis = v => [cross, d1, d2].forEach(e => e.setAttribute('visibility', v));
  hover(s, xs, (i, cx, cy) => {
    const r = rows[i]; vis('visible'); cross.setAttribute('x1', xs[i]); cross.setAttribute('x2', xs[i]);
    d1.setAttribute('cx', xs[i]); d1.setAttribute('cy', y(r.end)); d2.setAttribute('cx', xs[i]); d2.setAttribute('cy', y(r.paid));
    showTip(cx, cy, cap(mLong(r.m)), [['Valeur', eur(r.end), 'var(--ndx)'], ['Versé', eur(r.paid), 'var(--faint)'], ['Plus-value', eurS(r.end - r.paid)]]);
  }, () => vis('hidden'));
}

/* comparaison en % depuis le début de la période */
function lineChart(box, ms, sers) {
  const W = box.clientWidth, H = box.clientHeight, narrow = W < 560, L = 46, R = narrow ? 12 : 176, T = 12, B = 26, n = ms.length;
  const vals = sers.flatMap(s => s.vals.filter(v => v != null)); let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals); const pd = (hi - lo || .1) * .06; lo -= pd; hi += pd;
  const x = i => n > 1 ? L + i * (W - L - R) / (n - 1) : L, y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo)), xs = ms.map((_, i) => x(i));
  const s = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': 'Performance cumulée comparée aux indices. Valeurs dans les tableaux ci-dessous.' });
  for (const t of ticks(lo, hi, 5)) s.append(el('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), stroke: t === 0 ? 'var(--faint)' : 'var(--line)' }), el('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, axeP(t)));
  xLabels(s, ms, xs, H - 6, 66);
  const ends = [];
  for (const r of [...sers].reverse()) {
    const pts = r.vals.map((v, i) => v == null ? null : [xs[i], y(v)]).filter(Boolean); if (!pts.length) continue;
    s.append(el('path', { d: P(pts.map(p => p[0]), pts.map(p => p[1])), fill: 'none', stroke: r.color, 'stroke-width': r.main ? 3 : 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    const e = pts.at(-1); s.append(el('circle', { cx: e[0], cy: e[1], r: r.main ? 5 : 4, fill: r.color, stroke: 'var(--sheet)', 'stroke-width': 2 }));
    ends.push({ r, x: e[0], y: e[1], v: r.vals.filter(v => v != null).at(-1) });
  }
  if (!narrow) {
    ends.sort((a, b) => a.y - b.y); let last = -99; for (const e of ends) { e.ly = Math.max(e.y, last + 17); last = e.ly; }
    const over = last - (H - B); if (over > 0) { let nx = H - B; for (const e of [...ends].reverse()) { e.ly = Math.min(e.ly, nx); nx = e.ly - 17; } }
    for (const e of ends) {
      const lx = W - R + 22; s.append(el('path', { d: `M${e.x + 7} ${e.y}L${W - R + 8} ${e.ly}L${lx - 4} ${e.ly}`, fill: 'none', stroke: e.r.color, 'stroke-opacity': .55 }));
      const t = el('text', { x: lx, y: e.ly + 4 }, `${e.r.name} `, el('tspan', { 'font-weight': 650, style: 'fill:var(--ink)' }, pctS(e.v)));
      if (e.r.main) t.style.fill = 'var(--ink)'; s.append(t);
    }
  }
  const cross = el('line', { y1: T, y2: H - B, stroke: 'var(--muted)', visibility: 'hidden' }); s.append(cross); box.replaceChildren(s);
  hover(s, xs, (i, cx, cy) => { cross.setAttribute('x1', xs[i]); cross.setAttribute('x2', xs[i]); cross.setAttribute('visibility', 'visible'); showTip(cx, cy, cap(mLong(ms[i])), sers.filter(r => r.vals[i] != null).map(r => [r.name, pctS(r.vals[i]), r.color])); }, () => cross.setAttribute('visibility', 'hidden'));
}

/* barres verticales, positives et négatives */
function barChart(box, items, o) {
  const W = box.clientWidth, H = box.clientHeight, L = o.muet ? 0 : o.axis || 46, R = o.muet ? 0 : 4, T = 22, B = 26, n = items.length, vs = items.map(i => i.v);
  let lo = Math.min(0, ...vs), hi = Math.max(0, ...vs); if (hi === lo) hi = 1; const pd = (hi - lo) * .04; if (lo < 0) lo -= pd; hi += pd;
  const bw = (W - L - R) / n, w = Math.min(24, Math.max(3, bw - 4)), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo)), xs = items.map((_, i) => L + bw * (i + .5));
  const s = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0, 'aria-label': o.label });
  for (const t of ticks(lo, hi, 4)) s.append(el('line', { x1: L, x2: W, y1: y(t), y2: y(t), stroke: t === 0 ? 'var(--faint)' : 'var(--line)' }), o.muet ? '' : el('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, o.fmt(t)));
  const caps = [], bars = items.map((it, i) => {
    const a = y(0), b = y(it.v), h = Math.abs(a - b); if (h < .5) return null; const r = Math.min(4, h, w / 2), up = it.v > 0, x0 = xs[i] - w / 2, x1 = xs[i] + w / 2, k = up ? r : -r;
    const p = el('path', { d: `M${x0} ${a}L${x0} ${b + k}Q${x0} ${b} ${x0 + r} ${b}L${x1 - r} ${b}Q${x1} ${b} ${x1} ${b + k}L${x1} ${a}Z`, fill: o.color ? o.color : up ? 'var(--upbar)' : 'var(--downbar)', class: 'pousse', style: `transform-origin:0 ${y(0)}px;--i:${i}` }); s.append(p);
    if (o.cap && it.v) caps.push({ x: xs[i], y: b - 6, t: o.cap(it.v) });
    return p;
  });
  /* deux montants qui se toucheraient : le plus grand reste, l'autre se lit au toucher */
  const mis = []; for (const c of caps.sort((p, q) => p.y - q.y)) { const l = c.t.length * (o.muet ? 5.6 : 6.8); if (mis.some(q => Math.abs(q.x - c.x) < (q.l + l) / 2 + 1 && Math.abs(q.y - c.y) < 13)) continue; mis.push({ ...c, l }); s.append(el('text', { x: c.x, y: c.y, 'text-anchor': 'middle', style: `fill:var(--ink)${o.muet ? ';font-size:11px' : ''}` }, c.t)); }
  if (o.all) items.forEach((it, i) => s.append(el('text', { x: xs[i], y: H - 6, 'text-anchor': 'middle' }, bw < 40 ? it.x[0].toUpperCase() : it.x)));
  else { let last = Infinity; for (let i = n - 1; i >= 0; i--) if (last - xs[i] >= 62) { last = xs[i]; s.append(el('text', { x: Math.min(xs[i], W - 22), y: H - 6, 'text-anchor': 'middle' }, items[i].x)); } }
  box.replaceChildren(s); const dim = k => bars.forEach((b, i) => b && b.setAttribute('opacity', k < 0 || i === k ? 1 : .45));
  hover(s, xs, (i, cx, cy) => { dim(i); showTip(cx, cy, items[i].title, items[i].rows); }, () => dim(-1));
}

/* ---------- interface ---------- */
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const ICON = {
  oeil: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>', cache: '<path d="M4 4l16 16M9.5 5.9A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6.3 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.2-1M10 10a2.8 2.8 0 0 0 4 4"/>',
  apercu: '<path d="M4 11l8-6.5 8 6.5v8.5H4zM9.5 19.5V14h5v5.5"/>', positions: '<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12z"/><path d="M15.5 3.6a8.5 8.5 0 0 1 4.9 4.9h-4.9z"/>', operations: '<path d="M4 8.5h15M15.5 5 19 8.5 15.5 12M20 15.5H5M8.5 12 5 15.5 8.5 19"/>', dividendes: '<ellipse cx="12" cy="6.5" rx="7.5" ry="3"/><path d="M4.5 6.5v5.5c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6.5M4.5 12v5.5c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V12"/>', performance: '<path d="M4 17.5l5.5-6 4 3.5L20 7M15.5 7H20v4.500"/>', watchlist: '<path d="M12 4l2.500 5.200 5.700.700-4.200 3.900 1.100 5.700-5.100-2.800-5.100 2.800 1.100-5.700-4.200-3.900 5.700-.700z"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', moins: '<path d="M5 12h14"/>', ok: '<path d="M5 12.5l4.500 4.500L19 7.500"/>', sync: '<path d="M20 11a8 8 0 0 0-14.3-4.3L4 8.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.3l1.7-1.8M20 20v-4.5h-4.5"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>', bin: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7M10.5 11v5M13.5 11v5"/>',
  screener: '<path d="M4 5h16l-6.200 7.400v6.100l-3.600-2v-4.100z"/>', reglettes: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.600"/><circle cx="8" cy="17" r="2.600"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>'
};
const ic = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const VIEWS = { apercu: "Vue d'ensemble", positions: 'Positions', operations: 'Opérations', dividendes: 'Dividendes', performance: 'Performance', watchlist: 'Watchlist', screener: 'Screener', reglages: 'Réglages', bilan: "Bilan de l'année", comparer: 'Comparer deux actions' };
const U = { acc: 'ALL', range: 'all', sort: { k: 'value', d: -1 }, alloc: 'pos', opT: '', opY: '', opQ: '', divY: null, perf: 'all', off: {}, last: null, wv: 'liste', co: '12', opN: 60 };
const view = () => { const h = location.hash.slice(1); return VIEWS[h] ? h : 'apercu'; };
const FA = () => U.acc === 'ALL' ? ALL : [U.acc];
const held = b => b.list.filter(p => p.qty > 0);
const A = id => S.assets[id];
const tag = a => `<span class="tag ${a}">${ACC[a]}</span>`;
const seg = (act, val, items, label) => `<div class="seg" role="group" aria-label="${label}">${items.map(([v, t]) => `<button data-act="${act}" data-v="${v}" data-k="${act}:${v}" aria-pressed="${v === val}">${t}</button>`).join('')}</div>`;
const color = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/* « doux » : actualisation en arrière-plan. Ce qui n'a pas changé à l'écran n'est pas reconstruit. */
const pose = (n, h, doux) => { if (doux && n.dataset.pose && n.pose === h) return false; n.innerHTML = h; n.pose = h; n.dataset.pose = 1; return true; };
function render(doux) {
  doux = doux === true; passe = new Map(); document.body.classList.toggle('vide', !!S.vide);
  try { peindre(doux); } catch (e) {
    console.error(e); $('#main').pose = null;
    $('#main').innerHTML = `<div class="empty"><h2>Cette page n'a pas pu s'afficher</h2><p style="margin-top:8px">Tes données sont intactes. Les autres pages restent accessibles.</p><button class="btn main" data-act="backup">Télécharger une sauvegarde</button><p class="note" style="margin:14px auto 0">Détail : ${esc(e.message)}</p></div>`;
  } finally { passe = null; }
}
/* ---------- mouvements : courts, une seule fois, jamais pendant une actualisation ---------- */
let vus = null, finEntree = 0;
function entree(page) {
  const m = $('#main'); vus?.disconnect(); clearTimeout(finEntree); m.classList.remove('entre'); $('#hero').classList.remove('entre'); if (calm() || document.hidden) return;
  void m.offsetWidth; m.classList.add('entre'); if (page) $('#hero').classList.add('entre'); finEntree = setTimeout(() => { m.classList.remove('entre'); $('#hero').classList.remove('entre'); }, 1100);
  /* un graphique se dessine quand il arrive à l'écran */
  if (!('IntersectionObserver' in window)) return;
  vus = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { const n = e.target; vus.unobserve(n); for (const p of $$('path[fill=none]', n)) p.setAttribute('pathLength', 1); n.classList.remove('attend'); n.classList.add('trace'); setTimeout(() => { n.classList.remove('trace'); for (const p of $$('path[pathLength]', n)) p.removeAttribute('pathLength'); }, 1400); } }, { threshold: .15 });
  for (const n of $$('.plot', m)) { n.classList.add('attend'); vus.observe(n); }
}
/* une valeur qui vient de changer s'éclaire brièvement, en vert ou en rouge */
const chiffre = n => n.tagName === 'TR' ? $('td.num b', n) : $('span', n), suivis = () => $$('#tabs button,#main tr.go[data-v]'), valeurs = () => new Map(suivis().map(n => [n.dataset.v, parse(chiffre(n)?.textContent)]));
function eclaire(av) {
  if (calm() || document.hidden) return; const ap = valeurs();
  for (const n of suivis()) { const a = av.get(n.dataset.v), b = ap.get(n.dataset.v), c = chiffre(n); if (a == null || b == null || a === b || !c) continue; c.classList.remove('monte', 'baisse'); void c.offsetWidth; c.classList.add(b > a ? 'monte' : 'baisse'); }
}
/* actualisation sans bouger la page ni les tableaux qui défilent */
function rafraichir() {
  const q = '.sheet,.scroll,.tabx', y = scrollY, x = $$(q, $('#main')).map(n => n.scrollLeft), av = valeurs(); render(true); scrollTo(0, y); eclaire(av);
  $$(q, $('#main')).forEach((n, i) => { if (x[i]) n.scrollLeft = x[i]; });
}
function peindre(doux) {
  const foc = document.activeElement?.dataset?.k, v = view(), b = book(), F = FA(), t = totals(F, b), pane = !['watchlist', 'screener', 'reglages', 'comparer'].includes(v);
  document.title = `${VIEWS[v]} – Portefeuille`;
  if (pose($('#nav'), Object.entries(VIEWS).filter(([k]) => !['reglages', 'bilan', 'comparer'].includes(k)).map(([k, n]) => `<a href="#${k}" data-k="nav:${k}" ${k === ({ bilan: 'performance', comparer: 'watchlist' }[v] || v) ? 'aria-current="page"' : ''}${k === 'screener' ? ' class="ailleurs"' : k === 'watchlist' && v === 'screener' ? ' class="ici"' : ''}>${ic(k)}${k === 'apercu' ? `<span class="long">${n}</span><span class="court">Accueil</span>` : k === 'performance' ? `<span class="long">${n}</span><span class="court">Perf.</span>` : `<span>${n}</span>`}</a>`).join(''), true)) { const nv = $('#nav'), c = $('[aria-current]', nv); nv.scrollLeft = c ? c.offsetLeft - nv.offsetLeft - (nv.clientWidth - c.offsetWidth) / 2 : 0; }
  status(b); $('#gear').toggleAttribute('aria-current', v === 'reglages'); const late = lie.cle ? !!lie.etat && lie.etat !== 'reseau' || !storageOK : (S.settings.unsaved || 0) >= 5 || !storageOK; $('#gear').classList.toggle('old', late); $('#gear').title = late ? lie.cle ? 'Réglages : la synchronisation est arrêtée' : 'Réglages : pense à télécharger une sauvegarde' : 'Réglages';
  $('#tabs').hidden = !pane; $('#hero').classList.toggle('compact', v !== 'apercu');
  pose($('#tabs'), [['ALL', 'Tout'], ...Object.entries(ACC)].map(([k, n]) => `<button data-act="acc" data-v="${k}" data-k="acc:${k}" aria-pressed="${k === U.acc}"><b>${n}</b><span>${eurT(k === 'ALL' ? totals(ALL, b).value : totals([k], b).value)}</span></button>`).join(''), doux);
  if (S.vide) { $('#tabs').hidden = true; $('#hero').innerHTML = '<h1 class="title">Portefeuille</h1>'; pose($('#main'), accueil(), doux); return; }
  hero(v, t, F); if (pose($('#main'), PAGES[v](F, b, t), doux) || v === 'operations' || v === 'screener') AFTER[v]?.(F, b, t, doux);
  const ou = v + U.acc; if (!doux && ou !== U.ou) entree(v !== U.ouv); U.ou = ou; U.ouv = v;
  if (foc) $(`[data-k="${CSS.escape(foc)}"]`)?.focus({ preventScroll: true });
}
/* cours détenus, du plus ancien au plus récent : cryptos d'un côté, actions et ETF de l'autre */
const releves = (b, crypto) => held(b).filter(p => (A(p.asset).type === 'Crypto') === crypto && S.prices[p.asset]?.t).map(p => ({ n: A(p.asset).name, t: S.prices[p.asset].t })).sort((x, y) => x.t < y.t ? -1 : 1);
const dernier = (b, crypto) => releves(b, crypto).at(-1)?.t;
function fresh(b) {
  const c = dernier(b, true), a = dernier(b, false), l = [];
  if (c) l.push(`Cryptos : ${quand(c)}`); if (a) l.push(`actions et ETF : ${quand(a)}`);
  return l.length ? cap(l.join(', ')) + '.' : '';
}
const ligneMaj = b => { const c = fresh(b), s = texteSync(); return `<small class="maj">${esc(c)}${s ? ` <span class="sync">${esc(s)}</span>` : ''}</small>`; };
function status(b) {
  const l = releves(b, false), d = l.at(-1)?.t, el = $('#status'), age = t => (Date.now() - Date.parse(t)) / 864e5;
  const old = d && age(d) > 4, seuls = old ? [] : l.filter(x => age(x.t) > 10).map(x => x.n);
  el.classList.toggle('old', !!old || seuls.length > 0); $('.lbl', el).textContent = d ? `Cours du ${dShort(d)}` : 'Cours';
  el.title = old ? 'Les cours des actions et ETF ont plus de 4 jours' : seuls.length ? `Cours de plus de 10 jours : ${seuls.join(', ')}` : `Derniers cours. ${fresh(b)}`;
}
function hero(v, t, F) {
  const h = $('#hero');
  if (v !== 'apercu') {
    const sub = { positions: `${eur(t.hold)} investis en bourse et en cryptos, ${eur(t.cash)} de liquidités.${ligneMaj(book())}`, operations: 'Chaque achat, vente, versement ou dividende met à jour tout le reste.', dividendes: 'Montants reçus, au mois où ils ont été versés.', performance: 'Les versements sont retirés du calcul : seule compte la variation des placements.', bilan: 'Une année en une page. Chaque nouvelle année s\'ajoute seule.', comparer: 'Valorisation, croissance, rentabilité, cours et points de chacune.', watchlist: 'Les valeurs que tu surveilles et tes positions fictives.', screener: 'Les 503 actions du S&P 500, filtrées et triées selon tes critères.', reglages: 'Cours automatiques, sauvegarde, affichage et contrôle des données importées.' }[v];
    h.innerHTML = `<h1 class="title">${VIEWS[v]}</h1><p class="sentence">${sub}</p>`; U.last = null; return;
  }
  if (!$('.total', h)) h.innerHTML = '<div class="heroline"><div><h1 class="total"></h1><p class="sentence"></p></div><div id="hr"></div></div><div class="herochart"></div><div class="key"><span style="--c:var(--btn)"><i></i>Valeur du portefeuille</span><span style="--c:var(--onband2)"><i></i>Total versé</span></div>';
  $('#hr').innerHTML = seg('range', U.range, [['6', '6 mois'], ['12', '1 an'], ['all', 'Depuis le début']], 'Période');
  $('.sentence', h).innerHTML = `<b>${eur(t.paid)}</b> versés, <b>${eurS(t.gain)}</b> de ${t.gain < 0 ? 'moins' : 'plus'}-value (${pctS(t.gp)})${(j => j ? `, <b>${eurS(j.g)}</b> aujourd'hui` : '')(jour(F, book()))}${ligneMaj(book())}`;
  count($('.total', h), t.value);
  let rows = series(F); if (U.range !== 'all') rows = rows.slice(-U.range - 1);
  const box = $('.herochart', h);
  if (rows.length) heroChart(box, rows); else box.innerHTML = '<p class="empty">Ajoute un versement et un achat pour voir la courbe.</p>';
}
function count(n, to) {
  const put = v => { const [i, d] = N2.formatToParts(v).reduce((r, p) => { p.type === 'decimal' ? r.push(',') : p.type === 'fraction' ? r[r.length - 1] += p.value : r[0] += p.value; return r; }, ['']); n.innerHTML = `${clean(i)}<small>${d}\u00a0€</small>`; };
  if (discret) { U.last = null; n.innerHTML = `${CACHE}<small>\u00a0€</small>`; return; } const from = U.last; U.last = to; if (from == null || from === to || calm() || document.hidden) return put(to);
  const t0 = performance.now(); (function f(t) { if (U.last !== to || !n.isConnected) return; const k = Math.min(1, Math.max(0, (t - t0) / 560)), e = 1 - (1 - k) ** 3; put(from + (to - from) * e); if (k < 1) requestAnimationFrame(f); })(t0);
}
const div = (cells, c = '') => `<tr${c}>${cells.join('')}</tr>`;
const td = (h, c = '') => `<td${c ? ` class="${c}"` : ''}>${h}</td>`;
const th = (h, c = '') => `<th scope="col"${c ? ` class="${c}"` : ''}>${h}</th>`;

/* ---------- pages ---------- */
const PAGES = {
  apercu(F, b, t) {
    const sr = series(F), cur = sr.at(-1), y = curMonth().slice(0, 4), yr = years(F).find(r => r.y === y), hs = held(b).filter(p => F.includes(p.acc)).sort((a, c) => c.value - a.value);
    const live = cur && cur.m === curMonth(), dv = S.ops.filter(o => o.type === 'dividende' && F.includes(o.acc)), dy = dv.filter(o => o.date.startsWith(y)).reduce((s, o) => s + o.amount, 0), da = dv.reduce((s, o) => s + o.amount, 0);
    const src = [['Positions en cours', t.latent], ['Ventes', t.real], ['Dividendes', t.div], ['Intérêts', t.int], ['Frais', -t.fees], ['Ajustements', t.adj]].filter(r => Math.abs(r[1]) >= .005), neg = Math.max(0, ...src.map(r => -r[1])), pos = Math.max(0, ...src.map(r => r[1])), span = neg + pos || 1;
    const ops = sorted().filter(o => F.includes(o.acc) && o.type !== 'ajustement' && o.type !== 'interet' && o.p !== '?').reverse().slice(0, 6);
    const der = c => `<section class="block${c}"><div class="head"><h2>Dernières opérations</h2><a href="#operations">Tout voir</a></div>
        ${ops.length ? `<table><tbody>${ops.map(o => div([td(dOp(o), 'date'), td(`${TYPES[o.type]}${o.asset ? ` <b>${esc(A(o.asset).name)}</b>` : ''}`), td(tag(o.acc), 'opt'), o.type === 'gratuit' ? td('Offert', 'num muted') : td(o.type === 'split' ? '' : eurS(cashOf(o)), 'num')])).join('')}</tbody></table>` : '<p class="note">Aucune opération.</p>'}</section>`, pile = hs.length > 7;
    return `<dl class="stats">
      <div><dt>${cap(MOIS[+curMonth().slice(5) - 1])}, en cours</dt><dd class="${cls(live ? cur.perf : 0)}">${eurS(live ? cur.perf : 0)}<small>${pctS(live ? cur.pp : 0)} sur le mois</small></dd></div>
      <div><dt><a href="#bilan" title="Voir le bilan">Année ${y}</a></dt><dd class="${cls(yr?.perf)}">${eurS(yr?.perf ?? 0)}<small>${pctS(yr?.pp ?? 0)}${F.length === 1 && F[0] === 'CRYPTO' ? '' : yr?.idx.sp500 != null ? `, S&amp;P 500 ${pctS(yr.idx.sp500)}${yr.to !== yr.last ? ` à fin ${MOIS[+yr.to.slice(5) - 1]}` : ''}` : ''}</small></dd></div>
      <div><dt>Dividendes ${y}</dt><dd>${eur(dy)}<small>${eur(da)} depuis le début</small></dd></div>
      <div><dt>Liquidités</dt><dd>${eur(t.cash)}<small>${pct(t.value ? t.cash / t.value : 0)} du portefeuille</small></dd></div></dl>
    ${mesValeurs(F, b)}
    ${suivre7(F, b)}
    <div class="cols">
      <section class="block"><div class="head"><h2>Répartition</h2>${seg('alloc', U.alloc, [['pos', 'Positions'], ['type', 'Type'], ['zone', 'Zone'], ['sector', 'Secteur']], 'Répartir par')}</div>${alloc(F, b, t)}</section>
      ${pile ? '<div class="pile">' : ''}<section class="block"><div class="head"><h2>D'où vient la plus-value</h2></div><ul class="src">${src.map(([n, v]) => `<li><span>${n}</span><span class="axis"><u style="left:${neg / span * 100}%"></u><i class="${v < 0 ? 'neg' : ''}" style="left:${(v < 0 ? neg + v : neg) / span * 100}%;width:${Math.abs(v) / span * 100}%"></i></span><span class="num ${cls(v)}">${eurS(v)}</span></li>`).join('')}<li class="sum"><span>Total</span><span></span><span class="num">${eurS(t.gain)}</span></li></ul></section>${pile ? der('') + '</div>' : ''}
    </div>${pile ? '' : der(' full')}
    ${F.includes('PEA') ? `<section class="block full"><div class="head"><h2>Objectifs de répartition</h2><button class="btn soft" data-act="goals">${longCourt('Modifier les objectifs', 'Modifier')}</button></div>${goals(F, b)}</section>` : ''}
    <section class="block full"><div class="head"><h2>Gains et pertes par position</h2><a href="#positions">Détail des positions</a></div>${posTable(hs, true)}</section>`;
  },
  positions(F, b, t) {
    const S0 = U.sort, get = { name: p => A(p.asset).name.toLowerCase(), qty: p => p.qty, pru: p => p.pru, price: p => p.price, jour: p => M[cle(p.asset)]?.c ?? -999, cost: p => p.cost, value: p => p.value, gain: p => p.gain, gp: p => p.gp ?? -9 }[S0.k];
    const H = [['name', 'Actif'], ['qty', 'Quantité', 'num opt'], ['pru', 'PRU', 'num opt o2'], ['price', 'Cours', 'num opt'], ['jour', 'Jour', 'num opt'], ['cost', 'Investi', 'num opt o2'], ['value', 'Valeur', 'num'], ['gain', 'Gain', 'num'], ['gp', 'Gain %', 'num opt']];
    const groups = F.map(a => {
      const ps = held(b).filter(p => p.acc === a).sort((x, y) => (get(x) < get(y) ? -1 : 1) * S0.d), ta = totals([a], b); if (!ps.length && !ta.paid) return '';
      return `<tbody><tr class="group"><td colspan="11">${ACC[a]}</td></tr>${ps.map(p => posRow(p, ta.value)).join('')}
        <tr class="cash"><td>Liquidités</td><td class="opt"></td><td class="opt o2"></td><td class="opt"></td><td class="opt"></td><td class="opt o2"></td><td class="num">${eur(ta.cash)}</td><td></td><td class="opt"></td><td class="num opt o1">${pct(ta.value ? ta.cash / ta.value : 0)}<span class="w ${a}"><i style="width:${Math.max(0, ta.cash / ta.value * 100)}%"></i></span></td><td class="an1"></td></tr>
        <tr class="tot"><td>Total</td><td class="opt"></td><td class="opt o2"></td><td class="opt"></td><td class="opt"></td><td class="num opt o2">${eur(ps.reduce((s, p) => s + p.cost, 0))}</td><td class="num">${eur(ta.value)}</td><td class="num ${cls(ta.latent)}">${eurS(ta.latent)}${ps.length ? `<span class="sub mob ${cls(ta.latent)}">${pctS(ta.latent / ps.reduce((s, p) => s + p.cost, 0))}</span>` : ''}</td><td class="num opt ${cls(ta.latent)}">${pctS(ps.length ? ta.latent / ps.reduce((s, p) => s + p.cost, 0) : null)}</td><td class="opt o1"></td><td class="an1"></td></tr></tbody>`;
    }).join('');
    const closed = b.list.filter(p => F.includes(p.acc) && p.sold && !p.qty).sort((a, c) => a.last < c.last ? 1 : -1);
    return `${held(b).some(p => F.includes(p.acc)) ? '<div class="filters neuf"><button class="btn soft" data-act="simu"><span class="long">Simuler une vente</span><span class="court">Simuler</span></button><button class="btn soft" data-act="resultats"><span class="long">Dates de résultats</span><span class="court">Résultats</span></button><a class="btn soft" href="#comparer"><span class="long">Comparer deux actions</span><span class="court">Comparer</span></a></div>' : ''}<div class="sheet colle"><table class="posi"><thead><tr>${H.map(([k, n, c = '']) => `<th scope="col" class="${c}" ${S0.k === k ? `aria-sort="${S0.d < 0 ? 'descending' : 'ascending'}"` : ''}><button data-act="sort" data-v="${k}" data-k="sort:${k}">${n}</button></th>`).join('')}${th('Poids', 'num opt o1')}${th('Sur un an', 'an1 neuf')}</tr></thead>${groups}</table></div>
    ${blocExpo(F, b)}
    <section class="block full"><div class="head"><h2>Positions clôturées</h2>${closed.length ? `<span class="muted">Résultat des ventes : <b class="${cls(t.real)}">${eurS(t.real)}</b></span>` : ''}</div>
    ${closed.length ? `<div class="sheet"><table><thead><tr>${th('Actif')}${th('Compte', 'opt')}${th('Période', 'opt')}${th('Acheté', 'num opt')}${th('Vendu', 'num')}${th('Résultat', 'num')}${th('%', 'num opt')}</tr></thead><tbody>${closed.map(p => `<tr class="go" data-act="asset" data-v="${p.acc}|${p.asset}">${td(`<button class="lk" data-act="asset" data-v="${p.acc}|${p.asset}">${esc(A(p.asset).name)}</button>`)}${td(tag(p.acc), 'opt')}${td(`${mShort(p.first)} à ${mShort(p.last)}`, 'opt muted')}${td(eur(p.soldCost), 'num opt')}${td(eur(p.sold), 'num')}${td(`${eurS(p.real)}<span class="sub mob ${cls(p.real)}">${pctS(p.real / p.soldCost)}</span>`, 'num ' + cls(p.real))}${td(pctS(p.real / p.soldCost), 'num opt ' + cls(p.real))}</tr>`).join('')}</tbody></table></div>` : '<p class="note">Aucune position entièrement vendue sur ce compte.</p>'}</section>`;
  },
  operations(F) {
    const ys = [...new Set(S.ops.filter(o => F.includes(o.acc)).map(o => o.date.slice(0, 4)))].sort().reverse();
    return `<div class="filters"><input id="opq" type="search" placeholder="Rechercher un actif ou une note" aria-label="Rechercher" value="${esc(U.opQ)}">
      <select id="opt" aria-label="Type d'opération"><option value="">Tous les types</option>${Object.entries(TYPES).map(([k, n]) => `<option value="${k}" ${U.opT === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <select id="opy" aria-label="Année"><option value="">Toutes les années</option>${ys.map(y => `<option ${U.opY === y ? 'selected' : ''}>${y}</option>`).join('')}</select><span class="sp"></span><button class="btn soft" data-act="csv">Exporter en CSV</button></div><div id="opl"></div>`;
  },
  dividendes(F, b) {
    const bloc = divBloc(F) + calDiv(F), dv = S.ops.filter(o => o.type === 'dividende' && F.includes(o.acc)); if (!dv.length) return `${bloc}<div class="empty"><p>${U.acc === 'CRYPTO' ? 'Les cryptos ne versent pas de dividendes.' : 'Aucun dividende enregistré sur ce compte.'}</p>${U.acc === 'CRYPTO' ? '' : '<button class="btn main" data-act="add" data-v="dividende">Ajouter un dividende</button>'}</div>`;
    const ys = [...new Set(dv.map(o => o.date.slice(0, 4)))].sort(), y = ys.includes(U.divY) ? U.divY : ys.at(-1), sum = (f) => dv.filter(f).reduce((s, o) => s + o.amount, 0), of = o => o.date.startsWith(y);
    const as = [...new Set(dv.filter(of).map(o => o.acc + '|' + o.asset))].map(k => { const [a, id] = k.split('|'); return { a, id, m: MOIS.map((_, i) => sum(o => of(o) && o.acc === a && o.asset === id && +o.date.slice(5, 7) === i + 1)) }; }).sort((p, q) => q.m.reduce((s, v) => s + v) - p.m.reduce((s, v) => s + v));
    const int = S.ops.filter(o => o.type === 'interet' && F.includes(o.acc)).reduce((s, o) => s + o.amount, 0), n2 = v => discret ? CACHE : N2.format(v), c = v => v ? n2(v) : '<span class="muted">·</span>';
    const yl = b.list.filter(p => F.includes(p.acc) && p.div).sort((p, q) => q.div / (q.cost + q.soldCost) - p.div / (p.cost + p.soldCost));
    return `${bloc}<section class="block full"><div class="head"><h2>${eur(sum(of))} en ${y}</h2>${seg('divy', y, ys.map(v => [v, v]), 'Année')}</div><div class="plot low" id="divc"></div>
    <div class="sheet fixe opt" style="margin-top:22px"><table><thead><tr>${th('Actif')}${MC.map(m => th(m, 'num')).join('')}${th('Total', 'num')}</tr></thead><tbody>${as.map(r => div([td(`<button class="lk" data-act="asset" data-v="${r.a}|${r.id}">${esc(A(r.id).name)}</button>`), ...r.m.map(v => td(c(v), 'num')), td(`<b>${n2(r.m.reduce((s, v) => s + v))}</b>`, 'num')])).join('')}<tr class="tot">${td('Total')}${MOIS.map((_, i) => td(c(as.reduce((s, r) => s + r.m[i], 0)), 'num')).join('')}${td(n2(sum(of)), 'num')}</tr></tbody></table></div>
    <ul class="mob divm">${as.map(r => `<li><span><button class="lk" data-act="asset" data-v="${r.a}|${r.id}">${esc(A(r.id).name)}</button><span class="sub">${r.m.map((v, i) => v ? `${MC[i]}\u00a0: ${eur(v)}` : '').filter(Boolean).join(', ')}</span></span><b class="num">${eur(r.m.reduce((s, v) => s + v))}</b></li>`).join('')}<li class="sum"><span>Total</span><b class="num">${eur(sum(of))}</b></li></ul></section>
    <div class="cols"><section class="block"><div class="head"><h2>Année par année</h2></div><table><thead><tr>${th('Année')}${th('Reçu', 'num')}${th('Évolution', 'num')}</tr></thead><tbody>${ys.map((v, i) => { const a = sum(o => o.date.startsWith(v)), p = i ? sum(o => o.date.startsWith(ys[i - 1])) : 0; return div([td(v), td(eur(a), 'num'), td(p >= 1 ? pctS(a / p - 1) : '–', 'num')]); }).join('')}<tr class="tot">${td('Total')}${td(eur(sum(() => 1)), 'num')}<td></td></tr></tbody></table>${int ? `<p class="note" style="margin-top:12px">S'y ajoutent ${eur(int)} d'intérêts sur les liquidités.</p>` : ''}</section>
    <section class="block"><div class="head"><h2>Rendement par actif</h2></div><table><thead><tr>${th('Actif')}${th('Investi', 'num opt')}${th('Reçu', 'num')}${th('Rendement', 'num')}</tr></thead><tbody>${yl.map(p => div([td(esc(A(p.asset).name) + (p.qty ? '' : ' <span class="muted">vendu</span>')), td(eur(p.cost + p.soldCost), 'num opt'), td(`${eur(p.div)}<span class="sub mob">sur ${eur(p.cost + p.soldCost)}</span>`, 'num'), td(pct(p.div / (p.cost + p.soldCost)), 'num')])).join('')}</tbody></table><p class="note" style="margin-top:12px">Total des dividendes reçus depuis l'achat, rapporté au montant investi.</p></section></div>`;
  },
  performance: (F, b, t) => pagePerf(F, b, t),
  bilan: F => pageBilan(F),
  comparer: () => pageComparer(),
  screener: () => pageScreener(),
  watchlist() {
    const fx = S.fict.map((f, i) => { const p = priceEUR(f.asset), v = p == null ? null : p * f.qty; return { ...f, i, p, v, g: v == null ? null : v - f.invested }; }), inv = fx.reduce((s, f) => s + f.invested, 0), val = fx.reduce((s, f) => s + (f.v ?? f.invested), 0);
    const wLigne = n => { const t = trouve(n), m = M[t]; if (!m) return `<span>${esc(n)}<span class="sub">Cours indisponible</span></span>`; const hb = m.h ? m.p / m.h - 1 : null; return `<span class="wn"><button class="lk" data-act="cote" data-v="${esc(t)}">${esc(n)}</button>${nouveaux(t).length ? '<small class="nv">Nouveau</small>' : ''}<span class="sub">${[hb == null ? '' : hb > -.005 ? 'Au plus haut' : `${pctS(hb)} ${longCourt('du plus haut', 'du haut')}`, peW(t)].filter(Boolean).map(x => `<span>${x}</span>`).join(' ')}</span></span><span class="wp">${prixE(enEUR(m.p, t))}<span class="sub ${clsV(m.c)}">${varPct(m.c)}</span></span><button class="ib${alertesDe(t).length ? ' set' : ''}" data-act="alerte" data-v="${esc(t)}" aria-label="Alerte de prix sur ${esc(n)}" title="Alerte de prix">${ic('bell')}</button>`; };
    return `<datalist id="lw">${cotes().map(t => `<option value="${esc(nomCote(t))}">`).join('')}</datalist><p class="note intro">Cours en euros, variation de la dernière séance et écart avec le plus haut sur un an. P/E « faussé » : un élément exceptionnel déforme le bénéfice. Touche un nom pour ouvrir sa fiche, la cloche pour poser une alerte de prix.</p><div class="filters neuf">${seg('wv', U.wv, Object.entries(CLASSE), 'Classer')}<span class="sp"></span><a class="btn soft" href="#screener">${longCourt('Screener S&amp;P 500', 'Screener')}</a><button class="btn soft" data-act="europe">${longCourt('Actions européennes', 'Europe')}</button><a class="btn soft" href="#comparer">${longCourt('Comparer deux actions', 'Comparer')}</a></div>` + (U.wv !== 'liste' ? classement(wLigne) : S.watch.map((w, i) => `<section class="block ${i ? 'full' : ''}"><div class="head"><h2>${esc(w.name)}</h2></div><div class="board">${w.groups.map((g, j) => !g.items.length ? '' : `<div${g.sector ? '' : ' class="flat"'}>${g.sector ? `<h3>${esc(g.sector)}</h3>` : ''}<ul>${g.items.map((n, k) => `<li>${wLigne(n)}<button class="ib" data-act="wdel" data-v="${i},${j},${k}" aria-label="Retirer ${esc(n)}">${ic('x')}</button></li>`).join('')}</ul></div>`).join('')}</div><form class="ajout" data-form="watch" data-v="${i}"><input name="n" list="lw" placeholder="Ajouter une valeur" aria-label="Ajouter une valeur à ${esc(w.name)}" autocomplete="off">${w.groups.some(g => g.sector) ? `<select name="g" aria-label="Secteur"><option value="">Secteur</option>${w.groups.map((g, j) => g.sector ? `<option value="${j}">${esc(g.sector)}</option>` : '').join('')}<option value="+">Nouveau secteur…</option></select><input name="s" placeholder="Nom du secteur" aria-label="Nom du nouveau secteur" autocomplete="off" hidden>` : ''}<button class="btn soft">Ajouter</button></form></section>`).join('')) +
    `<section class="block full"><div class="head"><h2>Positions fictives</h2><button class="btn soft" data-act="fict">${longCourt('Ajouter une position fictive', 'Ajouter')}</button></div>${fx.length ? `<div class="sheet"><table><thead><tr>${th('Actif')}${th('Quantité', 'num opt')}${th('Investi', 'num opt')}${th('Cours', 'num opt')}${th('Valeur', 'num')}${th('Gain', 'num')}${th('%', 'num opt')}<th class="acts"></th></tr></thead><tbody>${fx.map(f => div([td(`<b>${esc(A(f.asset).name)}</b>`), td(qty(f.qty), 'num opt'), td(eur(f.invested), 'num opt'), td(eur(f.p), 'num opt'), td(eur(f.v), 'num'), td(`${eurS(f.g)}<span class="sub mob ${cls(f.g)}">${pctS(f.g == null ? null : f.g / f.invested)}</span>`, 'num ' + cls(f.g)), td(pctS(f.g == null ? null : f.g / f.invested), 'num opt ' + cls(f.g)), td(`<button class="ib" data-act="fdel" data-v="${f.i}" aria-label="Supprimer ${esc(A(f.asset).name)}">${ic('bin')}</button>`, 'acts')])).join('')}<tr class="tot">${td('Total')}<td class="opt"></td>${td(eur(inv), 'num opt')}<td class="opt"></td>${td(eur(val), 'num')}${td(`${eurS(val - inv)}<span class="sub mob ${cls(val - inv)}">${pctS(val / inv - 1)}</span>`, 'num ' + cls(val - inv))}${td(pctS(val / inv - 1), 'num opt ' + cls(val - inv))}<td class="acts"></td></tr></tbody></table></div>` : '<p class="note">Aucune position fictive.</p>'}</section>`;
  },
  reglages() {
    const n = S.settings.unsaved || 0, l = S.settings.backup, miss = feuille() ? tickers().filter(t => S.settings.miss?.includes(t)) : [];
    return `<div>
    <div class="set"><h2>Synchronisation</h2><div>${syncHTML()}</div></div>
    <div class="set"><h2>Cours automatiques</h2><div><p class="note">Tout se met à jour seul tant que le site est ouvert. Les cryptos viennent de CoinGecko, chaque minute. Les actions, les ETF et le taux euro/dollar viennent de Google Finance, par une feuille Google qui ne contient que des cours publics, rien sur ton portefeuille. Le site la relit toutes les 2 minutes ; Google peut avoir jusqu'à 20 minutes de retard, et les cours ne bougent pas quand la Bourse est fermée.</p>
      <p class="note" style="margin-top:10px">${cotes().length || 'Plus de 500'} actions et ETF y sont déjà. Pour en suivre un autre, <a href="https://docs.google.com/spreadsheets/d/${esc(feuille() || FEUILLE)}/edit" target="_blank" rel="noopener">ouvre la feuille</a> et écris son code (par exemple EPA:MC) dans la première case vide de la colonne A. Le cours s'affiche seul à côté.</p>
      <form class="row" data-form="sheet"><input name="u" type="url" placeholder="https://docs.google.com/spreadsheets/d/…" aria-label="Lien de la feuille de cours" value="${esc(feuille() ? `https://docs.google.com/spreadsheets/d/${feuille()}/edit` : '')}"><button class="btn main">Activer</button>${feuille() ? '<button type="button" class="btn soft" data-act="sheetoff">Désactiver</button>' : ''}</form><p class="err" id="sheeterr" hidden></p>
      ${miss.length ? `<p class="note" style="margin-top:12px">Absents de la feuille : ${miss.map(esc).join(', ')}. Vérifie leur code, puis écris-le dans la première case vide de la colonne A de la feuille.</p>` : ''}</div></div>
    <div class="set"><h2>Sauvegarde</h2><div><p class="note">${lie.cle ? 'Tes données sont dans ce navigateur et dans ton projet GitHub privé.' : 'Tes données restent dans ce navigateur, sur cet appareil. Elles disparaissent si tu effaces les données de navigation : garde une copie de temps en temps.'}</p>${storageOK ? '' : '<p class="err">Ce navigateur bloque l\'enregistrement local. Tes changements seront perdus à la fermeture : télécharge une sauvegarde.</p>'}
      <p style="margin-top:10px">${n ? `<b>${n} modification${n > 1 ? 's' : ''}</b> depuis ${l ? `la sauvegarde du ${dShort(l)}` : "l'import du Google Sheet"}.` : 'Rien à sauvegarder pour le moment.'}</p>
      <div class="row"><button class="btn main" data-act="backup">Télécharger une sauvegarde</button><button class="btn soft" data-act="restore">Restaurer une sauvegarde</button><button class="btn soft" data-act="csv">Exporter les opérations en CSV</button></div>${autoHTML()}</div></div>
    <div class="set"><h2>Affichage</h2><div>${seg('theme', S.settings.theme || 'auto', [['auto', 'Comme le système'], ['light', 'Clair'], ['dark', 'Sombre']], 'Thème')}</div></div>
</div>`;
  }
};
/* ---------- morceaux de page ---------- */
const posRow = (p, tot) => `<tr class="go" data-act="asset" data-v="${p.acc}|${p.asset}">${td(`<button class="lk" data-act="asset" data-v="${p.acc}|${p.asset}" data-k="as:${p.acc}|${p.asset}">${esc(A(p.asset).name)}</button>${p.noprice ? '<span class="sub">Cours à renseigner</span>' : ''}${(m => m?.c == null ? '' : `<span class="sub mob ${dujour(m) ? clsV(m.c) : ''}">${varPct(m.c)} ${dujour(m) ? A(p.asset).type === 'Crypto' ? 'sur 24 h' : "aujourd'hui" : 'le ' + dShort(m.t)}</span>`)(M[cle(p.asset)])}`)}${td(qty(p.qty), 'num opt')}${td(eur(p.pru), 'num opt o2')}${td(prixE(p.price), 'num opt')}${tdJour(p)}${td(eur(p.cost), 'num opt o2')}${td(`<b>${eur(p.value)}</b>`, 'num')}${td(`${eurS(p.gain)}<span class="sub mob ${cls(p.gain)}">${pctS(p.gp)}</span>`, 'num ' + cls(p.gain))}${td(pctS(p.gp), 'num opt ' + cls(p.gain))}${td(`${pct(p.value / tot)}<span class="w ${p.acc}"><i style="width:${p.value / tot * 100}%"></i></span>`, 'num opt o1')}${td(mini(cle(p.asset)), 'an1 neuf')}</tr>`;
function posTable(ps) {
  if (!ps.length) return '<p class="note">Aucune position ouverte sur ce compte.</p>';
  const s = [...ps].sort((a, b) => b.gain - a.gain), neg = Math.max(0, ...s.map(p => -p.gain)), pos = Math.max(0, ...s.map(p => p.gain)), span = neg + pos || 1;
  const cpt = U.acc === 'ALL'; return `<ul class="src pos${cpt ? ' cpt' : ''}">${s.map(p => `<li><span><button class="lk" data-act="asset" data-v="${p.acc}|${p.asset}">${esc(A(p.asset).name)}</button></span>${cpt ? `<span class="opt">${tag(p.acc)}</span>` : ''}<span class="axis"><u style="left:${neg / span * 100}%"></u><i class="${p.gain < 0 ? 'neg' : ''}" style="left:${(p.gain < 0 ? neg + p.gain : neg) / span * 100}%;width:${Math.abs(p.gain) / span * 100}%"></i></span><span class="num ${cls(p.gain)}">${eurS(p.gain)}</span><span class="num muted">${pctS(p.gp)}</span></li>`).join('')}</ul>`;
}
function alloc(F, b, t) {
  const hs = held(b).filter(p => F.includes(p.acc)), m = new Map(), add = (k, v, c) => { const r = m.get(k) || { v: 0, c }; r.v += v; m.set(k, r); }; let note = '';
  const N = { ETF: 'ETF', Action: 'Actions', Crypto: 'Cryptos' };
  if (U.alloc === 'pos') { hs.forEach(p => add(A(p.asset).name, p.value, p.acc)); add('Liquidités', t.cash); }
  if (U.alloc === 'type') { hs.forEach(p => add(N[A(p.asset).type], p.value)); add('Liquidités', t.cash); }
  if (U.alloc === 'zone') { hs.filter(p => A(p.asset).type !== 'Crypto').forEach(p => add(A(p.asset).zone || 'Non précisée', p.value)); note = 'Actions et ETF, hors cryptos et liquidités.'; }
  if (U.alloc === 'sector') { hs.filter(p => A(p.asset).type === 'Action').forEach(p => add(A(p.asset).sector || 'Non précisé', p.value)); note = 'Actions seulement, hors ETF, cryptos et liquidités.'; }
  const rows = [...m].filter(r => r[1].v > .004).sort((a, c) => c[1].v - a[1].v), tot = rows.reduce((s, r) => s + r[1].v, 0), mx = rows[0]?.[1].v || 1;
  if (!rows.length) return '<p class="note">Rien à répartir ici pour ce compte.</p>';
  const key = U.alloc === 'pos' && F.length > 1 ? `<p style="display:flex;gap:18px;margin-bottom:8px">${F.map(tag).join('')}</p>` : '';
  return key + `<ul class="alloc">${rows.map(([k, r]) => `<li><span>${esc(k)}</span><span class="track ${r.c || ''}"><i style="width:${r.v / mx * 100}%${k === 'Liquidités' ? ';--c:var(--faint)' : ''}"></i></span><b class="num">${pct(r.v / tot)}</b><span class="num muted">${eur(r.v)}</span></li>`).join('')}</ul>${note ? `<p class="note" style="margin-top:10px">${note}</p>` : ''}`;
}
function goalSets(F, b) {
  const h = held(b), pea = h.filter(p => p.acc === 'PEA'), T = S.targets, sum = a => a.reduce((s, p) => s + p.value, 0), t = totals(['PEA'], b), etf = pea.filter(p => A(p.asset).type === 'ETF'), geo = h.filter(p => A(p.asset).type !== 'Crypto'), out = [];
  if (F.length > 1) out.push({ k: 'zone', n: 'Zones géographiques', s: 'actions et ETF, PEA et CTO', r: Object.keys(T.zone).map(z => [z, z, sum(geo.filter(p => A(p.asset).zone === z)) / (sum(geo) || 1), T.zone[z]]) });
  out.push({ k: 'pea', n: 'Contenu du PEA', s: 'liquidités comprises', r: [['ETF', 'ETF', sum(etf) / (t.value || 1), T.pea.ETF], ['Action', 'Actions', sum(pea.filter(p => A(p.asset).type === 'Action')) / (t.value || 1), T.pea.Action], ['Liquidités', 'Liquidités', t.cash / (t.value || 1), T.pea['Liquidités']]] });
  const ids = [...new Set([...Object.keys(T.etf), ...etf.map(p => p.asset)])];
  out.push({ k: 'etf', n: 'ETF du PEA', s: 'en montant investi', r: ids.map(i => [i, A(i).name, (etf.find(p => p.asset === i)?.cost || 0) / (etf.reduce((s, p) => s + p.cost, 0) || 1), T.etf[i] || 0]) });
  return out;
}
const goals = (F, b) => `<div class="goals">${goalSets(F, b).map(g => `<div class="goal"><h3>${g.n}</h3><p class="note">${cap(g.s)}</p><ul>${g.r.map(([, n, v, o]) => { const d = Math.round((v - o) * 100); return `<li><p><span>${esc(n)}</span><span class="num"><b>${pct(v)}</b> <span class="muted">pour ${clean(N0.format(o * 100))}\u00a0% visés</span></span></p><div class="track" role="img" aria-label="${esc(n)} : ${pct(v)}, objectif ${N0.format(o * 100)} %, écart ${d > 0 ? '+' : ''}${d} points"><i style="width:${Math.min(100, v * 100)}%"></i><u style="left:${o * 100}%"></u></div></li>`; }).join('')}</ul></div>`).join('')}</div>`;
const idxFor = F => F.length === 1 && F[0] === 'CRYPTO' ? ['sp500', 'btc', 'eth'] : ['sp500', 'world', 'ndx', 'cac40'];

const AFTER = {
  operations: (F, b, t, doux) => opList(doux),
  dividendes(F) {
    const box = $('#divc'); if (!box) return; const y = $('[data-act=divy][aria-pressed=true]').dataset.v, d = S.ops.filter(o => o.type === 'dividende' && F.includes(o.acc) && o.date.startsWith(y));
    barChart(box, MOIS.map((m, i) => { const l = d.filter(o => +o.date.slice(5, 7) === i + 1), v = l.reduce((s, o) => s + o.amount, 0); return { x: MC[i], v, title: `${cap(m)} ${y}`, rows: l.length ? [...l.map(o => [A(o.asset).name, eur(o.amount)]), ...(l.length > 1 ? [['Total', eur(v)]] : [])] : [['Aucun dividende', '']] }; }), { all: true, color: 'var(--brand)', cap: v => discret ? '' : N2.format(v), fmt: axeE, axis: 54, muet: box.clientWidth < 560, label: `Dividendes par mois en ${y}` });
  },
  performance: F => dessinPerf(F), bilan: F => dessinBilan(F), comparer: () => dessinComparer(), screener: (F, b, t, doux) => apresScreener(doux)
};
function opList(doux) {
  const F = FA(), q = U.opQ.trim().toLowerCase(), l = sorted().filter(o => F.includes(o.acc) && (!U.opT || o.type === U.opT) && (!U.opY || o.date.startsWith(U.opY)) && (!q || `${o.asset ? A(o.asset).name + ' ' + A(o.asset).ticker : ''} ${TYPES[o.type]} ${o.note || ''}`.toLowerCase().includes(q))).reverse();
  pose($('#opl'), l.length ? `<p class="note" style="margin-bottom:10px">${l.length} opération${l.length > 1 ? 's' : ''}</p><div class="sheet colle"><table><thead><tr>${th('Date')}${th('Opération')}${th('Compte', 'opt')}${th('Quantité', 'num opt')}${th('Cours', 'num opt')}${th('Frais', 'num opt')}${th('Montant', 'num')}<th class="acts"></th></tr></thead><tbody>${l.slice(0, U.opN || 60).map(o => div([td(dOp(o), 'date'), td(`${TYPES[o.type]}${o.asset ? ` <button class="lk" data-act="asset" data-v="${o.acc}|${o.asset}">${esc(A(o.asset).name)}</button>` : ''}${o.note ? `<span class="sub">${esc(noteOp(o))}</span>` : ''}`), td(tag(o.acc), 'opt'), td(o.type === 'split' ? '× ' + qty(o.qty) : o.qty ? qty(o.qty) : '', 'num opt'), td(o.price != null && o.type !== 'gratuit' ? eur(o.price) : '', 'num opt'), td(o.fees ? eur(o.fees) : '', 'num opt'), td(o.type === 'gratuit' ? '<span class="muted">Offert</span>' : o.type === 'split' ? '' : eurS(cashOf(o)), 'num ' + (cashOf(o) > 0 ? 'up' : '')), td(`<button class="ib" data-act="edit" data-v="${o.id}" aria-label="Modifier">${ic('pen')}</button><button class="ib" data-act="del" data-v="${o.id}" aria-label="Supprimer">${ic('bin')}</button>`, 'acts')], ` class="go" data-act="edit" data-v="${o.id}"`)).join('')}</tbody></table></div>${l.length > (U.opN || 60) ? `<p class="suite"><button class="btn soft" data-act="opplus">Afficher les ${l.length - (U.opN || 60)} suivantes</button></p>` : ''}` : '<div class="empty"><p>Aucune opération ne correspond à ces filtres.</p><button class="btn soft" data-act="clearf">Effacer les filtres</button></div>', doux);
}

/* ---------- dialogues ---------- */
const dlg = $('#dlg');
function open(html, side) { dlg.className = side ? 'side' : ''; dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
const head = (t, s = '') => `<div class="dh"><div><h2>${t}</h2>${s}</div><button class="ib" data-act="close" aria-label="Fermer">${ic('x')}</button></div>`;
let D = null; /* opération en cours de saisie */
const MAIN = ['achat', 'vente', 'dividende', 'versement'], REST = ['retrait', 'interet', 'frais', 'gratuit', 'split', 'ajustement'];
const needsAsset = t => ['achat', 'vente', 'dividende', 'gratuit', 'split'].includes(t);
function openOp(o = {}) {
  D = { type: 'achat', acc: U.acc === 'ALL' ? 'PEA' : U.acc, date: today(), ...clone(o) };
  if (D.asset == null && needsAsset(D.type)) D.asset = pickAsset();
  D.s = { qty: inp(D.qty), price: inp(D.price), fees: inp(D.fees), amount: inp(D.amount), note: D.note || '' }; D.d0 = D.date; D.n = { name: '', type: D.acc === 'CRYPTO' ? 'Crypto' : 'Action', ticker: '', cur: 'EUR', sector: '', zone: '' };
  drawOp();
}
const pickAsset = () => held(book()).filter(p => p.acc === D.acc).sort((a, b) => b.value - a.value)[0]?.asset || '+';
const field = (k, l, c = '', x = '') => `<label class="f ${c}"><span>${l}</span><input name="${k}" inputmode="decimal" autocomplete="off" value="${esc(D.s[k])}" ${x}></label>`;
function drawOp() {
  prixAuto();
  const t = D.type, hs = held(book()).filter(p => p.acc === D.acc).map(p => p.asset), only = t === 'vente' || t === 'split', kin = Object.keys(S.assets).filter(i => !hs.includes(i) && (D.acc === 'CRYPTO') === (A(i).type === 'Crypto'));
  if (needsAsset(t) && only && !hs.includes(D.asset) && !D.id) D.asset = hs[0] || '';
  const opt = i => `<option value="${i}" ${D.asset === i ? 'selected' : ''}>${esc(A(i).name)}</option>`;
  const as = needsAsset(t) ? `<label class="f f6"><span>Actif</span><select name="asset">${hs.length ? `<optgroup label="En portefeuille">${hs.map(opt).join('')}</optgroup>` : ''}${only && !D.id ? '' : `<optgroup label="Autres">${kin.map(opt).join('')}<option value="+" ${D.asset === '+' ? 'selected' : ''}>Nouvel actif…</option></optgroup>`}</select></label>${D.asset === '+' ? newAsset(D.n) : ''}` : '';
  const f = { achat: field('qty', 'Quantité', 'f2') + field('price', "Cours d'achat en €", 'f2') + field('fees', 'Frais en €', 'f2 seul', 'placeholder="0"'), vente: field('qty', 'Quantité', 'f2') + field('price', 'Cours de vente en €', 'f2') + field('fees', 'Frais en €', 'f2 seul', 'placeholder="0"'), gratuit: field('qty', 'Quantité reçue', 'f6'), split: field('qty', 'Nouvelles actions pour 1 ancienne', 'f6') }[t] || field('amount', t === 'ajustement' ? 'Montant en € (négatif possible)' : 'Montant en €', 'f6');
  const foc = document.activeElement?.name;
  open(`${head(D.id ? "Modifier l'opération" : 'Ajouter une opération')}<form class="db" data-form="op"><fieldset class="types" aria-label="Type d'opération">${MAIN.map(k => `<label><input type="radio" name="type" value="${k}" ${t === k ? 'checked' : ''}><span>${TYPES[k]}</span></label>`).join('')}<label><input type="radio" name="type" value="retrait" ${REST.includes(t) ? 'checked' : ''}><span>Autre</span></label></fieldset>
    <div class="grid">${REST.includes(t) ? `<label class="f f6"><span>Type</span><select name="rest">${REST.map(k => `<option value="${k}" ${t === k ? 'selected' : ''}>${TYPES[k]}</option>`).join('')}</select></label>` : ''}
    <label class="f"><span>Compte</span><select name="acc">${ALL.map(a => `<option value="${a}" ${D.acc === a ? 'selected' : ''}>${ACC[a]}</option>`).join('')}</select></label><label class="f"><span>Date</span><input type="date" name="date" value="${D.date}" max="${today()}" required></label>
    ${as}${f}<label class="f f6"><span>Note (facultatif)</span><input name="note" value="${esc(D.s.note)}" autocomplete="off"></label></div><div class="recap" id="recap"></div><p class="err" id="operr" role="alert" hidden></p>
    <div class="df">${D.id ? `<button type="button" class="btn danger" data-act="delop" data-v="${D.id}">Supprimer</button>` : ''}<button type="button" class="btn soft" data-act="close">Annuler</button><button class="btn main">${D.id ? 'Enregistrer' : 'Ajouter'}</button></div></form>`);
  if (foc) { const n = $(`[name="${foc}"]${foc === 'type' ? ':checked' : ''}`, dlg); n?.focus(); } else $('[name=qty],[name=amount]', dlg)?.focus();
  recap();
}
const newAsset = n => `<div class="newa"><label class="f f6"><span>Nom</span><input name="n_name" value="${esc(n.name)}" ${n.type === 'Crypto' ? '' : 'list="ln" placeholder="Tape un nom : LVMH, Apple…"'} autocomplete="off"><datalist id="ln">${cotes().map(t => `<option value="${esc(nomCote(t))}">`).join('')}</datalist></label><label class="f f2"><span>Type</span><select name="n_type">${['Action', 'ETF', 'Crypto'].map(x => `<option ${n.type === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="f f2"><span>${n.type === 'Crypto' ? 'Symbole' : 'Code Google Finance'}</span><input name="n_ticker" value="${esc(n.ticker)}" placeholder="${n.type === 'Crypto' ? 'SOL' : 'EPA:MC'}" ${n.type === 'Crypto' ? '' : 'list="lc"'} autocomplete="off"><datalist id="lc">${codes.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label><input type="hidden" name="n_cur" value="${n.cur || 'EUR'}">${n.type === 'Crypto' ? '' : `<label class="f"><span>Zone</span><input name="n_zone" value="${esc(n.zone)}" list="lz" autocomplete="off"></label><label class="f"><span>Secteur</span><input name="n_sector" value="${esc(n.sector)}" list="ls" autocomplete="off"></label><datalist id="lz">${uniq('zone')}</datalist><datalist id="ls">${uniq('sector')}</datalist>`}</div>`;
const uniq = k => [...new Set(['USA', 'Europe', 'Asie'].filter(() => k === 'zone').concat(Object.values(S.assets).map(a => a[k])))].filter(x => x && x !== 'Crypto' && x !== 'ETF').map(x => `<option value="${esc(x)}">`).join('');
/* lit la saisie ; renvoie l'opération, ou un message d'erreur */
function draft() {
  const o = { id: D.id || 'n' + Date.now().toString(36), date: D.date, type: D.type, acc: D.acc }, t = D.type, n = k => parse(D.s[k]);
  if (!/^\d{4}-\d\d-\d\d$/.test(D.date)) return { e: 'Indique une date.' };
  if (D.date > today()) return { e: "La date est dans le futur." };
  if (needsAsset(t)) { if (!D.asset) return { e: `Aucun actif à ${t === 'vente' ? 'vendre' : 'diviser'} sur ce compte.` }; o.asset = D.asset; if (D.asset === '+' && !D.n.name.trim()) return { e: "Donne un nom au nouvel actif." }; }
  if (['achat', 'vente', 'gratuit', 'split'].includes(t)) { o.qty = n('qty'); if (!(o.qty > 0)) return { e: t === 'split' ? "Indique combien d'actions remplacent une ancienne." : 'Indique une quantité supérieure à 0.' }; }
  if (t === 'achat' || t === 'vente') { o.price = n('price'); if (o.price == null || o.price < 0) return { e: 'Indique le cours en euros.' }; o.fees = D.s.fees.trim() ? n('fees') : 0; if (o.fees == null || o.fees < 0) return { e: 'Les frais doivent être un nombre, ou rester vides.' }; }
  if (!['achat', 'vente', 'gratuit', 'split'].includes(t)) { o.amount = n('amount'); if (o.amount == null || (t !== 'ajustement' && o.amount <= 0)) return { e: 'Indique un montant supérieur à 0.' }; }
  if (D.s.note.trim()) o.note = D.s.note.trim(); if (D.p && D.date === D.d0) o.p = D.p;
  const ops = S.ops.filter(x => x.id !== o.id).concat(o), bad = short(ops, o); if (bad != null) return { e: `Tu n'as que ${qty(bad)} titre${bad >= 2 ? 's' : ''} à vendre à cette date.`, o, ops };
  return { o, ops };
}
const order = ops => ops.map((o, i) => [o, i]).sort((a, b) => a[0].date < b[0].date ? -1 : a[0].date > b[0].date ? 1 : (ORDER[a[0].type] ?? 4) - (ORDER[b[0].type] ?? 4) || a[1] - b[1]).map(x => x[0]);
function short(ops, o) { if (!o.asset || o.asset === '+') return null; let q = 0; for (const x of order(ops)) { if (x.acc !== o.acc || x.asset !== o.asset) continue; if (x.type === 'achat' || x.type === 'gratuit') q += x.qty; else if (x.type === 'split') q *= x.qty; else if (x.type === 'vente') { if (x.qty > q + 1e-9) return q; q -= x.qty; } } return null; }
function recap() {
  const r = draft(), box = $('#recap', dlg); if (!box) return; const L = []; const row = (a, b, c = '') => L.push(`<div><span class="muted">${a}</span><b class="${c}">${b}</b></div>`);
  if (r.o && r.o.asset !== '+') {
    const b0 = book(), b1 = book(order(r.ops)), o = r.o, p = b1.list.find(x => x.acc === o.acc && x.asset === o.asset), p0 = b0.list.find(x => x.acc === o.acc && x.asset === o.asset);
    if (o.type === 'achat' || o.type === 'vente') row(o.type === 'achat' ? 'Coût total' : 'Montant reçu', eur(Math.abs(cashOf(o))));
    if ((o.type === 'achat' || o.type === 'vente') && o.fees > 0 && o.qty * o.price > 0) row('Poids des frais', pct2(o.fees / (o.qty * o.price)));
    if (o.type === 'achat') row('PRU après cet achat', eur(p.pru));
    if (o.type === 'gratuit' || o.type === 'split') { row('Quantité après', qty(p.qty)); row('PRU après', eur(p.pru)); }
    if (o.type === 'vente' && !r.e) { const g = p.real - (p0?.real || 0); if (!D.id) row('Résultat de la vente', `${eurS(g)}`, cls(g)); }
    if (o.type !== 'gratuit' && o.type !== 'split') row(`Liquidités ${ACC[o.acc]} après`, eur(b1.acc[o.acc].cash), b1.acc[o.acc].cash < -.005 ? 'down' : '');
    if (b1.acc[o.acc].cash < -.005 && b1.acc[o.acc].cash < b0.acc[o.acc].cash) L.push('<p class="note">Les liquidités passent sous zéro. Ajoute un versement si tu as approvisionné le compte.</p>');
  } else if (r.o) row('Coût total', eur(Math.abs(cashOf(r.o))));
  box.innerHTML = L.join(''); box.hidden = !L.length;
}
/* cherche tout de suite le cours d'un actif qui vient d'être ajouté */
async function suivre(a) {
  last.slow = 0; const f = await refresh(false); if (a.type === 'Crypto' || !feuille() || !f || f.length) return;
  if (!a.ticker) toast(`${a.name} n'a pas de code Google Finance : son cours ne se mettra pas à jour seul.`); else if (S.settings.miss?.includes(a.ticker)) toast(`${a.ticker} n'est pas encore dans la feuille de cours. Voir Réglages.`);
}
function submitOp() {
  const r = draft(), er = $('#operr', dlg); if (r.e) { er.textContent = r.e; er.hidden = false; return; }
  const isNew = !D.id, na = D.asset === '+' ? { ...D.n, name: D.n.name.trim(), ticker: D.n.type === 'Crypto' ? D.n.ticker.trim().toUpperCase() : code(D.n.ticker) } : null; if (na) { na.cur = devise(na.ticker, na.cur); delete na.auto; } dlg.close();
  commit(() => {
    if (na) { if (na.type === 'Crypto') { na.zone = na.sector = 'Crypto'; na.cur = 'EUR'; } if (na.type === 'ETF') na.sector ||= 'ETF'; r.o.asset = 'a' + Date.now().toString(36); S.assets[r.o.asset] = na; }
    if (r.o.type === 'achat' && !S.prices[r.o.asset] && r.o.price > 0) S.prices[r.o.asset] = { p: isEUR(r.o.asset) ? r.o.price : +(r.o.price * S.fx.p).toFixed(4), t: new Date(r.o.date).toISOString(), src: 'achat' };
    const i = S.ops.findIndex(x => x.id === r.o.id); i < 0 ? S.ops.push(r.o) : S.ops[i] = r.o;
  }, isNew ? `${TYPES[r.o.type]} ajouté${'vente attribution division'.includes(r.o.type) || r.o.type === 'split' || r.o.type === 'gratuit' ? 'e' : r.o.type === 'interet' || r.o.type === 'frais' ? 's' : ''}` : 'Opération modifiée');
  if (na) suivre(na);
}
function openAsset(k) {
  const [acc, id] = k.split('|'), b = book(), p = b.list.find(x => x.acc === acc && x.asset === id); if (!p) return; const a = A(id), ops = sorted().filter(o => o.acc === acc && o.asset === id).reverse(), pr = S.prices[id], ta = totals([acc], b);
  open(`${head(esc(a.name), `<p class="muted">${tag(acc)} &nbsp;${esc([a.type, a.ticker, a.type === 'Action' ? a.sector : '', a.type === 'Crypto' ? '' : a.zone].filter(Boolean).join(', '))}</p>`)}<div class="db">
    <dl class="facts">${p.qty ? `<div><dt>Valeur</dt><dd>${eur(p.value)}</dd></div><div><dt>Gain</dt><dd class="${cls(p.gain)}">${eurS(p.gain)}</dd></div><div><dt>Gain %</dt><dd class="${cls(p.gain)}">${pctS(p.gp)}</dd></div><div><dt>Quantité</dt><dd>${qty(p.qty)}</dd></div><div><dt>PRU</dt><dd>${eur(p.pru)}</dd></div><div><dt>Cours${pr ? ` du ${dShort(pr.t)}` : ''}</dt><dd>${pr ? prixE(p.price) : 'À renseigner'}</dd></div><div><dt>Investi</dt><dd>${eur(p.cost)}</dd></div><div><dt>Poids dans le ${ACC[acc] === 'Cryptos' ? 'compte' : ACC[acc]}</dt><dd>${pct(p.value / ta.value)}</dd></div>` : `<div><dt>Acheté</dt><dd>${eur(p.soldCost)}</dd></div><div><dt>Vendu</dt><dd>${eur(p.sold)}</dd></div>`}${p.sold ? `<div><dt>Résultat des ventes</dt><dd class="${cls(p.real)}">${eurS(p.real)}</dd></div>` : ''}${p.div ? `<div><dt>Dividendes</dt><dd>${eur(p.div)}</dd></div>` : ''}${p.qty ? factRes(cle(id)) : ''}</dl>
    <div class="df gestes"><button class="btn main" data-act="opfor" data-v="achat|${k}">Acheter</button>${p.qty ? `<button class="btn soft" data-act="opfor" data-v="vente|${k}">Vendre</button><button class="btn soft" data-act="simu" data-v="${k}">Simuler une vente</button>` : ''}</div>
    ${cle(id) ? courbeHTML : ''}${a.type === 'Action' && cle(id) ? avisSec : ''}${a.type === 'Action' ? ratios(cle(id)) : ''}${a.type === 'Action' && cle(id) ? croisSec : ''}<section class="ratios" id="face"><p class="note">Comparaison au S&amp;P 500…</p></section>
    <div class="df gestes bas">${a.type === 'Crypto' ? '' : `<button class="btn soft" data-act="opfor" data-v="dividende|${k}">Dividende</button>`}<button class="btn soft" data-act="fiche" data-v="${id}">Modifier la fiche</button>${M[cle(id)] ? `<button class="btn soft" data-act="alerte" data-v="${esc(cle(id))}">Alerte de prix</button>` : ''}${a.type === 'Action' && M[cle(id)] ? `<button class="btn soft" data-act="comparer" data-v="${esc(cle(id))}">Comparer</button>` : ''}</div>
    <h3>Historique</h3><table class="histo"><tbody>${ops.map(o => div([td(dOp(o), 'date'), td(`${TYPES[o.type]}${o.qty ? ` <span class="muted">${o.type === 'split' ? '×' : ''}${qty(o.qty)}${o.price != null && o.type !== 'gratuit' ? ' à ' + eur(o.price) : ''}</span>` : ''}${o.note ? `<span class="sub">${esc(noteOp(o))}</span>` : ''}`), td(o.type === 'gratuit' ? '<span class="muted">Offert</span>' : o.type === 'split' ? '' : eurS(cashOf(o)), 'num'), td(`<button class="ib" data-act="edit" data-v="${o.id}" aria-label="Modifier">${ic('pen')}</button>`, 'acts')])).join('')}</tbody></table></div>`, true);
  FO = null; if (a.type === 'Action' && cle(id)) suiteFiche(cle(id)); if (cle(id)) courbe(cle(id), ops, p.qty ? p.pru : null); faceFiche(p);
}
function openFiche(id) { const a = A(id); open(`${head('Modifier la fiche')}<form class="db" data-form="fiche" data-v="${id}">${newAsset(a).replace('class="newa"', 'class="grid"')}<div class="df"><button type="button" class="btn soft" data-act="close">Annuler</button><button class="btn main">Enregistrer</button></div></form>`); }
function openPrices() {
  const ids = [...new Set([...held(book()).map(p => p.asset), ...S.fict.map(f => f.asset)])];
  open(`${head('Cours', '<p class="note">Tous les cours sont en euros.</p>')}<form class="db" data-form="prices"><table class="prices"><tbody>${ids.map(i => div([td(`<b>${esc(A(i).name)}</b><span class="sub">${S.prices[i] ? cap(quand(S.prices[i].t)) : 'Jamais renseigné'}</span>`), td(`<label><input name="p_${i}" inputmode="decimal" autocomplete="off" aria-label="Cours de ${esc(A(i).name)}" value="${inpP(priceEUR(i))}"> €</label>`, 'num')])).join('')}${feuille() ? '' : div([td(`<b>1 euro en dollars</b><span class="sub">${cap(quand(S.fx.t))}</span>`), td(`<label><input name="fx" inputmode="decimal" autocomplete="off" aria-label="Taux euro dollar" value="${inp(S.fx.p)}"> $</label>`, 'num')])}</tbody></table><p class="err" id="perr" role="alert" hidden></p>${feuille() ? '' : '<p class="note" style="margin-top:14px">Les actions et ETF peuvent aussi se mettre à jour seuls : <a href="#reglages" data-act="close">activer les cours automatiques</a>.</p>'}<div class="df stick"><button type="button" class="btn soft" data-act="refresh">${ic('sync')}Actualiser</button><button class="btn main">Enregistrer</button></div></form>`);
}
function openMonth(m) {
  const s = S.snaps[m], live = m === curMonth(), i = (k, l, v) => `<label class="f f2"><span>${l}</span><input name="${k}" inputmode="decimal" autocomplete="off" value="${inp(v)}"></label>`;
  open(`${head(cap(mLong(m)))}<form class="db" data-form="month" data-v="${m}">${live ? '<p class="note" style="margin-bottom:14px">La valeur de tes comptes se calcule seule pour le mois en cours.</p>' : `<h3 style="margin-bottom:8px">Valeur en fin de mois, en €</h3><div class="grid trois" style="margin-bottom:22px">${ALL.map(a => i('v_' + a, ACC[a], s.v[a])).join('')}</div>`}<h3 style="margin-bottom:8px">Indices en fin de mois</h3><div class="grid">${Object.entries(IDX).map(([k, n]) => i('i_' + k, n + (k === 'btc' || k === 'eth' ? ' en €' : ''), s.idx[k])).join('')}</div><p class="err" role="alert" hidden></p><div class="df"><button type="button" class="btn soft" data-act="close">Annuler</button><button class="btn main">Enregistrer</button></div></form>`);
}
function openGoals() {
  open(`${head('Objectifs de répartition', '<p class="note">En pourcentage. Chaque groupe doit faire 100.</p>')}<form class="db" data-form="goals">${goalSets(ALL, book()).map(g => `<h3 style="margin:14px 0 8px">${g.n}</h3><div class="grid trois">${g.r.map(([k, n, , o]) => `<label class="f f2"><span>${esc(n)}</span><input name="${g.k}|${esc(k)}" inputmode="decimal" autocomplete="off" value="${inp(+(o * 100).toFixed(2))}"></label>`).join('')}</div>`).join('')}<p class="err" role="alert" hidden></p><div class="df"><button type="button" class="btn soft" data-act="close">Annuler</button><button class="btn main">Enregistrer</button></div></form>`);
}
function openFict() {
  const a = Object.entries(S.assets).filter(([i]) => !S.fict.some(f => f.asset === i));
  open(`${head('Ajouter une position fictive')}<form class="db" data-form="fict"><div class="grid"><label class="f f6"><span>Nom</span><input name="name" list="la" autocomplete="off" required></label><datalist id="la">${a.map(([, x]) => `<option value="${esc(x.name)}">`).join('')}</datalist><label class="f"><span>Quantité</span><input name="qty" inputmode="decimal" autocomplete="off"></label><label class="f"><span>Montant investi en €</span><input name="inv" inputmode="decimal" autocomplete="off"></label><label class="f f6"><span>Code Google Finance (facultatif)</span><input name="ticker" placeholder="NASDAQ:MSFT" autocomplete="off"></label></div><p class="err" role="alert" hidden></p><div class="df"><button type="button" class="btn soft" data-act="close">Annuler</button><button class="btn main">Ajouter</button></div></form>`);
}

/* ---------- cours ---------- */
/* feuille Google de cours publics, aucune donnée du portefeuille. Remplaçable dans Réglages. */
const FEUILLE = '1GtMAjMlcyB9DIYVLX0g2i6TuyVCgFQ5jbFs9T6DCs1I';
const feuille = () => S.settings.sheet ?? FEUILLE;
/* codes présents dans la feuille ; « MC » seul devient « EPA:MC » */
let codes = cotes();
const US = /^(NASDAQ|NYSE|NYSEARCA|NYSEAMERICAN|BATS|INDEXSP|INDEXNASDAQ):/, EU = /^(EPA|AMS|EBR|ETR|FRA|BIT|BME|ELI|HEL|INDEXEURO):/;
function code(t) {
  t = t.trim().toUpperCase().replace(/\s+/g, ''); if (!t || t.includes(':')) return t;
  const c = codes.filter(x => x.split(':')[1] === t && (US.test(x) || EU.test(x))); return c.find(x => x.startsWith('EPA:')) || c[0] || t;
}
const devise = (t, cur) => US.test(t) ? 'USD' : t && taux(t) ? 'EUR' : cur;
/* la feuille donne l'heure de la Bourse concernée, sans fuseau */
const FUS = {};
function heure(v, t) {
  const m = /^Date\((\d+),(\d+),(\d+),(\d+),(\d+)/.exec(v || ''), z = US.test(t) ? 'America/New_York' : EU.test(t) ? 'Europe/Paris' : null; if (!m || !z) return null;
  const u = Date.UTC(m[1], m[2], m[3], m[4], m[5]), q = Object.fromEntries((FUS[z] ||= new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })).formatToParts(u).map(x => [x.type, +x.value]));
  return new Date(Math.min(Date.now(), 2 * u - Date.UTC(q.year, q.month - 1, q.day, q.hour, q.minute))).toISOString();
}
const tickers = () => [...new Set([...held(book()).map(p => p.asset), ...S.fict.map(f => f.asset)].filter(i => A(i).type !== 'Crypto' && A(i).ticker).map(i => A(i).ticker.toUpperCase()))];
let jp = 0;
function lire(rows) {
  const m = {}; Object.defineProperty(m, 't', { value: {} });
  for (const { c } of rows) { const k = String(c[0]?.v ?? '').trim().toUpperCase(), v = c[1]?.v; if (k && typeof v === 'number' && v > 0) { m[k] = v; m.t[k] = heure(c[2]?.v, k); M[k] = { p: v, t: m.t[k], n: c[3]?.v || M[k]?.n, c: c[4]?.v ?? null, h: PLACE[k] && c[5]?.v > 5 * v ? null : c[5]?.v ?? null, e: c[6]?.v ?? null, k: c[7]?.v ?? null }; } }
  saveM(); noms = null;
  codes = Object.keys(m).filter(k => !/^(CURRENCY|INDEX)/.test(k)); return m;
}
const readSheet = (id, q = 'range=A1:H900', f = lire) => {
  return new Promise((ok, ko) => {
    const cb = '__cours' + ++jp, s = document.createElement('script'), end = (g, v) => { clearTimeout(tm); s.remove(); window[cb] = () => { }; g(v); }, tm = setTimeout(() => end(ko, new Error('délai')), 15000);
    window[cb] = d => d && d.status !== 'error' && d.table ? end(ok, f(d.table.rows)) : end(ko, new Error('accès'));
    s.onerror = () => end(ko, new Error('accès')); s.src = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/gviz/tq?tqx=responseHandler:${cb}&headers=0&${q}`; document.head.append(s);
  });
};
const get = async u => { const r = await fetch(u, { credentials: 'omit', signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(r.status); return r.json(); };
/* onglet Dividendes : code, détachement, paiement, montant brut, devise. Montant 0 = pas de dividende. */
function lireDiv(rows) {
  const d = v => { const m = /^Date\((\d+),(\d+),(\d+)/.exec(v || ''); return m ? `${m[1]}-${pad(+m[2] + 1)}-${pad(m[3])}` : null; };
  if (rows[0]?.c[0]?.v !== 'Code') throw new Error('onglet');
  return rows.slice(1).map(({ c }) => ({ t: String(c[0]?.v || '').trim().toUpperCase(), ex: d(c[1]?.v), pay: d(c[2]?.v), v: c[3]?.v, cur: c[4]?.v })).filter(x => x.t && typeof x.v === 'number');
}
const jours = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
/* rapproche les dividendes annoncés des titres détenus la veille du détachement et des dividendes déjà saisis */
const dividendes = (F = ALL) => unefois('div', rapproche).filter(d => F.includes(d.acc));
function rapproche() {
  const out = [], pris = new Set(), nets = {}, ops = sorted(), eus = new Set(ops.map(o => o.asset && (A(o.asset).ticker || '').toUpperCase()));
  for (const x of (S.divs || []).filter(x => x.v > 0 && x.ex && x.pay && eus.has(x.t)).sort((a, b) => a.pay < b.pay ? -1 : 1)) {
    const avant = book(ops.filter(o => o.date < x.ex));
    for (const p of avant.list) {
      if (!(p.qty > 0) || (A(p.asset).ticker || '').toUpperCase() !== x.t) continue;
      const brut = p.qty * x.v / (x.cur === 'USD' ? S.fx.p : 1), k = p.acc + '|' + p.asset;
      const op = S.ops.filter(o => o.type === 'dividende' && o.acc === p.acc && o.asset === p.asset && !pris.has(o)).map(o => [o, jours(o.p ? o.date.slice(0, 7) + '-15' : o.date, x.pay)]).filter(([o, d]) => d <= (o.p ? 32 : 20)).sort((a, b) => a[1] - b[1])[0]?.[0];
      if (op) { pris.add(op); if (brut > .1 && !op.auto) nets[k] = { r: op.amount / brut, acc: p.acc }; }
      out.push({ ...x, acc: p.acc, asset: p.asset, qty: p.qty, brut, op, k, key: `${p.acc}|${x.t}|${x.pay}` });
    }
  }
  /* net estimé d'après ce qui a vraiment été reçu : même titre, sinon même compte */
  out.ratio = (k, acc) => { const c = Object.values(nets).filter(n => n.acc === acc).map(n => n.r).sort((a, b) => a - b), q = nets[k]?.r ?? c[c.length >> 1] ?? (acc === 'PEA' ? 1 : .7); return Math.min(1.05, Math.max(.2, q)); };
  for (const d of out) d.net = Math.max(.01, +(d.brut * out.ratio(d.k, d.acc)).toFixed(2));
  return out;
}
const divOp = d => ({ id: 'd-' + d.key, date: d.pay, type: 'dividende', acc: d.acc, asset: d.asset, amount: d.net, auto: true, note: `Montant estimé : ${qtyV(d.qty)} × ${prixE(d.brut / d.qty)} brut` });
function autoDiv() {
  if (S.settings.divauto === false) return [];
  const f = S.settings.divfrom ||= today(), vus = S.settings.divvus ||= {}, l = dividendes().filter(d => !d.op && d.pay >= f && d.pay <= today() && !vus[d.key]);
  for (const d of l) { vus[d.key] = 1; S.ops.push(divOp(d)); } if (l.length) S.settings.unsaved = (S.settings.unsaved || 0) + l.length; return l;
}
function divBloc(F) {
  if (!F.some(a => a !== 'CRYPTO')) return ''; const l = dividendes(F), t = today(), nom = d => `<b>${esc(A(d.asset).name)}</b><span class="sub">${ACC[d.acc]}</span>`, jour = x => `${dShort(x)} ${x.slice(0, 4)}`;
  const av = l.filter(d => d.pay > t && !d.op), manq = l.filter(d => d.pay <= t && !d.op && !S.settings.divvus?.[d.key]), dat = l.filter(d => d.op?.p), ver = S.ops.filter(o => o.auto && F.includes(o.acc));
  const suivis = new Set((S.divs || []).map(x => x.t)), non = [...new Set(held(book()).filter(p => F.includes(p.acc) && A(p.asset).type !== 'Crypto' && !suivis.has((A(p.asset).ticker || '').toUpperCase())).map(p => A(p.asset).name))];
  const tab = (h, r) => `<div class="tabx"><table><thead><tr>${h.map((x, i) => th(x, (i > 2 ? 'num' : '') + (x === 'Détachement' || x === 'Brut' ? ' opt' : ''))).join('')}</tr></thead><tbody>${r.join('')}</tbody></table></div>`;
  return `<section class="block"><div class="head"><h2>Prochains versements</h2><button class="btn soft" data-act="divauto" aria-pressed="${S.settings.divauto !== false}">${(x => longCourt('Ajout automatique : ' + x, 'Auto : ' + x))(S.settings.divauto === false ? 'non' : 'oui')}</button></div>
    ${!S.divs ? '<p class="note">Les dates arrivent à la prochaine actualisation des cours.</p>' : av.length ? tab(['Actif', 'Détachement', 'Paiement', 'Brut', 'Net estimé'], av.map(d => div([td(nom(d)), td(jour(d.ex), 'opt'), td(jour(d.pay)), td(eur(d.brut), 'num opt'), td(`<b>${eur(d.net)}</b>`, 'num')]))) : '<p class="note">Aucun versement annoncé pour tes titres.</p>'}
    <p class="note" style="margin-top:12px">Net estimé d'après ce que tu as déjà reçu. ${S.settings.divauto === false ? 'Les versements ne sont pas ajoutés tout seuls.' : "Le jour du paiement, le dividende s'ajoute seul à l'ouverture du site."}${non.length ? ` Pas encore suivis : ${non.map(esc).join(', ')}.` : ''}</p>
    ${ver.length ? `<h3 style="margin:22px 0 8px">Montants à vérifier</h3>${tab(['Actif', 'Paiement', '', 'Estimé', ''], ver.map(o => div([td(nom(o)), td(jour(o.date)), td(''), td(eur(o.amount), 'num'), td(`<button class="btn soft" data-act="edit" data-v="${o.id}">Corriger</button> <button class="btn soft" data-act="divok" data-v="${o.id}">C'est bon</button>`, 'num')])))}` : ''}
    ${manq.length ? `<h3 style="margin:22px 0 8px">Absents de ton historique</h3>${tab(['Actif', 'Détachement', 'Paiement', 'Net estimé', ''], manq.map(d => div([td(nom(d)), td(jour(d.ex), 'opt'), td(jour(d.pay)), td(eur(d.net), 'num'), td(`<button class="btn soft" data-act="divadd" data-v="${esc(d.key)}">Ajouter</button>`, 'num')])))}` : ''}
    ${dat.length ? `<div class="ligne"><span>${dat.length} dividende${dat.length > 1 ? 's' : ''} de ton historique n'${dat.length > 1 ? 'ont' : 'a'} que le mois. Leur jour de paiement est maintenant connu.</span><button class="btn soft" data-act="divdate">Compléter les dates</button></div>` : ''}</section>`;
}
let busy = false;
/* un autre onglet a pu enregistrer entre-temps : on repart de sa version, jamais de la nôtre */
function adopt() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (valid(d) && d.savedAt > S.savedAt) { S = corrige(repare(d)); undo = []; } } catch (e) { }
}
const MIN = 6e4;
let last = { crypto: 0, slow: 0, div: 0, fond: 0, plus: 0 };
async function refresh(manual) {
  if (busy) return; busy = true; try { return await actualise(manual); } catch (e) { console.error(e); return ['actualisation']; } finally { busy = false; $('#status').classList.remove('busy'); }
}
async function actualise(manual) {
  const slow = manual || Date.now() - last.slow > (feuille() ? 1.9 : 10) * MIN, todo = []; last.crypto = Date.now(); if (slow) last.slow = Date.now(); $('#status').classList.add('busy'); const now = new Date().toISOString(), fail = [], put = (i, p, src, t) => { if (p > 0) todo.push(() => { if (S.assets[i]) S.prices[i] = { p, t: t || now, src }; }); };
  const idx = (n, v) => { if (v > 0) todo.push(() => { (S.snaps[curMonth()] ||= { v: {}, idx: {} }).idx[n] = v; }); };
  const spot = i => get(`https://api.coinbase.com/v2/prices/${encodeURIComponent(A(i).ticker)}-EUR/spot`).then(d => { if (!(+d.data.amount > 0)) throw 0; put(i, +d.data.amount, 'coinbase'); M['CRYPTO:' + A(i).ticker] = { p: +d.data.amount, t: now, c: null }; saveM(); });
  const cr = Object.keys(S.assets).filter(i => A(i).type === 'Crypto' && A(i).ticker), known = cr.filter(i => CG[A(i).ticker]);
  await Promise.all([
    get(`https://api.coingecko.com/api/v3/simple/price?vs_currencies=eur&include_24hr_change=true&ids=${[...new Set(['bitcoin', 'ethereum', ...known.map(i => CG[A(i).ticker])])].join(',')}`).then(d => { known.forEach(i => { const x = d[CG[A(i).ticker]]; put(i, x?.eur, 'coingecko'); if (x?.eur) M['CRYPTO:' + A(i).ticker] = { p: x.eur, t: now, c: x.eur_24h_change ?? null }; }); saveM(); idx('btc', d.bitcoin?.eur); idx('eth', d.ethereum?.eur); }).catch(() => Promise.all(known.map(i => spot(i).catch(() => fail.push(A(i).name))))),
    ...cr.filter(i => !CG[A(i).ticker]).map(i => spot(i).catch(() => fail.push(A(i).name))),
    feuille() || !slow ? null : get('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD').then(d => { if (d.rates.USD > 0) todo.push(() => { S.fx = { p: d.rates.USD, t: now }; }); }).catch(() => fail.push('taux euro/dollar')),
    feuille() && slow ? readSheet(feuille()).then(m => {
      const fx = m['CURRENCY:EURUSD']; if (fx) todo.push(() => { S.fx = { p: fx, t: now }; }); for (const i in S.assets) if (A(i).type !== 'Crypto' && A(i).ticker) put(i, US.test(A(i).ticker.toUpperCase()) ? m[A(i).ticker.toUpperCase()] : enEUR(m[A(i).ticker.toUpperCase()], A(i).ticker.toUpperCase()), 'google', m.t[A(i).ticker.toUpperCase()]);
      for (const n in IDX_TICK) idx(n, m[IDX_TICK[n]]); const miss = tickers().filter(t => !m[t]); todo.push(() => { S.settings.miss = miss; });
    }).catch(() => fail.push('actions et ETF')) : null,
    feuille() && (manual || Date.now() - last.div > 360 * MIN) ? readSheet(feuille(), 'sheet=Dividendes&range=A1:E1000', lireDiv).then(l => { last.div = Date.now(); todo.push(() => { S.divs = l; }); }).catch(() => { }) : null,
    feuille() && (manual || Date.now() - last.fond > 360 * MIN) ? readSheet(feuille(), 'sheet=Fondamentaux&range=A1:H400', lireFond).then(l => { last.fond = Date.now(); todo.push(() => { S.fond = l; }); }).catch(() => { }) : null,
    ...(feuille() && (manual || Date.now() - last.plus > 360 * MIN) ? (last.plus = Date.now(), [readSheet(feuille(), 'sheet=Composition&range=A1:E40', lireCompo).then(l => todo.push(() => { S.compo = l; })), readSheet(feuille(), 'sheet=Resultats&range=A1:C400', lireRes).then(l => todo.push(() => { S.res = l; }))].map(x => x.catch(() => { last.plus = 0; }))) : [])
  ]);
  adopt(); for (const f of todo) try { f(); } catch (e) { console.error(e); }
  alertesEnEuros(); const nd = autoDiv(); S.settings.tried = now; save(false);
  const was = manual && dlg.open && $('[data-form=prices]', dlg), typing = !manual && $('#main').contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
  if (!dlg.open && !typing || was) { rafraichir(); if (was) openPrices(); }
  if (nd.length) toast(`Dividende${nd.length > 1 ? 's' : ''} ajouté${nd.length > 1 ? 's' : ''} : ${nd.map(d => `${A(d.asset).name} ${eur(d.net)}`).join(', ')}. Montant estimé, à vérifier.`);
  else if (manual) toast(fail.length ? `Pas de réponse pour : ${fail.join(', ')}. Les anciens cours sont conservés.` : feuille() ? 'Cours actualisés' : 'Cryptos et euro/dollar actualisés. Actions et ETF : à saisir, ou à automatiser dans Réglages.');
  cloture(); histoDetenus(); longsPuis(); fichesPuis(manual); return fail;
}

/* ---------- fichiers ---------- */
function download(name, text, type) { const u = URL.createObjectURL(new Blob([text], { type })), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
function csv() {
  const q = s => /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : /^[=+@]/.test(s) ? `'${s}` : s, n = v => v == null ? '' : inp(v);
  download(`operations-${today()}.csv`, '\ufeff' + [['Date', 'Précision', 'Type', 'Compte', 'Actif', 'Code', 'Quantité', 'Cours €', 'Frais €', 'Montant €', 'Note'], ...sorted().map(o => [o.date.split('-').reverse().join('/'), { m: 'mois', y: 'année', '?': 'sans date' }[o.p] || 'jour', TYPES[o.type], ACC[o.acc], o.asset ? A(o.asset).name : '', o.asset ? A(o.asset).ticker : '', n(o.qty), n(o.price), n(o.fees), n(+cashOf(o).toFixed(4)), o.note || ''])].map(r => r.map(c => q(String(c))).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}
function restore() {
  const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
  f.onchange = async () => { try { const d = JSON.parse(await f.files[0].text()); if (!valid(d)) throw 0; commit(() => { S = corrige(repare(d)); }, `Sauvegarde du ${dShort(d.savedAt)} restaurée`); } catch (e) { toast("Ce fichier n'est pas une sauvegarde du site."); } }; f.click();
}
let tt; function toast(m, un) { const t = $('#toast'); t.innerHTML = `<span></span>${un ? '<button data-act="undo">Annuler</button>' : ''}`; t.firstChild.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), un ? 8000 : 6000); }
function theme() { const t = S.settings.theme, d = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme:dark)').matches); document.documentElement.dataset.theme = d ? 'dark' : 'light'; $('#theme').innerHTML = ic(d ? 'sun' : 'moon'); $('#theme').setAttribute('aria-label', d ? 'Passer en clair' : 'Passer en sombre'); }

/* ---------- évènements ---------- */
const ACT = {
  ...ACT_SYNC, ...ACT_SCR,
  simu: openSimu, simup: v => { $('[data-form=simu]', dlg).qty.value = inp(+(SI.qty * v).toFixed(8)); dessineSimu(); }, resultats: openResultats, an: v => { U.an = v; render(); },
  aller: v => { const n = document.getElementById(v); if (!n) return; if (n.tagName === 'DETAILS') n.open = true; n.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); },
  comparer: ouvreComparer, europe: openEurope, cmpp: v => { U.cmpp = v; render(); },
  discret: basculeDiscret, cote: openCote, opcote: acheteCote, co: v => { U.co = v; dessineCourbe(); }, wv: v => { U.wv = v; render(); }, opplus: () => { U.opN += 100; opList(); },
  delop: v => { dlg.close(); ACT.del(v); },
  alerte: openAlerte, autoon: autoChoisir, autooff: async () => { await idb('readwrite', x => x.delete('h')); auto.h = null; render(); },
  divauto: () => { S.settings.divauto = S.settings.divauto === false; if (S.settings.divauto) S.settings.divfrom = today(); save(false); render(); },
  divok: v => commit(() => { delete S.ops.find(o => o.id === v).auto; }, 'Montant confirmé'),
  divadd: v => { const d = dividendes().find(x => x.key === v); if (d && !d.op) commit(() => { S.ops.push(divOp(d)); }, 'Dividende ajouté, montant à vérifier'); },
  divdate: () => { const l = dividendes().filter(d => d.op?.p); commit(() => { for (const d of l) { d.op.date = d.pay; delete d.op.p; } }, `${l.length} date${l.length > 1 ? 's' : ''} complétée${l.length > 1 ? 's' : ''}`); },
  acc: v => { U.acc = v; render(); }, range: v => { U.range = v; render(); }, alloc: v => { U.alloc = v; render(); }, perf: v => { U.perf = v; render(); }, mu: v => { U.mu = v; render(); }, divy: v => { U.divY = v; render(); },
  sort: k => { U.sort = U.sort.k === k ? { k, d: -U.sort.d } : { k, d: k === 'name' ? 1 : -1 }; render(); },
  add: v => openOp(v ? { type: v } : {}), edit: v => openOp(S.ops.find(o => o.id === v)), asset: v => openAsset(v), opfor: v => { const [type, acc, asset] = v.split('|'); openOp({ type, acc, asset }); },
  del: v => { const o = S.ops.find(x => x.id === v), bad = short(S.ops.filter(x => x !== o), o); if (bad != null) return toast('Supprime ou modifie d\'abord la vente qui dépend de cet achat.'); commit(() => { S.ops = S.ops.filter(x => x.id !== v); }, 'Opération supprimée'); },
  fiche: v => openFiche(v), prices: openPrices, refresh: () => refresh(true), month: v => openMonth(v), goals: openGoals, fict: openFict, close: () => dlg.close(),
  undo: () => { if (!undo.length) return; S = JSON.parse(undo.pop()); save(false); theme(); render(); toast('Annulé'); },
  wdel: v => { const [i, j, k] = v.split(',').map(Number); commit(() => S.watch[i].groups[j].items.splice(k, 1), 'Retiré de la liste'); },
  fdel: v => commit(() => S.fict.splice(+v, 1), 'Position fictive supprimée'),
  clearf: () => { U.opQ = U.opT = U.opY = ''; render(); }, csv,
  backup: () => { S.settings.unsaved = 0; S.settings.backup = new Date().toISOString(); save(false); download(`portefeuille-${today()}.json`, JSON.stringify(S, null, 1), 'application/json'); render(); }, restore,
  theme: v => { S.settings.theme = v || (document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); save(false); theme(); render(); },
  sheetoff: () => { S.settings.sheet = ''; delete S.settings.miss; save(false); render(); toast('Cours automatiques désactivés pour les actions et ETF'); }
};
document.addEventListener('click', e => {
  if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close(); return; }
  const n = e.target.closest('[data-act]'); if (!n) return; hideTip(); if (n.dataset.act === 'close' && n.tagName === 'A') { dlg.close(); return; } ACT[n.dataset.act]?.(n.dataset.v);
});
const FORMS = {
  cle: formSync, lister: formLister, scgarde: formGarde,
  op: submitOp, simu: vendSimu,
  alerte: formAlerte,
  watch: f => {
    const n = f.n.value.trim(); if (!n) return f.n.focus(); const i = +f.dataset.v, gs = S.watch[i].groups; let g = gs[0];
    if (f.g) {
      if (!f.g.value) devineSecteur(f); const s = f.s.value.trim(); if (f.g.value === '+' ? !s : !f.g.value) { toast(f.g.value ? 'Écris le nom du secteur.' : 'Choisis un secteur.'); return (f.g.value ? f.s : f.g).focus(); }
      g = f.g.value !== '+' ? gs[+f.g.value] : gs.find(x => x.sector.toLowerCase() === s.toLowerCase()) || { sector: s, items: [] };
    }
    if (g.items.some(x => x.toLowerCase() === n.toLowerCase())) return toast(`${n} est déjà dans la liste.`);
    commit(() => { if (!gs.includes(g)) gs.push(g); g.items.push(n); }, `${n} ajouté${g.sector ? ` dans ${g.sector}` : ''}`); $(`form[data-form=watch][data-v="${i}"] input`)?.focus();
  },
  fiche: f => { const id = f.dataset.v, n = f.n_name.value.trim(); if (!n) return; dlg.close(); commit(() => { const e = priceEUR(id); Object.assign(S.assets[id], { name: n, type: f.n_type.value, ticker: f.n_type.value === 'Crypto' ? f.n_ticker.value.trim().toUpperCase() : code(f.n_ticker.value), cur: f.n_type.value === 'Crypto' ? f.n_cur.value : devise(code(f.n_ticker.value), f.n_cur.value), ...(f.n_zone ? { zone: f.n_zone.value.trim(), sector: f.n_sector.value.trim() } : {}) }); if (e) S.prices[id].p = isEUR(id) ? e : e * S.fx.p; }, 'Fiche modifiée'); suivre(A(id)); },
  prices: f => {
    const ch = {}; for (const n of f.querySelectorAll('input')) { const id = n.name.slice(2), old = n.name === 'fx' ? S.fx.p : priceEUR(id); if (n.value.trim() === (n.name === 'fx' ? inp(old) : inpP(old))) continue; const v = parse(n.value); if (!(v > 0)) { const e = $('#perr', f); e.textContent = `Cours illisible : « ${n.value} ».`; e.hidden = false; n.focus(); return; } ch[n.name] = v; }
    dlg.close(); if (!Object.keys(ch).length) return; const now = new Date().toISOString(); commit(() => { if (ch.fx) S.fx = { p: ch.fx, t: now }; for (const k in ch) if (k !== 'fx') S.prices[k.slice(2)] = { p: isEUR(k.slice(2)) ? ch[k] : ch[k] * S.fx.p, t: now, src: 'saisi' }; }, 'Cours enregistrés');
  },
  month: f => { const m = f.dataset.v, v = {}; for (const n of f.querySelectorAll('input')) { const x = n.value.trim() ? parse(n.value) : null; if (n.value.trim() && x == null) return ferr(f, `Valeur illisible : « ${n.value} ».`); v[n.name] = x; } dlg.close(); commit(() => { const s = S.snaps[m]; for (const k in v) { const o = k[0] === 'v' ? s.v : s.idx, n = k.slice(2); v[k] == null ? delete o[n] : o[n] = v[k]; } }, `${cap(mLong(m))} modifié`); },
  goals: f => { const T = { pea: {}, etf: {}, zone: {} }; for (const n of f.querySelectorAll('input')) { const [g, k] = n.name.split('|'), v = parse(n.value || '0'); if (v == null || v < 0) return ferr(f, `Pourcentage illisible : « ${n.value} ».`); T[g][k] = v / 100; } for (const [g, l] of [['zone', 'Zones géographiques'], ['pea', 'Contenu du PEA'], ['etf', 'ETF du PEA']]) { const s = Object.values(T[g]).reduce((a, b) => a + b, 0); if (Math.abs(s - 1) > .001) return ferr(f, `${l} : le total fait ${clean(N1.format(s * 100))} %, il doit faire 100 %.`); } dlg.close(); commit(() => { S.targets = T; }, 'Objectifs enregistrés'); },
  fict: f => { const q = parse(f.qty.value), i = parse(f.inv.value), n = f.name.value.trim(); const nm = f.elements.name.value.trim(); if (!nm) return ferr(f, 'Indique un nom.'); if (!(q > 0) || !(i > 0)) return ferr(f, 'Indique une quantité et un montant supérieurs à 0.'); dlg.close(); commit(() => { let id = Object.keys(S.assets).find(k => A(k).name.toLowerCase() === nm.toLowerCase()); if (!id) { id = 'a' + Date.now().toString(36); S.assets[id] = { name: nm, type: 'Action', ticker: code(f.ticker.value), cur: devise(code(f.ticker.value), 'EUR'), sector: '', zone: '' }; } S.fict.push({ asset: id, qty: q, invested: i }); }, 'Position fictive ajoutée'); },
  sheet: async f => { const m = f.u.value.match(/spreadsheets\/d\/([\w-]{20,})/), er = $('#sheeterr'), say = t => { const e = $('#sheeterr'); e.textContent = t; e.hidden = false; }; if (!m) return say("Ce lien n'est pas celui d'une feuille Google Sheets. Il doit contenir « /spreadsheets/d/ »."); er.hidden = true; const b = $('button.main', f); b.disabled = true; b.textContent = 'Lecture…'; try { const r = await readSheet(m[1]); if (!tickers().some(t => r[t])) { render(); return say('La feuille est lisible, mais aucun de tes codes n\'y figure en colonne A avec un cours en colonne B.'); } S.settings.sheet = m[1]; save(false); await refresh(true); } catch (e) { render(); $('[data-form=sheet]').u.value = f.u.value; say('Feuille illisible. Vérifie que le partage est réglé sur « Tous les utilisateurs disposant du lien ».'); } }
};
const ferr = (f, t) => { const e = $('.err', f); e.textContent = t; e.hidden = false; };
/* le contour de sélection ne sert qu'au clavier */
addEventListener('keydown', e => { if (/^(Tab|Arrow)/.test(e.key)) document.documentElement.classList.add('clavier'); }, true);
addEventListener('pointerdown', () => document.documentElement.classList.remove('clavier'), true);
/* iPhone : pas de zoom à deux doigts */
for (const g of ['gesturestart', 'gesturechange']) document.addEventListener(g, e => e.preventDefault(), { passive: false });
document.addEventListener('submit', e => { const f = e.target.dataset.form; if (!f) return; e.preventDefault(); FORMS[f](e.target); });
dlg.addEventListener('input', e => { const n = e.target; if (!n.closest('[data-form=op]')) return; if (n.name in D.s) D.s[n.name] = n.value; else if (n.name.startsWith('n_') && n.tagName === 'INPUT') D.n[n.name.slice(2)] = n.value; else if (n.name === 'date') { D.date = n.value; prixAuto(); const x = $('[name=price]', dlg); if (x) x.value = D.s.price; } else return; $('#operr', dlg).hidden = true; recap(); });
dlg.addEventListener('change', e => {
  const n = e.target; if (!n.closest('[data-form=op]')) return;
  if ((n.name === 'n_name' || n.name === 'n_ticker') && D.n.type !== 'Crypto') { const t = n.name === 'n_name' ? !D.n.ticker || D.n.auto ? trouve(n.value, true) : null : M[code(n.value)] ? code(n.value) : null; if (!t) return; Object.assign(D.n, ficheDe(t), { name: D.n.name || nomCote(t), auto: true }); return drawOp(); }
  if (n.name === 'type' || n.name === 'rest') { D.type = n.value; if (needsAsset(D.type) && !D.asset) D.asset = pickAsset(); } else if (n.name === 'acc') { D.acc = n.value; D.asset = pickAsset(); D.n.type = D.acc === 'CRYPTO' ? 'Crypto' : 'Action'; } else if (n.name === 'asset') D.asset = n.value; else if (n.tagName === 'SELECT') D.n[n.name.slice(2)] = n.value; else return; drawOp();
});
/* Watchlist : le secteur d'une valeur connue se choisit seul */
function devineSecteur(f) { const t = trouve(f.n.value.trim(), true), s = t && ficheDe(t).sector, o = s && [...f.g.options].find(x => x.text === s); if (o) f.g.value = o.value; }
document.addEventListener('input', e => { const n = e.target, f = n.closest('.ajout'); if (n.id === 'opq') { U.opQ = n.value; opList(); } else if (f?.g && n.name === 'n' && f.g.value !== '+') { f.g.value = ''; devineSecteur(f); } });
document.addEventListener('change', e => { const n = e.target; if (n.name === 'g' && n.closest('.ajout')) { const s = n.form.s; s.hidden = n.value !== '+'; if (!s.hidden) s.focus(); } else if (n.id === 'opt') { U.opT = n.value; opList(); } else if (n.id === 'opy') { U.opY = n.value; opList(); } else if (n.dataset.idx) { U.off[n.dataset.idx] = !n.checked; render(); } });
addEventListener('hashchange', () => { if (dlg.open) dlg.close(); hideTip(); render(); scrollTo(0, 0); });
let rz, rw = innerWidth; addEventListener('resize', () => { if (innerWidth === rw) return; rw = innerWidth; clearTimeout(rz); rz = setTimeout(render, 120); });
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { theme(); render(); });

load(); theme(); boutonDiscret(); save(false);
(document.fonts?.ready || Promise.resolve()).then(() => {
  render();
  /* cryptos : à l'ouverture, au retour sur la page, puis chaque minute tant qu'elle est visible.
     Feuille de cours : toutes les 2 minutes. Sans feuille, euro/dollar : toutes les 10 minutes. */
  autoReprendre(); if (souci) toast(souci);
  addEventListener('storage', e => { if (e.key !== KEY) return; adopt(); if (!dlg.open && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) rafraichir(); });
  /* les données d'abord, pour ne pas ajouter ici un dividende déjà ajouté ailleurs */
  const tick = async () => {
    if (document.hidden) return; await Promise.race([synchro(), new Promise(f => setTimeout(f, 8000))]);
    if (!S.vide && Date.now() - last.crypto > .9 * MIN) refresh(false);
  };
  tick(); setInterval(tick, MIN); document.addEventListener('visibilitychange', tick);
  setTimeout(() => { if (!S.vide) chargeSP(); }, 3000);
});
