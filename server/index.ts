import express from "express";
import { query, unstable_v2_createSession, unstable_v2_authenticate, PermissionResult, CanUseTool } from "@tencent-ai/agent-sdk";
import { v4 as uuidv4 } from "uuid";
import path from "path";
import fs from "fs";
import { exec } from "child_process";
import { promisify } from "util";
import multer from "multer";
import * as db from "./db.js";

const execAsync = promisify(exec);

// ===== 手动加载 .env 文件（比 dotenv 更可靠）=====
function loadEnvFile() {
  // 清理有问题的 NODE_OPTIONS（Electron 不兼容 Node.js 专用选项）
  if (process.env.NODE_OPTIONS) {
    console.log(`[Env] 检测到 NODE_OPTIONS=${process.env.NODE_OPTIONS}，已清除`);
    delete process.env.NODE_OPTIONS;
  }

  // 多种可能的 .env 路径（覆盖开发、构建后、Electron 打包三种场景）
  const envPaths = [
    path.join(process.cwd(), '.env'),           // 开发模式 cwd
    path.join(__dirname, '..', '.env'),          // dist-server/../ = 项目根
    path.join(__dirname, '..', '..', '.env'),    // dist-server/../../ = 备用
    path.join(process.cwd(), '..', '.env'),      // 从 cwd 上一级
  ];

  // 去重
  const uniquePaths = [...new Set(envPaths)];

  for (const envPath of uniquePaths) {
    try {
      if (fs.existsSync(envPath)) {
        const content = fs.readFileSync(envPath, 'utf-8');
        let loadedCount = 0;
        content.split('\n').forEach(line => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) return;
          const eqIndex = trimmed.indexOf('=');
          if (eqIndex === -1) return;
          const key = trimmed.slice(0, eqIndex).trim();
          let value = trimmed.slice(eqIndex + 1).trim();
          // 去掉首尾引号
          if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
          }
          process.env[key] = value;
          loadedCount++;
        });
        console.log(`[Env] 已加载 ${loadedCount} 个变量来自: ${envPath}`);
        if (process.env.CODEBUDDY_API_KEY) {
          console.log(`[Env] CODEBUDDY_API_KEY: ${process.env.CODEBUDDY_API_KEY.slice(0, 8)}****${process.env.CODEBUDDY_API_KEY.slice(-4)}`);
        }
        return true;
      } else {
        console.log(`[Env] 未找到文件: ${envPath}`);
      }
    } catch (e: any) {
      console.error(`[Env] 加载失败 ${envPath}:`, e?.message);
    }
  }
  console.log('[Env] ⚠️  未找到 .env 文件，CodeBuddy 内置模型将不可用');
  return false;
}

loadEnvFile();

// ===== 自动定位 CodeBuddy CLI（SDK 打包后 __dirname 路径错乱）=====
if (!process.env.CODEBUDDY_CODE_PATH) {
  // 多个可能路径：开发模式、构建后、Electron 打包
  const cliPaths = [
    // Electron 打包：dist-server/../node_modules/@tencent-ai/agent-sdk/cli/bin/codebuddy
    path.join(__dirname, '..', 'node_modules', '@tencent-ai', 'agent-sdk', 'cli', 'bin', 'codebuddy'),
    // 构建后：dist-server/../../node_modules/...
    path.join(__dirname, '..', '..', 'node_modules', '@tencent-ai', 'agent-sdk', 'cli', 'bin', 'codebuddy'),
    // 开发模式：server/../node_modules/...
    path.join(__dirname, 'node_modules', '@tencent-ai', 'agent-sdk', 'cli', 'bin', 'codebuddy'),
  ];
  for (const cliPath of cliPaths) {
    if (fs.existsSync(cliPath)) {
      process.env.CODEBUDDY_CODE_PATH = cliPath;
      console.log(`[CLI] 已定位 CodeBuddy CLI: ${cliPath}`);
      break;
    }
  }
  if (!process.env.CODEBUDDY_CODE_PATH) {
    console.warn('[CLI] ⚠️  未找到 CodeBuddy CLI，聊天功能可能无法使用');
  }
} else {
  console.log(`[CLI] 使用环境变量 CODEBUDDY_CODE_PATH: ${process.env.CODEBUDDY_CODE_PATH}`);
}

