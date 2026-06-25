// electron/main.ts
import { app, BrowserWindow, shell } from "electron";
import { spawn } from "child_process";
import path from "path";
import http from "http";
import fs from "fs";
import { fileURLToPath } from "url";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var mainWindow = null;
var serverProcess = null;
var PORT = 3e3;
var DEV_PORT = 5173;
var isDev = !app.isPackaged;
function getProjectRoot() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "app");
  }
  return path.join(__dirname, "..");
}
function getServerJsPath() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "app", "dist-server", "index.js");
  }
  return path.join(__dirname, "..", "dist-server", "index.js");
}
function waitForServer(url, maxRetries = 50) {
  return new Promise((resolve, reject) => {
    let retries = 0;
    const check = () => {
      http.get(url, (res) => {
        if (res.statusCode === 200 || res.statusCode === 302) {
          resolve();
        } else if (++retries < maxRetries) {
          setTimeout(check, 500);
        } else {
          reject(new Error("\u670D\u52A1\u5668\u542F\u52A8\u8D85\u65F6"));
        }
      }).on("error", () => {
        if (++retries < maxRetries) {
          setTimeout(check, 500);
        } else {
          reject(new Error("\u670D\u52A1\u5668\u542F\u52A8\u8D85\u65F6"));
        }
      });
    };
    check();
  });
}
function startServer() {
  return new Promise((resolve, reject) => {
    const root = getProjectRoot();
    if (isDev) {
      console.log(`[Electron] \u5F00\u53D1\u6A21\u5F0F\u542F\u52A8\u670D\u52A1\u5668: ${root}`);
      serverProcess = spawn("npx", ["tsx", "server/index.ts"], {
        cwd: root,
        env: { ...process.env, PORT: String(PORT) },
        stdio: ["pipe", "pipe", "pipe"],
        shell: true
      });
    } else {
      const serverJs = getServerJsPath();
      console.log(`[Electron] \u751F\u4EA7\u6A21\u5F0F\u542F\u52A8\u670D\u52A1\u5668: ${serverJs}`);
      serverProcess = spawn(process.execPath, [serverJs], {
        cwd: root,
        env: { ...process.env, PORT: String(PORT), NODE_ENV: "production" },
        stdio: ["pipe", "pipe", "pipe"]
      });
    }
    serverProcess.stdout?.on("data", (data) => {
      process.stdout.write(`[Server] ${data.toString()}`);
    });
    serverProcess.stderr?.on("data", (data) => {
      process.stderr.write(`[Server:err] ${data.toString()}`);
    });
    serverProcess.on("error", (err) => {
      console.error("[Electron] \u670D\u52A1\u5668\u542F\u52A8\u5931\u8D25:", err.message);
      reject(err);
    });
    serverProcess.on("exit", (code) => {
      console.log(`[Electron] \u670D\u52A1\u5668\u8FDB\u7A0B\u9000\u51FA, code: ${code}`);
      serverProcess = null;
    });
    waitForServer(`http://localhost:${PORT}/api/health`).then(resolve).catch(reject);
  });
}
function createWindow() {
  const iconPath = path.join(__dirname, "icon.png");
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: "SmartHub",
    icon: fs.existsSync(iconPath) ? iconPath : void 0,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.mjs")
    },
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 16, y: 16 }
  });
  const loadUrl = isDev ? `http://localhost:${DEV_PORT}` : `http://localhost:${PORT}`;
  console.log(`[Electron] \u52A0\u8F7D: ${loadUrl}`);
  mainWindow.loadURL(loadUrl);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}
app.whenReady().then(async () => {
  console.log("[Electron] App ready, \u6B63\u5728\u542F\u52A8 SmartHub...");
  if (isDev) {
    console.log("[Electron] \u5F00\u53D1\u6A21\u5F0F, \u7B49\u5F85\u670D\u52A1\u5668\u5C31\u7EEA...");
    try {
      await waitForServer(`http://localhost:${DEV_PORT}`, 60);
      console.log("[Electron] Vite \u670D\u52A1\u5668\u5C31\u7EEA, \u521B\u5EFA\u7A97\u53E3...");
      createWindow();
    } catch (err) {
      console.error("[Electron] Vite \u670D\u52A1\u5668\u542F\u52A8\u8D85\u65F6:", err.message);
      app.quit();
    }
  } else {
    try {
      await startServer();
      console.log("[Electron] \u670D\u52A1\u5668\u5C31\u7EEA\uFF0C\u521B\u5EFA\u7A97\u53E3...");
      createWindow();
    } catch (err) {
      console.error("[Electron] \u542F\u52A8\u5931\u8D25:", err.message);
      app.quit();
    }
  }
});
app.on("window-all-closed", () => {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
  if (process.platform !== "darwin") {
    app.quit();
  }
});
app.on("activate", () => {
  if (mainWindow === null) {
    createWindow();
  }
});
app.on("before-quit", () => {
  if (serverProcess) {
    serverProcess.kill();
    serverProcess = null;
  }
});
