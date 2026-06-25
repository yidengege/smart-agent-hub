#!/bin/bash
# ============================================
# SmartHub 桌面启动脚本
# 双击此文件即可启动应用
# ============================================

DIR="$(cd "$(dirname "$0")" && pwd)"
echo "SmartHub 启动中..."
echo "工作目录: $DIR"

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo "❌ 未找到 Node.js，请先安装: https://nodejs.org"
    read -p "按回车退出..."
    exit 1
fi

cd "$DIR"

# 检查依赖是否安装
if [ ! -d "node_modules" ]; then
    echo "⏳ 正在安装依赖（首次运行需要几分钟）..."
    npm install
fi

# 检查前端是否已构建
if [ ! -d "dist" ]; then
    echo "⏳ 正在构建前端..."
    npm run build:frontend
fi

# 启动服务并打开浏览器
echo "✅ 服务启动: http://localhost:3000"
npx tsx server/index.ts &
SERVER_PID=$!

# 等待服务器就绪
sleep 2
open http://localhost:3000

echo ""
echo "╔════════════════════════════════════════╗"
echo "║   SmartHub 已启动！                     ║"
echo "║   浏览器已自动打开                       ║"
echo "║   关闭此窗口将停止服务                   ║"
echo "╚════════════════════════════════════════╝"
echo ""
echo "按 Ctrl+C 停止服务"

# 等待服务器进程
wait $SERVER_PID
