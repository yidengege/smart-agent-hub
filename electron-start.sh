#!/bin/bash
# SmartHub Electron 启动器
# 解决 npm electron 包遮蔽内置模块的问题

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ELECTRON_BIN="$SCRIPT_DIR/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"
ELECTRON_INDEX="$SCRIPT_DIR/node_modules/electron/index.js"
ELECTRON_BAK="$SCRIPT_DIR/node_modules/electron/index.js.bak"

# 临时禁用 npm electron 包的 index.js，让 Require 找到内置模块
if [ -f "$ELECTRON_INDEX" ]; then
    mv "$ELECTRON_INDEX" "$ELECTRON_BAK"
    RESTORE=true
fi

# 启动 Electron
NODE_OPTIONS='' "$ELECTRON_BIN" "$@"
EXIT_CODE=$?

# 恢复
if [ "$RESTORE" = true ]; then
    mv "$ELECTRON_BAK" "$ELECTRON_INDEX"
fi

exit $EXIT_CODE