// 确保 node_modules/.bin 在 PATH 中（某些 SDK 功能需要）
const nodeBinPath = path.join(__dirname, '..', 'node_modules', '.bin');
if (fs.existsSync(nodeBinPath)) {
  process.env.PATH = `${nodeBinPath}:${process.env.PATH || ''}`;
}

// 待处理的权限请求
interface PendingPermission {
  resolve: (result: PermissionResult) => void;
  reject: (error: Error) => void;
  toolName: string;
  input: Record<string, unknown>;
  sessionId: string;
  timestamp: number;
}

const pendingPermissions = new Map<string, PendingPermission>();

// 权限请求超时时间（5分钟）
const PERMISSION_TIMEOUT = 5 * 60 * 1000;

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// ===== 文件上传配置 =====
const uploadsDir = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, uniqueSuffix + ext);
  }
});

const upload = multer({ 
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB max
});

// 静态文件服务 - 上传文件可访问
app.use('/uploads', express.static(uploadsDir));

// 文件上传端点
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '请选择文件' });
  }
  
  res.json({
    path: `/uploads/${req.file.filename}`,
    name: req.file.originalname,
    size: req.file.size,
    type: req.file.mimetype,
  });
});

// 缓存可用模型列表
let cachedModels: Array<{ modelId: string; name: string; description?: string }> = [];
const defaultModel = "deepseek-v4-flash";

// 健康检查
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// 登录方式类型
type LoginMethod = 'env' | 'cli' | 'none';

interface LoginStatusResponse {
  isLoggedIn: boolean;
  method?: LoginMethod;
  envConfigured?: boolean;
  cliConfigured?: boolean;
  error?: string;
  apiKey?: string; // 脱敏后的 API Key
  envVars?: {
    apiKey?: string;
    authToken?: string;
    internetEnv?: string;
    baseUrl?: string;
  };
}

// 检查 CodeBuddy CLI 登录状态
app.get("/api/check-login", async (req, res) => {
  const response: LoginStatusResponse = {
    isLoggedIn: false,
    envConfigured: false,
    cliConfigured: false,
    envVars: {},
  };
  
  // 1. 检查环境变量
  const apiKey = process.env.CODEBUDDY_API_KEY;
  const authToken = process.env.CODEBUDDY_AUTH_TOKEN;
  const internetEnv = process.env.CODEBUDDY_INTERNET_ENVIRONMENT;
  const baseUrl = process.env.CODEBUDDY_BASE_URL;
  
  if (apiKey || authToken) {
    response.envConfigured = true;
    // 脱敏显示
    if (apiKey) {
      response.envVars!.apiKey = apiKey.slice(0, 8) + '****' + apiKey.slice(-4);
      response.apiKey = response.envVars!.apiKey;
    }
    if (authToken) {
      response.envVars!.authToken = authToken.slice(0, 8) + '****' + authToken.slice(-4);
    }
    if (internetEnv) {
      response.envVars!.internetEnv = internetEnv;
    }
    if (baseUrl) {
      response.envVars!.baseUrl = baseUrl;
    }
  }
  
  // 2. 如果环境变量已配置，直接判定为已登录（跳过 CLI 认证检查避免端口冲突）
  if (apiKey || authToken) {
    response.isLoggedIn = true;
    response.cliConfigured = true;
    response.loginMethod = apiKey ? 'env-api-key' : 'env-auth-token';
  }
  
  res.json(response);
});

