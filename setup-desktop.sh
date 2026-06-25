#!/bin/bash
# ============================================
# SmartHub 桌面快捷方式安装脚本
# 在桌面上创建一个可双击启动的快捷方式
# ============================================

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
DESKTOP="$HOME/Desktop"
LAUNCHER="$DESKTOP/SmartHub.command"

echo "SmartHub 桌面快捷方式安装"
echo "=========================="
echo "项目路径: $PROJECT_DIR"
echo ""

# 创建 .command 文件（双击可在终端中运行）
cat > "$LAUNCHER" << EOF
#!/bin/bash
cd "$PROJECT_DIR"
echo "╔════════════════════════════════════════╗"
echo "║        SmartHub 启动中...              ║"
echo "╚════════════════════════════════════════╝"
echo ""

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo "❌ 未找到 Node.js"
    echo "请安装 Node.js: https://nodejs.org"
    read -p "按回车退出..."
    exit 1
fi

# 检查依赖
if [ ! -d "node_modules" ]; then
    echo "⏳ 首次运行，正在安装依赖（约 1-2 分钟）..."
    npm install
fi

# 检查前端构建
if [ ! -d "dist" ]; then
    echo "⏳ 正在构建前端..."
    npm run build:frontend
fi

echo "✅ 正在启动服务..."
echo ""

# 检查是否已有服务在运行
if lsof -i :3000 -sTCP:LISTEN &>/dev/null; then
    echo "服务已在运行，直接打开浏览器..."
else
    npx tsx server/index.ts &
    sleep 3
fi

# 打开浏览器
open http://localhost:3000

echo ""
echo "╔════════════════════════════════════════╗"
echo "║   ✅ SmartHub 已启动！                  ║"
echo "║   浏览器已自动打开                       ║"
echo "║   地址: http://localhost:3000           ║"
echo "║                                        ║"
echo "║   关闭此窗口将停止服务                   ║"
echo "╚════════════════════════════════════════╝"
echo ""
echo "按 Ctrl+C 停止服务"
wait
EOF

chmod +x "$LAUNCHER"

echo "✅ 桌面快捷方式已创建: $LAUNCHER"
echo ""
echo "现在你可以："
echo "  1. 双击桌面的 SmartHub 图标启动"
echo "  2. 或者在项目目录运行: ./start.sh"
echo ""
echo "首次启动会自动安装依赖和构建前端"
