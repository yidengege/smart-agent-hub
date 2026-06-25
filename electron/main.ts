import { app, BrowserWindow, shell } from 'electron';
import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import http from 'http';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow: BrowserWindow | null = null;
let serverProcess: ChildProcess | null = null;

const PORT = 3000;
const DEV_PORT = 5173;
const isDev = !app.isPackaged;

// 获取项目根路径
function getProjectRoot(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'app');
  }
  return path.join(__dirname, '..');
}

// 获取服务器 JS 文件路径
function getServerJsPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'app', 'dist-server', 'index.js');
  }
  return path.join(__dirname, '..', 'dist-server', 'index.js');
}

// 等待服务器就绪
function waitForServer(url: string, maxRetries = 50): Promise<void> {
  return new Promise((resolve, reject) => {
    let retries = 0;
    const check = () => {
      http.get(url, (res) => {
        if (res.statusCode === 200 || res.statusCode === 302) {
          resolve();
        } else if (++retries < maxRetries) {
          setTimeout(check, 500);
        } else {
          reject(new Error('服务器启动超时'));
        }
      }).on('error', () => {
        if (++retries < maxRetries) {
          setTimeout(check, 500);
        } else {
          reject(new Error('服务器启动超时'));
        }
      });
    };
    check();
  });
}

// 启动 Express 服务器
function startServer(): Promise<void> {
  return new Promise((resolve, reject) => {
    const root = getProjectRoot();

    if (isDev) {
      // 开发模式：用 tsx 直接运行 TypeScript
      console.log(`[Electron] 开发模式启动服务器: ${root}`);

      serverProcess = spawn('npx', ['tsx', 'server/index.ts'], {
        cwd: root,
        env: { ...process.env, PORT: String(PORT) },
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: true,
      });
    } else {
      // 生产模式：服务器已编译为 JS
      const serverJs = getServerJsPath();
      console.log(`[Electron] 生产模式启动服务器: ${serverJs}`);

      serverProcess = spawn(process.execPath, [serverJs], {
        cwd: root,
        env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    }

    serverProcess.stdout?.on('data', (data: Buffer) => {
      process.stdout.write(`[Server] ${data.toString()}`);
    });

    serverProcess.stderr?.on('data', (data: Buffer) => {
      process.stderr.write(`[Server:err] ${data.toString()}`);
    });

    serverProcess.on('error', (err) => {
      console.error('[Electron] 服务器启动失败:', err.message);
      reject(err);
    });

    serverProcess.on('exit', (code) => {
      console.log(`[Electron] 服务器进程退出, code: ${code}`);
      serverProcess = null;
    });

    // 等待服务器就绪
    waitForServer(`http://localhost:${PORT}/api/health`)
      .then(resolve)
      .catch(reject);
  });
}

// 创建主窗口
function createWindow(): void {
  const iconPath = path.join(__dirname, 'icon.png');

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: 'SmartHub',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.mjs'),
    },
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 16 },
  });

  const loadUrl = isDev ? `http://localhost:${DEV_PORT}` : `http://localhost:${PORT}`;
  console.log(`[Electron] 加载: ${loadUrl}`);
  mainWindow.loadURL(loadUrl);

  // 外部链接在默认浏览器中打开
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ===== App 生命周期 =====

app.whenReady().then(async () => {
  console.log('[Electron] App ready, 正在启动 SmartHub...');

  if (isDev) {
    // 开发模式：服务器由 concurrently 启动, 只需等待
    console.log('[Electron] 开发模式, 等待服务器就绪...');
    try {
      await waitForServer(`http://localhost:${DEV_PORT}`, 60);
      console.log('[Electron] Vite 服务器就绪, 创建窗口...');
      createWindow();
    } catch (err: any) {
      console.error('[Electron] Vite 服务器启动超时:', err.message);
      app.quit();
    }
  } else {
    // 生产模式：启动内置服务器
    try {
      await startServer();
      console.log('[Electron] 服务器就绪，创建窗口...');
      createWindow();
    } catch (err: any) {
      console.error('[Electron] 启动失败:', err.message);
      app.quit();
    }
  }
});

app.on('window-all-closed', () => {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});

app.on('before-quit', () => {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
});
