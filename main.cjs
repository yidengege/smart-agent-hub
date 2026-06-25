// ⚠️ 必须在所有 require 之前清除 NODE_OPTIONS
// 否则 Electron 32+ 遇到不认识的 flags（如 --use-system-ca）会直接崩溃
delete process.env.NODE_OPTIONS;

const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, shell } = require('electron');
const http = require('http');

const isDev = !app.isPackaged;
const rootDir = __dirname;
const PORT = 3000;

console.log('[Main] App starting...');
console.log('[Main] isDev:', isDev);
console.log('[Main] rootDir:', rootDir);

// 数据目录：开发模式用项目内 data/，生产模式用 userData
const dataDir = isDev
  ? path.join(__dirname, 'data')
  : path.join(app.getPath('userData'), 'data');

console.log('[Main] dataDir:', dataDir);

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
  console.log('[Main] Created dataDir');
}
process.env.DATA_DIR = dataDir;

// ======== 关键：验证关键文件存在 ========
const envPath = path.join(rootDir, '.env');
const serverPath = path.join(rootDir, 'dist-server', 'index.js');
const distPath = path.join(rootDir, 'dist', 'index.html');

console.log('[Main] .env exists:', fs.existsSync(envPath));
console.log('[Main] server.js exists:', fs.existsSync(serverPath));
console.log('[Main] dist/index.html exists:', fs.existsSync(distPath));

if (!fs.existsSync(serverPath)) {
  console.error('[Main] FATAL: server not found at', serverPath);
}

let mainWindow = null;

function startServer() {
  console.log('[Main] Starting server...');
  try {
    require(serverPath);
    console.log('[Main] Server module loaded');
  } catch (err) {
    console.error('[Main] Server start error:', err.message);
    console.error('[Main] Stack:', err.stack);
  }
}

function waitForServer(maxRetries = 30, delay = 500) {
  return new Promise((resolve) => {
    let retries = 0;
    const check = () => {
      retries++;
      const req = http.get(`http://localhost:${PORT}/api/health`, (res) => {
        let body = '';
        res.on('data', d => body += d);
        res.on('end', () => {
          if (res.statusCode === 200) {
            console.log('[Main] Server healthy:', body);
            resolve(true);
          } else {
            console.log(`[Main] Server responded ${res.statusCode}, retry ${retries}/${maxRetries}`);
            retryOrFail();
          }
        });
      });
      req.on('error', (err) => {
        console.log(`[Main] Server not ready (${err.code}), retry ${retries}/${maxRetries}`);
        retryOrFail();
      });
      req.setTimeout(1000, () => {
        req.destroy();
        retryOrFail();
      });
    };
    const retryOrFail = () => {
      if (retries >= maxRetries) {
        console.error('[Main] Server failed to start after', maxRetries, 'retries');
        resolve(false);
      } else {
        setTimeout(check, delay);
      }
    };
    setTimeout(check, 200);
  });
}

function createWindow() {
  console.log('[Main] Creating window...');
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: 'SmartHub',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(rootDir, 'electron', 'preload.cjs'),
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const url = `http://localhost:${PORT}`;
  console.log('[Main] Loading URL:', url);
  
  mainWindow.loadURL(url).catch(err => {
    console.error('[Main] loadURL failed:', err.message);
  });

  mainWindow.webContents.on('did-fail-load', (event, code, desc, validatedURL) => {
    console.error('[Main] Page load failed:', code, desc, validatedURL);
  });

  mainWindow.webContents.on('did-finish-load', () => {
    console.log('[Main] Page loaded successfully');
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 开发模式打开 DevTools
  if (isDev) {
    mainWindow.webContents.openDevTools();
  }
}

app.whenReady().then(async () => {
  console.log('[Main] App ready');
  startServer();
  
  const healthy = await waitForServer();
  
  if (!mainWindow) {
    createWindow();
  }

  if (!healthy) {
    console.error('[Main] WARNING: Server may not be fully ready');
  }
});

app.on('window-all-closed', () => {
  console.log('[Main] All windows closed, quitting');
  app.quit();
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});
