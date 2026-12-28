'use strict';
/* ---------- synchronisation entre appareils ----------
   Les données vont dans un projet GitHub privé, lu et écrit avec une clé collée une fois par appareil.
   À chaque échange, trois versions sont comparées : ici, en ligne, et la dernière commune.
   Un ajout, une modification ou un retrait fait d'un côté est donc gardé, même si l'autre a changé aussi. */
const DEPOT = 'Mathis1371/portefeuille-donnees', FICHIER = 'portefeuille.json', ADRESSE = 'https://mathis1371.github.io/portefeuille/';
const KEY_C = 'portefeuille.cle', KEY_B = 'portefeuille.synchro';
const lis = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lie = { cle: lis(KEY_C), etat: '', quand: null, tm: 0, cours: null };
const EN_LIGNE = /^https?:$/.test(location.protocol);

/* ce qui se partage. Les cours, le thème et les réglages propres à l'appareil n'en font pas partie. */
const PARTS = ['ops', 'assets', 'watch', 'alerts', 'targets', 'fict', 'corr', 'recherches'], REGL = ['divauto', 'divfrom', 'divvus', 'sheet', 'peadate'];
function extrait(s) {
  const e = { v: 1 }; for (const k of PARTS) if (s[k] != null) e[k] = s[k];
  e.snaps = {}; for (const m in s.snaps) if (m < curMonth()) e.snaps[m] = s.snaps[m];
  e.settings = {}; for (const k of REGL) if (s.settings?.[k] !== undefined) e.settings[k] = s.settings[k];
  e.saisis = {}; for (const i in s.prices) if (s.prices[i]?.src === 'saisi') e.saisis[i] = s.prices[i];
  return clone(e);
}
/* écriture stable : deux contenus égaux donnent le même texte, quel que soit l'ordre des clés */
const canon = x => Array.isArray(x) ? `[${x.map(canon).join()}]` : x && typeof x === 'object' ? `{${Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join()}}` : JSON.stringify(x ?? null);
const pareil = (a, b) => canon(a) === canon(b);
const nomDe = x => typeof x !== 'object' || !x ? 's' + x : x.id ?? x.name ?? x.sector ?? (x.t ? `${x.t}|${x.d}` : x.asset ? `${x.asset}|${x.qty}|${x.invested}` : canon(x));
function indexe(l) { const m = new Map(), n = {}; for (const x of l || []) { const k = nomDe(x), i = n[k] = (n[k] || 0) + 1; m.set(i > 1 ? `${k}#${i}` : k, x); } return m; }
const objet = x => x && typeof x === 'object' && !Array.isArray(x);
/* b : dernière version commune, l : ici, r : en ligne */
function fusion(b, l, r) {
  if (pareil(l, r)) return l; if (b !== undefined && pareil(l, b)) return r; if (b !== undefined && pareil(r, b)) return l;
  if (l === undefined) return r; if (r === undefined) return l;
  if (Array.isArray(l) && Array.isArray(r)) {
    const B = indexe(b), L = indexe(l), R = indexe(r), out = [];
    for (const k of new Set([...R.keys(), ...L.keys()])) { const x = fusion(B.get(k), L.get(k), R.get(k)); if (x !== undefined) out.push(x); }
    return out;
  }
  if (objet(l) && objet(r)) {
    if (!objet(b)) {
      /* même dividende ajouté seul des deux côtés : celui que tu as vérifié l'emporte ; même mois : celui qui est clos */
      if (!!l.auto !== !!r.auto) return l.auto ? r : l;
      if (l.idx && r.idx && !!l.clos !== !!r.clos) return l.clos ? l : r;
      if (l.idx && r.idx && !l.clos && (l.t || '') !== (r.t || '')) return (l.t || '') > (r.t || '') ? l : r;
    }
    const o = {}; for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) { const x = fusion(b?.[k], l[k], r[k]); if (x !== undefined) o[k] = x; } return o;
  }
  return l;
}

