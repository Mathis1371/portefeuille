'use strict';
/* garde une copie du site pour qu'il s'ouvre sans réseau */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('service.js').catch(() => { });