// 保存环境变量配置
app.post("/api/save-env-config", (req, res) => {
  const { apiKey, authToken, internetEnv, baseUrl } = req.body;
  
  if (!apiKey && !authToken) {
    return res.status(400).json({ error: '请至少配置 API Key 或 Auth Token' });
  }
  
  const configuredVars: string[] = [];
  
  // 设置环境变量（仅在当前进程有效）
  if (apiKey) {
    process.env.CODEBUDDY_API_KEY = apiKey;
    configuredVars.push('CODEBUDDY_API_KEY');
  }
  if (authToken) {
    process.env.CODEBUDDY_AUTH_TOKEN = authToken;
    configuredVars.push('CODEBUDDY_AUTH_TOKEN');
  }
  if (internetEnv) {
    process.env.CODEBUDDY_INTERNET_ENVIRONMENT = internetEnv;
    configuredVars.push('CODEBUDDY_INTERNET_ENVIRONMENT');
  }
  if (baseUrl) {
    process.env.CODEBUDDY_BASE_URL = baseUrl;
    configuredVars.push('CODEBUDDY_BASE_URL');
  }
  
  // 清除模型缓存，以便重新获取
  cachedModels = [];
  
  res.json({ 
    success: true, 
    message: `已设置: ${configuredVars.join(', ')}`,
    note: '环境变量仅在当前服务器进程有效，重启后需要重新设置'
  });
});

// 获取可用模型列表（包含自定义模型）
app.get("/api/models", async (req, res) => {
  // 内置模型列表
  const builtinModels = [
    { modelId: "deepseek-v4-flash", name: "DeepSeek V4 Flash (推荐)", type: "builtin" },
    { modelId: "deepseek-v4-pro", name: "DeepSeek V4 Pro", type: "builtin" },
    { modelId: "glm-5.1", name: "GLM-5.1", type: "builtin" },
    { modelId: "kimi-k2.6", name: "Kimi K2.6", type: "builtin" },
    { modelId: "minimax-m3-play", name: "MiniMax M3", type: "builtin" },
    { modelId: "hunyuan-chat", name: "Hunyuan Turbos", type: "builtin" },
  ];
  
  // 获取自定义模型
  const customModels = db.getAllCustomModels()
    .filter(m => m.is_active === 1)
    .map(m => ({
      modelId: `custom:${m.id}`,
      name: `${m.name} (${m.provider})`,
      type: "custom",
      customId: m.id,
      provider: m.provider,
    }));
  
  res.json({ 
    models: [...builtinModels, ...customModels],
    defaultModel,
    hasCredentials: !!(process.env.CODEBUDDY_API_KEY || process.env.CODEBUDDY_AUTH_TOKEN),
    hasCustomModels: customModels.length > 0,
  });
});

// ============= 自定义模型 API =============

// 获取所有自定义模型
app.get("/api/custom-models", (req, res) => {
  try {
    const models = db.getAllCustomModels();
    // 脱敏 API Key
    const sanitized = models.map(m => ({
      ...m,
      api_key: m.api_key ? (m.api_key.slice(0, 6) + '****' + m.api_key.slice(-4)) : '',
    }));
    res.json({ models: sanitized });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "获取自定义模型失败" });
  }
});

// 创建自定义模型
app.post("/api/custom-models", (req, res) => {
  try {
    const { name, provider, modelId: model_id, apiKey: api_key, baseUrl: base_url } = req.body;
    
    if (!name?.trim()) return res.status(400).json({ error: "模型名称不能为空" });
    if (!provider?.trim()) return res.status(400).json({ error: "提供商不能为空" });
    if (!model_id?.trim()) return res.status(400).json({ error: "模型 ID 不能为空" });
    if (!api_key?.trim()) return res.status(400).json({ error: "API Key 不能为空" });
    if (!base_url?.trim()) return res.status(400).json({ error: "Base URL 不能为空" });
    
    const now = new Date().toISOString();
    const model = db.createCustomModel({
      id: uuidv4(),
      name: name.trim(),
      provider: provider.trim(),
      model_id: model_id.trim(),
      api_key: api_key.trim(),
      base_url: base_url.trim(),
      is_active: 1,
      created_at: now,
      updated_at: now,
    });
    
    res.json({ model: { ...model, api_key: model.api_key.slice(0, 6) + '****' + model.api_key.slice(-4) } });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "创建自定义模型失败" });
  }
});

