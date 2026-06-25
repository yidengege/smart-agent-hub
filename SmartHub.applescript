#!/usr/bin/env osascript

-- SmartHub Launcher
-- 将此文件保存为 .app 格式放到桌面

tell application "Terminal"
    activate
    set scriptPath to POSIX path of (path to me) & "Contents/Resources/start.sh"
    do script "cd " & quoted form of (POSIX path of (do shell script "dirname " & quoted form of (POSIX path of (path to me)) & " | xargs dirname | xargs dirname | xargs dirname")) & " && bash start.sh"
end tell
