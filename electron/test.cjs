const electron = require('electron');
console.log('[TEST] electron value:', JSON.stringify(String(electron)));
console.log('[TEST] electron keys:', Object.keys(electron));
console.log('[TEST] electron.length:', electron.length);
if (electron.app) {
  electron.app.quit();
}