// 更新自定义模型
app.patch("/api/custom-models/:id", (req, res) => {
  try {
    const { id } = req.params;
    const { name, provider, modelId: model_id, apiKey: api_key, baseUrl: base_url, isActive: is_active } = req.body;
    
    const existing = db.getCustomModel(id);
    if (!existing) return res.status(404).json({ error: "模型不存在" });
    
    const updates: any = {};
    if (name !== undefined) updates.name = name.trim();
    if (provider !== undefined) updates.provider = provider.trim();
    if (model_id !== undefined) updates.model_id = model_id.trim();
    if (api_key !== undefined) updates.api_key = api_key.trim();
    if (base_url !== undefined) updates.base_url = base_url.trim();
    if (is_active !== undefined) updates.is_active = is_active ? 1 : 0;
    
    db.updateCustomModel(id, updates);
    
    const updated = db.getCustomModel(id);
    res.json({ model: updated ? { ...updated, api_key: updated.api_key.slice(0, 6) + '****' + updated.api_key.slice(-4) } : null });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "更新自定义模型失败" });
  }
});

// 删除自定义模型
app.delete("/api/custom-models/:id", (req, res) => {
  try {
    const { id } = req.params;
    const success = db.deleteCustomModel(id);
    if (!success) return res.status(404).json({ error: "模型不存在" });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "删除自定义模型失败" });
  }
});

// ============= 会话 API =============

// 获取所有会话（包含消息数量）
app.get("/api/sessions", (req, res) => {
  try {
    const sessions = db.getAllSessions();
    const sessionsWithMessages = sessions.map(session => {
      const messages = db.getMessagesBySession(session.id);
      return {
        ...session,
        messageCount: messages.length
      };
    });
    res.json({ sessions: sessionsWithMessages });
  } catch (error: any) {
    console.error("[Sessions] Error:", error);
    res.status(500).json({ error: error?.message || "获取会话失败" });
  }
});

// 获取单个会话及其消息
app.get("/api/sessions/:sessionId", (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = db.getSession(sessionId);
    
    if (!session) {
      return res.status(404).json({ error: "会话不存在" });
    }
    
    const messages = db.getMessagesBySession(sessionId);
    
    // 解析 tool_calls JSON
    const parsedMessages = messages.map(msg => ({
      ...msg,
      tool_calls: msg.tool_calls ? JSON.parse(msg.tool_calls) : null
    }));
    
    res.json({ session, messages: parsedMessages });
  } catch (error: any) {
    console.error("[Session] Error:", error);
    res.status(500).json({ error: error?.message || "获取会话失败" });
  }
});

// 创建新会话
app.post("/api/sessions", (req, res) => {
  try {
    const { model = defaultModel, title = "新对话" } = req.body;
    const now = new Date().toISOString();
    
    const session = db.createSession({
      id: uuidv4(),
      title,
      model,
      created_at: now,
      updated_at: now
    });
    
    res.json({ session });
  } catch (error: any) {
    console.error("[Create Session] Error:", error);
    res.status(500).json({ error: error?.message || "创建会话失败" });
  }
});

// 更新会话
app.patch("/api/sessions/:sessionId", (req, res) => {
  try {
    const { sessionId } = req.params;
    const { title, model } = req.body;
    
    const success = db.updateSession(sessionId, { title, model });
    
    if (!success) {
      return res.status(404).json({ error: "会话不存在" });
    }
    
    res.json({ success: true });
  } catch (error: any) {
    console.error("[Update Session] Error:", error);
    res.status(500).json({ error: error?.message || "更新会话失败" });
  }
});

// 删除会话
app.delete("/api/sessions/:sessionId", (req, res) => {
  try {
    const { sessionId } = req.params;
    const success = db.deleteSession(sessionId);
    
    if (!success) {
      return res.status(404).json({ error: "会话不存在" });
    }
    
    res.json({ success: true });
  } catch (error: any) {
    console.error("[Delete Session] Error:", error);
    res.status(500).json({ error: error?.message || "删除会话失败" });
  }
});

// ============= 聊天 API =============

// 权限响应 API
app.post("/api/permission-response", (req, res) => {
  const { requestId, behavior, message } = req.body;
  
  console.log(`[Permission] Response received: requestId=${requestId}, behavior=${behavior}`);
  
  const pending = pendingPermissions.get(requestId);
  if (!pending) {
    console.log(`[Permission] Request not found: ${requestId}`);
    return res.status(404).json({ error: "权限请求不存在或已超时" });
  }
  
  // 清除请求
  pendingPermissions.delete(requestId);
  
  if (behavior === 'allow') {
    pending.resolve({
      behavior: 'allow',
      updatedInput: pending.input
    });
  } else {
    pending.resolve({
      behavior: 'deny',
      message: message || '用户拒绝了此操作'
    });
  }
  
  res.json({ success: true });
});

