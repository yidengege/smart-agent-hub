# SmartHub — 全能智能工作站

> 基于 CodeBuddy Agent SDK 构建的专业多功能 AI Agent Web 应用

## ✨ 内置 Agent

| Agent | 用途 | 权限模式 |
|-------|------|---------|
| 🎯 PPT 汇报生成 | 专业演示文稿结构设计与内容创作 | default |
| 📊 Python 数据分析 | 数据处理、可视化、机器学习全流程 | acceptEdits |
| 🖥️ 服务器运维管理 | Linux 服务器配置、监控、故障排查 | acceptEdits |
| 🌐 个人网站管理 | 网站开发、维护、SEO 优化 | acceptEdits |
| 📢 微信公众号运营 | 内容创作、选题策划、数据增长 | default |
| 🧠 Notion & Obsidian 笔记大脑 | PKM 知识管理、第二大脑构建 | default |
| 💼 日常办公助手 | 微信/QQ/钉钉/WPS 办公效率提升 | default |
| ☁️ 百度网盘资料管理 | 文件整理、分类归档、资源管理 | default |
| ⭐ 通用助手 | 万能 AI 助手，解答各类问题 | default |

## 🚀 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置登录（三选一）

**方式 A（推荐）**：使用 CodeBuddy CLI 登录
```bash
codebuddy login
```

**方式 B**：创建 `.env` 文件
```bash
PORT=3000
CODEBUDDY_API_KEY=your_api_key
```

**方式 C**：在应用设置页面中配置

### 3. 启动开发服务器

```bash
npm run dev
```

同时启动前端（http://localhost:5173）和后端（http://localhost:3000）

## 🏗️ 技术栈

- **后端**: Node.js + Express + TypeScript + SSE
- **前端**: React 18 + TypeScript + Vite
- **UI**: TDesign React + Tailwind CSS
- **AI**: CodeBuddy Agent SDK (`@tencent-ai/agent-sdk`)
- **数据库**: SQLite (better-sqlite3)

## 📁 项目结构

```
smart-agent-hub/
├── server/              # 后端服务
│   ├── index.ts         # Express + SSE 服务器
│   └── db.ts            # SQLite 数据库操作
├── src/
│   ├── components/      # React 组件
│   ├── hooks/           # 自定义 Hooks（含 useAgents）
│   ├── utils/iconMap.ts # 图标映射
│   ├── config.ts        # 应用配置
│   └── types.ts         # TypeScript 类型
├── README.md
└── DEVELOPMENT.md       # 二次开发指南
```

## 🔧 添加自定义 Agent

在设置页面点击「新建 Agent」，填写：
- 名称和描述
- 系统提示词（System Prompt）
- 图标和颜色
- 默认权限模式

或直接修改 `src/hooks/useAgents.ts` 中的 `PRESET_AGENTS` 数组。

## License

MIT
