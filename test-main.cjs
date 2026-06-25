console.log('[TEST] Starting...');
const e = require('electron');
console.log('[TEST] typeof electron:', typeof e);
console.log('[TEST] is string:', typeof e === 'string');
if (typeof e === 'object') {
  console.log('[TEST] has app:', !!e.app);
  e.app.quit();
}