// 发送消息并获取流式响应
app.post("/api/chat", async (req, res) => {
  const { sessionId, message, model, systemPrompt, cwd, permissionMode } = req.body;
  
  // 请求日志
  console.log(`\n[Chat] ========== 新请求 ==========`);
  console.log(`[Chat] SessionId: ${sessionId}`);
  console.log(`[Chat] Model: ${model}`);
  console.log(`[Chat] Message: ${message?.slice(0, 100)}${message?.length > 100 ? '...' : ''}`);

  if (!message) {
    console.log(`[Chat] 错误: 消息为空`);
    return res.status(400).json({ error: "消息不能为空" });
  }

  // 检查是否是自定义模型
  if (model && model.startsWith("custom:")) {
    return handleCustomModelChat(req, res);
  }

  // 以下为 SDK 模型聊天逻辑
  return handleSdkChat(req, res);
});

// ============= 自定义模型聊天处理 =============
async function handleCustomModelChat(req: express.Request, res: express.Response) {
  const { sessionId, message, model, systemPrompt } = req.body;
  
  const customModelId = model.replace("custom:", "");
  const customModel = db.getCustomModel(customModelId);
  
  if (!customModel) {
    return res.status(400).json({ error: "自定义模型配置不存在" });
  }
  
  if (!customModel.is_active) {
    return res.status(400).json({ error: "该模型已被禁用" });
  }

  // 获取或创建会话
  let session = sessionId ? db.getSession(sessionId) : null;
  const now = new Date().toISOString();
  
  if (!session) {
    session = db.createSession({
      id: sessionId || uuidv4(),
      title: message.slice(0, 30) + (message.length > 30 ? '...' : ''),
      model: model,
      sdk_session_id: null,
      created_at: now,
      updated_at: now,
    });
  }

  const userMessageId = uuidv4();
  const assistantMessageId = uuidv4();

  db.createMessage({
    id: userMessageId,
    session_id: session.id,
    role: 'user',
    content: message,
    model: null,
    created_at: now,
    tool_calls: null,
  });

  // 设置 SSE
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  // 获取历史消息作为上下文
  const historyMessages = db.getMessagesBySession(session.id);
  const chatMessages: Array<{ role: string; content: string }> = [];
  
  if (systemPrompt) {
    chatMessages.push({ role: "system", content: systemPrompt });
  }
  
  for (const msg of historyMessages) {
    if (msg.id === userMessageId) continue; // 跳过当前消息
    chatMessages.push({ role: msg.role, content: msg.content });
  }

  // 发送初始化
  res.write(`data: ${JSON.stringify({ 
    type: "init", 
    sessionId: session.id, 
    userMessageId, 
    assistantMessageId,
    model 
  })}\n\n`);

  try {
    const baseUrl = customModel.base_url.replace(/\/+$/, '');
    const apiUrl = `${baseUrl}/chat/completions`;
    
    console.log(`[CustomChat] 请求: ${apiUrl}`);
    console.log(`[CustomChat] Model: ${customModel.model_id}`);
    
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customModel.api_key}`,
      },
      body: JSON.stringify({
        model: customModel.model_id,
        messages: chatMessages,
        stream: true,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[CustomChat] API 错误: ${response.status} - ${errorText}`);
      res.write(`data: ${JSON.stringify({ type: "error", message: `API 调用失败 (${response.status}): ${errorText.slice(0, 200)}` })}\n\n`);
      res.end();
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      res.write(`data: ${JSON.stringify({ type: "error", message: "无法读取响应流" })}\n\n`);
      res.end();
      return;
    }

    const decoder = new TextDecoder();
    let fullResponse = "";
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        
        const data = trimmed.slice(5).trim();
        if (data === '[DONE]') continue;

        try {
          const parsed = JSON.parse(data);
          const delta = parsed.choices?.[0]?.delta;
          if (delta?.content) {
            fullResponse += delta.content;
            res.write(`data: ${JSON.stringify({ type: "text", content: delta.content })}\n\n`);
          }
        } catch {
          // 忽略解析错误
        }
      }
    }

    // 处理缓冲区剩余内容
    if (buffer.trim()) {
      const trimmed = buffer.trim();
      if (trimmed.startsWith('data:') && trimmed.slice(5).trim() !== '[DONE]') {
        try {
          const parsed = JSON.parse(trimmed.slice(5).trim());
          const delta = parsed.choices?.[0]?.delta;
          if (delta?.content) {
            fullResponse += delta.content;
            res.write(`data: ${JSON.stringify({ type: "text", content: delta.content })}\n\n`);
          }
        } catch {}
      }
    }

    console.log(`[CustomChat] 响应完成, 长度: ${fullResponse.length}`);

    // 保存助手消息
    db.createMessage({
      id: assistantMessageId,
      session_id: session.id,
      role: 'assistant',
      content: fullResponse,
      model: `${customModel.provider}/${customModel.model_id}`,
      created_at: new Date().toISOString(),
      tool_calls: null,
    });

    // 更新会话标题
    const messages = db.getMessagesBySession(session.id);
    if (messages.length <= 2) {
      db.updateSession(session.id, { 
        title: message.slice(0, 30) + (message.length > 30 ? '...' : ''),
      });
    }

    res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
    res.end();

  } catch (error: any) {
    console.error(`[CustomChat] 错误:`, error?.message);
    res.write(`data: ${JSON.stringify({ type: "error", message: error?.message || "处理请求时发生错误" })}\n\n`);
    res.end();
  }
}