/* ---------- échanges avec GitHub ---------- */
const b64 = t => { const u = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const deb64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));
class Souci extends Error { constructor(c) { super(c); this.code = c; } }
async function gh(chemin, opt = {}, cle = lie.cle) {
  let r; try { r = await fetch(`https://api.github.com/repos/${DEPOT}${chemin}`, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(20000), ...opt, headers: { Accept: opt.brut ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', Authorization: `Bearer ${cle}` } }); } catch (e) { throw new Souci('reseau'); }
  if (r.status === 401) throw new Souci('cle'); if (r.status === 403 || r.status === 429) throw new Souci(r.headers.get('x-ratelimit-remaining') === '0' || r.status === 429 ? 'reseau' : 'droits'); if (r.status >= 500) throw new Souci('reseau');
  return r;
}
async function lireDepot(cle) {
  const r = await gh(`/contents/${FICHIER}`, {}, cle); if (r.status === 404) return null; if (!r.ok) throw new Souci('reseau');
  const j = await r.json(), t = j.content ? deb64(j.content) : await (await gh(`/contents/${FICHIER}`, { brut: true }, cle)).text(); let d = null; try { d = JSON.parse(t); } catch (e) { }
  if (!valid(d)) throw new Souci('fichier'); return { d, sha: j.sha };
}
/* le fichier en ligne est aussi une sauvegarde complète, que « Restaurer une sauvegarde » sait lire */
async function ecrireDepot(e, sha) {
  const { saisis, ...x } = e, corps = JSON.stringify({ message: 'Mise à jour du portefeuille', content: b64(JSON.stringify({ ...x, prices: S.prices, fx: S.fx, savedAt: new Date().toISOString() }, null, 1)), ...(sha ? { sha } : {}) });
  const r = await gh(`/contents/${FICHIER}`, { method: 'PUT', body: corps, keepalive: corps.length < 6e4 }); if (r.status === 409 || r.status === 422) return false; if (r.status === 404) throw new Souci('droits'); if (!r.ok) throw new Souci('reseau'); return true;
}
const commune = () => { try { return JSON.parse(lis(KEY_B)); } catch (e) { return null; } };
const poseCommune = e => { try { localStorage.setItem(KEY_B, JSON.stringify(e)); } catch (x) { storageOK = false; } };
const enAttente = () => !!lie.cle && !S.vide && !pareil(extrait(S), commune());

/* reprend le résultat d'une fusion ; les cours les plus récents gagnent */
function applique(e, d) {
  const avant = canon(extrait(S)), neuf = canon(e) !== avant; if (neuf) {
    const { saisis, snaps, settings, v, ...x } = clone(e), m = curMonth(), ici = S.snaps[m], s = { ...S, ...x };
    for (const k of PARTS) if (!(k in x)) delete s[k];
    s.snaps = snaps; if (ici || d?.snaps?.[m]) s.snaps[m] = ici || clone(d.snaps[m]);
    s.settings = { ...S.settings }; for (const k of REGL) delete s.settings[k]; Object.assign(s.settings, settings); delete s.vide;
    s.prices = { ...S.prices }; S = corrige(repare(s)); undo = [];
  }
  for (const i in d?.prices || {}) if (S.assets[i] && (!S.prices[i] || S.prices[i].t < d.prices[i].t)) S.prices[i] = d.prices[i];
  if (d?.fx?.t > (S.fx?.t || '')) S.fx = d.fx; return neuf;
}
async function echange() {
  for (let i = 0; i < 6; i++) {
    const r = await lireDepot(); adopt(); const b = commune(), l = extrait(S); let neuf = false;
    if (!r && S.vide) throw new Souci('vide'); if (r && !b && !S.vide) throw new Souci('choix');
    const x = r && extrait(r.d); if (x && !x.recherches && l.recherches) x.recherches = b?.recherches || l.recherches;
    if (r) { neuf = applique(S.vide ? x : fusion(b, l, x), r.d); if (neuf) save(false, true); }
    const e = extrait(S); if (neuf) montre();
    if (r && pareil(e, extrait(r.d))) { poseCommune(e); return; }
    if (await ecrireDepot(e, r?.sha)) { poseCommune(e); return; }
    await new Promise(f => setTimeout(f, 250 * (i + 1) + Math.random() * 300));
  }
  throw new Souci('reseau');
}
function montre() { if (!dlg.open && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) rafraichir(); }
function synchro() {
  if (!lie.cle) return Promise.resolve(); if (lie.cours) return lie.cours; const avant = lie.etat;
  return lie.cours = (navigator.locks ? navigator.locks.request('portefeuille', echange) : echange()).then(() => {
    lie.etat = ''; lie.quand = new Date().toISOString(); if (S.settings.unsaved) { S.settings.unsaved = 0; S.settings.backup = lie.quand; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  }, e => { lie.etat = e.code || 'reseau'; if (!e.code) console.error(e); }).then(() => { lie.cours = null; if (!lie.etat && enAttente()) synchroBientot(); if (avant !== lie.etat || view() === 'reglages') montre(); else majSync(); });
}
function synchroBientot(ms = 1200) { if (lie.cle && !S.vide) { clearTimeout(lie.tm); lie.tm = setTimeout(synchro, ms); } }
addEventListener('online', () => synchro());
document.addEventListener('visibilitychange', () => { if (document.hidden && lie.cle && enAttente()) { clearTimeout(lie.tm); synchro(); } });

/* ---------- ce qui s'affiche ---------- */
const SOUCIS = {
  reseau: 'Pas de connexion à GitHub pour le moment. Tes changements sont gardés sur cet appareil et partiront tout seuls.',
  cle: "GitHub refuse la clé : elle a expiré ou elle a été supprimée. Crée-en une autre et colle-la ici.",
  droits: "La clé n'a pas le droit d'écrire. Elle doit viser le projet portefeuille-donnees, avec « Contents » en « Read and write ».",
  fichier: "Le fichier en ligne est illisible. Rien n'a été remplacé, ni en ligne, ni ici.",
  vide: "Ta clé est bonne, mais il n'y a encore aucune donnée en ligne. Sur ton Mac, ouvre index.html dans le dossier Portefeuille, colle la clé dans Réglages > Synchronisation, puis réessaie ici.",
  choix: 'Des données existent déjà en ligne et sur cet appareil. Colle ta clé à nouveau pour choisir lesquelles garder.',
  public: "Le projet portefeuille-donnees est public : tes opérations seraient visibles par tous. Rends-le privé sur GitHub, puis réessaie.",
  acces: "Cette clé ne donne pas accès au projet portefeuille-donnees. Vérifie que tu l'as sélectionné en créant la clé."
};
const texteSync = () => !lie.cle ? '' : lie.etat ? lie.etat === 'reseau' ? 'Hors ligne, changements gardés ici.' : 'Synchronisation arrêtée, voir Réglages.' : lie.quand ? enAttente() ? 'Envoi en cours…' : `Synchronisé ${quand(lie.quand).replace("aujourd'hui ", '')}.` : 'Synchronisation…';
const majSync = () => { for (const n of $$('.sync')) n.textContent = texteSync(); };
const LIEN_CLE = 'https://github.com/settings/personal-access-tokens/new?name=Portefeuille&description=Synchronisation%20de%20mon%20site&contents=write&expires_in=none';
const formCle = () => `<form class="row" data-form="cle"><input name="cle" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" aria-label="Clé GitHub" required><button class="btn main">Relier</button></form><p class="err" id="cleerr" role="alert" hidden></p>`;
const etapesCle = `<details class="aide"><summary>Comment créer la clé</summary><ol class="steps"><li><a href="${LIEN_CLE}" target="_blank" rel="noopener">Ouvre la page des clés sur GitHub</a>. Le nom et la durée sont déjà remplis.</li><li>Dans « Repository access », choisis « Only select repositories », puis portefeuille-donnees.</li><li>Dans « Permissions », vérifie que « Contents » est en « Read and write ».</li><li>Valide avec « Generate token », puis copie la clé et colle-la ici. GitHub ne la montre qu'une fois.</li></ol></details>`;
function syncHTML() {
  if (!lie.cle) return `<p class="note">Relie cet appareil pour retrouver les mêmes données sur ton Mac et ton iPhone. Elles sont rangées dans ton projet GitHub privé portefeuille-donnees.</p>${formCle()}${etapesCle}`;
  const mur = lie.etat && lie.etat !== 'reseau';
  return `<p>${lie.etat ? `<b class="${mur ? 'down' : ''}">${mur ? 'Synchronisation arrêtée' : 'Hors ligne'}.</b> ${SOUCIS[lie.etat]}` : '<b class="up">Cet appareil est relié.</b> <span class="sync">' + texteSync() + '</span>'}</p>${mur ? formCle() + etapesCle : ''}
    <div class="row"><button class="btn soft" data-act="syncnow">Synchroniser maintenant</button><button class="btn soft" data-act="copiecle">Copier la clé pour un autre appareil</button><button class="btn soft" data-act="delier">Délier cet appareil</button></div>
    <p class="note" style="margin-top:12px">Sur iPhone, ouvre ${ADRESSE.replace(/^https:\/\/|\/$/g, '')} dans Safari, ajoute la page à l'écran d'accueil, puis colle la clé dans l'app. Chaque changement garde aussi l'ancienne version sur GitHub.</p>`;
}
const accueil = () => `<section class="block lien"><h2>Relier cet appareil</h2><p>Colle ta clé GitHub une seule fois. Tes opérations arrivent, et tout ce que tu ajoutes ici se retrouve sur tes autres appareils.</p>${formCle()}${lie.cle && SOUCIS[lie.etat] ? `<p class="err">${SOUCIS[lie.etat]}</p>` : ''}
  ${/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone ? `<p class="note" style="margin-top:16px"><b>Avant de coller la clé :</b> touche Partager, puis « Sur l'écran d'accueil », et ouvre le site depuis cette icône. L'app et Safari ne partagent pas la clé.</p>` : ''}${etapesCle}</section>`;
async function relier(cle) {
  const r = await gh('', {}, cle); if (r.status === 404) throw new Souci('acces'); if (!r.ok) throw new Souci('reseau'); if (!(await r.json()).private) throw new Souci('public');
  const d = await lireDepot(cle); if (!d && S.vide) throw new Souci('vide');
  if (d && !S.vide && !commune()) { const c = await choisir(d.d); if (!c) return false; try { localStorage.setItem(KEY + '.avant', JSON.stringify(S)); } catch (e) { } if (c === 'ligne') { applique(extrait(d.d), d.d); save(false, true); } poseCommune(extrait(d.d)); }
  localStorage.setItem(KEY_C, cle); lie.cle = cle; lie.etat = ''; navigator.storage?.persist?.().catch(() => { }); return true;
}
/* première liaison d'un appareil qui a déjà des données */
let repond = null;
function choisir(d) {
  const n = s => `${s.ops.length} opérations, dernière le ${s.ops.reduce((m, o) => o.date > m ? o.date : m, '').split('-').reverse().join('/')}`;
  open(`${head('Quelles données garder ?')}<div class="db"><p>Il y a déjà des données en ligne et sur cet appareil. Elles ne seront pas mélangées.</p><ul class="checks" style="margin-top:12px"><li><b>En ligne :</b> ${n(d)}</li><li><b>Ici :</b> ${n(S)}</li></ul><div class="df"><button class="btn soft" data-act="garder" data-v="ici">Garder celles d'ici</button><button class="btn main" data-act="garder" data-v="ligne">Prendre celles en ligne</button></div></div>`);
  return new Promise(f => { repond = f; dlg.addEventListener('close', () => { repond?.(null); repond = null; }, { once: true }); });
}
function copie(t) { const n = document.createElement('textarea'); n.value = t; n.style.cssText = 'position:fixed;opacity:0'; document.body.append(n); n.select(); const ok = document.execCommand('copy'); n.remove(); return ok; }
const ACT_SYNC = {
  syncnow: async () => { await synchro(); toast(lie.etat ? SOUCIS[lie.etat] : 'Tout est synchronisé'); },
  copiecle: async () => { let ok = false; try { await navigator.clipboard.writeText(lie.cle); ok = true; } catch (e) { ok = copie(lie.cle); } toast(ok ? 'Clé copiée. Ne la colle que dans ton site.' : "La clé n'a pas pu être copiée."); },
  delier: () => { localStorage.removeItem(KEY_C); lie.cle = null; lie.etat = ''; clearTimeout(lie.tm); render(); toast('Appareil délié. Ses données restent ici et ne se synchronisent plus.'); },
  garder: v => { const f = repond; repond = null; dlg.close(); f?.(v); }
};
async function formSync(f) {
  const cle = f.cle.value.trim(), b = $('button', f), er = $('#cleerr'), dit = t => { er.textContent = t; er.hidden = false; b.disabled = false; b.textContent = 'Relier'; }; er.hidden = true;
  if (!/^(github_pat_|ghp_)\w{20,}$/.test(cle)) return dit('Ce texte ne ressemble pas à une clé GitHub. Elle commence par github_pat_.');
  b.disabled = true; b.textContent = 'Connexion…';
  try { if (!await relier(cle)) { b.disabled = false; b.textContent = 'Relier'; return; } } catch (e) { if (!e.code) console.error(e); return dit(e.code === 'reseau' ? 'GitHub ne répond pas. Vérifie ta connexion et réessaie.' : SOUCIS[e.code] || "La liaison n'a pas marché. Réessaie."); }
  await synchro(); render(); if (lie.etat) return toast(SOUCIS[lie.etat]); toast('Appareil relié. Tout se synchronise maintenant tout seul.'); refresh(false);
}
