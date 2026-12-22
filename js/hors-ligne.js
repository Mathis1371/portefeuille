'use strict';
/* garde une copie du site pour qu'il s'ouvre sans réseau */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('service.js').catch(() => { });

/* une nouvelle version du site a été publiée : la page ouverte la prend au retour, jamais pendant une saisie */
const VERSION = '06545e1f3cb0';
let vuLe = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || Date.now() - vuLe < 6e5) return; vuLe = Date.now();
  try {
    const v = (await (await fetch('version.txt', { cache: 'no-store' })).text()).trim();
    if (!/^[0-9a-f]{12}$/.test(v) || v === VERSION || sessionStorage.getItem('portefeuille.maj') === v || dlg.open || enAttente() || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    sessionStorage.setItem('portefeuille.maj', v); location.reload();
  } catch (e) { }
});