// ============= SDK 模型聊天处理 =============
async function handleSdkChat(req: express.Request, res: express.Response) {
  const { sessionId, message, model, systemPrompt, cwd, permissionMode } = req.body;
  
  // 请求日志
  console.log(`\n[Chat] ========== 新请求 ==========`);
  console.log(`[Chat] SessionId: ${sessionId}`);
  console.log(`[Chat] Model: ${model}`);
  console.log(`[Chat] Message: ${message?.slice(0, 100)}${message?.length > 100 ? '...' : ''}`);
  console.log(`[Chat] CWD: ${cwd || 'default'}`);

  if (!message) {
    console.log(`[Chat] 错误: 消息为空`);
    return res.status(400).json({ error: "消息不能为空" });
  }

  // 获取或创建会话
  let session = sessionId ? db.getSession(sessionId) : null;
  const now = new Date().toISOString();
  
  if (!session) {
    // 创建新会话
    console.log(`[Chat] 创建新会话`);
    session = db.createSession({
      id: sessionId || uuidv4(),
      title: message.slice(0, 30) + (message.length > 30 ? '...' : ''),
      model: model || defaultModel,
      sdk_session_id: null,  // 稍后从 SDK 获取
      created_at: now,
      updated_at: now
    });
  } else {
    console.log(`[Chat] 使用现有会话, SDK Session: ${session.sdk_session_id || 'none'}`);
  }

  const selectedModel = model || session.model;
  
  // 获取 SDK session ID（用于恢复对话）
  const sdkSessionId = session.sdk_session_id;

  // 创建用户消息 ID 和助手消息 ID
  const userMessageId = uuidv4();
  const assistantMessageId = uuidv4();

  // 保存用户消息到数据库
  try {
    db.createMessage({
      id: userMessageId,
      session_id: session.id,
      role: 'user',
      content: message,
      model: null,
      created_at: now,
      tool_calls: null
    });
    console.log(`[Chat] 用户消息已保存: ${userMessageId}`);
  } catch (dbError: any) {
    console.error(`[Chat] 保存用户消息失败:`, dbError);
    return res.status(500).json({ error: "保存消息失败", detail: dbError?.message });
  }

  // 设置 SSE 头
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  // 默认系统提示词
  const defaultSystemPrompt = "你是一个专业的AI助手，善于帮助用户解决各种问题。请用简洁清晰的方式回答问题。";
  
  // 工作目录：优先使用请求中的 cwd，否则使用当前目录
  const workingDir = cwd || process.cwd();

  try {
    console.log(`[Chat] 调用 SDK query...`);
    console.log(`[Chat] - Model: ${selectedModel}`);
    console.log(`[Chat] - Resume: ${sdkSessionId || 'none'}`);
    console.log(`[Chat] - CWD: ${workingDir}`);
    console.log(`[Chat] - PermissionMode: ${permissionMode || 'default'}`);
    
    // 创建 canUseTool 回调
    const canUseTool: CanUseTool = async (toolName, input, options) => {
      console.log(`[Permission] Tool request: ${toolName}`);
      console.log(`[Permission] Input:`, JSON.stringify(input, null, 2));
      
      // bypassPermissions 模式直接放行
      if (permissionMode === 'bypassPermissions') {
        console.log(`[Permission] Bypassing permissions for ${toolName}`);
        return { behavior: 'allow', updatedInput: input };
      }
      
      // 创建权限请求
      const requestId = uuidv4();
      const permissionRequest = {
        requestId,
        toolUseId: options.toolUseID,
        toolName,
        input,
        sessionId: session.id,
        timestamp: Date.now()
      };
      
      // 发送权限请求到前端
      res.write(`data: ${JSON.stringify({ 
        type: "permission_request", 
        ...permissionRequest
      })}\n\n`);
      
      // 创建 Promise 等待用户响应
      return new Promise<PermissionResult>((resolve, reject) => {
        const pending: PendingPermission = {
          resolve,
          reject,
          toolName,
          input,
          sessionId: session.id,
          timestamp: Date.now()
        };
        
        pendingPermissions.set(requestId, pending);
        
        // 设置超时
        setTimeout(() => {
          if (pendingPermissions.has(requestId)) {
            pendingPermissions.delete(requestId);
            console.log(`[Permission] Request timeout: ${requestId}`);
            resolve({
              behavior: 'deny',
              message: '权限请求超时'
            });
          }
        }, PERMISSION_TIMEOUT);
      });
    };
    
    // 使用 query() API 发送消息（带端口修复避免冲突）
    console.log(`[Chat] 调用 query()...`);

    const stream = query({
      prompt: message,
      options: {
        model: selectedModel,
        cwd: workingDir,
        systemPrompt: systemPrompt || defaultSystemPrompt,
        permissionMode: permissionMode || 'default',
        canUseTool,
        env: {
          CODEBUDDY_API_KEY: process.env.CODEBUDDY_API_KEY,
          CODEBUDDY_INTERNET_ENVIRONMENT: process.env.CODEBUDDY_INTERNET_ENVIRONMENT || 'internal',
          CODEBUDDY_DISABLE_AUTO_MEMORY: '1',
        },
        // 关键修复：指定独立端口，避免与 WorkBuddy App 的 CLI 端口冲突
        extraArgs: {
          port: '58420',
        },
        // 恢复之前的对话上下文
        ...(sdkSessionId ? { resume: sdkSessionId } : {}),
      },
    });

    let fullResponse = "";
    let toolCalls: Array<{ 
      id: string; 
      name: string; 
      input?: Record<string, unknown>;
      status: string; 
      result?: string;
      isError?: boolean;
    }> = [];
    let newSdkSessionId: string | null = null;
    let currentToolId: string | null = null;

    // 发送会话ID和消息ID
    res.write(`data: ${JSON.stringify({ 
      type: "init", 
      sessionId: session.id, 
      userMessageId, 
      assistantMessageId,
      model: selectedModel 
    })}\n\n`);

    // 流式处理响应
    for await (const msg of stream) {
      console.log("[Stream] type:", msg.type);
      
      // 从 system init 消息中获取 session_id
      if (msg.type === "system" && (msg as any).subtype === "init") {
        newSdkSessionId = (msg as any).session_id;
        if (newSdkSessionId && newSdkSessionId !== sdkSessionId) {
          db.updateSession(session.id, { sdk_session_id: newSdkSessionId });
          console.log(`[Chat] SDK Session ID: ${newSdkSessionId}`);
        }
        continue;
      }

      if (msg.type === "assistant") {
        const content = (msg as any).message?.content;
        if (typeof content === "string") {
          fullResponse += content;
          res.write(`data: ${JSON.stringify({ type: "text", content })}\n\n`);
        } else if (Array.isArray(content)) {
          for (const block of content) {
            if (block.type === "text") {
              fullResponse += block.text;
              res.write(`data: ${JSON.stringify({ type: "text", content: block.text })}\n\n`);
            } else if (block.type === "tool_use") {
              currentToolId = block.id || uuidv4();
              const toolInput = (block as any).input || {};
              const toolCall = { 
                id: currentToolId, 
                name: block.name, 
                input: toolInput,
                status: "running" 
              };
              toolCalls.push(toolCall);
              res.write(`data: ${JSON.stringify({ 
                type: "tool", 
                id: toolCall.id,
                name: toolCall.name,
                input: toolCall.input,
                status: toolCall.status
              })}\n\n`);
            }
          }
        }
      } else if (msg.type === "tool_result") {
        const msgAny = msg as any;
        const toolId = msgAny.tool_use_id || currentToolId;
        const isError = msgAny.is_error || false;
        const resultContent = msgAny.content;
        
        const tool = toolCalls.find(t => t.id === toolId) || toolCalls[toolCalls.length - 1];
        if (tool) {
          tool.status = isError ? "error" : "completed";
          tool.isError = isError;
          tool.result = typeof resultContent === 'string' 
            ? resultContent 
            : JSON.stringify(resultContent);
          res.write(`data: ${JSON.stringify({ 
            type: "tool_result", 
            toolId: tool.id, 
            content: tool.result,
            isError: isError
          })}\n\n`);
        }
        currentToolId = null;
      } else if (msg.type === "result") {
        // 从 result 消息获取 session_id（备用）
        if (!newSdkSessionId && (msg as any).session_id) {
          newSdkSessionId = (msg as any).session_id;
          db.updateSession(session.id, { sdk_session_id: newSdkSessionId });
        }
        // 完成时确保所有工具都标记为完成
        toolCalls.forEach(tool => {
          if (tool.status === "running") {
            tool.status = "completed";
            res.write(`data: ${JSON.stringify({ type: "tool_result", toolId: tool.id, content: tool.result || "已完成" })}\n\n`);
          }
        });
        res.write(`data: ${JSON.stringify({ type: "done", duration: (msg as any).duration_ms, cost: (msg as any).total_cost_usd })}\n\n`);
      }
    }

    console.log(`[Chat] 流式响应完成`);

    // 保存助手消息到数据库
    db.createMessage({
      id: assistantMessageId,
      session_id: session.id,
      role: 'assistant',
      content: fullResponse,
      model: selectedModel,
      created_at: new Date().toISOString(),
      tool_calls: toolCalls.length > 0 ? JSON.stringify(toolCalls) : null
    });

    // 更新会话标题（如果是第一条消息）
    const messages = db.getMessagesBySession(session.id);
    if (messages.length <= 2) {
      db.updateSession(session.id, { 
        title: message.slice(0, 30) + (message.length > 30 ? '...' : ''),
        model: selectedModel
      });
    }

    console.log(`[Chat] 请求完成 ✓`);
    res.end();
  } catch (error: any) {
    console.error(`[Chat] 错误:`, error?.message);
    
    const errorMessage = error?.message || "处理请求时发生错误";
    if (!res.headersSent) {
      res.setHeader("Content-Type", "text/event-stream");
    }
    res.write(`data: ${JSON.stringify({ type: "error", message: errorMessage })}\n\n`);
    res.end();
  }
}

// ============= 静态文件服务（生产模式）=============
const distPath = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distPath)) {
  console.log(`[Static] 服务静态文件: ${distPath}`);
  app.use(express.static(distPath));
  // SPA fallback：所有非 API 路由返回 index.html
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) return;
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// 启动服务器
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════╗
║                                            ║
║     ◉ API 服务器已启动                      ║
║                                            ║
║     地址: http://localhost:${PORT}            ║
║     数据库: SQLite (data/chat.db)          ║
║                                            ║
╚════════════════════════════════════════════╝
  `);
});
